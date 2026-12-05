/**
 * src/v2/scenes/regions/zoneRegion.js — участок поляны на карте главы 1 (дизайн v3.4, 9.0; содержимое — v3.3, 9.1–9.2, 13.3).
 *
 * Участок — бывшая зона 1536×2304 (glade_1_a …), теперь кусок одной карты: места сбора с живыми травами,
 * скрытые места во Взгляде, кошмары и матёрый, сундуки, загадки стихий, находки, сюжетный объект, Сердце.
 * Постоянные ID зон, узлов, стражей, улик и сундуков не меняются. Участок строится, когда герой подходит
 * ближе чем на экран, и убирается далеко позади (не больше трёх участков сразу). Координаты в zones.json —
 * внутри участка; на карте к ним прибавляется угол участка.
 */

import manifest from '../../../../config/assets.manifest.json';
import { gameState } from '../../state/GameState.js';
import { audioAnchors } from '../../audio/AudioAnchors.js';
import { LAYER } from '../../world/WorldRenderer.js';
import { VETERAN_MUL as VETERAN, worldSize } from '../../world/scale.js';
import { STORY } from '../../state/systems/story.js';
import chapter1 from '../../../../config/chapter1/chapter.json';
import { ZONES } from '../../state/systems/zones.js';
import { herbUses } from '../../ui/book/bookOfYasna.js';
import { ITEM_NAMES } from '../../ui/uiKit.js';

const PUZZLE_TEX = {
  burn_bramble: 'prop_bramble_cursed', freeze_stream: 'prop_hot_spring', push_stone: 'prop_boulder_moss', reveal_sign: 'prop_alien_seal',
  // v3.4, 9.6: замки умений фамильяров
  root_passage: 'world_roots', poison_puddle: 'world_poison_puddle', dark_lantern: 'world_lantern_dark',
  high_ledge: 'world_nest_ledge', fetch_key: 'world_key_tree',
};
const FLAT_LOCKS = new Set(['reveal_sign', 'poison_puddle']);
const LIVE_HINT = { frost: 'Во сне покрыта инеем — коснись, чтобы оттаяла', ice: 'Вмёрз в лёд — разбить Огнём', ripen: 'Капля растёт, пока зреет', dew: 'Утром росы вдвое больше' };

function rewardText(r) {
  return Object.entries(r || {}).map(([k, v]) => `+${v} ${(ITEM_NAMES[k] || k).split(' ')[0].toLowerCase()}`).join(' ');
}

export class ZoneRegion {
  constructor(host, region) {
    this.host = host;
    this.stage = host.stage;
    this.ui = host.ui;
    this.region = region;
    this.zoneId = region.id;
    this.zone = ZONES.zones[region.id];
    this.ox = region.x;
    this.oy = region.y;
    this.props = [];
    this.ringObjs = [];
    this.storyProps = {};
    this.built = false;
  }

  /** Предмет участка: координаты из zones.json + угол участка на карте. */
  _prop(spec) {
    const p = this.stage.addProp({ ...spec, x: spec.x + this.ox, y: spec.y + this.oy });
    this.props.push(p);
    return p;
  }

  get awake() {
    return gameState.zoneAwake(this.zoneId);
  }

  get title() {
    const gladeTitle = gameState.cfg.worldAndEnergy.glades.find((g) => g.id === this.zone.glade)?.name || 'Светлячковая опушка';
    return `${gladeTitle}: ${this.zone.title}${this.awake ? '' : ' (спит)'}`;
  }

  build() {
    if (this.built) return;
    this.built = true;
    const z = this.zone;
    this._addNodes(z, this.awake);
    this._addGroups(z);
    this._addChestsPuzzlesFinds(z);
    this._addStory(z, this.ui);
    this._storyRing();
  }

  destroy() {
    if (!this.built) return;
    this.built = false;
    for (const p of this.props) this.stage.removeProp(p);
    this.props = [];
    for (const r of this.ringObjs) { this.host.tweens.killTweensOf(r); r.destroy(); }
    this.ringObjs = [];
    this.storyProps = {};
    this.mandrake = null;
  }

