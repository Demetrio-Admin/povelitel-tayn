/**
 * src/v2/scenes/ZoneScene.js — зона поляны 1536×2304 (этап 4, дизайн v3.3 разделы 9.1–9.2 и 13.3).
 *
 * Поляна 1 = три зоны (1А «Ручей у опушки», 1Б «Светлячковая поляна», 1В «Терновая чаща»), переходы
 * по тропе. Зона спит до пробуждения поляны (иней поверх картины), потом просыпается. В зоне — места
 * сбора с живыми травами, скрытые места во Взгляде, группы кошмаров и матёрый, сундуки, загадки стихий,
 * находки, сюжетный объект и случайные события визита. Данные — config/chapter1/zones.json.
 */

import Phaser from 'phaser';
import manifest from '../../../config/assets.manifest.json';
import { gameState } from '../state/GameState.js';
import { audioAnchors } from '../audio/AudioAnchors.js';
import { WorldStage } from '../world/WorldRenderer.js';
import { ZONES } from '../state/systems/zones.js';
import { herbUses } from '../ui/book/bookOfYasna.js';
import { ITEM_NAMES } from '../ui/uiKit.js';

const PUZZLE_TEX = { burn_bramble: 'prop_bramble_cursed', freeze_stream: 'prop_hot_spring', push_stone: 'decor_rock_medium', reveal_sign: 'prop_alien_seal' };
const LIVE_HINT = { frost: 'Во сне покрыта инеем — коснись, чтобы оттаяла', ice: 'Вмёрз в лёд — разбить Огнём', ripen: 'Капля растёт, пока зреет', dew: 'Утром росы вдвое больше' };

function rewardText(r) {
  return Object.entries(r || {}).map(([k, v]) => `+${v} ${(ITEM_NAMES[k] || k).split(' ')[0].toLowerCase()}`).join(' ');
}

export class ZoneScene extends Phaser.Scene {
  constructor() {
    super('ZoneScene');
  }

  init(data = {}) {
    this.zoneId = data.zoneId || gameState.data.worldState.currentZone || 'glade_1_a';
    if (!ZONES.zones[this.zoneId]) this.zoneId = 'glade_1_a';
    this.entry = data.entry || 'bottom';
  }

  preload() {
    const key = this._bgKey();
    const a = manifest.assets[key];
    if (a?.paintedGlade && !this.textures.exists(key)) this.load.image(key, a.path);
  }

  _bgKey() {
    const z = ZONES.zones[this.zoneId];
    return gameState.zoneAwake(this.zoneId) ? z.bg.awake : z.bg.sleep;
  }

  create() {
    const ui = this.registry.get('ui');
    this.ui = ui;
    const z = ZONES.zones[this.zoneId];
    this.zone = z;
    const awake = gameState.zoneAwake(this.zoneId);
    const enter = gameState.act('enter_zone', { zoneId: this.zoneId });
    audioAnchors.setMusicTheme('forest');

    const bgKey = this._bgKey();
    const painted = manifest.assets[bgKey]?.paintedGlade && this.textures.exists(bgKey);
    const W = ZONES.world.w;
    const H = ZONES.world.h;
    const start = this.entry === 'top' ? { x: z.exits.find((e) => e.y < H / 2)?.x || W / 2, y: 420 } : z.heroStart;
    this.stage = new WorldStage(this, {
      bgKey,
      worldW: W,
      worldH: H,
      terrain: painted ? null : {
        groundTile: 'tile_grass',
        clearings: [],
        paths: [{ tile: 'tile_dirt', width: z.path.width, points: z.path.points }],
        ponds: [],
      },
      ponds: [],
      wildlife: true,
      fireflyCount: awake ? 36 : 14,
      fireflyColor: awake ? 0xffcf5a : 0xbfe6ff,
      walkBounds: { ...ZONES.world.walkBounds },
      heroStart: start,
      heroGender: gameState.data.heroGender,
    });

    // Сон: иней поверх картины (до арта «сон/пробуждение» из ТЗ — оттенок)
    if (!awake) {
      this.add.rectangle(W / 2, H / 2, W, H, 0x9fc8ff, 0.16).setDepth(1);
    }

    this._addNodes(z, awake);
    this._addGroups(z);
    this._addChestsPuzzlesFinds(z);
    this._addStory(z, ui);
    this._addEvents(enter.events || []);
    this._addExits(z);

    const gladeTitle = 'Светлячковая опушка';
    ui?.setMode('world', {
      scene: this,
      locationTitle: `${gladeTitle}: ${z.title}${awake ? '' : ' (спит)'}`,
      highlightSight: false,
      onSight: () => {
        audioAnchors.playSpellCast('spell_astral');
        if (this.mandrake) this.mandrake.stopped = true;
        this.stage.triggerSightWave((revealed) => {
          this.stage.spawnFloatingText(this.stage.hero.x, this.stage.hero.y - 125, revealed.length ? 'Скрытое проявлено!' : 'Вокруг чисто', revealed.length ? '#9b6bff' : '#4fc3f7');
        });
      },
      onTravel: (loc) => {
        gameState.setLocation(loc);
        if (loc === 'hub') this.scene.start('HubScene');
        else this.scene.start('GladeScene', { gladeId: loc });
      },
      onStartCombat: (spec) => this.scene.start('CombatScene', spec),
    });
  }

