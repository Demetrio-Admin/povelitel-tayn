-- Mobile rank, private mail threading and starter covens. Additive, after social v3.
begin;
do $$
begin
  if to_regprocedure('public.economy_social_rank()') is null then
    raise exception 'Apply story and social migrations before navigation v4';
  end if;
end $$;

create table economy_private.covens (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 3 and 36),
  description text not null check (char_length(description) between 1 and 200),
  emblem text not null check (emblem in ('moon', 'heather')),
  capacity integer not null check (capacity between 1 and 50),
  active boolean not null default true
);
-- Closed-test covens are system-led. There is deliberately no player-owned
-- leader slot to strand when someone leaves or deletes their account.
create table economy_private.coven_members (
  user_id uuid primary key references economy_private.social_profiles(user_id) on delete cascade,
  coven_id uuid not null references economy_private.covens(id),
  joined_at timestamptz not null default clock_timestamp()
);
create index economy_coven_members_coven_idx on economy_private.coven_members(coven_id, joined_at, user_id);
insert into economy_private.covens (id, name, description, emblem, capacity) values
 ('d05128a1-c10a-441f-9f41-d085cbf26401', 'Лунный круг', 'Для тех, кто ищет следы магии там, где остальные видят только тени.', 'moon', 20),
 ('d05128a1-c10a-441f-9f41-d085cbf26402', 'Вересковый союз', 'Травники и ремесленники, которые вместе возвращают жизнь старым усадьбам.', 'heather', 20);

