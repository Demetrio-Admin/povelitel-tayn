-- Verified story progress for the online economy game.
-- The economy-progress Edge function replays each player's action ledger with
-- the game rules and the server clock, then stores the result here. Browsers
-- may read their own record; only the service role (the Edge function) writes.
-- Apply after 001–005. Old story_saves rows stay untouched and are offered once
-- as a guest-style import until the first verified upload.
begin;

do $guard$
begin
  if to_regclass('economy_private.players') is null or to_regclass('economy_private.story_saves') is null then
    raise exception 'Install migrations 001 and 002 first';
  end if;
  if to_regclass('economy_private.progress') is not null then
    raise exception 'Verified progress is already installed';
  end if;
end
$guard$;

create table economy_private.progress (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null check (revision > 0),
  version integer not null check (version > 0),
  history jsonb not null check (jsonb_typeof(history) = 'array'),
  events integer not null check (events between 1 and 20000),
  -- Game time of the last event, in milliseconds, exactly as in the ledger.
  last_event_at bigint not null check (last_event_at >= 0),
  committed_at timestamptz not null default clock_timestamp(),
  -- Batches of the first upload (guest play) are accepted until this time.
  import_until timestamptz,
  coins integer not null check (coins >= 0),
  sapphires integer not null check (sapphires >= 0),
  xp integer not null check (xp >= 0),
  stage text not null check (char_length(stage) between 1 and 32),
  -- Playtest bank events in the ledger. They are never money.
  test_bank integer not null default 0 check (test_bank >= 0),
  check (jsonb_array_length(history) = events)
);
alter table economy_private.progress enable row level security;
revoke all on economy_private.progress from public, anon, authenticated, service_role;

create function economy_private.progress_verified(p economy_private.progress) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('coins', p.coins, 'sapphires', p.sapphires, 'xp', p.xp, 'stage', p.stage,
    'events', p.events, 'test_bank', p.test_bank,
    'committed_at', (extract(epoch from p.committed_at) * 1000)::bigint);
$$;
revoke all on function economy_private.progress_verified(economy_private.progress) from public, anon, authenticated, service_role;

-- The player's own verified record, in the same shape as a local save.
create function public.economy_progress_read() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := economy_private.owner_id(); p economy_private.progress; legacy jsonb;
begin
  select * into p from economy_private.progress g where g.owner_id = uid;
  if found then
    return jsonb_build_object('revision', p.revision,
      'snapshot', jsonb_build_object('version', p.version, 'now', p.last_event_at, 'history', p.history),
      'verified', economy_private.progress_verified(p));
  end if;
  select s.snapshot into legacy from economy_private.story_saves s where s.owner_id = uid;
  return jsonb_build_object('revision', 0, 'snapshot', legacy, 'legacy', legacy is not null, 'verified', null);
end
$$;

