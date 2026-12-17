/** Component smoke with fake account data. Never calls a real database or sends mail. */
import assert from 'node:assert/strict';
import path from 'node:path';
import { build } from 'vite';
import { chromium } from 'playwright';

const built = await build({ configFile:false, logLevel:'silent', build:{ write:false, lib:{
  entry:path.resolve('src/economy/socialTabs.js'), formats:['es'], fileName:'social',
}}});
const files = new Map((Array.isArray(built)?built[0]:built).output.map(file=>[
  '/'+file.fileName,{body:file.type==='chunk'?file.code:file.source,mime:file.type==='chunk'?'text/javascript':'text/css'},
]));
const css = [...files.keys()].find(file=>file.endsWith('.css'));
const js = [...files.keys()].find(file=>file.endsWith('.js'));
const origin = 'https://koldovstvo-social.invalid';
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined});

async function play(width,height) {
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,locale:'ru-RU'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async r=>{
    const url=new URL(r.request().url()), file=files.get(url.pathname);
    if(url.origin!==origin) { errors.push('Unexpected request: '+url.origin);return r.abort(); }
    if(url.pathname==='/') return r.fulfill({contentType:'text/html',body:
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
      '<link rel="stylesheet" href="'+css+'"><style>*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;padding:16px;background:wheat;font:16px system-ui}.primary,.secondary{width:100%;min-height:44px}#eco-app[data-journey="trial7"] .secondary{background:linear-gradient(#fae7bf,#edd09e)}</style>'+
      '<main id="eco-app" data-journey="trial7"><div id="society"></div></main>'});
    if(file)return r.fulfill({contentType:file.mime,body:file.body});
    return r.fulfill({status:404});
  });
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const calls=()=>page.evaluate(()=>window.calls);
  const tab=name=>page.evaluate(name=>window.tabs.mount(document.getElementById('society'),name),name);
  const waits=async(tab,value)=>page.waitForFunction(([tab,value])=>calls[tab]===value,[tab,value]);
  const fit=()=>page.evaluate(()=>[...document.querySelectorAll('.social-pane,.social-feed,.social-form')]
    .filter(x=>x.offsetWidth).every(x=>x.scrollWidth<=x.clientWidth+1));

  try {
    await page.goto(origin+'/');
    await page.clock.install({time:new Date('2026-12-17T06:00:00Z')});
    await page.evaluate(async js=>{
      const {createSocialTabs}=await import(js);
      window.factory=createSocialTabs;
      window.calls={chat:0,mail:0,rank:0,sendChat:[],sendMail:[],reads:[],dir:[],changes:[]};
      window.chatRows=Array.from({length:28},(_,i)=>({id:String(i),nickname:'Лесник',
        body:'Лунная мята на грядке №'+i,created_at:new Date(Date.UTC(2026,11,17,5,i)).toISOString()}));
      window.mailRows=[
        {id:'in-id',direction:'inbox',nickname:'<лесник>',subject:'Ветка жасмина',body:'Одна ветка.\nЛовушка из текста не нужна: <лист>.',created_at:'2026-12-17T05:10:00Z',read_at:null},
        {id:'out-id',direction:'outgoing',nickname:'Вереск',subject:'Добрый вечер',body:'До завтра.',created_at:'2026-12-17T05:11:00Z',read_at:null},
      ];
      window.options={};
      const fail=()=>{
        if (options.missing) throw Object.assign(new Error('database-detail'),{code:'PGRST202',status:404});
      };
      window.api={
        async chat(){calls.chat++;fail();if(options.hold)await new Promise(r=>window.finishHold=r);return chatRows;},
        async chatSend(body){calls.sendChat.push(body);if(options.rate)throw Object.assign(new Error('chat_rate_limit'),{status:429});},
        async mail(){calls.mail++;fail();return mailRows;},
        async mailRead(id){calls.reads.push(id);mailRows.find(row=>row.id===id).read_at='2026-12-17T05:30:00Z';},
        async mailSend(...parts){calls.sendMail.push(parts);},
        async directory(query){calls.dir.push(query);return [{public_id:'id-42',nickname:'Травница',xp:32}];},
        async rank(){calls.rank++;fail();return [{public_id:'id-42',nickname:'<травница>',rank:1,xp:34},
          {public_id:'id-43',nickname:'Очень длинное имя одного игрока',rank:2,xp:1234567}];},
      };
      window.tabs=createSocialTabs({api,afterChange:event=>calls.changes.push(event.type)});
    },js);

    await tab('chat');
    await page.getByText('Лунная мята на грядке №27').waitFor();
    assert.equal((await calls()).chat,1);
    const chatInput=page.getByLabel('Сообщение в общий чат');
    await chatInput.fill('<мой черновик>');
    const last=page.getByRole('button',{name:'К новым сообщениям'});
    await page.locator('.social-feed').evaluate(el=>el.scrollTop=0);
    await page.evaluate(()=>chatRows.push({id:'markup',nickname:'<вёдра>',body:'<span>Листья</span>',created_at:'2026-12-17T05:58:00Z'}));
    await page.clock.fastForward(12_100);
    await page.getByText('<span>Листья</span>',{exact:true}).waitFor();
    assert.equal(await page.locator('.social-chat-item .social-message span').count(),0);
    assert.equal(await page.locator('.social-feed').evaluate(el=>el.scrollTop),0,'New chat text moved reader');
    await last.waitFor();
    await last.click();
    assert.ok(await page.locator('.social-feed').evaluate(el=>el.scrollTop>0));
    assert.equal(await chatInput.inputValue(),'<мой черновик>');
    await click('Обновить');
    await page.getByText('Обновлено.').waitFor();
    assert.equal((await calls()).chat,3);

    await page.evaluate(()=>options.rate=true);
    await click('Отправить');
    await page.getByText('Сообщения отправляются не чаще одного раза в 3 секунды.').waitFor();
    assert.equal(await chatInput.inputValue(),'<мой черновик>');
    await page.evaluate(()=>options.rate=false);
    await click('Отправить');
    await page.getByText('Сообщение отправлено.').waitFor();
    assert.deepEqual((await calls()).sendChat,['<мой черновик>','<мой черновик>']);
    assert.equal(await chatInput.inputValue(),'');
    await chatInput.fill('Оставляю на потом');

    await page.evaluate(()=>options.hold=true);
    await click('Обновить');
    await page.waitForFunction(()=>!!window.finishHold);
    const oldChat=(await calls()).chat;
    await tab('mail');
    await page.getByText('Ветка жасмина').waitFor();
    assert.match(await page.getByRole('button',{name:'Входящие',exact:true}).evaluate(el=>getComputedStyle(el).backgroundImage),/rgb\(42, 75, 64\)/);
    await page.evaluate(()=>{ options.hold=false;window.finishHold(); });
    assert.equal(await page.locator('[data-section="chat"]').count(),0);
    await page.getByRole('button',{name:/Ветка жасмина/}).click();
    await page.getByText(/Одна ветка/).waitFor();
    await page.waitForFunction(()=>calls.reads.length===1 && calls.changes.includes('read'));
    await page.getByRole('button',{name:/Ветка жасмина/}).click();
    await page.getByRole('button',{name:/Ветка жасмина/}).click();
    assert.deepEqual((await calls()).reads,['in-id']);
    await click('Исходящие');
    await page.getByRole('button',{name:/Добрый вечер/}).click();
    await page.getByText('До завтра.',{exact:true}).waitFor();
    assert.deepEqual((await calls()).reads,['in-id']);
    await click('Написать');
    const recipient=page.getByLabel('Кому (ник)'), body=page.getByLabel('Текст письма'), subject=page.getByLabel('Тема',{exact:true});
    await recipient.fill('Трав'); await click('Найти'); await click('Травница');
    await subject.fill('Семена мяты');await body.fill('Завтра обменяемся новостями.\nХорошего дня!');
    await page.clock.fastForward(20_100);
    await waits('mail',2);
    assert.deepEqual((await calls()).dir,['Трав']);
    assert.equal(await recipient.inputValue(),'Травница');
    assert.equal(await subject.inputValue(),'Семена мяты');
    assert.equal(await body.inputValue(),'Завтра обменяемся новостями.\nХорошего дня!');
    assert.equal((await calls()).chat,oldChat,'Hidden chat still polls');
    assert.ok(await fit(),'Mail overflows the mobile panel');
    await click('Отправить письмо');
    await page.getByText('Письмо отправлено.').waitFor();
    assert.deepEqual((await calls()).sendMail,[['Травница','Семена мяты','Завтра обменяемся новостями.\nХорошего дня!']]);
    assert.deepEqual((await calls()).changes,['chat','read','mail']);

    await tab('rank');
    await page.getByText('<травница>',{exact:true}).waitFor();
    assert.deepEqual(await page.locator('.social-place').allTextContents(),['1-е','2-е']);
    assert.ok(await fit(),'Rank overflows the mobile panel');
    const previous=await calls();
    await page.evaluate(()=>{
      Object.defineProperty(document,'hidden',{configurable:true,value:true});
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.clock.fastForward(70_000);
    assert.equal((await calls()).rank,previous.rank,'Background tab still polls');
    await page.evaluate(()=>{
      delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));
    });
    await waits('rank',previous.rank+1);
    await page.context().setOffline(true);
    await page.getByText('Нет связи с сервером. Черновики остались на этой странице.').waitFor();
    assert.equal(await page.getByRole('button',{name:'Обновить'}).isDisabled(),true);
    await page.clock.fastForward(70_000);
    assert.equal((await calls()).rank,previous.rank+1,'Offline tab still polls');
    await page.context().setOffline(false);
    await waits('rank',previous.rank+2);
    await page.evaluate(()=>options.missing=true);
    await click('Обновить');
    await page.getByText('Социальные функции ещё не подключены к базе.').waitFor();
    await page.evaluate(()=>options.missing=false);
    await tab('chat');
    assert.equal(await chatInput.inputValue(),'Оставляю на потом');
    await page.getByText('Лунная мята на грядке №27').waitFor();
    await page.evaluate(()=>tabs.destroy());
    const closed=await calls();
    await page.clock.fastForward(70_000);
    assert.deepEqual(await calls(),closed,'Closed sheet still polls');
    await page.evaluate(()=>factory().mount(document.getElementById('society'),'mail'));
    await page.getByText('Войди в аккаунт, чтобы открыть этот раздел.').waitFor();
    await page.clock.fastForward(70_000);
    assert.deepEqual(await calls(),closed,'Guest made network calls');
    assert.deepEqual(errors,[]);
    console.log('PASS '+width+'×'+height+': chat scrolling/drafts/rate limit, directory and mail, rank, active polling, offline and guest.');
  }finally{await page.close();}
}
try{await play(320,568);await play(390,844);}finally{await browser.close();}