  _toast(text) {
    this.ui?.showToast?.(text);
  }

  _addNodes(z, awake) {
    const now = Date.now();
    const all = [...z.nodes.map((n) => ({ ...n, hidden: false })), ...z.hidden.map((n) => ({ ...n, hidden: true }))];
    for (const n of all) {
      if (!gameState.nodeReady(this.zoneId, n, now)) continue;
      const { golden } = gameState.nodeYield(this.zoneId, n, now);
      const frosty = !awake && n.live === 'frost';
      const texKey = `node_${n.herb}`;
      const prop = this.stage.addProp({
        id: n.id,
        texture: this.textures.exists(texKey) ? texKey : 'node_lunar_herb',
        x: n.x,
        y: n.y,
        sway: true,
        hiddenUntilSight: n.hidden || n.live === 'sight',
        tint: frosty ? 0xcfe8ff : undefined,
        glowColor: golden ? 0xffd700 : 0x5ec46a,
        badgeText: `${golden ? '★ ' : ''}${n.label}`,
        badgeColor: golden ? 0xffd700 : 0x5ec46a,
        onInteract: (p) => {
          if (frosty && !p.thawed) {
            p.thawed = true;
            p.sprite?.clearTint?.();
            this.stage.spawnBurst(p.x, p.y - 20, 0xbfe6ff, 10);
            this.stage.spawnFloatingText(p.x, p.y - 46, 'Оттаяла!', '#bfe6ff');
            return;
          }
          const r = gameState.act('harvest_zone_node', { zoneId: this.zoneId, nodeId: n.id });
          if (!r.ok) {
            if (r.reason === 'need_fire') this._toast(LIVE_HINT.ice);
            return;
          }
          audioAnchors.playClueChime();
          this.stage.spawnBurst(p.x, p.y - 24, r.golden ? 0xffd700 : 0xffbe55, r.golden ? 20 : 12);
          this.stage.spawnFloatingText(p.x, p.y - 46, rewardText(r.reward), r.golden ? '#ffd700' : '#5ec46a');
          const uses = herbUses(n.herb);
          if (uses.length) this._toast(`Нужна для: ${uses.slice(0, 3).join(' · ')}`);
          this.stage.removeProp(p);
        },
      });
      if (n.live && LIVE_HINT[n.live] && prop) prop.liveHint = LIVE_HINT[n.live];
    }
  }

  _addGroups(z) {
    const now = Date.now();
    const list = [...z.groups, ...(z.veteran ? [z.veteran] : [])];
    for (const g of list) {
      if (!gameState.groupReady(this.zoneId, g.id, now)) continue;
      const vet = g.tier === 'veteran';
      this.stage.addProp({
        id: g.id,
        texture: `${g.enemies[0]}_idle`,
        x: g.x,
        y: g.y,
        bob: true,
        tint: vet ? 0xffe6c0 : undefined,
        glowColor: vet ? 0xff9a3c : 0xff3b4e,
        badgeText: `${vet ? '◆ Матёрый' : g.enemies.length > 1 ? `Кошмары ×${g.enemies.length}` : 'Кошмар'} · ур. ${g.level}`,
        badgeColor: vet ? 0xff9a3c : 0xff3b4e,
        onInteract: () => {
          const meta = gameState.zoneGroupMeta(this.zoneId, g.id);
          if (meta) this.scene.start('CombatScene', meta);
        },
      });
    }
  }

