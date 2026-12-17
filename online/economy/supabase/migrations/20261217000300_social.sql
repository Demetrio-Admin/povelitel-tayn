-- Social surfaces for the isolated online economy test project.
-- Apply once after 20261217000100 and 20261217000200, with the same migration owner.
-- Private checkpoints, test-currency balances and auth metadata are not public data.
begin;

-- Deliberately independent of DB locale (including C and locales with Turkish I).
-- Accept the Russian alphabet including Ё and ASCII Latin/digits. Spaces in
-- display names are normalized; key comparison is always case insensitive.
create function economy_private.social_name_key(value text) returns text
language sql immutable strict set search_path = '' as $$
  select translate(value,
    'ABCDEFGHIJKLMNOPQRSTUVWXYZАБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ',
    'abcdefghijklmnopqrstuvwxyzабвгдеёжзийклмнопрстуфхцчшщъыьэюя');
$$;

create function economy_private.social_name(value text, is_prefix boolean) returns text
language sql immutable strict set search_path = '' as $$
  select case
    when value collate pg_catalog."C" ~
      '^[A-Za-zА-Яа-яЁё0-9]+( [A-Za-zА-Яа-яЁё0-9]+)*$'
      and char_length(value) between (case when is_prefix then 1 else 3 end) and 24
    then value
    when is_prefix and value = '' then ''
  end
  from (
    select regexp_replace(btrim($1), ' +', ' ', 'g') as value where char_length($1) <= 80
  ) t;
$$;

-- Stored as plain text, never HTML. Keep line breaks in letters only.
create function economy_private.social_text(raw text, max_chars integer, multiline boolean) returns text
language sql immutable strict set search_path = '' as $$
  select case when char_length(cleaned) between 1 and max_chars
    and (case when multiline then replace(cleaned, E'\n', '') else cleaned end)
          collate pg_catalog."C" !~ '[[:cntrl:]]'
    then cleaned end
  from (
    select case when multiline then btrim(replace(raw, E'\r\n', E'\n'), E' \n')
                 else btrim(raw) end as cleaned
    where char_length(raw) <= max_chars + 80
  ) t;
$$;

create table economy_private.social_profiles (
  user_id uuid primary key references economy_private.players(user_id) on delete cascade,
  nickname text not null check (economy_private.social_name(nickname, false) is not distinct from nickname),
  nickname_key text collate pg_catalog."C" generated always as (economy_private.social_name_key(nickname)) stored unique,
  accept_mail boolean not null default false,
  chat_next_at timestamptz not null default '-infinity',
  mail_next_at timestamptz not null default '-infinity'
);

create table economy_private.social_chat (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references economy_private.social_profiles(user_id) on delete cascade,
  author_name text not null,
  body text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default clock_timestamp()
);
create index social_chat_author_idx on economy_private.social_chat(author_id);
create index social_chat_feed_idx on economy_private.social_chat(created_at desc, id desc);

create table economy_private.social_mail (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references economy_private.social_profiles(user_id) on delete cascade,
  recipient_id uuid not null references economy_private.social_profiles(user_id) on delete cascade,
  sender_name text not null,
  recipient_name text not null,
  subject text not null check (char_length(subject) between 1 and 80),
  body text not null check (char_length(body) between 1 and 800),
  created_at timestamptz not null default clock_timestamp(),
  read_at timestamptz check (read_at >= created_at),
  check (sender_id <> recipient_id)
);
create index social_mail_inbox_idx on economy_private.social_mail(recipient_id, created_at desc, id desc);
create index social_mail_outbox_idx on economy_private.social_mail(sender_id, created_at desc, id desc);
create index economy_players_social_rank_idx on economy_private.players(xp desc, player_id) where profile_visible;

-- No direct reads or writes even if the private schema is accidentally exposed.
alter table economy_private.social_profiles enable row level security;
alter table economy_private.social_chat enable row level security;
alter table economy_private.social_mail enable row level security;
revoke all on economy_private.social_profiles, economy_private.social_chat, economy_private.social_mail
  from public, anon, authenticated, service_role;
revoke all on function economy_private.social_name_key(text), economy_private.social_name(text, boolean),
  economy_private.social_text(text, integer, boolean) from public, anon, authenticated, service_role;