  /** Герой вошёл на участок: визит, события, первые строки поляны и выбор Мельника. */
  enter() {
    const z = this.zone;
    const ui = this.ui;
    const res = gameState.act('enter_zone', { zoneId: this.zoneId });
    if (this.built) this.addEvents(res?.events || []);
    if (z.glade === 'glade_1' && gameState.prologueDone && !gameState.storyFlag('glade_entered')) {
      gameState.act('story_flag', { flag: 'glade_entered' });
      ui?.showDialogue({ ...gameState.storyLine(STORY.steps.find((st) => st.id === 'g1_cocoon').lines[0]) });
    }
    const GL = STORY.gladeLines?.[z.glade];
    const guardDown = gameState.data.worldState.masteredGlades.includes(z.glade);
    if (GL?.enter && gameState.takeStoryLine(`enter_${z.glade}`)) ui?.showDialogue(gameState.storyLine(GL.enter));
    else if (GL?.guardDown && guardDown && z.story.kind === 'guard' && gameState.takeStoryLine(`guard_down_${z.glade}`)) ui?.showDialogue(gameState.storyLine(GL.guardDown));
    if (z.glade === 'glade_4' && gameState.data.worldState.defeatedGuards.glade_4?.guard_4 && !gameState.data.worldState.chapterChoice) {
      this.host.time.delayedCall(300, () => ui?.openModal('mill_choice'));
    }
  }