  _addChestsPuzzlesFinds(z) {
    const st = gameState.zoneState(this.zoneId);
    for (const p of z.puzzles) {
      if (st.puzzles[p.id]) continue;
      const can = gameState.puzzleSolvable(p);
      this.stage.addProp({
        id: p.id,
        texture: PUZZLE_TEX[p.kind] || 'decor_rock_medium',
        x: p.x,
        y: p.y,
        flatGround: p.kind === 'reveal_sign',
        glowColor: can ? 0xffbe55 : 0x8888aa,
        badgeText: `${p.label}: ${p.hint}`,
        badgeColor: can ? 0xffbe55 : 0x8888aa,
        onInteract: (prop) => {
          const r = gameState.act('solve_zone_puzzle', { zoneId: this.zoneId, puzzleId: p.id });
          if (!r.ok) {
            this._toast(r.reason === 'requires' ? `Пока не выйдет: ${p.hint.toLowerCase()}` : 'Уже сделано');
            return;
          }
          audioAnchors.playSpellCast(p.requires?.spell || 'spell_astral');
          this.stage.spawnBurst(prop.x, prop.y - 20, 0xffbe55, 18);
          this.stage.removeProp(prop);
          this.time.delayedCall(300, () => this.scene.restart({ zoneId: this.zoneId, entry: 'stay' }));
        },
      });
    }
    for (const c of z.chests) {
      const opened = !!st.chests[c.id];
      const locked = c.lockedBy && !st.puzzles[c.lockedBy];
      this.stage.addProp({
        id: c.id,
        texture: opened ? 'prop_chest_open' : 'prop_chest_closed',
        x: c.x,
        y: c.y,
        glowColor: opened ? null : locked ? 0x8888aa : 0xffbe55,
        badgeText: opened ? null : locked ? 'Сундук за загадкой' : 'Сундук',
        badgeColor: 0xffbe55,
        onInteract: opened ? null : (prop) => {
          const r = gameState.act('open_zone_chest', { zoneId: this.zoneId, chestId: c.id });
          if (!r.ok) { this._toast(r.reason === 'locked' ? 'Заперт: сначала загадка рядом' : 'Пусто'); return; }
          audioAnchors.playVictoryCoins?.();
          this.stage.spawnFloatingText(prop.x, prop.y - 46, rewardText(r.reward), '#ffbe55');
          prop.sprite?.setTexture?.('prop_chest_open');
          prop.onInteract = null;
        },
      });
    }
    for (const f of z.finds) {
      if (st.finds[f.id]) continue;
      const locked = f.lockedBy && !st.puzzles[f.lockedBy];
      this.stage.addProp({
        id: f.id,
        texture: f.kind === 'page' ? 'prop_paper_bird' : 'node_rune_dust',
        x: f.x,
        y: f.y,
        glowColor: 0x9b6bff,
        alpha: locked ? 0.5 : 1,
        badgeText: locked ? `${f.label} (за загадкой)` : f.label,
        badgeColor: 0x9b6bff,
        onInteract: (prop) => {
          const r = gameState.act('collect_zone_find', { zoneId: this.zoneId, findId: f.id });
          if (!r.ok) { this._toast('Не достать: рядом загадка'); return; }
          audioAnchors.playClueChime();
          this.stage.spawnFloatingText(prop.x, prop.y - 46, rewardText(r.reward), '#9b6bff');
          this.stage.removeProp(prop);
        },
      });
    }
  }

