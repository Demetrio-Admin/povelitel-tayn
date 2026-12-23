-- Long play: verified progress no longer has to fit into one ledger.
-- When a ledger grows long, the economy-progress Edge function stores its own
-- verified state after the oldest events (`base`) and moves those events to an
-- append-only archive. Nothing is deleted: archive + history is the full ledger.
-- Apply after 006. The 006 functions stay for the previous Edge build; they
-- refuse rows that already have a snapshot instead of misreading them.
begin;

do $guard$
begin
  if to_regclass('economy_private.progress') is null then
    raise exception 'Install migration 006 first';
  end if;
  if to_regclass('economy_private.progress_archive') is not null then
    raise exception 'Progress snapshots are already installed';
  end if;
end
$guard$;

-- `events` stays the total number of verified events of the game.
alter table economy_private.progress
  drop constraint progress_events_check,
  drop constraint progress_check,
  add column base_events integer not null default 0 check (base_events >= 0),
  -- The game state after the first base_events events. Text, not jsonb: the
  -- rules must read back exactly the bytes they wrote.
  add column base text,
  add constraint progress_events_check check (events >= 1),
  add constraint progress_check check (base_events + jsonb_array_length(history) = events),
  add constraint progress_base_check check ((base is null) = (base_events = 0));

create table economy_private.progress_archive (
  owner_id uuid not null references economy_private.progress(owner_id) on delete cascade,
  from_event integer not null check (from_event >= 0),
  history jsonb not null check (jsonb_typeof(history) = 'array' and jsonb_array_length(history) > 0),
  archived_at timestamptz not null default clock_timestamp(),
  primary key (owner_id, from_event)
);
alter table economy_private.progress_archive enable row level security;
revoke all on economy_private.progress_archive from public, anon, authenticated, service_role;

-- The player's own record in the shape of a local save.
create or replace function public.economy_progress_read() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := economy_private.owner_id(); p economy_private.progress; legacy jsonb;
begin
  select * into p from economy_private.progress g where g.owner_id = uid;
  if found then
    return jsonb_build_object('revision', p.revision,
      'snapshot', jsonb_build_object('version', p.version, 'now', p.last_event_at, 'history', p.history),
      'base', p.base, 'base_events', p.base_events,
      'verified', economy_private.progress_verified(p));
  end if;
  select s.snapshot into legacy from economy_private.story_saves s where s.owner_id = uid;
  return jsonb_build_object('revision', 0, 'snapshot', legacy, 'legacy', legacy is not null, 'verified', null);
end
$$;

