-- Koldovstvo economic alpha: ONE isolated order, on a fresh TEST Supabase only.
-- Do not put this migration in the RPG install list or apply it to a live project.
-- Deliberately fail closed on a second installation; new revisions are separate files.
begin;

do $guard$
begin
  if exists (
    select 1 from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'f')
  ) then
    raise exception 'Expected an empty public schema in a separate economy test project';
  end if;
end
$guard$;

create schema economy_private;
revoke all on schema economy_private from public, anon, authenticated, service_role;

-- user_id is internal. player_id is an unrelated, stable profile handle.
create table economy_private.players (
  user_id uuid primary key references auth.users(id) on delete cascade,
  player_id uuid not null unique default gen_random_uuid(),
  profile_visible boolean not null default false,
  revision integer not null default 0 check (revision >= 0),
  coins integer not null default 0 check (coins >= 0),
  sapphires integer not null default 0 check (sapphires >= 0),
  xp integer not null default 0 check (xp >= 0),
  created_at timestamptz not null default clock_timestamp()
);

create table economy_private.inventory (
  user_id uuid not null references economy_private.players on delete cascade,
  item_id text not null check (item_id in ('herb', 'mushroom', 'potion')),
  quantity integer not null check (quantity between 0 and 50),
  primary key (user_id, item_id)
);

create table economy_private.brews (
  user_id uuid not null references economy_private.players on delete cascade,
  recipe_id text not null check (recipe_id = 'P'),
  started_at timestamptz not null,
  ready_at timestamptz not null check (ready_at > started_at),
  collected_at timestamptz check (collected_at >= ready_at),
  primary key (user_id, started_at)
);
create unique index one_active_brew on economy_private.brews(user_id) where collected_at is null;

-- Each accepted revision is consumed exactly once, including after a lost response.
create table economy_private.receipts (
  user_id uuid not null references economy_private.players on delete cascade,
  request_id uuid not null,
  expected_revision integer not null check (expected_revision >= 0),
  action text not null check (action in (
    'gather_herb', 'gather_mushroom', 'start_brew', 'collect_brew', 'deliver_order'
  )),
  accepted_at timestamptz not null default clock_timestamp(),
  primary key (user_id, request_id),
  unique (user_id, expected_revision)
);

create table economy_private.deliveries (
  user_id uuid not null references economy_private.players on delete cascade,
  order_id text not null,
  request_id uuid not null,
  coins integer not null check (coins >= 0),
  xp integer not null check (xp >= 0),
  delivered_at timestamptz not null default clock_timestamp(),
  primary key (user_id, order_id),
  foreign key (user_id, request_id) references economy_private.receipts
    on delete cascade deferrable initially deferred
);

-- No direct policies. Even if the schema is accidentally exposed to PostgREST,
-- clients use only the three owner-checked RPCs. Functions run as the table owner.
alter table economy_private.players enable row level security;
alter table economy_private.inventory enable row level security;
alter table economy_private.brews enable row level security;
alter table economy_private.receipts enable row level security;
alter table economy_private.deliveries enable row level security;

-- Keep the historical price, XP and P recipe together. Test against the alpha JS
-- contract on install. This test begins with Agafya's order already accepted.
create view economy_private.order_rule as
  select 'job-story-agafya'::text as order_id, 'P'::text as recipe_id,
         2 as herb, 2 as mushroom, 2 as potion, 60 as seconds, 44 - 4 as coins, 10 as xp;

create view economy_private.stock as
  select p.user_id, coalesce(h.quantity, 0) as herb,
         coalesce(m.quantity, 0) as mushroom, coalesce(t.quantity, 0) as potion
    from economy_private.players p
    left join economy_private.inventory h on h.user_id = p.user_id and h.item_id = 'herb'
    left join economy_private.inventory m on m.user_id = p.user_id and m.item_id = 'mushroom'
    left join economy_private.inventory t on t.user_id = p.user_id and t.item_id = 'potion';