  _addStory(z, ui) {
    const s = z.story;
    const cat = (text) => ui?.showDialogue({ speaker: 'Кот-хранитель', portrait: 'portrait_cat_keeper', text });
    if (s.kind === 'guard') {
      const defeated = !!gameState.data.worldState.defeatedGuards[z.glade]?.[s.id];
      if (!defeated) {
        this.stage.addProp({
          id: s.id, texture: 'enemy_briar_idle', x: s.x, y: s.y, bob: true, tint: 0xd8f0ff,
          glowColor: 0xff3b4e, badgeText: `♛ ${s.label} · ур. 7`, badgeColor: 0xff3b4e,
          onInteract: () => this.scene.start('CombatScene', {
            mode: 'glade', gladeId: z.glade, guardId: s.id, title: s.label, returnScene: 'ZoneScene', returnData: { zoneId: this.zoneId },
          }),
        });
      }
    } else if (s.kind === 'heart') {
      const awake = gameState.zoneAwake(this.zoneId);
      this.stage.addProp({
        id: s.id, texture: 'prop_tree_autumn_1', x: s.x, y: s.y, glowColor: awake ? 0xffcf5a : 0x9fc8ff,
        badgeText: awake ? 'Сердце поляны бьётся' : s.label, badgeColor: awake ? 0xffcf5a : 0x9fc8ff,
        onInteract: () => cat(awake ? 'Проснулась. Слышишь? Это светлячки так храпят.' : 'Сердце спит. Его держит та колючая дама в чаще.'),
      });
    } else if (s.kind === 'cocoon') {
      const freed = !!gameState.data.units[s.familiar]?.unlocked;
      this.stage.addProp({
        id: s.id, texture: freed ? 'decor_bush_1' : 'prop_bramble_cursed', x: s.x, y: s.y,
        glowColor: freed ? null : 0x9b6bff, badgeText: freed ? null : s.label, badgeColor: 0x9b6bff,
        onInteract: freed ? null : () => cat('Кто-то сопит в коконе. Тут нужен Отвар тепла.'),
      });
    }
    if (z.seal && !gameState.data.worldState.alienSealsFound.includes(z.seal.id)) {
      this.stage.addProp({
        id: z.seal.id, texture: 'prop_alien_seal', x: z.seal.x, y: z.seal.y, flatGround: true, hiddenUntilSight: true,
        glowColor: 0x9b6bff, badgeText: 'Чужая печать', badgeColor: 0x9b6bff,
        onInteract: (prop) => {
          if (gameState.recordAlienSeal(z.seal.id)) {
            audioAnchors.playClueChime();
            this.stage.spawnFloatingText(prop.x, prop.y - 42, 'Улика найдена!', '#9b6bff');
            this.stage.removeProp(prop);
          }
        },
      });
    }
    if (z.barrier) {
      const b = z.barrier;
      const opened = !!gameState.data.worldState.openedSecrets[z.glade];
      const hasIce = gameState.data.unlockedSpells.includes('spell_ice');
      this.stage.addProp({
        id: b.id, texture: opened ? 'prop_frozen_spring' : 'prop_hot_spring', x: b.x, y: b.y, flatGround: opened,
        glowColor: opened ? null : 0x4fc3f7, badgeText: opened ? null : hasIce ? 'Заморозить Льдом!' : 'Нужен Лёд', badgeColor: 0x4fc3f7,
        onInteract: opened ? null : () => {
          if (!hasIce) { cat('Горячий ключ. За ним что-то блестит. Вернёмся, когда будет Лёд.'); return; }
          if (gameState.openGladeSecret(z.glade).ok) this.scene.restart({ zoneId: this.zoneId, entry: 'stay' });
        },
      });
      this.stage.addProp({ id: 'secret_chest', texture: opened ? 'prop_chest_open' : 'prop_chest_closed', x: b.chest.x, y: b.chest.y, glowColor: opened ? null : 0xffbe55 });
    }
    if (z.hearth) this._addHearth(ui, z.hearth);
  }

