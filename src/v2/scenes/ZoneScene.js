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
import { travelTo } from './travel.js';
import { audioAnchors } from '../audio/AudioAnchors.js';
import { WorldStage, LAYER } from '../world/WorldRenderer.js';
import { STORY } from '../state/systems/story.js';
import chapter1 from '../../../config/chapter1/chapter.json';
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
    const stay = this.entry === 'stay' && this.lastHero?.zoneId === this.zoneId ? this.lastHero : null;
    const start = stay ? { x: stay.x, y: stay.y } : this.entry === 'top' ? { x: z.exits.find((e) => e.y < H / 2)?.x || W / 2, y: 420 } : z.heroStart;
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
    this._storyRing();
    // Сцена переиспользуется при restart: запоминаем, где стоял герой (вход «stay»)
    this.events.once('shutdown', () => {
      if (this.stage?.hero) this.lastHero = { zoneId: this.zoneId, x: this.stage.hero.x, y: this.stage.hero.y };
    });
    if (z.glade === 'glade_1' && gameState.prologueDone && !gameState.storyFlag('glade_entered')) {
      gameState.act('story_flag', { flag: 'glade_entered' });
      ui?.showDialogue({ ...gameState.storyLine(STORY.steps.find((st) => st.id === 'g1_cocoon').lines[0]) });
    }
    // Этап 8: первая строка поляны, строка после стража, возврат к тайнику и выбор Мельника
    const GL = STORY.gladeLines?.[z.glade];
    const guardDown = gameState.data.worldState.masteredGlades.includes(z.glade);
    if (GL?.enter && gameState.takeStoryLine(`enter_${z.glade}`)) ui?.showDialogue(gameState.storyLine(GL.enter));
    else if (GL?.guardDown && guardDown && z.story.kind === 'guard' && gameState.takeStoryLine(`guard_down_${z.glade}`)) ui?.showDialogue(gameState.storyLine(GL.guardDown));
    if (z.glade === 'glade_4' && gameState.data.worldState.defeatedGuards.glade_4?.guard_4 && !gameState.data.worldState.chapterChoice) {
      this.time.delayedCall(300, () => ui?.openModal('mill_choice'));
    }
    this.unsub = gameState.subscribe((_st, evt) => {
      if (evt === 'mill_choice') this.time.delayedCall(200, () => this.scene.restart({ zoneId: this.zoneId, entry: 'stay' }));
    });
    this.events.once('shutdown', () => this.unsub?.());

    const gladeTitle = gameState.cfg.worldAndEnergy.glades.find((g) => g.id === z.glade)?.name || 'Светлячковая опушка';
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
      onTravel: (loc) => travelTo(this, loc),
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
    // Этап 9: сонный тайник дня — стоит до полуночи МСК в зоне, которую показал сон
    const dc = gameState.dreamCache;
    if (dc && dc.zoneId === this.zoneId) {
      this.stage.addProp({
        id: 'dream_cache',
        texture: manifest.assets.prop_dream_cache ? 'prop_dream_cache' : 'prop_chest_closed',
        x: dc.x,
        y: dc.y,
        bob: true,
        glowColor: 0xb59cff,
        badgeText: dc.big ? '★ Сонный тайник' : 'Сонный тайник',
        badgeColor: 0xb59cff,
        onInteract: (prop) => {
          const r = gameState.act('take_dream_cache');
          if (!r.ok) return;
          audioAnchors.playVictoryCoins?.();
          this.stage.spawnBurst(prop.x, prop.y - 24, 0xb59cff, 22);
          this.stage.spawnFloatingText(prop.x, prop.y - 46, `${r.label}: ${rewardText(r.reward)}`, '#d9c7ff');
          this.stage.removeProp(prop);
        },
      });
    }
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
    const story = gameState.story;
    this.storyProps = {};
    if (s.kind === 'guard') {
      const defeated = !!gameState.data.worldState.defeatedGuards[z.glade]?.[s.id];
      const tpl = chapter1.glades.find((g) => g.id === z.glade)?.guard.template;
      const guardTex = tpl && manifest.assets[`${tpl}_idle`] ? `${tpl}_idle` : 'enemy_briar_idle';
      if (!defeated) {
        this.storyProps.guard = this.stage.addProp({
          id: s.id, texture: guardTex, x: s.x, y: s.y, bob: true,
          glowColor: 0xff3b4e, badgeText: `♛ ${s.label}`, badgeColor: 0xff3b4e,
          onInteract: () => this.scene.start('CombatScene', {
            mode: 'glade', gladeId: z.glade, guardId: s.id, title: s.label, returnScene: 'ZoneScene', returnData: { zoneId: this.zoneId },
          }),
        });
      }
      // Улика 3: шипы и сажа у логова — видны только Взглядом
      if (z.glade === 'glade_1' && !story.clues.includes('clue_thorns_soot')) {
        this.storyProps.tracks = this.stage.addProp({
          id: 'clue_thorns_soot', texture: 'prop_thorn_soot_tracks', x: s.x + 140, y: s.y + 300, flatGround: true, hiddenUntilSight: true,
          glowColor: 0x9b6bff, badgeText: 'Шипы и сажа', badgeColor: 0x9b6bff,
          onInteract: (prop) => this._takeClue('clue_thorns_soot', prop),
        });
      }
    } else if (s.kind === 'heart') {
      this._addHeart(z, s, ui);
    } else if (s.kind === 'free') {
      this._addFree(z, s, ui);
    } else if (s.kind === 'cocoon') {
      const freed = !!gameState.data.units[s.familiar]?.unlocked;
      this.storyProps.cocoon = this.stage.addProp({
        id: s.id, texture: freed ? 'prop_cocoon_burrow_open' : 'prop_cocoon_burrow', x: s.x, y: s.y,
        glowColor: freed ? null : 0x9b6bff, badgeText: freed ? null : s.label, badgeColor: 0x9b6bff,
        onInteract: freed ? null : () => {
          const pot = STORY.brew.potion;
          if (gameState.itemQty(pot) < 1) return cat('Кто-то сопит в коконе. Тут нужен Отвар тепла — свари в Котле.');
          ui?.showDialogue({
            speaker: 'Кот-хранитель', portrait: 'portrait_cat_keeper', text: 'Кто-то сопит в коконе. Плесни Отвар тепла.',
            ctaLabel: 'Отвар тепла', ctaIcon: `icon_${pot}`,
            onCta: () => {
              const r = gameState.act('free_cocoon', { zoneId: this.zoneId, familiarId: s.familiar });
              if (!r?.ok) return;
              audioAnchors.playClueChime();
              ui?.openModal('summon_reveal', {
                unitId: s.familiar,
                onClose: () => {
                  ui?.showDialogue({ ...gameState.storyLine({ who: 'sporik', text: STORY.glade1Lines.sporik }) });
                  this.scene.restart({ zoneId: this.zoneId, entry: 'stay' });
                },
              });
            },
          });
        },
      });
    }
    if (z.heart) this._addHeart(z, z.heart, ui);
    for (const c of z.clues || []) {
      if (story.clues.includes(c.id)) continue;
      this.storyProps[`clue:${c.id}`] = this.stage.addProp({
        id: c.id, texture: manifest.assets[c.tex] ? c.tex : 'prop_alien_seal', x: c.x, y: c.y, flatGround: true, hiddenUntilSight: true,
        glowColor: 0x9b6bff, badgeText: c.label, badgeColor: 0x9b6bff,
        onInteract: (prop) => this._takeClue(c.id, prop),
      });
    }
    if (z.seal && !story.clues.includes('clue_seal_stone')) {
      this.storyProps.seal = this.stage.addProp({
        id: z.seal.id, texture: 'prop_alien_seal', x: z.seal.x, y: z.seal.y, flatGround: true, hiddenUntilSight: true,
        glowColor: 0x9b6bff, badgeText: 'Чужая печать', badgeColor: 0x9b6bff,
        onInteract: (prop) => this._takeClue('clue_seal_stone', prop),
      });
    }
    if (z.barrier) this._addBarrier(z, cat);
  }

  /** Тайник с возвратом (9.3): Лёд на П1, Вихрь на П2, Астрал на П3, ключ Ковена на П4. */
  _addBarrier(z, cat) {
    const b = z.barrier;
    const opened = !!gameState.data.worldState.openedSecrets[z.glade];
    const req = b.requires || { spell: 'spell_ice' };
    const can = req.spell ? gameState.data.unlockedSpells.includes(req.spell) : gameState.itemQty(req.item) > 0;
    const legacy = !b.tex;
    const tex = legacy ? (opened ? 'prop_frozen_spring' : 'prop_hot_spring') : (opened ? b.texOpen : b.tex);
    const spellName = req.spell ? gameState.cfg.spells[req.spell]?.name : null;
    this.storyProps.barrier = this.stage.addProp({
      id: b.id, texture: manifest.assets[tex] ? tex : 'prop_hot_spring', x: b.x, y: b.y, flatGround: opened, hiddenUntilSight: !!b.sight && !opened,
      glowColor: opened ? null : 0x4fc3f7, badgeText: opened ? null : can ? (legacy ? 'Заморозить Льдом!' : `${b.label}: ${spellName || 'открыть'}!`) : (legacy ? 'Нужен Лёд' : `${b.label}: ${b.hint}`), badgeColor: 0x4fc3f7,
      onInteract: opened ? null : () => {
        if (!can) {
          cat(legacy ? 'Горячий ключ. За ним что-то блестит. Вернёмся, когда будет Лёд.' : `${b.label}. ${b.hint}. Новые силы дают стражи сюжета.`);
          return;
        }
        if (gameState.openGladeSecret(z.glade).ok) {
          audioAnchors.playSpellCast(req.spell || 'spell_astral');
          this.scene.restart({ zoneId: this.zoneId, entry: 'stay' });
        }
      },
    });
    this.stage.addProp({ id: 'secret_chest', texture: opened ? 'prop_chest_open' : 'prop_chest_closed', x: b.chest.x, y: b.chest.y, glowColor: opened ? null : 0xffbe55 });
  }

  /** Сердце поляны: спит, пока жив страж; потом — ритуал пробуждения. */
  _addHeart(z, h, ui) {
    const cat = (text) => ui?.showDialogue({ speaker: 'Кот-хранитель', portrait: 'portrait_cat_keeper', text });
    const awake = gameState.zoneAwake(this.zoneId);
    const guardDown = gameState.data.worldState.masteredGlades.includes(z.glade);
    const base = h.tex || 'prop_heart_oak';
    const tex = `${base}_${awake ? 'awake' : 'sleep'}`;
    this.storyProps.heart = this.stage.addProp({
      id: h.id, texture: manifest.assets[tex] ? tex : (awake ? 'prop_heart_oak_awake' : 'prop_heart_oak_sleep'), x: h.x, y: h.y,
      glowColor: awake ? 0xffcf5a : guardDown ? 0xffbe55 : 0x9fc8ff,
      badgeText: awake ? 'Сердце поляны бьётся' : guardDown ? 'Пробудить Сердце' : h.label, badgeColor: awake ? 0xffcf5a : 0x9fc8ff,
      onInteract: () => {
        if (awake) return cat('Проснулась. Слышишь? Это светлячки так храпят.');
        if (!guardDown) return cat('Сердце спит. Его держит страж этой поляны.');
        if (z.glade === 'glade_4' && !gameState.data.worldState.chapterChoice) return this.ui?.openModal('mill_choice');
        ui?.showDialogue({
          speaker: 'Кот-хранитель', portrait: 'portrait_cat_keeper', text: 'Положи ладонь. Тепло вернётся само.',
          ctaLabel: 'Ритуал пробуждения',
          onCta: () => this._ritual(z),
        });
      },
    });
  }

  /** Фамильяр полян 2–4: в янтаре (Огонь), в отражении (Взгляд), в ледяной клетке (Лёд). */
  _addFree(z, s, ui) {
    const freed = !!gameState.data.units[s.familiar]?.unlocked;
    const GL = STORY.gladeLines?.[z.glade] || {};
    const cat = (text) => ui?.showDialogue({ speaker: 'Кот-хранитель', portrait: 'portrait_cat_keeper', text });
    const tex = freed ? s.texOpen : s.tex;
    this.storyProps.free = this.stage.addProp({
      id: s.id, texture: manifest.assets[tex] ? tex : `${s.familiar}_idle`, x: s.x, y: s.y, hiddenUntilSight: !!s.sight && !freed,
      tint: freed ? undefined : 0xbfe6ff, glowColor: freed ? null : 0x9b6bff, badgeText: freed ? null : s.label, badgeColor: 0x9b6bff,
      onInteract: freed ? null : () => {
        const req = s.requires || {};
        if (req.spell && !gameState.data.unlockedSpells.includes(req.spell)) return cat(GL.freeHint || 'Пока не выйдет.');
        const spellName = req.spell ? gameState.cfg.spells[req.spell]?.name : 'Взгляд';
        ui?.showDialogue({
          speaker: 'Кот-хранитель', portrait: 'portrait_cat_keeper', text: GL.freeHint || 'Освободи его.',
          ctaLabel: spellName,
          onCta: () => {
            const r = gameState.act('free_zone_familiar', { zoneId: this.zoneId });
            if (!r?.ok) return;
            audioAnchors.playSpellCast(req.spell || 'spell_astral');
            ui?.openModal('summon_reveal', {
              unitId: s.familiar,
              onClose: () => {
                if (GL.free) ui?.showDialogue(gameState.storyLine(GL.free));
                this.scene.restart({ zoneId: this.zoneId, entry: 'stay' });
              },
            });
          },
        });
      },
    });
  }

  _takeClue(clueId, prop) {
    const r = gameState.act('collect_clue', { clueId });
    if (!r?.ok) return;
    audioAnchors.playClueChime();
    this.stage.spawnFloatingText(prop.x, prop.y - 42, `Улика ${r.count} из ${r.total}: ${STORY.clues[clueId].label}`, '#9b6bff');
    this.stage.removeProp(prop);
    this._storyRing();
  }

  /** Ритуал пробуждения у Сердца поляны: зоны просыпаются, кот говорит про глубину сна (18.1). */
  _ritual(z) {
    const r = gameState.act('awaken_glade', { gladeId: z.glade });
    if (!r?.ok) return;
    audioAnchors.playVictoryCoins?.();
    const h = this.storyProps.heart;
    this.stage.spawnBurst(h.x, h.y - 120, 0xffcf5a, 36);
    this.cameras.main.flash(500, 255, 230, 160);
    this.time.delayedCall(900, () => {
      const GL = STORY.gladeLines?.[z.glade];
      if (GL?.ritual) this.ui?.showDialogue(gameState.storyLine(GL.ritual));
      else this.ui?.showDialogue({ speaker: 'Кот-хранитель', portrait: 'portrait_cat_keeper', text: STORY.glade1Lines.ritual });
      this.scene.restart({ zoneId: this.zoneId, entry: 'stay' });
    });
  }

  /** Кольцо обучения на цели сюжета в этой зоне (одно действие за раз). */
  _storyRing() {
    for (const r of this.ringObjs || []) { this.tweens.killTweensOf(r); r.destroy(); }
    this.ringObjs = [];
    const step = gameState.storyStep;
    if (!step || step.scene !== this.zoneId) return;
    const key = step.focus === 'clue' && step.done?.clue ? `clue:${step.done.clue}` : step.focus;
    const p = this.storyProps?.[key];
    if (!p || p.removed) return;
    for (let i = 0; i < 2; i++) {
      const ring = this.add.circle(p.x, p.y - Math.min(80, p.dh * 0.5), 26).setStrokeStyle(4, 0xffbe55, 1).setFillStyle(0xffbe55, 0.1).setDepth(LAYER.FX + 2);
      this.tweens.add({ targets: ring, scale: { from: 0.6, to: 2.1 }, alpha: { from: 1, to: 0 }, duration: 1100, delay: i * 550, repeat: -1, ease: 'Cubic.easeOut' });
      this.ringObjs.push(ring);
    }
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