-- Explicit allowlist, not a row with a few private attributes stripped out.
-- No RPC to opt in yet; no public lookup by email, Auth UID, or arbitrary nickname.
create view economy_private.profile_cards with (security_barrier = true) as
  select p.player_id,
    array_remove(array[
      case when exists (select from economy_private.brews b
        where b.user_id = p.user_id and b.collected_at is not null) then 'first_brew' end,
      case when exists (select from economy_private.deliveries d
        where d.user_id = p.user_id) then 'first_order' end
    ], null) as achievements
  from economy_private.players p
  where p.profile_visible or p.user_id = (select auth.uid());

create function economy_private.owner_id() returns uuid
language plpgsql stable set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not exists (select from auth.users u where u.id = uid) then
    raise exception 'Valid user session required' using errcode = '42501';
  end if;
  return uid;
end
$$;

create function public.economy_profile(p_player_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform economy_private.owner_id();
  return (select jsonb_build_object('player_id', player_id, 'achievements', achievements)
          from economy_private.profile_cards where player_id = p_player_id);
end
$$;

create function economy_private.response(uid uuid, code text, replayed boolean default false)
returns jsonb language sql set search_path = '' set timezone = 'UTC' as $$
  select jsonb_build_object(
    'ok', code = 'ok', 'code', code, 'replayed', replayed,
    'state', jsonb_build_object(
      'player_id', p.player_id, 'revision', p.revision,
      'coins', p.coins, 'sapphires', p.sapphires, 'xp', p.xp,
      'inventory', jsonb_build_object('herb', i.herb, 'mushroom', i.mushroom, 'potion', i.potion),
      'server_now', clock_timestamp(),
      'brew', case when b.started_at is not null then
        jsonb_build_object('started_at', b.started_at, 'ready_at', b.ready_at) end,
      'recipe', jsonb_build_object('herb', r.herb, 'mushroom', r.mushroom,
                                   'potion', r.potion, 'seconds', r.seconds),
      'order_potions', r.potion, 'order_delivered', d.order_id is not null,
      'reward', jsonb_build_object('coins', r.coins, 'xp', r.xp),
      'achievements', c.achievements
    )
  )
  from economy_private.players p
  join economy_private.profile_cards c on c.player_id = p.player_id
  join economy_private.stock i on i.user_id = p.user_id
  cross join economy_private.order_rule r
  left join economy_private.brews b on b.user_id = p.user_id and b.collected_at is null
  left join economy_private.deliveries d on d.user_id = p.user_id and d.order_id = r.order_id
  where p.user_id = uid;
$$;

-- Idempotent initialization. No local save input, bank grant or trusted client time.
create function public.economy_get_state() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := economy_private.owner_id();
begin
  insert into economy_private.players(user_id) values (uid) on conflict (user_id) do nothing;
  return economy_private.response(uid, 'ok');
end
$$;

-- A single active slot, one accepted order. The revision identifies the exact
-- batch the user saw. Reject stale actions rather than applying to a new slot.
create function public.economy_action(p_request_id uuid, p_expected_revision integer, p_action text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := economy_private.owner_id();
  rev integer;
  prior economy_private.receipts%rowtype;
  rule economy_private.order_rule%rowtype;
  stock economy_private.stock%rowtype;
  batch economy_private.brews%rowtype;
  item text;
  ts timestamptz;
begin
  insert into economy_private.players(user_id) values (uid) on conflict (user_id) do nothing;
  select revision into strict rev from economy_private.players where user_id = uid for update;

  if p_request_id is null or p_expected_revision is null or p_expected_revision < 0 then
    return economy_private.response(uid, 'invalid_request');
  end if;

  -- Lookup before CAS, so the exact retry succeeds even after other actions.
  -- Replays return CURRENT state, never a snapshot that could roll back the UI.
  select * into prior from economy_private.receipts
    where user_id = uid and request_id = p_request_id;
  if found then
    if prior.action is distinct from p_action or prior.expected_revision <> p_expected_revision then
      return economy_private.response(uid, 'request_id_reused');
    end if;
    return economy_private.response(uid, 'ok', true);
  end if;
  if rev <> p_expected_revision then
    return economy_private.response(uid, 'revision_conflict');
  end if;
  if p_action is null or p_action not in (
    'gather_herb', 'gather_mushroom', 'start_brew', 'collect_brew', 'deliver_order'
  ) then
    return economy_private.response(uid, 'invalid_action');
  end if;

  select * into strict rule from economy_private.order_rule;
  if exists (select from economy_private.deliveries where user_id = uid and order_id = rule.order_id) then
    return economy_private.response(uid, 'already_delivered');
  end if;
  select * into strict stock from economy_private.stock where user_id = uid;
  select * into batch from economy_private.brews where user_id = uid and collected_at is null;
  ts := clock_timestamp(); -- After the player lock, not when the transaction began.

  if p_action = 'collect_brew' then
    if batch.started_at is null then return economy_private.response(uid, 'no_brew'); end if;
    if ts < batch.ready_at then return economy_private.response(uid, 'not_ready'); end if;
    update economy_private.brews set collected_at = ts
      where user_id = uid and collected_at is null;
    insert into economy_private.inventory as i(user_id, item_id, quantity)
      values (uid, 'potion', rule.potion)
      on conflict (user_id, item_id) do update set quantity = i.quantity + excluded.quantity;

  elsif p_action = 'deliver_order' then
    if stock.potion < rule.potion then return economy_private.response(uid, 'missing_potion'); end if;
    update economy_private.inventory set quantity = quantity - rule.potion
      where user_id = uid and item_id = 'potion';
    insert into economy_private.deliveries(user_id, order_id, request_id, coins, xp)
      values (uid, rule.order_id, p_request_id, rule.coins, rule.xp);
    update economy_private.players set coins = coins + rule.coins, xp = xp + rule.xp
      where user_id = uid;

  else
    if batch.started_at is not null then return economy_private.response(uid, 'brew_busy'); end if;
    if stock.potion > 0 then return economy_private.response(uid, 'batch_complete'); end if;

    if p_action = 'start_brew' then
      if stock.herb < rule.herb or stock.mushroom < rule.mushroom then
        return economy_private.response(uid, 'missing_ingredients');
      end if;
      update economy_private.inventory
        set quantity = quantity - case item_id when 'herb' then rule.herb else rule.mushroom end
        where user_id = uid and item_id in ('herb', 'mushroom');
      insert into economy_private.brews(user_id, recipe_id, started_at, ready_at)
        values (uid, rule.recipe_id, ts, ts + make_interval(secs => rule.seconds));
    else
      -- This finite slice has two harvests of each type, not an infinite resource tap.
      item := case p_action when 'gather_herb' then 'herb' else 'mushroom' end;
      if (item = 'herb' and stock.herb >= rule.herb)
        or (item = 'mushroom' and stock.mushroom >= rule.mushroom) then
        return economy_private.response(uid, 'ingredient_complete');
      end if;
      insert into economy_private.inventory as i(user_id, item_id, quantity) values (uid, item, 1)
        on conflict (user_id, item_id) do update set quantity = i.quantity + 1;
    end if;
  end if;

  -- Any exception (including receipt insert) rolls back the WHOLE operation.
  insert into economy_private.receipts(user_id, request_id, expected_revision, action)
    values (uid, p_request_id, rev, p_action);
  update economy_private.players set revision = revision + 1 where user_id = uid;
  return economy_private.response(uid, 'ok');
end
$$;

-- Supabase may grant RPCs to roles explicitly via default privileges.
revoke all on all tables in schema economy_private from public, anon, authenticated, service_role;
revoke all on all functions in schema economy_private from public, anon, authenticated, service_role;
revoke all on function public.economy_get_state(), public.economy_action(uuid, integer, text),
  public.economy_profile(uuid) from public, anon, authenticated, service_role;
grant execute on function public.economy_get_state(), public.economy_action(uuid, integer, text),
  public.economy_profile(uuid) to authenticated;
commit;