-- Edge only: the stored ledger and the clock data used by the verifier.
create function public.economy_progress_load(p_owner uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p economy_private.progress;
begin
  if p_owner is null or not exists (select from auth.users u where u.id = p_owner) then
    raise exception 'unknown_player' using errcode = 'PT404';
  end if;
  select * into p from economy_private.progress g where g.owner_id = p_owner;
  if not found then return jsonb_build_object('revision', 0, 'history', '[]'::jsonb); end if;
  return jsonb_build_object('revision', p.revision, 'version', p.version, 'history', p.history,
    'committed_at', (extract(epoch from p.committed_at) * 1000)::bigint,
    'import_until', (extract(epoch from p.import_until) * 1000)::bigint);
end
$$;

-- Edge only: store a ledger the verifier accepted. The database repeats the
-- structural checks: one writer per revision, append-only history, bounded size.
create function public.economy_progress_commit(p_owner uuid, p_expected bigint, p_version integer,
    p_history jsonb, p_summary jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  old economy_private.progress;
  n integer;
  next_revision bigint;
  v_import timestamptz;
  contract_xp integer;
begin
  if p_owner is null or not exists (select from auth.users u where u.id = p_owner) then
    raise exception 'unknown_player' using errcode = 'PT404';
  end if;
  if p_expected is null or p_expected < 0 or p_version is null or p_version < 1
      or jsonb_typeof(p_history) is distinct from 'array' or jsonb_typeof(p_summary) is distinct from 'object'
      or pg_column_size(p_history) > 2000000 then
    raise exception 'invalid_progress' using errcode = '22023';
  end if;
  n := jsonb_array_length(p_history);
  if n < 1 or n > 20000
      or jsonb_typeof(p_history -> (n - 1) -> 'now') is distinct from 'number'
      or (p_summary ->> 'events')::integer is distinct from n then
    raise exception 'invalid_progress' using errcode = '22023';
  end if;

  select * into old from economy_private.progress g where g.owner_id = p_owner for update;
  if coalesce(old.revision, 0) <> p_expected then
    raise exception 'stale_progress' using errcode = 'PT409';
  end if;
  if found then
    -- The verified ledger only grows: the stored events must be its prefix.
    if n <= old.events or old.history is distinct from (
        select jsonb_agg(e.value order by e.ord) from jsonb_array_elements(p_history) with ordinality e(value, ord)
        where e.ord <= old.events) then
      raise exception 'stale_progress' using errcode = 'PT409';
    end if;
    update economy_private.progress g set revision = g.revision + 1, version = p_version, history = p_history,
      events = n, last_event_at = (p_history -> (n - 1) ->> 'now')::bigint, committed_at = clock_timestamp(),
      coins = (p_summary ->> 'coins')::integer, sapphires = (p_summary ->> 'sapphires')::integer,
      xp = (p_summary ->> 'xp')::integer, stage = p_summary ->> 'stage',
      test_bank = (p_summary ->> 'test_bank')::integer
    where g.owner_id = p_owner returning g.revision into next_revision;
  else
    v_import := case when jsonb_typeof(p_summary -> 'import_until') = 'number'
      then to_timestamp((p_summary ->> 'import_until')::double precision / 1000) end;
    begin
      insert into economy_private.progress(owner_id, revision, version, history, events, last_event_at, import_until,
          coins, sapphires, xp, stage, test_bank)
      values (p_owner, 1, p_version, p_history, n, (p_history -> (n - 1) ->> 'now')::bigint, v_import,
        (p_summary ->> 'coins')::integer, (p_summary ->> 'sapphires')::integer, (p_summary ->> 'xp')::integer,
        p_summary ->> 'stage', (p_summary ->> 'test_bank')::integer)
      returning revision into next_revision;
    exception when unique_violation then
      -- Two first uploads raced: the other one won revision 1.
      raise exception 'stale_progress' using errcode = 'PT409';
    end;
  end if;

  -- Ranks and covens read players.xp: the first-contract deliveries plus the
  -- verified story XP. Neither part ever comes from a browser snapshot.
  insert into economy_private.players(user_id) values (p_owner) on conflict (user_id) do nothing;
  select coalesce(sum(d.xp), 0) into contract_xp from economy_private.deliveries d where d.user_id = p_owner;
  update economy_private.players p set xp = contract_xp + (p_summary ->> 'xp')::integer where p.user_id = p_owner;
  return next_revision;
end
$$;

-- The first contract keeps adding its own XP; recompute the total there too so
-- the two sources never drift apart.
create function economy_private.progress_xp_after_delivery() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update economy_private.players p set xp =
    (select coalesce(sum(d.xp), 0) from economy_private.deliveries d where d.user_id = new.user_id)
    + coalesce((select g.xp from economy_private.progress g where g.owner_id = new.user_id), 0)
  where p.user_id = new.user_id;
  return null;
end
$$;
revoke all on function economy_private.progress_xp_after_delivery() from public, anon, authenticated, service_role;
create constraint trigger progress_xp_after_delivery after insert on economy_private.deliveries
  deferrable initially deferred for each row execute function economy_private.progress_xp_after_delivery();

revoke all on function public.economy_progress_read(), public.economy_progress_load(uuid),
  public.economy_progress_commit(uuid, bigint, integer, jsonb, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.economy_progress_read() to authenticated;
grant execute on function public.economy_progress_load(uuid),
  public.economy_progress_commit(uuid, bigint, integer, jsonb, jsonb) to service_role;
notify pgrst, 'reload schema';
commit;
