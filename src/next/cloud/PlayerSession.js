// PlayerSession — игрок онлайн-игры: вход, гость, регистрация ника, загрузка и автосохранение на сервере.
// Без Phaser и DOM: сеть (SupabaseApi), хранилище токенов, часы и таймеры подставляются снаружи — так всё проверяется в тестах.
//
// Главное:
//  • Прогресс живёт на сервере по user_id. Браузер хранит токены входа и ID последнего отправленного боя до просмотра итога.
//  • Гость — настоящий пользователь сервера (анонимный вход Supabase) со своим user_id и персонажем.
//  • Регистрация гостя не создаёт нового персонажа: тому же user_id выдаются ник и пароль (Edge Function account).
//  • Сохранение автоматическое: после каждого state.save() клиент считает, что изменилось (playerModel.diffSnapshots),
//    и отправляет только это. Сервер сливает изменения и возвращает актуальное состояние; клиент берёт его за основу.
//  • У каждой отправки есть id: если ответ потерялся в сети, повтор того же id сервер не применит второй раз.
//  • Нет связи — игра блокируется окном «Нет соединения», изменения ждут в памяти, параллельного локального сейва нет.
import { CloudError, errorText, isNetworkError, isAuthError } from './api.js';
import { readPendingCombat, rememberPendingCombat, forgetPendingCombat } from './combatReceipt.js';
import { validateNickname, checkPasswordPair, normalizeNickname, loginEmail } from './nickname.js';
import { toSnapshot, fromSnapshot, diffSnapshots, applyPatch, fillDefaults, isMinorPatch, inHouse, maxVitals, STARTER_KIT } from './playerModel.js';

export const TOKENS_KEY = 'koldovstvo_next_auth_v1';
export const DEFAULT_HERO = 'witch';

const isEmpty = (p) => !p || Object.keys(p).length === 0;
const rejectedRefresh = (e) => e instanceof CloudError && [400, 401, 403].includes(e.status)
  && ['refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'invalid_grant'].includes(e.detail);
const randomId = () => {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => { const r = Math.random() * 16 | 0; return (ch === 'x' ? r : (r & 3 | 8)).toString(16); });
};

export class PlayerSession {
  /**
   * @param api        SupabaseApi
   * @param state      GameState (без хранилища: данные приходят с сервера)
   * @param storage    localStorage-подобное хранилище для входа и восстановления итога боя
   */
  constructor({ api, state, storage, now = () => Date.now(), setTimer = (f, ms) => setTimeout(f, ms), clearTimer = (t) => clearTimeout(t),
    saveDelayMs = 600, minorDelayMs = 15000, retryDelaysMs = [2000, 4000, 8000, 15000] }) {
    this.api = api; this.state = state; this.storage = storage; this.now = now;
    this.setTimer = setTimer; this.clearTimer = clearTimer;
    this.saveDelayMs = saveDelayMs; this.minorDelayMs = minorDelayMs; this.retryDelaysMs = retryDelaysMs;

    this.auth = null;          // { access_token, refresh_token, expires_at, user: { id } }
    this.status = 'signed_out'; // signed_out | loading | ready | offline
    this.saving = 'saved';     // saved | saving | offline
    this.meta = {};            // ник, герой, даты (из ответа сервера)
    this.base = null;          // последний снимок с сервера
    this.inflight = null;      // { id, patch, sent } — отправка, ответ на которую ещё не пришёл (или потерялся)
    this.timer = null; this.timerMinor = false;
    this.retryTimer = null; this.retryN = 0;
    this.restoreRetry = null;
    this.busy = null;          // текущий flush()
    this.listeners = new Set();
    this.lastError = null;
    this.lastFlushError = null; // { rpc, code, status } — сервер отверг последнее сохранение (не «нет связи»)
    state.onSave(() => this.onStateSaved());
  }