  /** Взгляд сквозь морок на участке: проявляет скрытое и останавливает мандрагору. */
  onSight() {
    audioAnchors.playSpellCast('spell_astral');
    if (this.mandrake) this.mandrake.stopped = true;
    this.stage.triggerSightWave((revealed) => {
      const near = revealed.filter((p) => Math.hypot(p.x - this.stage.hero.x, p.y - this.stage.hero.y) < 900);
      this.stage.spawnFloatingText(this.stage.hero.x, this.stage.hero.y - 125, near.length ? 'Скрытое проявлено!' : 'Вокруг чисто', near.length ? '#9b6bff' : '#4fc3f7');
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
      const prop = this._prop({
        id: n.id,
        texture: this.host.textures.exists(texKey) ? texKey : 'node_lunar_herb',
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
      this._prop({
        id: g.id,
        texture: `${g.enemies[0]}_idle`,
        x: g.x,
        y: g.y,
        bob: true,
        scale: vet ? VETERAN : 1,
        tint: vet ? 0xffe6c0 : undefined,
        glowColor: vet ? 0xff9a3c : 0xff3b4e,
        badgeText: `${vet ? '◆ Матёрый' : g.enemies.length > 1 ? `Кошмары ×${g.enemies.length}` : 'Кошмар'} · ур. ${g.level}`,
        badgeColor: vet ? 0xff9a3c : 0xff3b4e,
        onInteract: () => {
          const meta = gameState.zoneGroupMeta(this.zoneId, g.id);
          if (meta) this.host.scene.start('CombatScene', meta);
        },
      });
    }
  }

  _addChestsPuzzlesFinds(z) {
    const ui = this.ui;
    const st = gameState.zoneState(this.zoneId);
    // Этап 9: сонный тайник дня — стоит до полуночи МСК в зоне, которую показал сон
    const dc = gameState.dreamCache;
    if (dc && dc.zoneId === this.zoneId) {
      this._prop({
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
      if (st.puzzles[p.id]) {
        // Зажжённый фонарь остаётся гореть на тропе
        if (p.kind === 'dark_lantern') this._prop({ id: p.id, texture: 'world_lantern_lit', x: p.x, y: p.y, glowColor: 0xffbe55 });
        continue;
      }
      const lock = gameState.lockInfo(p);
      const can = lock.open;
      const tex = PUZZLE_TEX[p.kind];
      const lockProp = this._prop({
        id: p.id,
        texture: tex && manifest.assets[tex] ? tex : 'decor_rock_medium',
        x: p.x,
        y: p.y,
        flatGround: FLAT_LOCKS.has(p.kind),
        glowColor: can ? 0xffbe55 : 0x8888aa,
        badgeText: `${p.label}: ${p.hint}`,
        badgeColor: can ? 0xffbe55 : 0x8888aa,
        onInteract: (prop) => {
          if (!lock.open) {
            // Подсказка у закрытого замка: значок силы и строка кота, без чисел уровня
            ui?.showDialogue({ speaker: 'Кот-хранитель', portrait: 'portrait_cat_keeper', text: lock.line });
            return;
          }
          this._solveLock(p, prop, lock);
        },
      });
      // Значок силы над замком, который пока нечем открыть
      if (!can && lock.powers[0] && this.host.textures.exists(lock.powers[0].icon)) {
        this._prop({ id: `${p.id}_icon`, texture: lock.powers[0].icon, icon: 40, x: p.x - (lockProp.dw || 80) / 2 - 26, y: p.y - 6, collides: false, bob: true, shadow: false });
      }
    }
    for (const c of z.chests) {
      const opened = !!st.chests[c.id];
      const locked = c.lockedBy && !st.puzzles[c.lockedBy];
      const stash = c.kind === 'stash';
      this._prop({
        id: c.id,
        texture: stash ? (opened ? 'world_stash_empty' : 'world_stash') : opened ? 'prop_chest_open' : 'prop_chest_closed',
        x: c.x,
        y: c.y,
        glowColor: opened ? null : locked ? 0x8888aa : 0xffbe55,
        badgeText: opened ? null : stash ? (locked ? 'Тайник за замком' : 'Тайник') : locked ? 'Сундук за загадкой' : 'Сундук',
        badgeColor: 0xffbe55,
        onInteract: opened ? null : (prop) => {
          const r = gameState.act('open_zone_chest', { zoneId: this.zoneId, chestId: c.id });
          if (!r.ok) { this._toast(r.reason === 'locked' ? (stash ? 'Тайник за замком рядом' : 'Заперт: сначала загадка рядом') : 'Пусто'); return; }
          audioAnchors.playVictoryCoins?.();
          this.stage.spawnFloatingText(prop.x, prop.y - 46, rewardText(r.reward), '#ffbe55');
          prop.sprite?.setTexture?.(stash ? 'world_stash_empty' : 'prop_chest_open');
          prop.onInteract = null;
        },
      });
    }
    for (const f of z.finds) {
      if (st.finds[f.id]) continue;
      const locked = f.lockedBy && !st.puzzles[f.lockedBy];
      this._prop({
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

  /**
   * Открыть замок: нужный фамильяр «прибегает» к замку на 2–3 секунды (любой открытый, даже не из отряда),
   * делает своё дело и убегает. Силы героя (Огонь, Лёд) — вспышка заклинания.
   */
  _solveLock(p, prop, lock) {
    const r = gameState.act('solve_zone_puzzle', { zoneId: this.zoneId, puzzleId: p.id });
    if (!r.ok) return;
    const h = this.host;
    const done = () => {
      audioAnchors.playSpellCast(p.requires?.spell || 'spell_astral');
      this.stage.spawnBurst(prop.x, prop.y - 20, 0xffbe55, 18);
      if (p.kind === 'dark_lantern') prop.sprite?.setTexture?.('world_lantern_lit');
      else this.stage.removeProp(prop);
      h.time.delayedCall(400, () => h.restartStay());
    };
    const key = lock.helper ? `${lock.helper}_idle` : null;
    if (!key || !h.textures.exists(key)) return done();
    const hero = this.stage.hero;
    const size = worldSize(key);
    const fam = h.add.image(hero.x - 70, hero.y, key).setOrigin(0.5, 1).setDisplaySize(size.w, size.h).setDepth(LAYER.ENTITY_BASE + hero.y + 1).setAlpha(0);
    fam.setFlipX(prop.x < hero.x);
    this.stage.spawnFloatingText(hero.x, hero.y - 150, gameState.cfg.units[lock.helper]?.name?.split(' ')[0] || 'Помощник', '#ffe3a8');
    h.tweens.add({ targets: fam, alpha: 1, duration: 200 });
    h.tweens.add({
      targets: fam, x: prop.x + (prop.x < hero.x ? 50 : -50), y: prop.y + 10, duration: 900, ease: 'Sine.easeInOut',
      onUpdate: () => fam.setDepth(LAYER.ENTITY_BASE + fam.y + 1),
      onComplete: () => {
        done();
        h.tweens.add({ targets: fam, alpha: 0, y: fam.y + 30, duration: 900, delay: 500, onComplete: () => fam.destroy() });
      },
    });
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
        this.storyProps.guard = this._prop({
          id: s.id, texture: guardTex, x: s.x, y: s.y, bob: true,
          glowColor: 0xff3b4e, badgeText: `♛ ${s.label}`, badgeColor: 0xff3b4e,
          onInteract: () => this.host.scene.start('CombatScene', {
            mode: 'glade', gladeId: z.glade, guardId: s.id, title: s.label, returnScene: 'MapScene', returnData: { zoneId: this.zoneId },
          }),
        });
      }
      // Улика 3: шипы и сажа у логова — видны только Взглядом
      if (z.glade === 'glade_1' && !story.clues.includes('clue_thorns_soot')) {
        this.storyProps.tracks = this._prop({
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
      this.storyProps.cocoon = this._prop({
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
                  this.host.restartStay();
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
      this.storyProps[`clue:${c.id}`] = this._prop({
        id: c.id, texture: manifest.assets[c.tex] ? c.tex : 'prop_alien_seal', x: c.x, y: c.y, flatGround: true, hiddenUntilSight: true,
        glowColor: 0x9b6bff, badgeText: c.label, badgeColor: 0x9b6bff,
        onInteract: (prop) => this._takeClue(c.id, prop),
      });
    }
    if (z.seal && !story.clues.includes('clue_seal_stone')) {
      this.storyProps.seal = this._prop({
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
    this.storyProps.barrier = this._prop({
      id: b.id, texture: manifest.assets[tex] ? tex : 'prop_hot_spring', x: b.x, y: b.y, flatGround: opened, hiddenUntilSight: !!b.sight && !opened,
      glowColor: opened ? null : 0x4fc3f7, badgeText: opened ? null : can ? (legacy ? 'Заморозить Льдом!' : `${b.label}: ${spellName || 'открыть'}!`) : (legacy ? 'Нужен Лёд' : `${b.label}: ${b.hint}`), badgeColor: 0x4fc3f7,
      onInteract: opened ? null : () => {
        if (!can) {
          cat(legacy ? 'Горячий ключ. За ним что-то блестит. Вернёмся, когда будет Лёд.' : `${b.label}. ${b.hint}. Новые силы дают стражи сюжета.`);
          return;
        }
        if (gameState.openGladeSecret(z.glade).ok) {
          audioAnchors.playSpellCast(req.spell || 'spell_astral');
          this.host.restartStay();
        }
      },
    });
    this._prop({ id: 'secret_chest', texture: opened ? 'prop_chest_open' : 'prop_chest_closed', x: b.chest.x, y: b.chest.y, glowColor: opened ? null : 0xffbe55 });
  }

  /** Сердце поляны: спит, пока жив страж; потом — ритуал пробуждения. */
  _addHeart(z, h, ui) {
    const cat = (text) => ui?.showDialogue({ speaker: 'Кот-хранитель', portrait: 'portrait_cat_keeper', text });
    const awake = gameState.zoneAwake(this.zoneId);
    const guardDown = gameState.data.worldState.masteredGlades.includes(z.glade);
    const base = h.tex || 'prop_heart_oak';
    const tex = `${base}_${awake ? 'awake' : 'sleep'}`;
    this.storyProps.heart = this._prop({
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
    this.storyProps.free = this._prop({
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
                this.host.restartStay();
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
    this.host.cameras.main.flash(500, 255, 230, 160);
    this.host.time.delayedCall(900, () => {
      const GL = STORY.gladeLines?.[z.glade];
      if (GL?.ritual) this.ui?.showDialogue(gameState.storyLine(GL.ritual));
      else this.ui?.showDialogue({ speaker: 'Кот-хранитель', portrait: 'portrait_cat_keeper', text: STORY.glade1Lines.ritual });
      this.host.restartStay();
    });
  }

  /** Кольцо обучения на цели сюжета в этой зоне (одно действие за раз). */
  _storyRing() {
    for (const r of this.ringObjs || []) { this.host.tweens.killTweensOf(r); r.destroy(); }
    this.ringObjs = [];
    const step = gameState.storyStep;
    if (!step || step.scene !== this.zoneId) return;
    const key = step.focus === 'clue' && step.done?.clue ? `clue:${step.done.clue}` : step.focus;
    const p = this.storyProps?.[key];
    if (!p || p.removed) return;
    for (let i = 0; i < 2; i++) {
      const ring = this.host.add.circle(p.x, p.y - Math.min(80, p.dh * 0.5), 26).setStrokeStyle(4, 0xffbe55, 1).setFillStyle(0xffbe55, 0.1).setDepth(LAYER.FX + 2);
      this.host.tweens.add({ targets: ring, scale: { from: 0.6, to: 2.1 }, alpha: { from: 1, to: 0 }, duration: 1100, delay: i * 550, repeat: -1, ease: 'Cubic.easeOut' });
      this.ringObjs.push(ring);
    }
  }

  /** Случайные события визита — у тропы участка (мандрагора, золотая трава, заблудший фамильяр). */
  addEvents(events) {
    const pts = this.zone.path.points;
    for (const ev of events) {
      if (this.props.some((p) => p.id === ev.id && !p.removed)) continue;
      const [px, py] = pts[2 + (ev.seed % Math.max(1, pts.length - 4))];
      const x = Math.max(200, Math.min(1336, px + ((ev.seed % 2) ? 240 : -240)));
      const y = Math.max(400, Math.min(2000, py - (ev.seed % 120)));
      if (ev.kind === 'lost_familiar') {
        const fid = gameState.cfg.familiars.order.find((id) => gameState.data.units[id]?.unlocked) || 'fam_badger';
        this._prop({ id: ev.id, texture: `${fid}_idle`, x, y, bob: true, glowColor: 0x8ff0a4, badgeText: 'Заблудший фамильяр', badgeColor: 0x8ff0a4,
          onInteract: (p) => this._claimEvent(ev, p) });
      } else if (ev.kind === 'golden_herb') {
        this._prop({ id: ev.id, texture: 'node_lunar_herb', x, y, sway: true, glowColor: 0xffd700, badgeText: '★ Золотая трава', badgeColor: 0xffd700,
          onInteract: (p) => this._claimEvent(ev, p) });
      } else if (ev.kind === 'mandrake') {
        const p = this._prop({ id: ev.id, texture: manifest.assets.npc_mandrake ? 'npc_mandrake' : 'node_lunar_herb', x, y, bob: true, glowColor: 0xd7b48a, badgeText: 'Мандрагора-бегунья', badgeColor: 0xd7b48a,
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
    const nx = this.ox + Math.max(200, Math.min(1336, prop.x - this.ox + (Math.random() > 0.5 ? 220 : -220)));
    const ny = this.oy + Math.max(400, Math.min(2000, prop.y - this.oy - 160));
    for (const o of [prop.sprite, prop.badge, prop.glow, prop.shadow].filter(Boolean)) {
      this.host.tweens.add({ targets: o, x: o.x + (nx - prop.x), y: o.y + (ny - prop.y), duration: 500 });
    }
    prop.x = nx;
    prop.y = ny;
    if (prop.obstacle) { prop.obstacle.x += nx - prop.x; prop.obstacle.y += ny - prop.y; this.stage.navDirty = true; }
  }

  _claimEvent(ev, prop) {
    const r = gameState.act('claim_zone_event', { zoneId: this.zoneId, event: ev });
    if (!r.ok) return;
    audioAnchors.playClueChime();
    this.stage.spawnFloatingText(prop.x, prop.y - 46, rewardText(r.reward), '#ffd700');
    this.stage.removeProp(prop);
  }
}
