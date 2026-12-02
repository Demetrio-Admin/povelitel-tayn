-- =============================================================================
-- Колдовство v2.0 — Чистая схема Supabase PostgreSQL (11 таблиц, 4 представления, 7 RPC)
-- Изолирована в supabase/v2/schema.sql и не затрагивает старую схему v0.39.1.
-- Все изменения прогресса выполняются строго через SECURITY DEFINER RPC.
-- =============================================================================

create schema if not exists v2;

-- -----------------------------------------------------------------------------
-- 1. Таблицы (11 чистых таблиц с RLS)
-- -----------------------------------------------------------------------------

create table if not exists v2.profiles (
  id uuid primary key,
  nickname text not null default 'Ученик Хижины',
  hero_gender text not null default 'witch' check (hero_gender in ('witch', 'warlock')),
  coins integer not null default 0 check (coins >= 0),
  sapphires integer not null default 180 check (sapphires >= 0),
  star_dust integer not null default 0 check (star_dust >= 0),
  moon_energy integer not null default 120 check (moon_energy >= 0),
  energy_updated_at timestamptz not null default now(),
  hero_atk_stage integer not null default 1 check (hero_atk_stage between 1 and 120),
  active_spells jsonb not null default '["spell_fire"]'::jsonb,
  unlocked_spells jsonb not null default '["spell_fire"]'::jsonb,
  squad_slots jsonb not null default '[]'::jsonb,
  squad_familiar_cap integer not null default 1 check (squad_familiar_cap between 1 and 3),
  combat_potions jsonb not null default '["pot_smoke"]'::jsonb,
  archmage_xp integer not null default 0 check (archmage_xp >= 0),
  archmage_level integer not null default 0 check (archmage_level between 0 and 12),
  max_tower_floor integer not null default 0 check (max_tower_floor >= 0),
  squad_power integer not null default 100 check (squad_power >= 0),
  onboarding_step integer not null default 0 check (onboarding_step between 0 and 10),
  mythic_trial_done boolean not null default false,
  mythic_gift_claimed boolean not null default false,
  boss_raids_today integer not null default 0,
  boss_resets_today integer not null default 0,
  energy_refills_today integer not null default 0,
  daily_reset_date date not null default (now() at time zone 'Europe/Moscow')::date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists v2.squad_units (
  user_id uuid not null references v2.profiles(id) on delete cascade,
  unit_id text not null,
  unlocked boolean not null default false,
  rank text not null default 'white' check (rank in ('white', 'green', 'blue', 'purple', 'gold')),
  cauldron_slots jsonb not null default '[false,false,false,false,false,false]'::jsonb,
  stars integer check (stars is null or stars between 1 and 6),
  shards integer not null default 0 check (shards >= 0),
  primary key (user_id, unit_id)
);

create table if not exists v2.inventory (
  user_id uuid not null references v2.profiles(id) on delete cascade,
  item_id text not null,
  qty integer not null default 0 check (qty >= 0),
  level integer not null default 1 check (level between 1 and 20),
  rarity text not null default 'common' check (rarity in ('common', 'rare', 'epic', 'legendary')),
  equipped_slot integer check (equipped_slot is null or equipped_slot between 0 and 5),
  primary key (user_id, item_id)
);

-- Очередь варки зелий с таймерами (1–3 слота Котла по подписке и VIP 5)
create table if not exists v2.cauldron_queue (
  id bigserial primary key,
  user_id uuid not null references v2.profiles(id) on delete cascade,
  slot_index integer not null check (slot_index between 0 and 2),
  potion_id text not null,
  started_at timestamptz not null default now(),
  completes_at timestamptz not null,
  claimed boolean not null default false
);

create table if not exists v2.world_state (
  user_id uuid not null references v2.profiles(id) on delete cascade,
  glade_id text not null,
  mastered boolean not null default false,
  last_harvest_cycle text,
  opened_secrets jsonb not null default '{}'::jsonb,
  chapter_choice text check (chapter_choice is null or chapter_choice in ('exile', 'pact')),
  alien_seals_found jsonb not null default '[]'::jsonb,
  primary key (user_id, glade_id)
);

create table if not exists v2.cases_progress (
  user_id uuid not null references v2.profiles(id) on delete cascade,
  case_id text not null,
  status text not null default 'available' check (status in ('available', 'active', 'completed')),
  step integer not null default 0,
  clues_found integer not null default 0,
  expires_at timestamptz,
  primary key (user_id, case_id)
);

create table if not exists v2.combat_runs (
  id uuid primary key,
  user_id uuid not null references v2.profiles(id) on delete cascade,
  mode text not null check (mode in ('tutorial', 'glade', 'raid', 'boss_raid', 'tower', 'arena', 'mythic_trial')),
  target_ref text,
  seed bigint not null,
  actions_log jsonb,
  digest text,
  result jsonb,
  rewards jsonb,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days')
);

create table if not exists v2.summon_log (
  user_id uuid not null references v2.profiles(id) on delete cascade,
  altar_type text not null check (altar_type in ('lunar', 'star')),
  pity_counter integer not null default 0 check (pity_counter >= 0),
  last_free_at timestamptz,
  total_week_summons integer not null default 0 check (total_week_summons >= 0),
  total_all_summons integer not null default 0 check (total_all_summons >= 0),
  primary key (user_id, altar_type)
);

create table if not exists v2.arena_roster (
  user_id uuid primary key references v2.profiles(id) on delete cascade,
  rank_pos integer not null,
  rating_points integer not null default 1000,
  defense_snapshot jsonb not null default '{}'::jsonb,
  attacks_used_today integer not null default 0,
  extra_buys_today integer not null default 0,
  last_payout_at timestamptz,
  pending_notice jsonb,
  reset_date date not null default (now() at time zone 'Europe/Moscow')::date
);

create table if not exists v2.arena_battles (
  id bigserial primary key,
  attacker_id uuid not null references v2.profiles(id) on delete cascade,
  defender_id uuid not null references v2.profiles(id) on delete cascade,
  winner_id uuid not null,
  potions_used jsonb not null default '[]'::jsonb,
  old_rank integer not null,
  new_rank integer not null,
  created_at timestamptz not null default now()
);

create table if not exists v2.shop_orders_and_offers (
  user_id uuid primary key references v2.profiles(id) on delete cascade,
  orders jsonb not null default '{}'::jsonb,           -- { order_id: { sku, price_rub, processed_at } } идемпотентность
  weekly_caps jsonb not null default '{}'::jsonb,      -- { "2026-W49:sku_race_s": 2 } <= 3
  first_gem_bought jsonb not null default '{}'::jsonb, -- { sku_gems_1: true } бонус x2
  active_offers jsonb not null default '{}'::jsonb,    -- { revenge|boost|pity: { expires_at, cooldown_until } }
  sub_expires_at timestamptz,
  sub_last_claim_date date,
  moon_pass_active boolean not null default false,
  moon_pass_level integer not null default 0,
  vip_daily_claimed_date date,
  vip_weekly_mythic_week text
);

-- -----------------------------------------------------------------------------
-- 2. Публичные представления для 4 рейтингов «Гонки первой недели»
-- -----------------------------------------------------------------------------

create or replace view v2.lb_arena as
select
  ar.rank_pos,
  p.id as user_id,
  p.nickname,
  p.archmage_level,
  p.squad_power,
  ar.rating_points
from v2.arena_roster ar
join v2.profiles p on p.id = ar.user_id
order by ar.rank_pos asc
limit 100;

create or replace view v2.lb_tower as
select
  row_number() over (order by p.max_tower_floor desc, p.squad_power desc, p.updated_at asc) as rank_pos,
  p.id as user_id,
  p.nickname,
  p.archmage_level,
  p.max_tower_floor,
  p.squad_power
from v2.profiles p
order by p.max_tower_floor desc, p.squad_power desc, p.updated_at asc
limit 100;

create or replace view v2.lb_power as
select
  row_number() over (order by p.squad_power desc, p.max_tower_floor desc) as rank_pos,
  p.id as user_id,
  p.nickname,
  p.archmage_level,
  p.squad_power
from v2.profiles p
order by p.squad_power desc, p.max_tower_floor desc
limit 100;

create or replace view v2.lb_altar as
select
  row_number() over (order by coalesce(sum(sl.total_week_summons), 0) desc, p.squad_power desc) as rank_pos,
  p.id as user_id,
  p.nickname,
  p.archmage_level,
  coalesce(sum(sl.total_week_summons), 0)::integer as week_summons
from v2.profiles p
left join v2.summon_log sl on sl.user_id = p.id
group by p.id, p.nickname, p.archmage_level, p.squad_power
order by week_summons desc, p.squad_power desc
limit 100;

-- -----------------------------------------------------------------------------
-- 3. RLS политики (клиент читает только своё и публичные рейтинги)
-- -----------------------------------------------------------------------------

alter table v2.profiles enable row level security;
alter table v2.squad_units enable row level security;
alter table v2.inventory enable row level security;
alter table v2.cauldron_queue enable row level security;
alter table v2.world_state enable row level security;
alter table v2.cases_progress enable row level security;
alter table v2.combat_runs enable row level security;
alter table v2.summon_log enable row level security;
alter table v2.arena_roster enable row level security;
alter table v2.arena_battles enable row level security;
alter table v2.shop_orders_and_offers enable row level security;

drop policy if exists p_self on v2.profiles;
create policy p_self on v2.profiles for select using (auth.uid() = id);
drop policy if exists su_self on v2.squad_units;
create policy su_self on v2.squad_units for select using (auth.uid() = user_id);
drop policy if exists inv_self on v2.inventory;
create policy inv_self on v2.inventory for select using (auth.uid() = user_id);
drop policy if exists cq_self on v2.cauldron_queue;
create policy cq_self on v2.cauldron_queue for select using (auth.uid() = user_id);
drop policy if exists ws_self on v2.world_state;
create policy ws_self on v2.world_state for select using (auth.uid() = user_id);
drop policy if exists cp_self on v2.cases_progress;
create policy cp_self on v2.cases_progress for select using (auth.uid() = user_id);
drop policy if exists cr_self on v2.combat_runs;
create policy cr_self on v2.combat_runs for select using (auth.uid() = user_id);
drop policy if exists sl_self on v2.summon_log;
create policy sl_self on v2.summon_log for select using (auth.uid() = user_id);
drop policy if exists ar_public on v2.arena_roster;
create policy ar_public on v2.arena_roster for select using (true);
drop policy if exists ab_self on v2.arena_battles;
create policy ab_self on v2.arena_battles for select using (auth.uid() = attacker_id or auth.uid() = defender_id);
drop policy if exists sh_self on v2.shop_orders_and_offers;
create policy sh_self on v2.shop_orders_and_offers for select using (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 4. Вспомогательные функции (текущий цикл МСК 08:00/20:00, VIP-уровень, инвентарь)
-- -----------------------------------------------------------------------------

create or replace function v2._current_harvest_cycle(p_now timestamptz default now())
returns text language sql stable as $$
  select to_char(p_now at time zone 'Europe/Moscow', 'YYYY-MM-DD') || ':' ||
         case
           when extract(hour from p_now at time zone 'Europe/Moscow') >= 20 then '20'
           when extract(hour from p_now at time zone 'Europe/Moscow') >= 8 then '08'
           else 'prev20'
         end;
$$;

create or replace function v2._calc_archmage_level(p_xp integer)
returns integer language sql immutable as $$
  select case
    when p_xp >= 150000 then 12
    when p_xp >= 115000 then 11
    when p_xp >= 85000  then 10
    when p_xp >= 60000  then 9
    when p_xp >= 40000  then 8
    when p_xp >= 25000  then 7
    when p_xp >= 15000  then 6
    when p_xp >= 7500   then 5
    when p_xp >= 3500   then 4
    when p_xp >= 1500   then 3
    when p_xp >= 600    then 2
    when p_xp >= 200    then 1
    else 0
  end;
$$;

create or replace function v2._inv_add(p_uid uuid, p_item text, p_delta integer)
returns integer language plpgsql security definer as $$
declare
  v_new integer;
begin
  insert into v2.inventory (user_id, item_id, qty)
  values (p_uid, p_item, greatest(0, p_delta))
  on conflict (user_id, item_id) do update
    set qty = greatest(0, v2.inventory.qty + p_delta)
  returning qty into v_new;
  return v_new;
end;
$$;

create or replace function v2._activate_trigger_offer(p_uid uuid, p_offer_key text, p_now timestamptz default now())
returns boolean language plpgsql security definer as $$
declare
  v_offers jsonb;
  v_existing jsonb;
begin
  select active_offers into v_offers from v2.shop_orders_and_offers where user_id = p_uid;
  v_existing := coalesce(v_offers -> p_offer_key, '{}'::jsonb);
  if (v_existing ->> 'cooldown_until') is not null and (v_existing ->> 'cooldown_until')::timestamptz > p_now then
    return false;
  end if;
  v_offers := jsonb_set(
    coalesce(v_offers, '{}'::jsonb),
    array[p_offer_key],
    jsonb_build_object(
      'activated_at', p_now,
      'expires_at', p_now + interval '2 hours',
      'cooldown_until', p_now + interval '24 hours'
    ),
    true
  );
  update v2.shop_orders_and_offers set active_offers = v_offers where user_id = p_uid;
  return true;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Инициализация гостя (мгновенный старт на 1-й секунде)
-- -----------------------------------------------------------------------------

create or replace function v2.init_profile(p_nickname text default 'Ученик Хижины', p_gender text default 'witch')
returns jsonb language plpgsql security definer as $$
declare
  v_uid uuid := auth.uid();
  v_next_rank integer;
begin
  if v_uid is null then raise exception 'unauthorized'; end if;

  insert into v2.profiles (id, nickname, hero_gender)
  values (v_uid, coalesce(nullif(trim(p_nickname), ''), 'Ученик Хижины'), case when p_gender = 'warlock' then 'warlock' else 'witch' end)
  on conflict (id) do nothing;

  insert into v2.squad_units (user_id, unit_id, unlocked, stars) values
    (v_uid, 'hero', true, null),
    (v_uid, 'fam_badger', false, 1),
    (v_uid, 'fam_fox', false, 1),
    (v_uid, 'fam_owl', false, 1),
    (v_uid, 'fam_raven', false, 1),
    (v_uid, 'fam_hedgehog', false, 1),
    (v_uid, 'fam_ash_wolf', false, 1),
    (v_uid, 'fam_mirror_lynx', false, 1)
  on conflict (user_id, unit_id) do nothing;

  perform v2._inv_add(v_uid, 'lunar_token', 0);
  insert into v2.inventory (user_id, item_id, qty) values (v_uid, 'lunar_token', 1), (v_uid, 'pot_smoke', 1)
  on conflict (user_id, item_id) do nothing;

  insert into v2.summon_log (user_id, altar_type) values (v_uid, 'lunar'), (v_uid, 'star')
  on conflict (user_id, altar_type) do nothing;

  insert into v2.world_state (user_id, glade_id) values (v_uid, 'glade_1')
  on conflict (user_id, glade_id) do nothing;

  insert into v2.shop_orders_and_offers (user_id) values (v_uid)
  on conflict (user_id) do nothing;

  if not exists (select 1 from v2.arena_roster where user_id = v_uid) then
    select coalesce(max(rank_pos), 0) + 1 into v_next_rank from v2.arena_roster;
    insert into v2.arena_roster (user_id, rank_pos) values (v_uid, v_next_rank);
  end if;

  return jsonb_build_object('ok', true, 'user_id', v_uid);
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC 1: start_and_verify_combat (seed, энергия, квитанция 7 сут., оффер «Реванш»)
-- -----------------------------------------------------------------------------

create or replace function v2.start_and_verify_combat(p_op text, p_payload jsonb)
returns jsonb language plpgsql security definer as $$
declare
  v_uid uuid := auth.uid();
  v_run_id uuid;
  v_mode text;
  v_seed bigint;
  v_energy_cost integer := 0;
  v_cur_energy integer;
  v_run v2.combat_runs%rowtype;
  v_victory boolean;
  v_rem_hp numeric;
  v_rewards jsonb;
  v_revenge boolean := false;
  v_floor integer;
  v_k text;
  v_v integer;
begin
  if v_uid is null then raise exception 'unauthorized'; end if;

  if p_op = 'start' then
    v_run_id := coalesce((p_payload ->> 'run_id')::uuid, gen_random_uuid());
    v_mode := coalesce(p_payload ->> 'mode', 'glade');
    v_energy_cost := case v_mode when 'raid' then 6 when 'boss_raid' then 12 else 0 end;

    if v_energy_cost > 0 then
      select moon_energy into v_cur_energy from v2.profiles where id = v_uid for update;
      if v_cur_energy < v_energy_cost then
        return jsonb_build_object('ok', false, 'reason', 'not_enough_moon_energy');
      end if;
      update v2.profiles set moon_energy = moon_energy - v_energy_cost, updated_at = now() where id = v_uid;
    end if;

    v_seed := floor(random() * 2147483640 + 1)::bigint;
    insert into v2.combat_runs (id, user_id, mode, target_ref, seed)
    values (v_run_id, v_uid, v_mode, p_payload ->> 'target_ref', v_seed)
    on conflict (id) do nothing;

    select * into v_run from v2.combat_runs where id = v_run_id and user_id = v_uid;
    return jsonb_build_object('ok', true, 'run_id', v_run.id, 'seed', v_run.seed);
  end if;

  if p_op = 'verify' then
    v_run_id := (p_payload ->> 'run_id')::uuid;
    select * into v_run from v2.combat_runs where id = v_run_id and user_id = v_uid for update;
    if not found then return jsonb_build_object('ok', false, 'reason', 'run_not_found'); end if;
    -- Идемпотентная выдача по квитанции (повтор возвращает тот же итог без повторной награды)
    if v_run.verified_at is not null then
      return jsonb_build_object('ok', true, 'idempotent', true, 'result', v_run.result, 'rewards', v_run.rewards);
    end if;

    v_victory := coalesce((p_payload -> 'result' ->> 'victory')::boolean, false);
    v_rem_hp := coalesce((p_payload -> 'result' ->> 'remainingEnemyHpPct')::numeric, 1);
    v_rewards := coalesce(p_payload -> 'rewards', '{}'::jsonb);

    if v_victory then
      if (v_rewards ->> 'coins') is not null then
        update v2.profiles set coins = coins + (v_rewards ->> 'coins')::integer where id = v_uid;
      end if;
      if (v_rewards ->> 'sapphires') is not null then
        update v2.profiles set sapphires = sapphires + (v_rewards ->> 'sapphires')::integer where id = v_uid;
      end if;
      for v_k, v_v in select key, value::integer from jsonb_each_text(v_rewards) where key not in ('coins', 'sapphires') loop
        perform v2._inv_add(v_uid, v_k, v_v);
      end loop;

      if v_run.mode = 'tower' then
        v_floor := coalesce((v_run.target_ref)::integer, 1);
        update v2.profiles set max_tower_floor = greatest(max_tower_floor, v_floor), updated_at = now() where id = v_uid;
      elsif v_run.mode = 'mythic_trial' then
        update v2.profiles set mythic_trial_done = true, mythic_gift_claimed = true where id = v_uid;
        update v2.squad_units set shards = shards + 30 where user_id = v_uid and unit_id = 'fam_ash_wolf';
      end if;
    else
      if v_rem_hp > 0 and v_rem_hp < 0.15 then
        v_revenge := v2._activate_trigger_offer(v_uid, 'revenge');
      end if;
    end if;

    update v2.combat_runs
    set actions_log = coalesce(p_payload -> 'actions_log', '[]'::jsonb),
        digest = p_payload ->> 'digest',
        result = p_payload -> 'result',
        rewards = case when v_victory then v_rewards else '{}'::jsonb end,
        verified_at = now()
    where id = v_run_id;

    return jsonb_build_object('ok', true, 'victory', v_victory, 'rewards', case when v_victory then v_rewards else '{}'::jsonb end, 'revenge_offer_activated', v_revenge);
  end if;

  return jsonb_build_object('ok', false, 'reason', 'unknown_op');
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC 2: cauldron_craft_and_ascend (слоты Возвышения, ранг, атака, зелья, амулеты, звёзды 1★–6★)
-- -----------------------------------------------------------------------------

create or replace function v2.cauldron_craft_and_ascend(p_op text, p_payload jsonb)
returns jsonb language plpgsql security definer as $$
declare
  v_uid uuid := auth.uid();
  v_unit_id text;
  v_slot integer;
  v_u v2.squad_units%rowtype;
  v_p v2.profiles%rowtype;
  v_next_rank text;
  v_cost_coins integer;
  v_req_shards integer;
  v_is_mythic boolean;
  v_brew_sec integer;
  v_max_slots integer;
  v_active_slots integer;
  v_sub_active boolean;
  v_q v2.cauldron_queue%rowtype;
  v_amu_id text;
  v_cur_lvl integer;
begin
  if v_uid is null then raise exception 'unauthorized'; end if;
  select * into v_p from v2.profiles where id = v_uid for update;

  if p_op = 'brew_slot' then
    v_unit_id := p_payload ->> 'unit_id';
    v_slot := (p_payload ->> 'slot_index')::integer;
    v_cost_coins := coalesce((p_payload ->> 'coins')::integer, 40);
    select * into v_u from v2.squad_units where user_id = v_uid and unit_id = v_unit_id for update;
    if not found or not v_u.unlocked then return jsonb_build_object('ok', false, 'reason', 'unit_locked'); end if;
    if coalesce((v_u.cauldron_slots -> v_slot)::boolean, false) then return jsonb_build_object('ok', false, 'reason', 'already_brewed'); end if;
    if v_p.coins < v_cost_coins then return jsonb_build_object('ok', false, 'reason', 'coins'); end if;

    update v2.profiles set coins = coins - v_cost_coins, updated_at = now() where id = v_uid;
    update v2.squad_units
    set cauldron_slots = jsonb_set(cauldron_slots, array[v_slot::text], 'true'::jsonb)
    where user_id = v_uid and unit_id = v_unit_id;
    return jsonb_build_object('ok', true, 'unit_id', v_unit_id, 'slot_index', v_slot);
  end if;

  if p_op = 'ascend' then
    v_unit_id := p_payload ->> 'unit_id';
    select * into v_u from v2.squad_units where user_id = v_uid and unit_id = v_unit_id for update;
    if not found or not v_u.unlocked then return jsonb_build_object('ok', false, 'reason', 'unit_locked'); end if;
    if v_u.cauldron_slots <> '[true,true,true,true,true,true]'::jsonb then
      return jsonb_build_object('ok', false, 'reason', 'slots_incomplete');
    end if;
    v_next_rank := case v_u.rank
      when 'white' then 'green'
      when 'green' then 'blue'
      when 'blue' then 'purple'
      when 'purple' then 'gold'
      else null
    end;
    if v_next_rank is null then return jsonb_build_object('ok', false, 'reason', 'max_rank'); end if;
    update v2.squad_units
    set rank = v_next_rank, cauldron_slots = '[false,false,false,false,false,false]'::jsonb
    where user_id = v_uid and unit_id = v_unit_id;
    return jsonb_build_object('ok', true, 'unit_id', v_unit_id, 'rank', v_next_rank);
  end if;

  if p_op = 'upgrade_hero_atk' then
    if v_p.hero_atk_stage >= 120 then return jsonb_build_object('ok', false, 'reason', 'max_stage'); end if;
    v_cost_coins := round(25 * power(1.12, v_p.hero_atk_stage - 1))::integer;
    if v_p.coins < v_cost_coins then return jsonb_build_object('ok', false, 'reason', 'coins'); end if;
    update v2.profiles set coins = coins - v_cost_coins, hero_atk_stage = hero_atk_stage + 1, updated_at = now() where id = v_uid;
    return jsonb_build_object('ok', true, 'stage', v_p.hero_atk_stage + 1);
  end if;

  if p_op = 'promote_star' then
    v_unit_id := p_payload ->> 'unit_id';
    if v_unit_id = 'hero' then return jsonb_build_object('ok', false, 'reason', 'hero_no_stars'); end if;
    select * into v_u from v2.squad_units where user_id = v_uid and unit_id = v_unit_id for update;
    if not found then return jsonb_build_object('ok', false, 'reason', 'unknown_unit'); end if;
    v_is_mythic := v_unit_id in ('fam_ash_wolf', 'fam_mirror_lynx');

    if not v_u.unlocked then
      v_req_shards := case when v_is_mythic then 50 else 20 end;
      if v_u.shards < v_req_shards then return jsonb_build_object('ok', false, 'reason', 'not_enough_shards'); end if;
      update v2.squad_units set unlocked = true, stars = 1, shards = shards - v_req_shards where user_id = v_uid and unit_id = v_unit_id;
      perform v2._activate_trigger_offer(v_uid, 'boost');
      return jsonb_build_object('ok', true, 'unit_id', v_unit_id, 'unlocked', true, 'stars', 1);
    end if;

    if v_u.stars >= 6 then return jsonb_build_object('ok', false, 'reason', 'max_stars'); end if;
    v_req_shards := case v_u.stars
      when 1 then case when v_is_mythic then 60 else 30 end
      when 2 then case when v_is_mythic then 100 else 60 end
      when 3 then case when v_is_mythic then 180 else 120 end
      when 4 then case when v_is_mythic then 300 else 200 end
      when 5 then case when v_is_mythic then 500 else 350 end
    end;
    if v_u.shards < v_req_shards then return jsonb_build_object('ok', false, 'reason', 'not_enough_shards'); end if;
    update v2.squad_units set stars = stars + 1, shards = shards - v_req_shards where user_id = v_uid and unit_id = v_unit_id;
    return jsonb_build_object('ok', true, 'unit_id', v_unit_id, 'stars', v_u.stars + 1);
  end if;

  if p_op = 'queue_potion' then
    select (sub_expires_at is not null and sub_expires_at > now()) into v_sub_active
    from v2.shop_orders_and_offers where user_id = v_uid;
    v_max_slots := 1 + case when v_sub_active then 1 else 0 end + case when v_p.archmage_level >= 5 then 1 else 0 end;
    select count(*) into v_active_slots from v2.cauldron_queue where user_id = v_uid and not claimed;
    if v_active_slots >= v_max_slots then return jsonb_build_object('ok', false, 'reason', 'queue_full', 'max_slots', v_max_slots); end if;

    v_cost_coins := coalesce((p_payload ->> 'coins')::integer, 60);
    if v_p.coins < v_cost_coins then return jsonb_build_object('ok', false, 'reason', 'coins'); end if;
    v_brew_sec := coalesce((p_payload ->> 'craft_sec')::integer, 60);
    if v_p.archmage_level >= 10 then v_brew_sec := 0;
    elsif v_p.archmage_level >= 4 then v_brew_sec := round(v_brew_sec * 0.70)::integer;
    elsif v_p.archmage_level >= 2 then v_brew_sec := round(v_brew_sec * 0.85)::integer;
    end if;

    update v2.profiles set coins = coins - v_cost_coins where id = v_uid;
    insert into v2.cauldron_queue (user_id, slot_index, potion_id, completes_at)
    values (v_uid, v_active_slots, p_payload ->> 'potion_id', now() + make_interval(secs => v_brew_sec))
    returning * into v_q;
    return jsonb_build_object('ok', true, 'job_id', v_q.id, 'completes_at', v_q.completes_at, 'brew_sec', v_brew_sec);
  end if;

  if p_op = 'claim_potion' then
    select * into v_q from v2.cauldron_queue where id = (p_payload ->> 'job_id')::bigint and user_id = v_uid and not claimed for update;
    if not found then return jsonb_build_object('ok', false, 'reason', 'job_not_found'); end if;
    if v_q.completes_at > now() then return jsonb_build_object('ok', false, 'reason', 'not_ready'); end if;
    update v2.cauldron_queue set claimed = true where id = v_q.id;
    perform v2._inv_add(v_uid, v_q.potion_id, 1);
    return jsonb_build_object('ok', true, 'potion_id', v_q.potion_id);
  end if;

  if p_op = 'upgrade_amulet' then
    v_amu_id := p_payload ->> 'amulet_id';
    select level into v_cur_lvl from v2.inventory where user_id = v_uid and item_id = v_amu_id and qty > 0 for update;
    if not found then return jsonb_build_object('ok', false, 'reason', 'amulet_not_owned'); end if;
    if v_cur_lvl >= 20 then return jsonb_build_object('ok', false, 'reason', 'max_level'); end if;
    v_cost_coins := round(80 * power(1.18, v_cur_lvl - 1))::integer;
    if v_p.coins < v_cost_coins then return jsonb_build_object('ok', false, 'reason', 'coins'); end if;
    update v2.profiles set coins = coins - v_cost_coins where id = v_uid;
    update v2.inventory set level = level + 1 where user_id = v_uid and item_id = v_amu_id;
    return jsonb_build_object('ok', true, 'amulet_id', v_amu_id, 'level', v_cur_lvl + 1);
  end if;

  return jsonb_build_object('ok', false, 'reason', 'unknown_op');
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC 3: altar_summon (Лунный/Звёздный Алтари, гаранты 10/50, Звёздная пыль, триггеры)
-- -----------------------------------------------------------------------------

create or replace function v2.altar_summon(p_altar text, p_count integer default 1, p_banner text default 'fam_ash_wolf')
returns jsonb language plpgsql security definer as $$
declare
  v_uid uuid := auth.uid();
  v_p v2.profiles%rowtype;
  v_sl v2.summon_log%rowtype;
  v_token_item text;
  v_tokens integer;
  v_price integer;
  v_i integer;
  v_drops jsonb := '[]'::jsonb;
  v_rate numeric;
  v_roll numeric;
  v_unit text;
  v_u v2.squad_units%rowtype;
  v_dust integer := 0;
  v_base_pool text[] := array['fam_badger', 'fam_fox', 'fam_owl', 'fam_raven', 'fam_hedgehog'];
begin
  if v_uid is null then raise exception 'unauthorized'; end if;
  if p_altar not in ('lunar', 'star') or p_count not in (1, 10) then
    return jsonb_build_object('ok', false, 'reason', 'invalid_args');
  end if;

  select * into v_p from v2.profiles where id = v_uid for update;
  select * into v_sl from v2.summon_log where user_id = v_uid and altar_type = p_altar for update;
  v_token_item := case when p_altar = 'lunar' then 'lunar_token' else 'star_token' end;
  select coalesce(qty, 0) into v_tokens from v2.inventory where user_id = v_uid and item_id = v_token_item;

  if v_tokens >= p_count then
    perform v2._inv_add(v_uid, v_token_item, -p_count);
  else
    v_price := case
      when p_altar = 'lunar' and p_count = 10 then 1350
      when p_altar = 'lunar' then 150
      when p_altar = 'star' and p_count = 10 then 2700
      else 300
    end;
    if v_p.sapphires < v_price then return jsonb_build_object('ok', false, 'reason', 'sapphires'); end if;
    update v2.profiles set sapphires = sapphires - v_price where id = v_uid;
  end if;

  for v_i in 1..p_count loop
    v_sl.total_all_summons := v_sl.total_all_summons + 1;
    v_sl.total_week_summons := v_sl.total_week_summons + 1;
    v_sl.pity_counter := v_sl.pity_counter + 1;

    if p_altar = 'lunar' then
      if v_sl.total_all_summons = 1 then
        v_unit := 'fam_hedgehog';
        v_sl.pity_counter := 0;
        select * into v_u from v2.squad_units where user_id = v_uid and unit_id = v_unit for update;
        if not v_u.unlocked then
          update v2.squad_units set unlocked = true, stars = 1 where user_id = v_uid and unit_id = v_unit;
          perform v2._activate_trigger_offer(v_uid, 'boost');
        else
          update v2.squad_units set shards = shards + 20 where user_id = v_uid and unit_id = v_unit;
        end if;
        v_drops := v_drops || jsonb_build_object('kind', 'familiar_full', 'unit_id', v_unit, 'shards', 20);
      elsif v_sl.pity_counter >= 10 then
        v_sl.pity_counter := 0;
        v_unit := v_base_pool[1 + (v_sl.total_all_summons % 5)];
        select * into v_u from v2.squad_units where user_id = v_uid and unit_id = v_unit for update;
        if not v_u.unlocked then
          update v2.squad_units set unlocked = true, stars = 1 where user_id = v_uid and unit_id = v_unit;
          perform v2._activate_trigger_offer(v_uid, 'boost');
        elsif v_u.stars >= 6 then
          v_dust := v_dust + 100; -- 20 * 5 Звёздной пыли
        else
          update v2.squad_units set shards = shards + 20 where user_id = v_uid and unit_id = v_unit;
        end if;
        v_drops := v_drops || jsonb_build_object('kind', 'familiar_full', 'unit_id', v_unit, 'shards', 20);
      else
        v_unit := v_base_pool[1 + floor(random() * 5)::integer];
        select * into v_u from v2.squad_units where user_id = v_uid and unit_id = v_unit for update;
        if v_u.stars >= 6 then v_dust := v_dust + 25;
        else update v2.squad_units set shards = shards + 5 where user_id = v_uid and unit_id = v_unit;
        end if;
        v_drops := v_drops || jsonb_build_object('kind', 'base_shards', 'unit_id', v_unit, 'shards', 5);
      end if;
    else
      -- Звёздный Алтарь: 1.5% база, +5%/бросок с 36-го, 100% на 50-м
      v_rate := case
        when v_sl.pity_counter >= 50 then 1.0
        when v_sl.pity_counter >= 36 then least(1.0, 0.015 + (v_sl.pity_counter - 35) * 0.05)
        else 0.015
      end;
      v_roll := random();
      if v_roll < v_rate then
        v_sl.pity_counter := 0;
        select * into v_u from v2.squad_units where user_id = v_uid and unit_id = p_banner for update;
        if not v_u.unlocked then
          update v2.squad_units set unlocked = true, stars = 1 where user_id = v_uid and unit_id = p_banner;
          perform v2._activate_trigger_offer(v_uid, 'boost');
        elsif v_u.stars >= 6 then
          v_dust := v_dust + 1250; -- 50 * 25 Звёздной пыли
        else
          update v2.squad_units set shards = shards + 50 where user_id = v_uid and unit_id = p_banner;
        end if;
        v_drops := v_drops || jsonb_build_object('kind', 'mythic_full', 'unit_id', p_banner, 'shards', 50);
      else
        select * into v_u from v2.squad_units where user_id = v_uid and unit_id = p_banner for update;
        if v_u.stars >= 6 then v_dust := v_dust + 175;
        else update v2.squad_units set shards = shards + 7 where user_id = v_uid and unit_id = p_banner;
        end if;
        v_drops := v_drops || jsonb_build_object('kind', 'mythic_shards', 'unit_id', p_banner, 'shards', 7);
      end if;
    end if;
  end loop;

  if v_dust > 0 then
    update v2.profiles set star_dust = star_dust + v_dust where id = v_uid;
  end if;

  update v2.summon_log
  set pity_counter = v_sl.pity_counter,
      total_week_summons = v_sl.total_week_summons,
      total_all_summons = v_sl.total_all_summons
  where user_id = v_uid and altar_type = p_altar;

  -- Триггер «Последний шаг» при <= 5 до гаранта Звёздного Алтаря
  if p_altar = 'star' and (50 - v_sl.pity_counter) <= 5 and (50 - v_sl.pity_counter) > 0 then
    perform v2._activate_trigger_offer(v_uid, 'pity');
  end if;

  return jsonb_build_object('ok', true, 'altar', p_altar, 'pity', v_sl.pity_counter, 'star_dust_gained', v_dust, 'drops', v_drops);
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC 4: arena_attack_and_resolve (обмен местами, уведомление защитнику, докупка попыток)
-- -----------------------------------------------------------------------------

create or replace function v2.arena_attack_and_resolve(p_op text, p_payload jsonb)
returns jsonb language plpgsql security definer as $$
declare
  v_uid uuid := auth.uid();
  v_att v2.arena_roster%rowtype;
  v_def v2.arena_roster%rowtype;
  v_p v2.profiles%rowtype;
  v_def_id uuid;
  v_won boolean;
  v_old_rank integer;
  v_new_rank integer;
  v_price integer;
  v_max_buys integer;
begin
  if v_uid is null then raise exception 'unauthorized'; end if;
  select * into v_p from v2.profiles where id = v_uid for update;
  select * into v_att from v2.arena_roster where user_id = v_uid for update;

  if p_op = 'set_defense' then
    update v2.arena_roster set defense_snapshot = coalesce(p_payload -> 'snapshot', '{}'::jsonb) where user_id = v_uid;
    return jsonb_build_object('ok', true);
  end if;

  if p_op = 'buy_attempt' then
    v_max_buys := case
      when v_p.archmage_level >= 12 then 8
      when v_p.archmage_level >= 10 then 5
      when v_p.archmage_level >= 7  then 3
      when v_p.archmage_level >= 4  then 2
      when v_p.archmage_level >= 2  then 1
      else 0
    end;
    if v_att.extra_buys_today >= v_max_buys then return jsonb_build_object('ok', false, 'reason', 'vip_buy_limit'); end if;
    v_price := 50 * (v_att.extra_buys_today + 1);
    if v_p.sapphires < v_price then return jsonb_build_object('ok', false, 'reason', 'sapphires'); end if;
    update v2.profiles set sapphires = sapphires - v_price where id = v_uid;
    update v2.arena_roster set extra_buys_today = extra_buys_today + 1 where user_id = v_uid;
    return jsonb_build_object('ok', true, 'extra_buys_today', v_att.extra_buys_today + 1, 'price', v_price);
  end if;

  if p_op = 'resolve' then
    if v_att.attacks_used_today >= (5 + v_att.extra_buys_today) then
      return jsonb_build_object('ok', false, 'reason', 'no_attempts_left');
    end if;
    v_def_id := (p_payload ->> 'defender_id')::uuid;
    select * into v_def from v2.arena_roster where user_id = v_def_id for update;
    if not found then return jsonb_build_object('ok', false, 'reason', 'defender_not_found'); end if;

    v_won := coalesce((p_payload ->> 'victory')::boolean, false);
    v_old_rank := v_att.rank_pos;
    v_new_rank := v_old_rank;

    if v_won and v_def.rank_pos < v_att.rank_pos then
      v_new_rank := v_def.rank_pos;
      update v2.arena_roster
      set rank_pos = v_old_rank,
          pending_notice = jsonb_build_object('by', v_p.nickname, 'old_rank', v_def.rank_pos, 'new_rank', v_old_rank, 'at', now())
      where user_id = v_def_id;
    end if;

    update v2.arena_roster
    set rank_pos = v_new_rank,
        rating_points = rating_points + case when v_won then 25 else -8 end,
        attacks_used_today = attacks_used_today + 1
    where user_id = v_uid;

    insert into v2.arena_battles (attacker_id, defender_id, winner_id, potions_used, old_rank, new_rank)
    values (v_uid, v_def_id, case when v_won then v_uid else v_def_id end, coalesce(p_payload -> 'potions_used', '[]'::jsonb), v_old_rank, v_new_rank);

    return jsonb_build_object('ok', true, 'victory', v_won, 'old_rank', v_old_rank, 'new_rank', v_new_rank);
  end if;

  return jsonb_build_object('ok', false, 'reason', 'unknown_op');
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC 5: claim_world_and_case (урожай 08:00/20:00, 1-тап сбор, развилка Мельницы, дела)
-- -----------------------------------------------------------------------------

create or replace function v2.claim_world_and_case(p_op text, p_payload jsonb)
returns jsonb language plpgsql security definer as $$
declare
  v_uid uuid := auth.uid();
  v_cycle text := v2._current_harvest_cycle();
  v_glade text;
  v_ws v2.world_state%rowtype;
  v_choice text;
begin
  if v_uid is null then raise exception 'unauthorized'; end if;

  if p_op = 'harvest_glade' then
    v_glade := coalesce(p_payload ->> 'glade_id', 'glade_1');
    insert into v2.world_state (user_id, glade_id) values (v_uid, v_glade) on conflict do nothing;
    select * into v_ws from v2.world_state where user_id = v_uid and glade_id = v_glade for update;
    if v_ws.last_harvest_cycle = v_cycle then
      return jsonb_build_object('ok', false, 'reason', 'already_harvested_cycle', 'cycle', v_cycle);
    end if;

    update v2.world_state set last_harvest_cycle = v_cycle where user_id = v_uid and glade_id = v_glade;
    if v_glade = 'glade_1' then
      update v2.profiles set coins = coins + 180 where id = v_uid;
      perform v2._inv_add(v_uid, 'lunar_herb', 8);
      perform v2._inv_add(v_uid, 'rune_dust', 5);
    elsif v_glade = 'glade_2' then
      update v2.profiles set coins = coins + 320 where id = v_uid;
      perform v2._inv_add(v_uid, 'glow_mushroom', 8);
      perform v2._inv_add(v_uid, 'amber_resin', 8);
      perform v2._inv_add(v_uid, 'lunar_herb', 5);
    elsif v_glade = 'glade_3' then
      update v2.profiles set coins = coins + 540 where id = v_uid;
      perform v2._inv_add(v_uid, 'silver_dew', 8);
      perform v2._inv_add(v_uid, 'lunar_shard', 7);
      perform v2._inv_add(v_uid, 'rune_dust', 6);
    elsif v_glade = 'glade_4' then
      update v2.profiles set coins = coins + 900 where id = v_uid;
      perform v2._inv_add(v_uid, 'mill_pollen', 6);
      perform v2._inv_add(v_uid, 'lunar_shard', 5);
      perform v2._inv_add(v_uid, 'silver_dew', 5);
      if v_ws.chapter_choice = 'pact' then
        perform v2._inv_add(v_uid, 'night_bloom', 3);
      end if;
    end if;
    return jsonb_build_object('ok', true, 'glade_id', v_glade, 'cycle', v_cycle);
  end if;

  if p_op = 'mill_moral_choice' then
    v_choice := p_payload ->> 'choice';
    if v_choice not in ('exile', 'pact') then return jsonb_build_object('ok', false, 'reason', 'invalid_choice'); end if;
    insert into v2.world_state (user_id, glade_id) values (v_uid, 'glade_4') on conflict do nothing;
    select * into v_ws from v2.world_state where user_id = v_uid and glade_id = 'glade_4' for update;
    if v_ws.chapter_choice is not null then return jsonb_build_object('ok', false, 'reason', 'already_chosen'); end if;

    update v2.world_state set chapter_choice = v_choice, mastered = true where user_id = v_uid and glade_id = 'glade_4';
    if v_choice = 'exile' then
      update v2.profiles set coins = coins + 1200, sapphires = sapphires + 30 where id = v_uid;
      insert into v2.inventory (user_id, item_id, qty, level, rarity) values (v_uid, 'amu_oak', 1, 1, 'rare')
      on conflict (user_id, item_id) do update set rarity = 'rare', qty = greatest(1, v2.inventory.qty);
    end if;
    return jsonb_build_object('ok', true, 'choice', v_choice);
  end if;

  if p_op = 'complete_case' then
    insert into v2.cases_progress (user_id, case_id, status, step, clues_found)
    values (v_uid, p_payload ->> 'case_id', 'completed', 3, 3)
    on conflict (user_id, case_id) do update set status = 'completed', step = 3, clues_found = 3;
    update v2.profiles
    set coins = coins + coalesce((p_payload ->> 'coins')::integer, 150),
        sapphires = sapphires + coalesce((p_payload ->> 'sapphires')::integer, 15)
    where id = v_uid;
    return jsonb_build_object('ok', true, 'case_id', p_payload ->> 'case_id');
  end if;

  return jsonb_build_object('ok', false, 'reason', 'unknown_op');
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC 6: shop_purchase_and_claim (идемпотентность order_id, лимит 3/нед, VIP 1–12)
-- -----------------------------------------------------------------------------

create or replace function v2.shop_purchase_and_claim(p_op text, p_payload jsonb)
returns jsonb language plpgsql security definer as $$
declare
  v_uid uuid := auth.uid();
  v_sh v2.shop_orders_and_offers%rowtype;
  v_p v2.profiles%rowtype;
  v_order_id text;
  v_sku text;
  v_price integer;
  v_week_key text := to_char(now() at time zone 'Europe/Moscow', 'IYYY-"W"IW');
  v_cap_key text;
  v_cur_cap integer;
  v_new_xp integer;
  v_new_vip integer;
  v_gems integer := 0;
begin
  if v_uid is null then raise exception 'unauthorized'; end if;
  select * into v_p from v2.profiles where id = v_uid for update;
  select * into v_sh from v2.shop_orders_and_offers where user_id = v_uid for update;

  if p_op = 'purchase' then
    v_order_id := p_payload ->> 'order_id';
    v_sku := p_payload ->> 'sku';
    v_price := coalesce((p_payload ->> 'price_rub')::integer, 0);
    if v_order_id is null or v_sku is null or v_price <= 0 then
      return jsonb_build_object('ok', false, 'reason', 'invalid_order');
    end if;

    -- Идемпотентность по order_id
    if (v_sh.orders ? v_order_id) then
      return jsonb_build_object('ok', true, 'idempotent', true, 'order_id', v_order_id);
    end if;

    -- Проверка недельного лимита <= 3 для сундуков гонки
    if v_sku in ('sku_race_s', 'sku_race_m', 'sku_race_xl') then
      v_cap_key := v_week_key || ':' || v_sku;
      v_cur_cap := coalesce((v_sh.weekly_caps ->> v_cap_key)::integer, 0);
      if v_cur_cap >= 3 then
        return jsonb_build_object('ok', false, 'reason', 'weekly_limit_reached', 'limit', 3);
      end if;
      v_sh.weekly_caps := jsonb_set(v_sh.weekly_caps, array[v_cap_key], to_jsonb(v_cur_cap + 1), true);
    end if;

    v_gems := coalesce((p_payload ->> 'sapphires')::integer, v_price);
    if v_sku like 'sku_gems_%' and not coalesce((v_sh.first_gem_bought ->> v_sku)::boolean, false) then
      v_gems := v_gems * 2;
      v_sh.first_gem_bought := jsonb_set(v_sh.first_gem_bought, array[v_sku], 'true'::jsonb, true);
    end if;

    v_new_xp := v_p.archmage_xp + v_price;
    v_new_vip := v2._calc_archmage_level(v_new_xp);

    update v2.profiles
    set sapphires = sapphires + v_gems,
        archmage_xp = v_new_xp,
        archmage_level = v_new_vip,
        updated_at = now()
    where id = v_uid;

    if (p_payload ->> 'star_tokens') is not null then
      perform v2._inv_add(v_uid, 'star_token', (p_payload ->> 'star_tokens')::integer);
    end if;
    if (p_payload ->> 'lunar_tokens') is not null then
      perform v2._inv_add(v_uid, 'lunar_token', (p_payload ->> 'lunar_tokens')::integer);
    end if;

    update v2.shop_orders_and_offers
    set orders = jsonb_set(v_sh.orders, array[v_order_id], jsonb_build_object('sku', v_sku, 'price_rub', v_price, 'at', now()), true),
        weekly_caps = v_sh.weekly_caps,
        first_gem_bought = v_sh.first_gem_bought,
        sub_expires_at = case when v_sku = 'sku_sub_cottage' then greatest(coalesce(sub_expires_at, now()), now()) + interval '30 days' else sub_expires_at end,
        moon_pass_active = case when v_sku = 'sku_moon_pass' then true else moon_pass_active end
    where user_id = v_uid;

    return jsonb_build_object('ok', true, 'order_id', v_order_id, 'sapphires_added', v_gems, 'archmage_xp', v_new_xp, 'archmage_level', v_new_vip);
  end if;

  if p_op = 'claim_vip_weekly' then
    if v_p.archmage_level < 9 then return jsonb_build_object('ok', false, 'reason', 'vip_too_low'); end if;
    if v_sh.vip_weekly_mythic_week = v_week_key then return jsonb_build_object('ok', false, 'reason', 'already_claimed_week'); end if;
    update v2.shop_orders_and_offers set vip_weekly_mythic_week = v_week_key where user_id = v_uid;
    update v2.squad_units
    set shards = shards + case when v_p.archmage_level >= 12 then 60 else 30 end
    where user_id = v_uid and unit_id = 'fam_ash_wolf';
    return jsonb_build_object('ok', true, 'shards', case when v_p.archmage_level >= 12 then 60 else 30 end);
  end if;

  return jsonb_build_object('ok', false, 'reason', 'unknown_op');
end;
$$;

-- -----------------------------------------------------------------------------
-- RPC 7: daily_payout_cron (ежедневный расчёт наград Арены в 20:00 МСК)
-- -----------------------------------------------------------------------------

create or replace function v2.daily_payout_cron()
returns jsonb language plpgsql security definer as $$
declare
  v_row record;
  v_paid integer := 0;
  v_gems integer;
  v_mshards integer;
begin
  for v_row in
    select ar.user_id, ar.rank_pos
    from v2.arena_roster ar
    where ar.last_payout_at is null or ar.last_payout_at::date < (now() at time zone 'Europe/Moscow')::date
  loop
    v_gems := case
      when v_row.rank_pos = 1 then 350
      when v_row.rank_pos <= 3 then 220
      when v_row.rank_pos <= 10 then 130
      when v_row.rank_pos <= 50 then 60
      else 25
    end;
    v_mshards := case
      when v_row.rank_pos = 1 then 12
      when v_row.rank_pos <= 3 then 7
      when v_row.rank_pos <= 10 then 4
      else 0
    end;

    update v2.profiles set sapphires = sapphires + v_gems where id = v_row.user_id;
    if v_mshards > 0 then
      update v2.squad_units set shards = shards + v_mshards where user_id = v_row.user_id and unit_id = 'fam_ash_wolf';
    end if;
    if v_row.rank_pos = 1 then
      perform v2._inv_add(v_row.user_id, 'star_token', 2);
    elsif v_row.rank_pos <= 3 then
      perform v2._inv_add(v_row.user_id, 'star_token', 1);
    elsif v_row.rank_pos <= 10 then
      perform v2._inv_add(v_row.user_id, 'lunar_token', 2);
    end if;

    update v2.arena_roster set last_payout_at = now(), attacks_used_today = 0, extra_buys_today = 0 where user_id = v_row.user_id;
    v_paid := v_paid + 1;
  end loop;

  return jsonb_build_object('ok', true, 'players_paid', v_paid);
end;
$$;