  // ---------------------------------------------------------------- состояние для интерфейса
  get enabled() { return this.api.enabled; }
  get signedIn() { return !!this.auth; }
  get ready() { return this.status === 'ready' || this.status === 'offline'; }
  get userId() { return this.auth?.user?.id || null; }
  get registered() { return !!this.meta.registered; }
  get nickname() { return this.meta.nickname || ''; }
  get hero() { return this.meta.hero || DEFAULT_HERO; }
  get level() { return this.state.data.heroLevel; }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(reason, data) { this.listeners.forEach(fn => { try { fn(reason, this, data); } catch (e) { console.error(e); } }); }
  _setStatus(s) { if (this.status !== s) { this.status = s; this.emit('status'); } }
  _setSaving(s) { if (this.saving !== s) { this.saving = s; this.emit('saving'); } }

  // ---------------------------------------------------------------- токены
  _loadTokens() { try { const raw = this.storage?.getItem(TOKENS_KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }
  _saveTokens() { try { if (this.auth) this.storage?.setItem(TOKENS_KEY, JSON.stringify(this.auth)); } catch (e) { /* ignore */ } }
  _dropTokens() { this.auth = null; try { this.storage?.removeItem(TOKENS_KEY); } catch (e) { /* ignore */ } }
  _setAuth(a) { this.auth = a; this._saveTokens(); }

  async _fresh(force = false) {
    if (!this.auth) throw new CloudError('unauthorized', errorText('unauthorized'), 401);
    if (!force && this.auth.expires_at - this.now() > 60000) return this.auth;
    const current = this.auth;
    if (this.refreshAuth?.auth === current) return this.refreshAuth.promise;
    const task = { auth: current };
    task.promise = (async () => {
      try {
        const updated = await this.api.refresh(current.refresh_token);
        if (this.auth !== current) throw new CloudError('session_changed', 'Аккаунт изменился. Повторите действие.');
        this._setAuth(updated);
        return updated;
      } catch (e) {
        if (rejectedRefresh(e) && this.auth === current) this._lostSession();
        throw e;
      } finally { if (this.refreshAuth === task) this.refreshAuth = null; }
    })();
    this.refreshAuth = task;
    return task.promise;
  }

  /** Вызов с токеном; при 401 — одно обновление токена и повтор. */
  async _authed(fn) {
    let a = await this._fresh();
    const run = async (auth) => {
      if (this.userId !== auth.user.id) throw new CloudError('session_changed', 'Аккаунт изменился. Повторите действие.');
      const result = await fn(auth.access_token);
      if (this.userId !== auth.user.id) throw new CloudError('session_changed', 'Аккаунт изменился. Повторите действие.');
      return result;
    };
    try { return await run(a); } catch (e) {
      if (!isAuthError(e)) throw e;
      if (this.auth?.user.id !== a.user.id) throw new CloudError('session_changed', 'Аккаунт изменился. Повторите действие.');
      a = await this._fresh(this.auth?.access_token === a.access_token);
      return run(a);
    }
  }

  /** Сервер больше не узнаёт этот вход (токен отозван): возвращаемся на стартовый экран. */
  _lostSession() {
    this._dropTokens();
    this._stopTimers();
    this.inflight = null; this.base = null; this.meta = {};
    this._setStatus('signed_out');
    this.emit('session-lost');
  }

  _stopTimers() {
    if (this.timer) { this.clearTimer(this.timer); this.timer = null; }
    if (this.retryTimer) { this.clearTimer(this.retryTimer); this.retryTimer = null; }
  }

  // ---------------------------------------------------------------- загрузка игрока
  _applyServer(raw) {
    const { snapshot, meta } = fillDefaults(raw);
    const staffUpdate = this.base && (this.meta.supportRevision || '0') !== (meta.supportRevision || '0');
    this.base = snapshot;
    this.meta = meta;
    this.state.setData(fromSnapshot(snapshot, this.state.data));
    this.state.data.vitalsClock = this.now();
    this.emit('profile');
    if (staffUpdate) this.emit('staff-update');
  }

  async _loadPlayer(hero) {
    const userId = this.userId;
    const requireSameUser = () => {
      if (this.userId !== userId) throw new CloudError('session_changed', 'Аккаунт изменился. Повторите действие.');
    };
    let raw;
    try { raw = await this._authed(t => this.api.getPlayer(t)); }
    catch (e) {
      if (e.code !== 'game_banned') throw e;
      requireSameUser();
      const ban = await this._authed(t => this.api.rpc('chat_request', { op: 'bootstrap' }, t));
      requireSameUser();
      this.setGameBan(ban);
      return;
    }
    requireSameUser();
    if (!raw) raw = await this._authed(t => this.api.createPlayer(t, hero || DEFAULT_HERO)); // вход есть, персонажа нет
    requireSameUser();
    const pendingId = readPendingCombat(this.storage, userId, this.now());
    let recovered = null;
    if (pendingId && this.api.combatResult) {
      try {
        const latest = await this._authed(t => this.api.combatResult(t, pendingId));
        if (latest?.action?.ok && latest.action.verdict) {
          raw = latest;
          recovered = latest.action;
        }
      } catch { /* A failed lookup should not block loading the character. */ }
      requireSameUser();
    }
    this._applyServer(raw);
    this.inflight = null;
    this.retryN = 0;
    this._setSaving('saved');
    this._setStatus('ready');
    if (recovered) this.emit('combat-recovered', { id: pendingId, userId, action: recovered });
  }

  setGameBan(data) {
    const first = this.status !== 'banned';
    this._stopTimers(); this.inflight = null;
    this.meta = { ...this.meta, nickname: data.me.nickname, registered: data.me.registered, hero: data.me.hero, playerId: data.me.playerId };
    this.banInfo = data.sanctions;
    this._setStatus('banned');
    if (first) this.emit('game-banned');
  }

  async reloadAfterBan() { await this._loadPlayer(); this.emit('ban-lifted'); }

  /**
   * Запуск игры: если на устройстве есть вход (гостя или игрока), продолжаем того же персонажа.
   * При временном сбое остаёмся в ожидании с сохранёнными токенами и повторяем загрузку.
   */
  restore() {
    if (!this.restoring) {
      this.restoring = this._restore().finally(() => { this.restoring = null; });
    }
    return this.restoring;
  }

  async _restore() {
    if (!this.enabled) return 'signed_out';
    const saved = this._loadTokens();
    if (!saved?.refresh_token) { this._setStatus('signed_out'); return 'signed_out'; }
    this.auth = saved;
    if (this.status !== 'offline') this._setStatus('loading');
    try {
      await this._loadPlayer();
      return this.status;
    } catch (e) {
      if (!this.auth || this.userId !== saved.user?.id || e.code === 'session_changed') return this.status;
      this.lastError = e;
      this._goOffline();
      return 'offline';
    }
  }

  // ---------------------------------------------------------------- гость
  /** «Играть как гость»: анонимный пользователь на сервере + персонаж с выбранным героем. */
  async playAsGuest(hero = DEFAULT_HERO) {
    this._setStatus('loading');
    try {
      if (!this.auth) this._setAuth(await this.api.signInAnonymously());
      await this._loadPlayer(hero);
      this.emit('signin');
    } catch (e) { this._afterFailedStart(); throw e; }
  }

  _afterFailedStart() { if (this.status === 'loading') this._setStatus(this.auth && this.base ? 'ready' : 'signed_out'); }

  // ---------------------------------------------------------------- регистрация
  _checkForm(nickname, password, password2) {
    const n = validateNickname(nickname);
    if (!n.ok) throw new CloudError('validation', n.error);
    const p = checkPasswordPair(password, password2);
    if (!p.ok) throw new CloudError('validation', p.error);
    return n;
  }

  /**
   * «Создать аккаунт» при начале игры: тот же путь, что у гостя (персонаж с героем), и сразу ник с паролем.
   * Если ник окажется занят, персонаж остаётся гостем этого устройства — форма просто попросит другой ник.
   */
  async registerNew({ hero = DEFAULT_HERO, nickname, password, password2 }) {
    const n = this._checkForm(nickname, password, password2);
    if (!this.auth) {
      // ник проверяем заранее, чтобы не заводить гостя впустую (окончательно решает база при регистрации)
      if (!(await this.api.nicknameAvailable(n.norm))) throw new CloudError('nickname_taken', errorText('nickname_taken'));
    }
    if (!this.auth || !this.base) await this.playAsGuest(hero);
    return this.registerGuest({ nickname, password, password2 });
  }

  /** Гость получает ник и пароль. user_id, персонаж и весь прогресс остаются прежними. */
  async registerGuest({ nickname, password, password2 }) {
    const n = this._checkForm(nickname, password, password2);
    if (!this.auth) throw new CloudError('unauthorized', errorText('unauthorized'));
    if (this.registered) throw new CloudError('already_registered', errorText('already_registered'));
    await this.flush(); // прогресс гостя — на сервер до регистрации
    await this._authed(t => this.api.claimNickname(t, n.value, password));
    // проверяем, что вход по нику и паролю работает, и берём токен уже постоянного аккаунта
    try {
      this._setAuth(await this.api.signInWithEmail(await loginEmail(n.norm, this.api.loginDomain), password));
    } catch (e) {
      // аккаунт создан и текущий токен действует; но если вход по нику не прошёл — почти наверняка домен служебных
      // адресов в игре (VITE_LOGIN_EMAIL_DOMAIN) не совпадает с LOGIN_EMAIL_DOMAIN в Edge Function account
      console.warn('[PlayerSession] вход по нику сразу после регистрации не прошёл:', e?.code, '— проверьте, что VITE_LOGIN_EMAIL_DOMAIN совпадает с LOGIN_EMAIL_DOMAIN функции account');
    }
    await this._loadPlayer();
    this.emit('registered');
    return this.nickname;
  }

  /** Есть ли что терять, если выйти из гостя (в форме «У меня уже есть аккаунт» на устройстве гостя). */
  get guestHasProgress() { return this.signedIn && !this.registered && (this.state.data.completedEvents.length > 0 || this.state.data.heroLevel > 1); }

  // ---------------------------------------------------------------- вход
  async login({ nickname, password }) {
    const norm = normalizeNickname(nickname);
    if (!norm || !password) throw new CloudError('validation', 'Введите никнейм и пароль.');
    // форма не подсказывает, что именно неверно: ник или пароль
    if (!validateNickname(nickname).ok) throw new CloudError('invalid_credentials', errorText('invalid_credentials'));
    this._setStatus(this.status === 'ready' ? 'ready' : 'loading');
    try {
      const loginNorm = this.api.nicknameLogin ? await this.api.nicknameLogin(norm) : norm;
      if (!loginNorm) throw new CloudError('invalid_credentials', errorText('invalid_credentials'));
      const auth = await this.api.signInWithEmail(await loginEmail(loginNorm, this.api.loginDomain), password);
      // вход в другой аккаунт с этого устройства: предыдущий вход закрываем
      if (this.auth && this.auth.user.id !== auth.user.id) { await this._signOutQuietly(); }
      this._stopTimers();
      this._setAuth(auth);
      await this._loadPlayer();
      this.emit('signin');
    } catch (e) { this._afterFailedStart(); throw e; }
  }

  async _signOutQuietly() {
    const t = this.auth?.access_token;
    this._dropTokens();
    if (t) { try { await this.api.signOut(t); } catch (e) { /* токен всё равно забыт */ } }
  }

  /** Выход: прогресс уже на сервере (отправляем остаток), вход на устройстве закрывается. Данные аккаунта не трогаем. */
  async logout() {
    if (this.status === 'ready') { try { await this.flush(); } catch (e) { /* не держим игрока */ } }
    this._stopTimers();
    await this._signOutQuietly();
    this.inflight = null; this.base = null; this.meta = {};
    this._setSaving('saved');
    this._setStatus('signed_out');
    this.emit('signout');
  }

  async changePassword({ password, password2 }) {
    const p = checkPasswordPair(password, password2);
    if (!p.ok) throw new CloudError('validation', p.error);
    await this._authed(t => this.api.updatePassword(t, p.value));
  }

  /** «Новая игра» / «Сбросить прогресс»: тот же аккаунт и ник, прогресс с нуля. */
  async resetProgress(hero = this.hero) {
    this._stopTimers();
    if (this.busy) { try { await this.busy; } catch (e) { /* ignore */ } }
    this.inflight = null;
    const raw = await this._authed(t => this.api.resetPlayer(t, hero));
    this._applyServer(raw);
    this._setSaving('saved');
  }

  // ---------------------------------------------------------------- v0.12.0: HP и мана на сервере
  /** Что отправить серверу: изменения снимка. HP и ману клиент не записывает (v0.13.0: ману тратит и сам сервер — операция world). */
  _patchFor(snap) { return diffSnapshots(this.base, snap); }

  /**
   * Принять ответ сервера. later — изменения игры за время запроса, кладутся поверх. HP и ману берём у сервера, но
   * идёт бой — его HP и ману ведёт боевая сцена, ответ сервера их не трогает.
   */
  _adopt(snapshot, later = null) {
    const before = this.state.data;
    const keep = before.combatSince != null && snapshot.combatSince != null ? { hp: before.hp, mana: before.mana } : null;
    this.state.setData(fromSnapshot(!isEmpty(later) ? applyPatch(snapshot, later) : snapshot, before));
    const d = this.state.data;
    d.vitalsClock = this.now();
    if (keep) { d.hp = keep.hp; d.mana = keep.mana; }
  }

  // ---------------------------------------------------------------- автосохранение
  onStateSaved() {
    if (this.status !== 'ready' || !this.base) return;
    const patch = this._patchFor(toSnapshot(this.state.data));
    if (isEmpty(patch)) return;
    // позиция решает, с какой скоростью сервер восстанавливает ману (дом Мирры): вход и выход из дома отправляем сразу
    const houseChanged = !!patch.pos && inHouse(patch.pos) !== inHouse(this.base.pos);
    const minor = isMinorPatch(patch) && !houseChanged;
    // важное (награда, предмет, событие) — почти сразу; позиция и время игры — пореже
    if (this.timer && (!this.timerMinor || minor)) return;
    if (this.timer) this.clearTimer(this.timer);
    this.timerMinor = minor;
    this.timer = this.setTimer(() => { this.timer = null; return this.flush().catch(() => {}); }, minor ? this.minorDelayMs : this.saveDelayMs);
  }

  /** Есть ли изменения, которых ещё нет на сервере. */
  get dirty() { return !!this.inflight || (!!this.base && !isEmpty(this._patchFor(toSnapshot(this.state.data)))); }

  /**
   * Отправляет изменения на сервер. true — на сервере всё, что было изменено ДО вызова flush().
   * Нет связи — false, статус offline, повтор по таймеру. Сервер отверг изменения — false (lastFlushError, статус ready).
   * keepalive — при закрытии вкладки (браузер дошлёт запрос сам).
   *
   * v0.9.1: flush — барьер, а не «догонялки». Игра меняет состояние каждый кадр (время игры, восстановление HP/маны),
   * поэтому «дождаться, пока изменений не останется совсем» нельзя: раньше это давало 5 sync_player подряд и false,
   * хотя сервер отвечал 200. Теперь изменения, сделанные во время запроса, кладутся поверх ответа сервера и уходят
   * обычным автосохранением (таймер), а flush сообщает только о том, что требовалось на момент вызова.
   */
  async flush({ keepalive = false, force = false } = {}) {
    if (!this.base || !this.auth) return false;
    if (this.busy) {
      // уже идёт отправка; её снимок мог быть сделан до последних изменений — тогда отправляем ещё раз
      const target = toSnapshot(this.state.data);
      const ok = await this.busy.catch(() => false);
      if (!ok) return false;
      if (!this.base || (!force && isEmpty(this._patchFor(target)))) return true;
    }
    if (this.timer) { this.clearTimer(this.timer); this.timer = null; }
    this.busy = this._flushLoop(keepalive, force);
    try { return await this.busy; } finally { this.busy = null; }
  }

  async _flushLoop(keepalive, force = false) {
    this.lastFlushError = null;
    // не больше двух запросов: (1) повтор отправки, ответ на которую потерялся (тот же id), (2) текущее состояние
    for (let pass = 0; pass < 2; pass++) {
      const resend = !!this.inflight;
      if (!resend) {
        const sent = toSnapshot(this.state.data);
        const patch = this._patchFor(sent);
        if (isEmpty(patch) && !force) { this._setSaving('saved'); return true; }
        this.inflight = { id: randomId(), patch, sent };
      }
      force = false;
      const { id, patch, sent } = this.inflight;
      this._setSaving('saving');
      let raw;
      try {
        raw = await this._authed(t => this.api.syncPlayer(t, { ...patch, id, supportRevision: this.meta.supportRevision || '0' }, { keepalive }));
      } catch (e) {
        this.lastError = e;
        if (isNetworkError(e)) { this._goOffline(); return false; }
        this.lastFlushError = { rpc: 'sync_player', code: e?.code || 'unknown', status: e?.status || 0, detail: e?.detail || '' };
        if (this.status === 'signed_out') return false; // вход потерян (_lostSession уже сработал)
        // сервер отверг изменения: не повторяем их бесконечно, берём его состояние
        this.inflight = null;
        try { await this._loadPlayer(); } catch (e2) { if (isNetworkError(e2)) this._goOffline(); }
        return false;
      }
      // пока ждали ответа, игра могла ещё что-то изменить — кладём это поверх ответа сервера
      let later = diffSnapshots(sent, toSnapshot(this.state.data));
      const { snapshot, meta } = fillDefaults(raw);
      const staffUpdate = (this.meta.supportRevision || '0') !== (meta.supportRevision || '0');
      if (staffUpdate) later = null;
      this.base = snapshot;
      this.meta = { ...this.meta, ...meta };
      this.inflight = null;
      this._adopt(snapshot, later);
      this._backOnline();
      if (staffUpdate) this.emit('staff-update');
      // отправленный снимок сделан уже внутри этого вызова — всё, что было до flush(), на сервере
      if (!resend || isEmpty(later)) {
        this._setSaving('saved');
        if (!isEmpty(later)) this.onStateSaved();   // свежие изменения — обычным автосохранением
        return true;
      }
    }
    return true;
  }

  // ---------------------------------------------------------------- v0.9: атомарные действия сервера
  /**
   * Лечение за монеты / стартовый набор: проверка и списание — на сервере (player_action), не дельтами patch.
   * Сначала отправляются накопленные изменения, затем действие с id (повтор того же id сервер не применит дважды).
   * Возвращает { ok, reason?, price?, error? }. reason:
   *   'network' — только настоящая потеря связи (ошибка fetch, таймаут, статус offline); ничего не меняется;
   *   'server'  — сервер ответил ошибкой (4xx/5xx) или отверг сохранение; error = { rpc, code, status };
   *   'session' — нет входа (сессия завершилась); иначе — ответ сервера (coins, full, already, …).
   */
  async runAction(action) {
    const act = { ...action, id: action.id || randomId() };
    return this._act('player_action', act, (t) => this.api.playerAction(t, act));
  }

  /**
   * v0.14.0: отправить серверу запись боя (Edge Function combat). Сервер проигрывает её, решает исход и записывает итог;
   * ответ — снимок игрока и action = { ok, outcome, verdict } либо { ok: false, reason } (bad_log, too_fast, no_combat, …).
   * Причины отказа транспорта те же, что у runAction; 'server' с error.status 404 — функция ещё не развёрнута.
   */
  async submitCombat(log, combatId, userId = this.userId) {
    return this._act('combat', null, (token) => {
      if (this.userId !== userId) throw new CloudError('session_changed', 'Аккаунт изменился.');
      rememberPendingCombat(this.storage, userId, combatId, this.now());
      return this.api.combat(token, log, combatId);
    });
  }

  acknowledgeCombat(combatId, userId = this.userId) {
    forgetPendingCombat(this.storage, userId, combatId);
  }

  /** Общий путь действий с ответом-снимком: сначала отправляем накопленные изменения, потом действие, потом принимаем ответ сервера. */
  async _act(rpc, act, call) {
    if (this.status === 'offline') return { ok: false, reason: 'network' };
    if (!this.base || !this.auth || this.status !== 'ready') return { ok: false, reason: 'session' };
    if (!(await this.flush())) {
      if (this.status === 'offline') return { ok: false, reason: 'network' };
      if (this.status === 'signed_out') return { ok: false, reason: 'session' };
      return { ok: false, reason: 'server', error: this.lastFlushError || { rpc: 'sync_player', code: this.lastError?.code || 'unknown', status: this.lastError?.status || 0 } };
    }
    const sent = toSnapshot(this.state.data);
    let raw = null;
    for (let attempt = 0; attempt < 2 && !raw; attempt++) {
      try { raw = await this._authed(call); } catch (e) {
        this.lastError = e;
        if (!isNetworkError(e)) {
          if (this.status === 'signed_out') return { ok: false, reason: 'session' };
          return { ok: false, reason: 'server', error: { rpc, code: e?.code || 'unknown', status: e?.status || 0, detail: e?.detail || '' } };
        }
        if (attempt === 1) { this._goOffline(); return { ok: false, reason: 'network' }; }
      }
    }
    if (!raw) return { ok: false, reason: 'server', error: { rpc, code: 'empty_response', status: 200 } };
    // пока ждали, игра могла что-то изменить (HP и ману задаёт сервер)
    let later = diffSnapshots(sent, toSnapshot(this.state.data));
    const { snapshot, meta, action: res } = fillDefaults(raw);
    const staffUpdate = (this.meta.supportRevision || '0') !== (meta.supportRevision || '0');
    if (staffUpdate) later = null;
    this.base = snapshot;
    this.meta = { ...this.meta, ...meta };
    this._adopt(snapshot, later);
    if (staffUpdate) this.emit('staff-update');
    if (!isEmpty(later)) this.onStateSaved();
    if (res?.duplicate) return res;      // v0.10: сервер вернул сохранённый результат первой попытки
    if (res?.reason === 'duplicate') {   // ответ на первую попытку потерялся (действие до v0.10): итог видно по состоянию
      const ok = act?.op === 'heal' ? snapshot.hp === maxVitals(snapshot.level).hp : snapshot.quests.includes(STARTER_KIT.event);
      return ok ? { ok } : { ok, reason: 'server', error: { rpc, code: 'duplicate_unconfirmed', status: 200 } };
    }
    return res || { ok: false, reason: 'server', error: { rpc, code: 'no_result', status: 200 } };
  }

  /** Телеметрия живого теста: пачка событий. Ошибки наружу не влияют на игру (статус связи не меняется). */
  sendTelemetry(sessionId, events, { keepalive = false } = {}) {
    if (!this.auth || this.status === 'signed_out') return Promise.reject(new Error('no_session'));
    return this._authed(t => this.api.telemetryLog(t, sessionId, events, { keepalive }));
  }

  _goOffline() {
    this._setSaving('offline');
    this._setStatus('offline');
    if (this.retryTimer) return;
    const delay = this.retryDelaysMs[Math.min(this.retryN, this.retryDelaysMs.length - 1)];
    this.retryN++;
    this.retryTimer = this.setTimer(() => { this.retryTimer = null; return this.retryNow(); }, delay);
  }

  _backOnline() {
    this.retryN = 0;
    if (this.retryTimer) { this.clearTimer(this.retryTimer); this.retryTimer = null; }
    if (this.status === 'offline') this._setStatus('ready');
  }

  /** Кнопка «Повторить» в окне «Нет соединения» (и автоповтор). */
  async retryNow() {
    if (this.retryTimer) { this.clearTimer(this.retryTimer); this.retryTimer = null; }
    if (this.status !== 'offline') return this.status === 'ready';
    if (!this.base) {
      if (this.restoreRetry) return this.restoreRetry;
      this.restoreRetry = this.restore().then(status => status === 'ready');
      try { return await this.restoreRetry; } finally { this.restoreRetry = null; }
    }
    const ok = await this.flush();
    if (ok && this.status === 'offline') this._backOnline();
    return this.status === 'ready';
  }
}