create function public.economy_social_profile() returns jsonb
language plpgsql stable security definer set search_path = '' set timezone = 'UTC' as $$
declare uid uuid := economy_private.owner_id();
begin
  return (
    select jsonb_build_object(
      'public_id', p.player_id, 'nickname', f.nickname, 'visible', p.profile_visible,
      'accept_mail', f.accept_mail, 'joined_at', p.created_at,
      'coins', p.coins, 'xp', p.xp, 'achievements', c.achievements
    )
    from economy_private.social_profiles f
    join economy_private.players p on p.user_id = f.user_id
    join economy_private.profile_cards c on c.player_id = p.player_id
    where f.user_id = uid
  );
end
$$;

create function public.economy_social_profile_save(nickname text, visible boolean, accept_mail boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := economy_private.owner_id();
  display_name text := economy_private.social_name($1, false);
begin
  if display_name is null then raise exception 'invalid_nickname' using errcode = '22023'; end if;
  if $2 is null or $3 is null then raise exception 'invalid_profile_options' using errcode = '22023'; end if;
  insert into economy_private.players(user_id) values (uid) on conflict (user_id) do nothing;
  -- Same ordering as the economic commands. No changes to the wallet or its revision.
  update economy_private.players p set profile_visible = $2 where p.user_id = uid;
  begin
    insert into economy_private.social_profiles(user_id, nickname, accept_mail)
      values (uid, display_name, $3)
      on conflict (user_id) do update set nickname = excluded.nickname, accept_mail = excluded.accept_mail;
  exception when unique_violation then
    raise exception 'nickname_taken' using errcode = '23505';
  end;
  return public.economy_social_profile();
end
$$;

create function public.economy_social_directory(query text) returns jsonb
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
      where p.profile_visible and f.nickname_key like term || '%'
      order by f.nickname_key limit 20
    ) d
  );
end
$$;

create function public.economy_social_chat() returns jsonb
language plpgsql stable security definer set search_path = '' set timezone = 'UTC' as $$
begin
  perform economy_private.owner_id();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'nickname', m.author_name, 'body', m.body, 'created_at', m.created_at
    ) order by m.created_at, m.id), '[]'::jsonb)
    from (
      select id, author_name, body, created_at from economy_private.social_chat
      order by created_at desc, id desc limit 50
    ) m
  );
end
$$;

create function public.economy_social_chat_send(body text) returns jsonb
language plpgsql security definer set search_path = '' set timezone = 'UTC' as $$
declare
  uid uuid := economy_private.owner_id();
  contents text := economy_private.social_text($1, 300, false);
  sender text;
  m economy_private.social_chat%rowtype;
begin
  if contents is null then raise exception 'invalid_body' using errcode = '22023'; end if;
  if not exists (select from economy_private.social_profiles f where f.user_id = uid) then
    raise exception 'profile_required' using errcode = 'PT409';
  end if;
  -- Atomic compare/update under the sender's row lock. Tabs share their limit.
  update economy_private.social_profiles f
    set chat_next_at = clock_timestamp() + interval '3 seconds'
    where f.user_id = uid and f.chat_next_at <= clock_timestamp()
    returning f.nickname into sender;
  if not found then raise exception 'chat_rate_limit' using errcode = 'PT429'; end if;
  -- A nickname is intentionally public on a chat post, regardless of directory settings.
  insert into economy_private.social_chat(author_id, author_name, body)
    values (uid, sender, contents) returning * into m;
  return jsonb_build_object('id', m.id, 'nickname', m.author_name, 'body', m.body, 'created_at', m.created_at);
end
$$;

create function public.economy_social_mail() returns jsonb
language plpgsql stable security definer set search_path = '' set timezone = 'UTC' as $$
declare uid uuid := economy_private.owner_id();
begin
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'direction', m.direction, 'nickname', m.nickname, 'subject', m.subject,
      'body', m.body, 'created_at', m.created_at, 'read_at', m.read_at
    ) order by m.created_at desc, m.id desc), '[]'::jsonb)
    from (
      (select id, 'inbox'::text as direction, sender_name as nickname, subject, body, created_at, read_at
       from economy_private.social_mail where recipient_id = uid
       order by created_at desc, id desc limit 50)
      union all
      (select id, 'outbox', recipient_name, subject, body, created_at, null::timestamptz
       from economy_private.social_mail where sender_id = uid
       order by created_at desc, id desc limit 50)
    ) m
  );
end
$$;