-- Schema only: no API, feature off. Posts start pending, and any future read
-- surface must exclude them until moderation; no user can write directly.
create table economy_private.forum_boards (
  id integer generated always as identity primary key,
  slug text not null unique,
  title text not null check (char_length(title) between 1 and 80)
);
create table economy_private.forum_topics (
  id uuid primary key default gen_random_uuid(),
  board_id integer not null references economy_private.forum_boards(id),
  author_id uuid not null references economy_private.social_profiles(user_id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  state text not null default 'pending' check (state in ('pending', 'published', 'hidden')),
  locked boolean not null default false,
  created_at timestamptz not null default clock_timestamp()
);
create table economy_private.forum_posts (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references economy_private.forum_topics(id) on delete cascade,
  author_id uuid not null references economy_private.social_profiles(user_id) on delete cascade,
  body text not null check (char_length(body) between 1 and 3000),
  state text not null default 'pending' check (state in ('pending', 'published', 'hidden')),
  created_at timestamptz not null default clock_timestamp()
);
create index economy_forum_board_topics_idx on economy_private.forum_topics(board_id, created_at desc, id) where state = 'published';
create index economy_forum_topic_posts_idx on economy_private.forum_posts(topic_id, created_at, id) where state = 'published';

alter table economy_private.covens enable row level security;
alter table economy_private.coven_members enable row level security;
alter table economy_private.forum_boards enable row level security;
alter table economy_private.forum_topics enable row level security;
alter table economy_private.forum_posts enable row level security;
revoke all on economy_private.covens, economy_private.coven_members, economy_private.forum_boards,
 economy_private.forum_topics, economy_private.forum_posts from public, anon, authenticated, service_role;
revoke all on sequence economy_private.forum_boards_id_seq from public, anon, authenticated, service_role;

create function public.economy_social_features() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
 perform economy_private.owner_id();
 return jsonb_build_object('covens', true, 'forum', false);
end $$;

create function economy_private.coven_card(cid uuid, uid uuid, with_members boolean) returns jsonb
language sql stable set search_path = '' as $$
 select jsonb_build_object(
   'id', c.id, 'name', c.name, 'description', c.description, 'emblem', c.emblem, 'capacity', c.capacity,
   'member_count', stats.members, 'is_member', own.coven_id is not distinct from c.id,
   'joinable', c.active and own.user_id is null and stats.members < c.capacity
 ) || case when with_members then jsonb_build_object('members', (
   select coalesce(jsonb_agg(jsonb_build_object('nickname', f.nickname, 'public_id', p.player_id)
      order by m.joined_at, p.player_id), '[]'::jsonb)
   from economy_private.coven_members m
   join economy_private.social_profiles f on f.user_id = m.user_id
   join economy_private.players p on p.user_id = m.user_id and p.profile_visible
   where m.coven_id = c.id
 )) else '{}'::jsonb end
 from economy_private.covens c
 cross join lateral (select count(*) as members from economy_private.coven_members m where m.coven_id = c.id) stats
 left join economy_private.coven_members own on own.user_id = uid
 where c.id = cid and (c.active or own.coven_id = c.id);
$$;
revoke all on function economy_private.coven_card(uuid, uuid, boolean) from public, anon, authenticated, service_role;

create function public.economy_coven_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := economy_private.owner_id(); own_id uuid;
begin
 select m.coven_id into own_id from economy_private.coven_members m where m.user_id = uid;
 return jsonb_build_object('available', true, 'own_id', own_id, 'covens', (
   select coalesce(jsonb_agg(economy_private.coven_card(c.id, uid, false)
     order by (c.id is not distinct from own_id) desc, c.name, c.id), '[]'::jsonb)
   from economy_private.covens c where c.id in (
     select active_coven.id from economy_private.covens active_coven where active_coven.active or active_coven.id = own_id
     order by (active_coven.id is not distinct from own_id) desc, active_coven.name, active_coven.id limit 50
   )
 ));
end $$;

create function public.economy_coven_detail(coven_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := economy_private.owner_id(); card jsonb;
begin
 card := economy_private.coven_card($1, uid, true);
 if card is null then raise exception 'coven_not_found' using errcode = 'PT404'; end if;
 return card;
end $$;

create function public.economy_coven_join(coven_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := economy_private.owner_id(); current_id uuid; max_members integer;
begin
 -- Serialize same-player writes first, then all joins to the same coven.
 perform from economy_private.social_profiles f where f.user_id = uid for update;
 if not found then raise exception 'profile_required' using errcode = 'PT409'; end if;
 select m.coven_id into current_id from economy_private.coven_members m where m.user_id = uid;
 if current_id = $1 then return public.economy_coven_detail($1); end if;
 if current_id is not null then raise exception 'already_in_coven' using errcode = 'PT409'; end if;
 -- Touch the gate row so a REPEATABLE READ contender with a stale snapshot
 -- fails serialization instead of using an old membership count.
 update economy_private.covens c set capacity = c.capacity where c.id = $1 and c.active
 returning c.capacity into max_members;
 if not found then raise exception 'coven_not_found' using errcode = 'PT404'; end if;
 if (select count(*) from economy_private.coven_members m where m.coven_id = $1) >= max_members
 then raise exception 'coven_full' using errcode = 'PT409'; end if;
 insert into economy_private.coven_members(user_id, coven_id) values (uid, $1);
 return public.economy_coven_detail($1);
end $$;

create function public.economy_coven_leave(coven_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := economy_private.owner_id(); card jsonb;
begin
 perform from economy_private.social_profiles f where f.user_id = uid for update;
 if not found then raise exception 'profile_required' using errcode = 'PT409'; end if;
 card := public.economy_coven_detail($1);
 delete from economy_private.coven_members m where m.user_id = uid and m.coven_id = $1;
 -- A deactivated coven may still be left, without exposing it in the directory.
 return coalesce(economy_private.coven_card($1, uid, true),
   card || jsonb_build_object('is_member', false, 'joinable', false, 'members', '[]'::jsonb,
     'member_count', (select count(*) from economy_private.coven_members m where m.coven_id = $1)));
end $$;

create function public.economy_social_rank_v2() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := economy_private.owner_id();
begin
 return jsonb_build_object('mages', public.economy_social_rank(), 'me', (
   select jsonb_build_object('public_id', p.player_id, 'nickname', f.nickname, 'xp', p.xp,
     'rank', 1 + (select count(*) from economy_private.players q
       join economy_private.social_profiles g on g.user_id = q.user_id
       where q.profile_visible and q.xp > p.xp))
   from economy_private.players p join economy_private.social_profiles f on f.user_id = p.user_id
   where p.user_id = uid and p.profile_visible
 ), 'covens', (
   select coalesce(jsonb_agg(jsonb_build_object('id', ranked.id, 'name', ranked.name, 'emblem', ranked.emblem,
     'rank', ranked.place, 'xp', ranked.xp) order by ranked.xp desc, ranked.id), '[]'::jsonb)
   from (
     select totals.*, rank() over (order by totals.xp desc) as place from (
       select c.id, c.name, c.emblem, coalesce(sum(p.xp), 0) as xp
       from economy_private.covens c join economy_private.coven_members m on m.coven_id = c.id
       join economy_private.players p on p.user_id = m.user_id and p.profile_visible
       where c.active group by c.id
       order by xp desc, c.id limit 50
     ) totals
   ) ranked
 ));
end $$;

create index economy_social_mail_unread_idx on economy_private.social_mail(recipient_id) where read_at is null;

create function public.economy_social_mail_unread() returns integer
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := economy_private.owner_id();
begin
 return (select count(*) from economy_private.social_mail s
   where s.recipient_id = uid and s.read_at is null);
end $$;

create function public.economy_social_mail_v2() returns jsonb
language plpgsql stable security definer set search_path = '' set timezone = 'UTC' as $$
declare uid uuid := economy_private.owner_id();
begin
 return jsonb_build_object('unread', (select count(*) from economy_private.social_mail s
   where s.recipient_id = uid and s.read_at is null), 'letters', (
   select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'direction', m.direction, 'nickname', m.nickname,
     'counterpart_id', md5(uid::text || ':' || m.counterpart::text)::uuid, 'subject', m.subject, 'body', m.body, 'created_at', m.created_at,
     'read_at', m.read_at) order by m.created_at desc, m.id desc), '[]'::jsonb)
   from (
     (select s.id, 'inbox'::text as direction, s.sender_id as counterpart, s.sender_name as nickname, s.subject,
       s.body, s.created_at, s.read_at from economy_private.social_mail s where s.recipient_id = uid
       order by s.created_at desc, s.id desc limit 50)
     union all
     (select s.id, 'outbox', s.recipient_id, s.recipient_name, s.subject, s.body, s.created_at, null::timestamptz
       from economy_private.social_mail s where s.sender_id = uid order by s.created_at desc, s.id desc limit 50)
   ) m
 ));
end $$;

-- Reply to a historical letter by its owner-checked account identity, never
-- by a display name that could have changed hands since this letter was sent.
create function public.economy_social_mail_reply(message_id uuid, subject text, body text) returns jsonb
language plpgsql security definer set search_path = '' set timezone = 'UTC' as $$
declare
 uid uuid := economy_private.owner_id();
 target_id uuid;
 heading text := economy_private.social_text($2, 80, false);
 contents text := economy_private.social_text($3, 800, true);
 sender text;
 receiver_name text;
 m economy_private.social_mail%rowtype;
begin
 select case when s.sender_id = uid then s.recipient_id else s.sender_id end
 into target_id from economy_private.social_mail s
 where s.id = $1 and (s.sender_id = uid or s.recipient_id = uid);
 if not found then raise exception 'message_not_found' using errcode = 'PT404'; end if;
 if heading is null then raise exception 'invalid_subject' using errcode = '22023'; end if;
 if contents is null then raise exception 'invalid_body' using errcode = '22023'; end if;
 update economy_private.social_profiles f
   set mail_next_at = clock_timestamp() + interval '10 seconds'
   where f.user_id = uid and f.mail_next_at <= clock_timestamp()
   returning f.nickname into sender;
 if not found then raise exception 'mail_rate_limit' using errcode = 'PT429'; end if;
 select f.nickname into receiver_name
   from economy_private.social_profiles f join economy_private.players p on p.user_id = f.user_id
   where f.user_id = target_id and f.accept_mail and p.profile_visible;
 if not found then raise exception 'recipient_unavailable' using errcode = 'PT409'; end if;

 insert into economy_private.social_mail(sender_id, recipient_id, sender_name, recipient_name, subject, body)
   values (uid, target_id, sender, receiver_name, heading, contents) returning * into m;
 return jsonb_build_object(
   'id', m.id, 'direction', 'outbox', 'nickname', m.recipient_name, 'subject', m.subject,
   'body', m.body, 'created_at', m.created_at, 'read_at', null
 );
end $$;

revoke all on function public.economy_social_features(), public.economy_coven_list(), public.economy_coven_detail(uuid),
 public.economy_coven_join(uuid), public.economy_coven_leave(uuid), public.economy_social_rank_v2(),
 public.economy_social_mail_v2(), public.economy_social_mail_unread(),
 public.economy_social_mail_reply(uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function public.economy_social_features(), public.economy_coven_list(), public.economy_coven_detail(uuid),
 public.economy_coven_join(uuid), public.economy_coven_leave(uuid), public.economy_social_rank_v2(),
 public.economy_social_mail_v2(), public.economy_social_mail_unread(),
 public.economy_social_mail_reply(uuid, text, text) to authenticated;
notify pgrst, 'reload schema';
commit;
