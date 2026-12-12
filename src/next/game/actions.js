/**
 * src/next/game/actions.js — слой действий игрока (схема прототипа v2; прототип удалён на этапе 11).
 *
 * Каждое действие, которое меняет прогресс, описано здесь под постоянным именем вместе с будущим RPC
 * сервера (`rpc` — функция в supabase/v2/schema.sql, `op` — её p_op). Пока сервер v2 не подключён,
 * действие выполняется локально методом хранилища. Когда подключим сервер, тот же список станет
 * таблицей вызовов RPC: экраны уже вызывают gameState.act(name, payload) и не узнают о переезде.
 *
 * `rpc: null` — действие ещё не имеет серверной пары (появится на этапе «Сервер»).
 */

export const ACTIONS = {
  // Профиль и пролог
  set_hero_gender: { rpc: 'init_profile', op: null, run: (s, p) => s.setHeroGender(p.gender) },
  set_nickname: { rpc: 'init_profile', op: null, run: (s, p) => s.setNickname(p.nickname) },
  choose_hero: { rpc: 'init_profile', op: null, run: (s, p) => s.chooseHero(p.gender) },
  rescue_badger: { rpc: null, op: null, run: (s) => s.completeRescueBadger() },
  inspect_seal: { rpc: null, op: null, run: (s) => s.completeInspectAlienSeal() },

  // Этап 5: сюжет пролога и Поляны 1 (движок сцен, story.js)
  story_pick_hero: { rpc: 'init_profile', op: null, run: (s, p) => s.pickHeroStory(p.gender) },
  // Новая версия, этап 8: герой выбран в меню — пролог в мире только начинается (шаги крыльца остаются)
  story_begin: { rpc: 'init_profile', op: null, run: (s, p) => s.beginStory(p.gender) },
  story_reveal_well: { rpc: 'claim_world_and_case', op: 'story_flag', run: (s) => s.revealWell() },
  story_well_choose: { rpc: 'altar_summon', op: 'well_prologue', run: (s, p) => s.chooseWellFamiliar(p.familiarId) },
  story_brew_step: { rpc: 'cauldron_craft_and_ascend', op: 'first_brew', run: (s, p) => s.brewStep(p.step) },
  thaw_yard_cache: { rpc: null, op: null, run: (s) => s.thawYardCache() },
  story_answer_gate: { rpc: 'claim_world_and_case', op: 'story_flag', run: (s) => s.answerGate() },
  // Свободно ставятся только отметки «был там / слышал строку»; шаги сюжета — своими действиями
  story_flag: { rpc: 'claim_world_and_case', op: 'story_flag', run: (s, p) => (['village_visited', 'glade_entered', 'session_end_line'].includes(p.flag) ? s.setStoryFlag(p.flag) : { ok: false, reason: 'unknown_flag' }) },
  collect_clue: { rpc: 'claim_world_and_case', op: 'collect_clue', run: (s, p) => s.collectClue(p.clueId) },
  // Этап 11: поляны 2–4 и финал главы 1 — житель открывает дело, Телекинез поднимает камень, письмо Ясны, свиток Мирры
  open_story_case: { rpc: 'claim_world_and_case', op: 'open_case', run: (s, p) => s.openStoryCase(p.caseId) },
  lift_story_slab: { rpc: 'claim_world_and_case', op: 'lift_slab', run: (s, p) => s.liftStorySlab(p.slabId) },
  read_yasna_letter: { rpc: 'claim_world_and_case', op: 'story_flag', run: (s) => s.readYasnaLetter() },
  read_mirra_scroll: { rpc: 'claim_world_and_case', op: 'chapter_done', run: (s) => s.readMirraScroll() },
  choose_suspect: { rpc: 'claim_world_and_case', op: 'choose_suspect', run: (s, p) => s.chooseSuspect(p.suspectId, p.caseId) },
  // Этап 8: дела 2–4 закрываются у жителя деревни; фамильяры полян 2–4 освобождаются в зоне
  close_story_case: { rpc: 'claim_world_and_case', op: 'complete_case', run: (s, p) => s.closeStoryCase(p.caseId) },
  free_zone_familiar: { rpc: 'claim_world_and_case', op: 'free_familiar', run: (s, p) => s.freeZoneFamiliar(p.zoneId, s.zoneDef(p.zoneId)?.story) },
  light_baker_oven: { rpc: 'claim_world_and_case', op: 'complete_case', run: (s) => s.lightBakerOven() },
  free_cocoon: { rpc: 'claim_world_and_case', op: 'free_cocoon', run: (s, p) => s.freeCocoon(p.zoneId, p.familiarId) },
  awaken_glade: { rpc: 'claim_world_and_case', op: 'awaken_glade', run: (s, p) => s.awakenGladeRitual(p.gladeId) },

  // Этап 6: каждый день — Лавка Фрола, Охота, задания дня, просьбы, огород, каравай (daily.js)
  frol_buy: { rpc: 'shop_purchase_and_claim', op: 'frol_buy', run: (s, p) => s.buyFrolOffer(p.offerId) },
  frol_refresh: { rpc: 'shop_purchase_and_claim', op: 'frol_refresh', run: (s) => s.refreshFrolShelf() },
  quick_hunt: { rpc: 'start_and_verify_combat', op: 'quick_hunt', run: (s, p) => s.quickHunt(p.gladeId, p.target) },
  claim_daily_task: { rpc: 'claim_world_and_case', op: 'daily_task', run: (s, p) => s.claimDailyTask(p.taskId) },
  claim_daily_chest: { rpc: 'claim_world_and_case', op: 'daily_chest', run: (s) => s.claimDailyChest() },
  fulfill_request: { rpc: 'claim_world_and_case', op: 'request', run: (s, p) => s.fulfillRequest(p.requestId) },
  garden_plant: { rpc: 'claim_world_and_case', op: 'garden_plant', run: (s, p) => s.plantSeed(p.bed, p.herb) },
  garden_harvest: { rpc: 'claim_world_and_case', op: 'garden_harvest', run: (s, p) => s.harvestBed(p.bed) },
  claim_karavai: { rpc: 'claim_world_and_case', op: 'karavai', run: (s) => s.claimKaravai() },
  // Новая версия, этап 9: лестница открытий — строка ступени сказана; прошедшим главу 1 в старом лесу открыто всё
  ladder_seen: { rpc: 'claim_world_and_case', op: 'ladder_seen', run: (s, p) => s.markLadderSeen(p.id) },
  ladder_legacy: { rpc: 'claim_world_and_case', op: 'ladder_legacy', run: (s) => s.openLadderLegacy() },
  // Новая версия, этап 10: Оранжерея Ясны
  greenhouse_plant: { rpc: 'claim_world_and_case', op: 'greenhouse_plant', run: (s, p) => s.plantGreenhouse(p.slot, p.plant) },
  greenhouse_upgrade: { rpc: 'shop_purchase_and_claim', op: 'greenhouse_upgrade', run: (s, p) => s.upgradeGreenhouse(p.slot) },
  greenhouse_speedup: { rpc: 'shop_purchase_and_claim', op: 'greenhouse_speedup', run: (s, p) => s.speedupGreenhouse(p.slot, { seed: !!p.seed }) },
  greenhouse_harvest: { rpc: 'claim_world_and_case', op: 'greenhouse_harvest', run: (s) => s.harvestGreenhouse() },

  // Этап 7: рост без сюжета (growth.js) — Башня, глубина сна, Разломы
  read_diary_page: { rpc: 'claim_world_and_case', op: 'diary_page', run: (s, p) => s.readDiaryPage(p.floor) },
  tower_shop_buy: { rpc: 'shop_purchase_and_claim', op: 'tower_shop', run: (s, p) => s.buyTowerShop(p.offerId) },
  set_depth: { rpc: 'claim_world_and_case', op: 'set_depth', run: (s, p) => s.setDepth(p.gladeId, p.depth) },

  // Котёл, ступени, звёзды, зелья
  brew_slot: { rpc: 'cauldron_craft_and_ascend', op: 'brew_slot', run: (s, p) => s.brewCauldronSlot(p.unitId, p.slotIdx) },
  ascend: { rpc: 'cauldron_craft_and_ascend', op: 'ascend', run: (s, p) => s.ascendUnit(p.unitId) },
  promote_star: { rpc: 'cauldron_craft_and_ascend', op: 'promote_star', run: (s, p) => s.promoteFamiliarStar(p.unitId) },
  queue_potion: { rpc: 'cauldron_craft_and_ascend', op: 'queue_potion', run: (s, p) => s.brewPotion(p.potionId, p) },
  claim_potion: { rpc: 'cauldron_craft_and_ascend', op: 'claim_potion', run: (s, p) => s.claimBrewJob(p.jobId) },
  craft_treat: { rpc: 'cauldron_craft_and_ascend', op: 'craft_treat', run: (s, p) => s.craftTreat(p.treatId) },
  feed_treat: { rpc: 'cauldron_craft_and_ascend', op: 'feed_treat', run: (s, p) => s.feedTreat(p.unitId, p.treatId) },
  upgrade_amulet: { rpc: 'cauldron_craft_and_ascend', op: 'upgrade_amulet', run: (s, p) => s.upgradeAmulet(p.amuletId) },

  // Новая версия, этап 3: силы героини поднимаются в Книге (ступени героя ушли)
  power_upgrade: { rpc: null, op: null, run: (s, p) => s.upgradePower(p.power) },
  // Новая версия, этап 5: сумка и сундук (bag.js)
  bag_expand: { rpc: null, op: null, run: (s) => s.expandBag() },
  bag_discard: { rpc: null, op: null, run: (s, p) => s.discardItem(p.itemId, p.qty) },
  chest_put: { rpc: null, op: null, run: (s, p) => s.chestPut(p.itemId, p.qty) },
  chest_take: { rpc: null, op: null, run: (s, p) => s.chestTake(p.itemId, p.qty) },
  chest_put_all: { rpc: null, op: null, run: (s) => s.chestPutAll() },
  // Новая версия, этап 6: Дом-хаб — иней растаял на глазах у игрока; кот сказал «дома что-то оттаяло»
  hub_reveal: { rpc: null, op: null, run: (s, p) => s.revealHub(p.id) },
  hub_told: { rpc: null, op: null, run: (s, p) => s.markHubTold(p.id) },

  // Призыв
  summon: { rpc: 'altar_summon', op: null, run: (s, p) => s.summonAltar(p.altar || 'lunar', p.count || 1) },
  star_dust_buy: { rpc: null, op: null, run: (s, p) => s.buyStarDustItem(p.key, p.mythicChoice) },

  // Отряд
  toggle_squad: { rpc: null, op: null, run: (s, p) => s.toggleSquadFamiliar(p.unitId) },
  toggle_spell: { rpc: null, op: null, run: (s, p) => s.toggleActiveSpell(p.spellId) },
  toggle_potion: { rpc: null, op: null, run: (s, p) => s.toggleCombatPotion(p.potionId) },

  // Мир и дела
  harvest_node: { rpc: 'claim_world_and_case', op: 'harvest_node', run: (s, p) => s.harvestWorldNode(p.gladeId, p.nodeId, p.reward) },
  harvest_glade: { rpc: 'claim_world_and_case', op: 'harvest_glade', run: (s, p) => s.collectGladeHarvest(p.gladeId) },
  open_secret: { rpc: 'claim_world_and_case', op: 'open_secret', run: (s, p) => s.openGladeSecret(p.gladeId) },
  mill_moral_choice: { rpc: 'claim_world_and_case', op: 'mill_moral_choice', run: (s, p) => s.chooseMillOutcome(p.choice) },
  complete_case: { rpc: 'claim_world_and_case', op: 'complete_case', run: (s, p) => s.completeCase(p.caseId) },
  enter_zone: { rpc: 'claim_world_and_case', op: 'enter_zone', run: (s, p) => s.enterZone(p.zoneId) },
  harvest_zone_node: { rpc: 'claim_world_and_case', op: 'harvest_zone_node', run: (s, p) => s.harvestZoneNode(p.zoneId, p.nodeId) },
  solve_zone_puzzle: { rpc: 'claim_world_and_case', op: 'solve_zone_puzzle', run: (s, p) => s.solveZonePuzzle(p.zoneId, p.puzzleId) },
  open_zone_chest: { rpc: 'claim_world_and_case', op: 'open_zone_chest', run: (s, p) => s.openZoneChest(p.zoneId, p.chestId) },
  collect_zone_find: { rpc: 'claim_world_and_case', op: 'collect_zone_find', run: (s, p) => s.collectZoneFind(p.zoneId, p.findId) },
  claim_zone_event: { rpc: 'claim_world_and_case', op: 'claim_zone_event', run: (s, p) => s.claimZoneEvent(p.zoneId, p.event) },
  record_seal: { rpc: 'claim_world_and_case', op: 'record_seal', run: (s, p) => s.recordAlienSeal(p.sealId) },

  // Бой
  set_travel_potion: { rpc: null, op: null, run: (s, p) => s.setTravelPotion(p.potionId) },
  quick_win: { rpc: 'start_and_verify_combat', op: 'quick_win', run: (s, p) => s.quickWin(p.meta) },
  combat_result: { rpc: 'start_and_verify_combat', op: 'verify', run: (s, p) => s.applyCombatOutcome(p.meta, p.result) },

  // Арена и покупки
  arena_buy_attempt: { rpc: 'arena_attack_and_resolve', op: 'buy_attempt', run: (s) => s.buyArenaAttempt() },
  arena_payout: { rpc: 'daily_payout_cron', op: null, run: (s) => s.claimDailyArenaPayout() },
  // Этап 9: Круг ведьм и утренние сны
  circle_shop_buy: { rpc: 'shop_purchase_and_claim', op: 'circle_shop', run: (s, p) => s.buyCircleShop(p.offerId) },
  read_circle_letter: { rpc: 'claim_world_and_case', op: 'circle_letter', run: (s, p) => s.readCircleLetter(p.letterId) },
  watch_dream: { rpc: 'claim_world_and_case', op: 'watch_dream', run: (s) => s.watchDream() },
  take_dream_cache: { rpc: 'claim_world_and_case', op: 'dream_cache', run: (s) => s.takeDreamCache() },
  purchase: { rpc: 'shop_purchase_and_claim', op: 'purchase', run: (s, p) => s.purchaseSku(p.sku, p) },
  claim_vip_weekly: { rpc: 'shop_purchase_and_claim', op: 'claim_vip_weekly', run: (s) => s.claimVipWeeklyMythicChest() },
};

/** Выполняет действие по имени. Неизвестное имя — ошибка с ответом { ok:false, reason:'unknown_action' }. */
export function runAction(store, name, payload = {}) {
  const def = ACTIONS[name];
  if (!def) return { ok: false, reason: 'unknown_action', action: name };
  return def.run(store, payload || {});
}

/** Регистрирует действия модуля (этапы v2 добавляют свои: сюжет, зоны, Лавка, Башня…). */
export function registerActions(defs) {
  for (const [name, def] of Object.entries(defs)) {
    if (ACTIONS[name]) throw new Error(`actions: действие ${name} уже есть`);
    ACTIONS[name] = def;
  }
}