  _addHearth(ui, { x, y }) {
    const caseId = 'case_hearth_ember';
    const done = gameState.data.casesCompleted.includes(caseId);
    const litArt = manifest.assets.prop_baker_hearth_lit?.status === 'ready';
    const addLit = () => this.stage.addProp({ id: 'baker_hearth_lit', texture: litArt ? 'prop_baker_hearth_lit' : 'decor_campfire', x, y, glowColor: 0xffb05c, glowAlpha: 0.29, badgeText: 'Очаг горит' });
    if (done) { addLit(); return; }
    this.stage.addProp({
      id: 'baker_hearth', texture: 'prop_baker_hearth', x, y, badgeText: 'Погасший очаг', badgeIcon: 'icon_gift_fire', badgeColor: 0xe59d66,
      onInteract: (prop) => ui?.showDialogue({
        speaker: 'Кот-хранитель', portrait: 'portrait_cat_keeper', text: 'У пекаря опять погас очаг. Здесь поможет Огонь.',
        ctaLabel: 'Разжечь', ctaIcon: 'icon_gift_fire',
        onCta: () => {
          if (!gameState.completeCase(caseId).ok || prop.removed) return;
          audioAnchors.playSpellCast('spell_fire');
          this.stage.removeProp(prop);
          addLit();
          ui?.showToast('Очаг снова горит. Награда за дело получена.');
        },
      }),
    });
  }

  _addEvents(events) {
    const hero = this.stage.hero;
    for (const ev of events) {
      const x = Math.max(200, Math.min(1336, hero.x + ((ev.seed % 2) ? 260 : -260)));
      const y = Math.max(400, hero.y - 300 - (ev.seed % 200));
      if (ev.kind === 'lost_familiar') {
        const fid = gameState.cfg.familiars.order.find((id) => gameState.data.units[id]?.unlocked) || 'fam_badger';
        this.stage.addProp({ id: ev.id, texture: `${fid}_idle`, x, y, bob: true, glowColor: 0x8ff0a4, badgeText: 'Заблудший фамильяр', badgeColor: 0x8ff0a4,
          onInteract: (p) => this._claimEvent(ev, p) });
      } else if (ev.kind === 'golden_herb') {
        this.stage.addProp({ id: ev.id, texture: 'node_lunar_herb', x, y, sway: true, glowColor: 0xffd700, badgeText: '★ Золотая трава', badgeColor: 0xffd700,
          onInteract: (p) => this._claimEvent(ev, p) });
      } else if (ev.kind === 'mandrake') {
        const p = this.stage.addProp({ id: ev.id, texture: 'node_lunar_herb', x, y, sway: true, tint: 0xd7b48a, glowColor: 0xd7b48a, badgeText: 'Мандрагора-бегунья', badgeColor: 0xd7b48a,
          onInteract: (prop) => {
            if (!prop.stopped) {
              this._toast('Убежала! Взгляд её остановит.');
              this._runAway(prop);
              return;
            }
            this._claimEvent(ev, prop);
          } });
        this.mandrake = p;
      }
    }
  }

  _runAway(prop) {
    const nx = Math.max(200, Math.min(1336, prop.x + (Math.random() > 0.5 ? 220 : -220)));
    const ny = Math.max(400, Math.min(2000, prop.y - 160));
    for (const o of [prop.sprite, prop.badge, prop.glow, prop.shadow].filter(Boolean)) {
      this.tweens.add({ targets: o, x: o.x + (nx - prop.x), y: o.y + (ny - prop.y), duration: 500 });
    }
    prop.x = nx;
    prop.y = ny;
  }

  _claimEvent(ev, prop) {
    const r = gameState.act('claim_zone_event', { zoneId: this.zoneId, event: ev });
    if (!r.ok) return;
    audioAnchors.playClueChime();
    this.stage.spawnFloatingText(prop.x, prop.y - 46, rewardText(r.reward), '#ffd700');
    this.stage.removeProp(prop);
  }

  _addExits(z) {
    for (const e of z.exits) {
      this.stage.addProp({
        id: `exit_${e.to}`, texture: 'decor_signpost', x: e.x + 110, y: e.y, displayW: 50, displayH: 82,
        glowColor: 0xd4a44c, badgeText: e.label, badgeColor: 0xd4a44c,
        onInteract: () => {
          if (e.to === 'hub') {
            gameState.setLocation('hub');
            this.scene.start('HubScene');
          } else {
            const toIdx = ZONES.glades[z.glade].indexOf(e.to);
            const fromIdx = ZONES.glades[z.glade].indexOf(this.zoneId);
            this.scene.start('ZoneScene', { zoneId: e.to, entry: toIdx > fromIdx ? 'bottom' : 'top' });
          }
        },
      });
    }
  }

  update(_t, delta) {
    this.stage?.update(Math.min(0.05, delta / 1000));
  }
}