create function public.economy_social_mail_send(recipient text, subject text, body text) returns jsonb
language plpgsql security definer set search_path = '' set timezone = 'UTC' as $$
declare
  uid uuid := economy_private.owner_id();
  receiver_key text := economy_private.social_name_key(economy_private.social_name($1, false));
  heading text := economy_private.social_text($2, 80, false);
  contents text := economy_private.social_text($3, 800, true);
  sender text;
  receiver economy_private.social_profiles%rowtype;
  m economy_private.social_mail%rowtype;
begin
  if heading is null then raise exception 'invalid_subject' using errcode = '22023'; end if;
  if contents is null then raise exception 'invalid_body' using errcode = '22023'; end if;
  if not exists (select from economy_private.social_profiles f where f.user_id = uid) then
    raise exception 'profile_required' using errcode = 'PT409';
  end if;
  update economy_private.social_profiles f
    set mail_next_at = clock_timestamp() + interval '10 seconds'
    where f.user_id = uid and f.mail_next_at <= clock_timestamp()
    returning f.nickname into sender;
  if not found then raise exception 'mail_rate_limit' using errcode = 'PT429'; end if;

  select f.* into receiver
    from economy_private.social_profiles f
    join economy_private.players p on p.user_id = f.user_id
    where f.nickname_key = receiver_key and f.accept_mail and p.profile_visible and f.user_id <> uid;
  if not found then raise exception 'recipient_unavailable' using errcode = 'PT409'; end if;

  -- Both name snapshots intentionally omit personal details. A failed
  -- insert rolls back the throttle above, too.
  insert into economy_private.social_mail(sender_id, recipient_id, sender_name, recipient_name, subject, body)
    values (uid, receiver.user_id, sender, receiver.nickname, heading, contents) returning * into m;
  return jsonb_build_object(
    'id', m.id, 'direction', 'outbox', 'nickname', m.recipient_name, 'subject', m.subject,
    'body', m.body, 'created_at', m.created_at, 'read_at', null
  );
end
$$;

create function public.economy_social_mail_read(message_id uuid) returns jsonb
language plpgsql security definer set search_path = '' set timezone = 'UTC' as $$
declare uid uuid := economy_private.owner_id(); m economy_private.social_mail%rowtype;
begin
  update economy_private.social_mail r
    set read_at = greatest(r.created_at, clock_timestamp())
    where r.id = $1 and r.recipient_id = uid and r.read_at is null
    returning * into m;
  if not found then
    -- Exact replay returns original read_at, including concurrent reads.
    select r.* into m from economy_private.social_mail r where r.id = $1 and r.recipient_id = uid;
    if not found then raise exception 'message_not_found' using errcode = 'PT404'; end if;
  end if;
  return jsonb_build_object(
    'id', m.id, 'direction', 'inbox', 'nickname', m.sender_name, 'subject', m.subject,
    'body', m.body, 'created_at', m.created_at, 'read_at', m.read_at
  );
end
$$;

create function public.economy_social_rank() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform economy_private.owner_id();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'public_id', r.player_id, 'nickname', r.nickname, 'rank', r.place, 'xp', r.xp
    ) order by r.xp desc, r.player_id), '[]'::jsonb)
    from (
      select t.*, rank() over (order by t.xp desc) as place from (
        select p.player_id, f.nickname, p.xp
        from economy_private.players p
        join economy_private.social_profiles f on f.user_id = p.user_id
        where p.profile_visible
        order by p.xp desc, p.player_id limit 50
      ) t
    ) r
  );
end
$$;

revoke all on function
  public.economy_social_profile(), public.economy_social_profile_save(text, boolean, boolean),
  public.economy_social_directory(text), public.economy_social_chat(), public.economy_social_chat_send(text),
  public.economy_social_mail(), public.economy_social_mail_send(text, text, text),
  public.economy_social_mail_read(uuid), public.economy_social_rank()
  from public, anon, authenticated, service_role;
grant execute on function
  public.economy_social_profile(), public.economy_social_profile_save(text, boolean, boolean),
  public.economy_social_directory(text), public.economy_social_chat(), public.economy_social_chat_send(text),
  public.economy_social_mail(), public.economy_social_mail_send(text, text, text),
  public.economy_social_mail_read(uuid), public.economy_social_rank()
  to authenticated;
notify pgrst, 'reload schema';
commit;
