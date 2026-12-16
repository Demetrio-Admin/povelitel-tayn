// Optional hand-crafted goods. Keep prerequisites and ingredients in the
// same catalogue the cauldron uses; pricing and timers never come from the UI.
import { waterStatus } from './familiarProgress.js';

const formulas = [
  ['LILYTEA','lilytea','Чай из кувшинки','assets/economy/late/recipe-lilytea.webp',
    { waterlily:1,lunarflower:1 },65,64,6,12,
    'Деревенская доска: чай заказывают Веда и Лада.'],
  ['ROOTLACQUER','rootlacquer','Лесной лак','assets/economy/late/recipe-rootlacquer.webp',
    { rootpowder:1,treesap:1,resin:1 },80,73,6,14,
    'Деревенская доска: лак нужен мельнику и Ровене. Один флакон пригодится для зачарованных ящиков.'],
  ['REEDWAX','reedwax','Камышовый воск','assets/economy/late/recipe-reedwax.webp',
    { marshreed:2,mistflower:1,resin:1 },80,74,6,14,
    'Деревенская доска: травница и Савва берут воск. Один кусок пригодится для утепления погреба.'],
  ['MINTOIL','mintoil','Мятное масло','assets/economy/late/recipe-mintoil.webp',
    { mistmint:1,lunarflower:1,resin:1 },85,68,0,0,
    'Контракты своей лавки: Настасья заплатит 68 монет. Флакон масла нужен и для травного шкафа.',true],
  ['STARCORDIAL','starcordial','Звёздный кордиал','assets/economy/late/recipe-starcordial.webp',
    { dewdrop:1,astraldust:1,pollen:1 },105,105,0,0,
    'Контракты своей лавки: пекарь из городка заплатит 105 монет.',true],
];
export const artisanFormulas = Object.freeze(formulas.map(([kind,product,title,icon,needs,seconds,gross,fee,xp,useNote,contract=false])=>
  Object.freeze({ kind,product,title,icon,needs:Object.freeze(needs),seconds,gross,fee,xp,useNote,contract })));
export const artisanItems = Object.freeze(Object.fromEntries(artisanFormulas.map(({ product,title,icon })=>
  [product,Object.freeze({ title,icon,source:'Котёл в усадьбе · рецепт «'+title+'».' })])));
export const artisanBatches = Object.freeze(artisanFormulas.map(({ kind,product,needs,seconds,gross,fee,xp })=>
  Object.freeze([kind,product,1,needs,seconds,gross,fee,xp])));
const byKind = new Map(artisanFormulas.map(formula=>[formula.kind,formula]));
const kindByProduct = new Map(artisanFormulas.map(({kind,product})=>[product,kind]));
export const artisanKindFor = product => kindByProduct.get(product);
export const artisanFormula = kind => byKind.get(kind);

export function artisanLock(s,kind) {
  const e=s.free?.expansion;
  if (!byKind.has(kind)) return '';
  if (!e) return 'Продолжи историю усадьбы.';
  const garden=e.garden?.done?'':'Оживи сад Веды: там дадут семена лунного цветка.';
  switch (kind) {
    case 'LILYTEA':
      return garden || waterStatus(s).lock;
    case 'ROOTLACQUER':
      return !e.forest?.restored?'Восстанови древний дуб: с него собирают сок.'
        : !e.economy?.upgrades?.workshop?'Купи мастерскую и смели живой корень.':'';
    case 'REEDWAX':
      return e.swamp?.water&&e.swamp?.roots?'':'Открой мостки и корневую переправу на болотах.';
    case 'MINTOIL':
      return !e.late?.road?.done?'Верни торговую дорогу: туманная мята растёт за переправой.':garden;
    case 'STARCORDIAL':
      return !e.late?.town?.lantern?'Откроется после истории Ульяны в торговом городке.'
        : !e.trade?.owned?.still?'Поставь перегонный куб по чертежу станции.'
        : !e.trade.distilled?'Самостоятельно перегони и забери первую эссенцию росы.':'';
    default:
      return '';
  }
}

// The first four regional recipes already exist. Hint at their actual
// buyer/source instead of suggesting another crafting or orders menu.
const regionalNotes = new Map([
  ['R','Доска объявлений: Веда и мельник берут настойку. Лунный цветок заменит траву, если её не осталось.'],
  ['O','Доска объявлений: мельник и Горан берут бальзам. Молотый корень заменяет один целый.'],
  ['M','Доска объявлений: настой ждут болотная травница и Савва. Камыш растёт у водных мостков.'],
  ['L','Доска объявлений: лунный эликсир нужен Ровене и травнице. Астральная пыль лежит в затопленных руинах.'],
]);
export function recipeDirections(kind) {
  const formula=artisanFormula(kind);
  if (formula) return { expandedChapter:true, contract:formula.contract, useNote:formula.useNote };
  if (regionalNotes.has(kind)) return { useNote:regionalNotes.get(kind) };
  return {};
}

