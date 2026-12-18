-- Additive, only for the isolated economy project after migrations 001–004.
begin;

do $$
begin
  if to_regprocedure('public.economy_social_features()') is null then
    raise exception 'Apply online economy migrations 001–004 first';
  end if;
end $$;

-- Existing display names, including spaces, stay valid. Underscores become
-- available for new nicknames, as in the original game.
create or replace function economy_private.social_name(value text, is_prefix boolean) returns text
language sql immutable strict set search_path = '' as $$
  select case
    when value collate pg_catalog."C" ~
      '^[A-Za-zА-Яа-яЁё0-9_]+( [A-Za-zА-Яа-яЁё0-9_]+)*$'
      and char_length(value) between (case when is_prefix then 1 else 3 end) and 24
    then value
    when is_prefix and value = '' then ''
  end
  from (
    select regexp_replace(btrim($1), ' +', ' ', 'g') as value where char_length($1) <= 80
  ) t;
$$;

create function economy_private.account_name(value text) returns text
language sql immutable strict set search_path = '' as $$
  select case when char_length(value) between 3 and 20
    and value collate pg_catalog."C" ~ '^[A-Za-zА-Яа-яЁё0-9_]+$'
    and (value collate pg_catalog."C" ~ '[A-Za-z]') <> (value collate pg_catalog."C" ~ '[А-Яа-яЁё]')
    then value end
  from (select btrim($1) as value) t;
$$;
alter table economy_private.social_profiles add column nickname_locked boolean not null default false;

create function economy_private.lock_account_nickname() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.nickname_locked and (new.nickname is distinct from old.nickname or not new.nickname_locked) then
    raise exception 'nickname_locked' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger economy_lock_account_nickname before update on economy_private.social_profiles
for each row execute function economy_private.lock_account_nickname();

-- GoTrue writes admin app_metadata during its create-user transaction, after
-- the initial row INSERT in current versions. Only the trusted metadata marker
-- (never raw_user_meta_data) can bind a nickname. The existing unique index
-- serializes competing claims, including ordinary legacy display names.
create function economy_private.bind_account_nickname() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  nick text;
begin
  if new.raw_app_meta_data->>'economy_nickname_account' is distinct from 'v1' then return new; end if;
  if tg_op='UPDATE' then
    if old.raw_app_meta_data->>'economy_nickname_account' = 'v1' then return new; end if;
  end if;
  nick := economy_private.account_name(new.raw_app_meta_data->>'economy_nickname');
  if nick is null or new.email is null or new.email collate pg_catalog."C" !~ '^[a-f0-9]{32}@economy-accounts[.]invalid$' then
    raise exception 'invalid_nickname_account' using errcode = '22023';
  end if;
  insert into economy_private.players(user_id,profile_visible) values (new.id,true);
  insert into economy_private.social_profiles(user_id,nickname,nickname_locked) values (new.id,nick,true);
  return new;
end $$;
create trigger economy_bind_account_nickname after insert or update of raw_app_meta_data on auth.users
for each row execute function economy_private.bind_account_nickname();

create or replace function public.economy_social_profile() returns jsonb
language plpgsql stable security definer set search_path = '' set timezone = 'UTC' as $$
declare uid uuid := economy_private.owner_id();
begin
  return (
    select jsonb_build_object(
      'public_id', p.player_id, 'nickname', f.nickname, 'visible', p.profile_visible,
      'accept_mail', f.accept_mail, 'joined_at', p.created_at,
      'coins', p.coins, 'xp', p.xp, 'achievements', c.achievements,
      'nickname_locked', f.nickname_locked
    )
    from economy_private.social_profiles f
    join economy_private.players p on p.user_id = f.user_id
    join economy_private.profile_cards c on c.player_id = p.player_id
    where f.user_id = uid
  );
end $$;

create or replace function public.economy_social_directory(query text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  term text := economy_private.social_name_key(economy_private.social_name($1, true));
begin
  perform economy_private.owner_id();
  if term is null then raise exception 'invalid_query' using errcode = '22023'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'public_id', d.player_id, 'nickname', d.nickname, 'xp', d.xp
    ) order by d.nickname_key), '[]'::jsonb)
    from (
      select p.player_id, f.nickname, f.nickname_key, p.xp
      from economy_private.social_profiles f
      join economy_private.players p on p.user_id = f.user_id
      where p.profile_visible and starts_with(f.nickname_key, term)
      order by f.nickname_key limit 20
    ) d
  );
end $$;

-- Not a public identity directory. Service role only; legacy account
-- addresses are never returned, even to this resolver.
create function public.economy_account_candidate(target text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select jsonb_build_object('taken',true,'id',u.id,'email',u.email)
    from economy_private.social_profiles f
    left join auth.users u on u.id=f.user_id and f.nickname_locked
      and u.email collate pg_catalog."C" ~ '^[a-f0-9]{32}@economy-accounts[.]invalid$'
    where f.nickname_key=economy_private.social_name_key(economy_private.account_name($1))
  ),jsonb_build_object('taken',false));
$$;

-- Small permanent footprint (two rows), separate budgets for the closed lab.
-- This is a circuit breaker in addition to Supabase Auth's gateway limits,
-- not a replacement for production per-client abuse protection.
create table economy_private.account_budgets (
  name text primary key,
  since timestamptz not null,
  used integer not null check (used>0)
);
alter table economy_private.account_budgets enable row level security;
revoke all on table economy_private.account_budgets from public, anon, authenticated, service_role;
create function public.economy_account_gate(operation text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare
  ts timestamptz := clock_timestamp();
  cutoff timestamptz;
  cap integer;
  accepted boolean;
begin
  case $1
    when 'register' then cutoff := ts-interval '10 minutes'; cap := 12;
    when 'login' then cutoff := ts-interval '1 minute'; cap := 120;
    else return false;
  end case;
  insert into economy_private.account_budgets as b(name,since,used) values ($1,ts,1)
  on conflict (name) do update
    set since=case when b.since<=cutoff then ts else b.since end,
        used=case when b.since<=cutoff then 1 else b.used+1 end
  where b.since<=cutoff or b.used<cap
  returning true into accepted;
  return coalesce(accepted,false);
end $$;

revoke all on function economy_private.account_name(text), economy_private.lock_account_nickname(),
  economy_private.bind_account_nickname() from public, anon, authenticated, service_role;
revoke all on function public.economy_account_candidate(text), public.economy_account_gate(text)
  from public, anon, authenticated, service_role;
grant execute on function public.economy_account_candidate(text), public.economy_account_gate(text) to service_role;
notify pgrst, 'reload schema';
commit;