-- Previous Edge build: whole ledgers only.
create or replace function public.economy_progress_load(p_owner uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p economy_private.progress;
begin
  if p_owner is null or not exists (select from auth.users u where u.id = p_owner) then
    raise exception 'unknown_player' using errcode = 'PT404';
  end if;
  select * into p from economy_private.progress g where g.owner_id = p_owner;
  if not found then return jsonb_build_object('revision', 0, 'history', '[]'::jsonb); end if;
  if p.base is not null then raise exception 'snapshot_required' using errcode = 'PT409'; end if;
  return jsonb_build_object('revision', p.revision, 'version', p.version, 'history', p.history,
    'committed_at', (extract(epoch from p.committed_at) * 1000)::bigint,
    'import_until', (extract(epoch from p.import_until) * 1000)::bigint);
end
$$;

create function public.economy_progress_load_v2(p_owner uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p economy_private.progress;
begin
  if p_owner is null or not exists (select from auth.users u where u.id = p_owner) then
    raise exception 'unknown_player' using errcode = 'PT404';
  end if;
  select * into p from economy_private.progress g where g.owner_id = p_owner;
  if not found then return jsonb_build_object('revision', 0, 'history', '[]'::jsonb); end if;
  return jsonb_build_object('revision', p.revision, 'version', p.version, 'history', p.history,
    'base', p.base, 'base_events', p.base_events, 'test_bank', p.test_bank,
    'committed_at', (extract(epoch from p.committed_at) * 1000)::bigint,
    'import_until', (extract(epoch from p.import_until) * 1000)::bigint);
end
$$;

-- Edge only. The verifier sends the newly accepted events; stored events are
-- appended to and never replaced. With p_folded > 0 the oldest stored events
-- move to the archive and p_base is the verified state after them.
create function public.economy_progress_commit_v2(p_owner uuid, p_expected bigint, p_version integer,
    p_added jsonb, p_folded integer, p_base text, p_summary jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  old economy_private.progress;
  whole jsonb;
  n integer;
  start integer;
  next_revision bigint;
  v_import timestamptz;
  contract_xp integer;
begin
  if p_owner is null or not exists (select from auth.users u where u.id = p_owner) then
    raise exception 'unknown_player' using errcode = 'PT404';
  end if;
  if p_expected is null or p_expected < 0 or p_version is null or p_version < 1
      or jsonb_typeof(p_added) is distinct from 'array' or jsonb_typeof(p_summary) is distinct from 'object'
      or p_folded is null or p_folded < 0 or (p_folded = 0) is distinct from (p_base is null)
      or octet_length(coalesce(p_base, '')) > 1000000 or pg_column_size(p_added) > 2000000 then
    raise exception 'invalid_progress' using errcode = '22023';
  end if;

  select * into old from economy_private.progress g where g.owner_id = p_owner for update;
  if coalesce(old.revision, 0) <> p_expected then
    raise exception 'stale_progress' using errcode = 'PT409';
  end if;
  start := coalesce(old.base_events, 0);
  whole := coalesce(old.history, '[]'::jsonb) || p_added;
  n := jsonb_array_length(whole);
  if jsonb_array_length(p_added) < 1 or p_folded >= n
      or jsonb_typeof(whole -> (n - 1) -> 'now') is distinct from 'number'
      or (p_summary ->> 'events')::integer is distinct from start + n
      or (p_folded > 0 and jsonb_typeof(p_base::jsonb -> 'stage') is distinct from 'string') then
    raise exception 'invalid_progress' using errcode = '22023';
  end if;

  if old.owner_id is null then
    v_import := case when jsonb_typeof(p_summary -> 'import_until') = 'number'
      then to_timestamp((p_summary ->> 'import_until')::double precision / 1000) end;
    begin
      insert into economy_private.progress(owner_id, revision, version, history, events, last_event_at, import_until,
          coins, sapphires, xp, stage, test_bank)
      values (p_owner, 1, p_version, whole, n, (whole -> (n - 1) ->> 'now')::bigint, v_import,
        (p_summary ->> 'coins')::integer, (p_summary ->> 'sapphires')::integer, (p_summary ->> 'xp')::integer,
        p_summary ->> 'stage', (p_summary ->> 'test_bank')::integer)
      returning revision into next_revision;
    exception when unique_violation then
      -- Two first uploads raced: the other one won revision 1.
      raise exception 'stale_progress' using errcode = 'PT409';
    end;
  else
    update economy_private.progress g set revision = g.revision + 1, version = p_version, history = whole,
      events = start + n, last_event_at = (whole -> (n - 1) ->> 'now')::bigint, committed_at = clock_timestamp(),
      coins = (p_summary ->> 'coins')::integer, sapphires = (p_summary ->> 'sapphires')::integer,
      xp = (p_summary ->> 'xp')::integer, stage = p_summary ->> 'stage',
      test_bank = (p_summary ->> 'test_bank')::integer
    where g.owner_id = p_owner returning g.revision into next_revision;
  end if;

  if p_folded > 0 then
    insert into economy_private.progress_archive(owner_id, from_event, history)
    select p_owner, start, jsonb_agg(e.value order by e.ord)
    from jsonb_array_elements(whole) with ordinality e(value, ord) where e.ord <= p_folded;
    update economy_private.progress g set base = p_base, base_events = start + p_folded,
      history = (select jsonb_agg(e.value order by e.ord)
        from jsonb_array_elements(whole) with ordinality e(value, ord) where e.ord > p_folded)
    where g.owner_id = p_owner;
  end if;

  insert into economy_private.players(user_id) values (p_owner) on conflict (user_id) do nothing;
  select coalesce(sum(d.xp), 0) into contract_xp from economy_private.deliveries d where d.user_id = p_owner;
  update economy_private.players p set xp = contract_xp + (p_summary ->> 'xp')::integer where p.user_id = p_owner;
  return next_revision;
end
$$;

revoke all on function public.economy_progress_load_v2(uuid),
  public.economy_progress_commit_v2(uuid, bigint, integer, jsonb, integer, text, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.economy_progress_load_v2(uuid),
  public.economy_progress_commit_v2(uuid, bigint, integer, jsonb, integer, text, jsonb) to service_role;
notify pgrst, 'reload schema';
commit;
