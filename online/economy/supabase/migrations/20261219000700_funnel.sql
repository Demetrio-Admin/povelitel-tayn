-- Anonymous play funnel for the online economy game.
-- Each browser keeps a random install id; it is not the account id, the
-- nickname or the save. The game reports when an install first reaches a
-- step of the opening, and that it was opened on a given day. Nothing else.
-- Browsers may only add marks; reading is for the owner in SQL Editor:
--   select * from public.economy_funnel_report(30);
--   select * from public.economy_funnel_retention(30);
-- Apply after 001. Independent of 002–006.
begin;

do $guard$
begin
  if to_regnamespace('economy_private') is null then
    raise exception 'Install migration 001 first';
  end if;
  if to_regclass('economy_private.funnel_marks') is not null then
    raise exception 'The play funnel is already installed';
  end if;
end
$guard$;

-- Ordered opening steps. 'open' is the only step stored once per day.
create table economy_private.funnel_steps (
  ord smallint primary key,
  step text not null unique,
  label text not null
);
insert into economy_private.funnel_steps(ord, step, label) values
  (1,  'open',       'Открыли игру'),
  (2,  'start',      'Выбрали героя и начали'),
  (3,  'intro',      'Досмотрели вступление'),
  (4,  'first_task', 'Первое действие в хижине'),
  (5,  'fire',       'Первая магия (Огонь)'),
  (6,  'robin',      'Спасли малиновку'),
  (7,  'order1',     'Первый платный заказ'),
  (8,  'story4',     'Четыре сюжетных заказа'),
  (9,  'spring',     'Пробудили родник'),
  (10, 'expansion',  'Вышли за пределы поляны'),
  (11, 'purchase',   'Первая покупка улучшения'),
  (12, 'account',    'Вошли или зарегистрировались');
alter table economy_private.funnel_steps enable row level security;
revoke all on economy_private.funnel_steps from public, anon, authenticated, service_role;

create table economy_private.funnel_marks (
  install_id uuid not null,
  step text not null references economy_private.funnel_steps(step),
  -- Game day (UTC+5, as in the game's own daily reset).
  day date not null,
  marked_at timestamptz not null default clock_timestamp(),
  -- Time from the install's first open, by the browser's clock.
  since_install_ms bigint check (since_install_ms between 0 and 34560000000),
  hero text check (hero in ('witch', 'warlock')),
  viewport text check (viewport ~ '^[0-9]{3,4}x[0-9]{3,4}$'),
  build text check (build ~ '^[A-Za-z0-9._-]{1,40}$'),
  primary key (install_id, step, day)
);
-- Every step except 'open' is stored once per install.
create unique index funnel_marks_once on economy_private.funnel_marks(install_id, step) where step <> 'open';
create index funnel_marks_by_day on economy_private.funnel_marks(day, step);
alter table economy_private.funnel_marks enable row level security;
revoke all on economy_private.funnel_marks from public, anon, authenticated, service_role;

create function economy_private.funnel_day(at timestamptz) returns date
language sql immutable set search_path = '' as $$
  select ((at at time zone 'UTC') + interval '5 hours')::date
$$;
revoke all on function economy_private.funnel_day(timestamptz) from public, anon, authenticated, service_role;

-- Returns true when a new mark was stored, false for a repeat or an install
-- over its budget. Invalid input is an error (22023); the game ignores it.
create function public.economy_funnel_mark(p_install uuid, p_step text, p_since_ms bigint default null,
  p_hero text default null, p_viewport text default null, p_build text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  stored integer;
begin
  if p_install is null or p_step is null
    or not exists (select 1 from economy_private.funnel_steps s where s.step = p_step)
    or (p_since_ms is not null and p_since_ms not between 0 and 34560000000)
    or (p_hero is not null and p_hero not in ('witch', 'warlock'))
    or (p_viewport is not null and p_viewport !~ '^[0-9]{3,4}x[0-9]{3,4}$')
    or (p_build is not null and p_build !~ '^[A-Za-z0-9._-]{1,40}$') then
    raise exception 'invalid_funnel_mark' using errcode = '22023';
  end if;
  -- 11 steps plus at most a year of daily opens; anything above is noise.
  if (select count(*) from economy_private.funnel_marks m where m.install_id = p_install) >= 400 then
    return false;
  end if;
  insert into economy_private.funnel_marks(install_id, step, day, since_install_ms, hero, viewport, build)
  values (p_install, p_step, economy_private.funnel_day(clock_timestamp()), p_since_ms, p_hero, p_viewport, p_build)
  on conflict do nothing;
  get diagnostics stored = row_count;
  return stored = 1;
end
$$;

-- Installs whose first open falls within the last p_days days, step by step.
create function public.economy_funnel_report(p_days integer default 30)
returns table(ord smallint, step text, label text, installs bigint, of_opened numeric,
  of_previous numeric, median_minutes numeric)
language sql stable security definer set search_path = '' as $$
  with cohort as (
    select m.install_id from economy_private.funnel_marks m
    where m.step = 'open'
    group by m.install_id
    having min(m.day) > economy_private.funnel_day(clock_timestamp()) - greatest(p_days, 1)
  ), counts as (
    select s.ord, s.step, s.label,
      count(distinct m.install_id) as installs,
      percentile_cont(0.5) within group (order by m.since_install_ms) / 60000.0 as median_minutes
    from economy_private.funnel_steps s
    left join economy_private.funnel_marks m on m.step = s.step and m.install_id in (select install_id from cohort)
    group by s.ord, s.step, s.label
  )
  select c.ord, c.step, c.label, c.installs,
    round(100.0 * c.installs / nullif(first_value(c.installs) over (order by c.ord), 0), 1),
    round(100.0 * c.installs / nullif(lag(c.installs) over (order by c.ord), 0), 1),
    round(c.median_minutes::numeric, 1)
  from counts c order by c.ord
$$;

-- Returning players: of installs first opened at least N days ago, how many
-- opened the game again exactly N days later, and at any time within 7 days.
create function public.economy_funnel_retention(p_days integer default 30)
returns table(first_day date, installs bigint, day1 bigint, day3 bigint, day7 bigint, within7 bigint)
language sql stable security definer set search_path = '' as $$
  with firsts as (
    select m.install_id, min(m.day) as first_day from economy_private.funnel_marks m
    where m.step = 'open' group by m.install_id
    having min(m.day) > economy_private.funnel_day(clock_timestamp()) - greatest(p_days, 1)
  ), opens as (
    select f.first_day, f.install_id, m.day - f.first_day as after
    from firsts f join economy_private.funnel_marks m on m.install_id = f.install_id and m.step = 'open'
  )
  select f.first_day, count(distinct f.install_id),
    count(distinct o.install_id) filter (where o.after = 1),
    count(distinct o.install_id) filter (where o.after = 3),
    count(distinct o.install_id) filter (where o.after = 7),
    count(distinct o.install_id) filter (where o.after between 1 and 7)
  from firsts f left join opens o on o.install_id = f.install_id
  group by f.first_day order by f.first_day
$$;

revoke all on function public.economy_funnel_mark(uuid, text, bigint, text, text, text),
  public.economy_funnel_report(integer), public.economy_funnel_retention(integer)
  from public, anon, authenticated, service_role;
grant execute on function public.economy_funnel_mark(uuid, text, bigint, text, text, text) to anon, authenticated;
grant execute on function public.economy_funnel_report(integer), public.economy_funnel_retention(integer) to service_role;
notify pgrst, 'reload schema';
commit;
