-- Apply once to the economy project after 006 / 007, before updating economy-progress.
-- The 006 verifier and CAS transaction remain the only entry for rank updates.
begin;
insert into economy_private.funnel_steps(ord,step,label) values
 (13,'rain_view','Заглянули в лужу'),
 (14,'rain_hint','Попросили намёк Уголька'),
 (15,'bell_fire','Испарили каплю'),
 (16,'bell_lift','Вытянули колокольчик'),
 (17,'rain_drop','Применили пробный флакон'),
 (18,'feather_brew','Начали варить Лёгкое перо'),
 (19,'feather_use','Применили Лёгкое перо'),
 (20,'feather_again','Повторно начали варку'),
 (21,'branch','Открыли филиал');
create table economy_private.dominion (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  scores jsonb not null check(jsonb_typeof(scores)='object')
);
alter table economy_private.dominion enable row level security;
revoke all on economy_private.dominion from public, anon, authenticated, service_role;
alter function public.economy_progress_commit(uuid,bigint,integer,jsonb,jsonb) set schema economy_private;
revoke all on function economy_private.economy_progress_commit(uuid,bigint,integer,jsonb,jsonb)
  from public, anon, authenticated, service_role;

create function public.economy_progress_commit(p_owner uuid,p_expected bigint,p_version integer,
  p_history jsonb,p_summary jsonb) returns bigint
language plpgsql security definer set search_path='' as $$
declare rev bigint;
begin
  rev := economy_private.economy_progress_commit(p_owner,p_expected,p_version,p_history,p_summary);
  if p_summary ? 'dominion' then
    insert into economy_private.dominion as d(owner_id,scores) values(p_owner,p_summary->'dominion')
      on conflict(owner_id) do update set scores=excluded.scores where d.scores<>excluded.scores;
  end if;
  return rev;
end
$$;
revoke all on function public.economy_progress_commit(uuid,bigint,integer,jsonb,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.economy_progress_commit(uuid,bigint,integer,jsonb,jsonb) to service_role;
-- One selected leaderboard per user action. No background polling.
create function public.economy_dominion_rank(category text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=economy_private.owner_id();
  wk int:=floor((extract(epoch from now())+277200)/604800)::int;
begin
  if category is null or category not in ('estate','authority','academy','magic','collection','orders','contest','union') then
    raise exception 'invalid_category';
  end if;
  return (
    with eligible as (
      select p.user_id,f.nickname,
        case when category in ('contest','union') then
          case when (d.scores->>'week')::int=wk then (d.scores->>'contest')::int else 0 end
          else (d.scores->>category)::int end as points
      from economy_private.dominion d join economy_private.players p on p.user_id=d.owner_id
      join economy_private.social_profiles f on f.user_id=p.user_id where p.profile_visible
    ), totals as (
      select nickname,points::bigint as score,(user_id=uid) as self from eligible where category<>'union' and points>0
      union all
      select c.name,sum(e.points),bool_or(e.user_id=uid)
        from eligible e join economy_private.coven_members m on m.user_id=e.user_id
        join economy_private.covens c on c.id=m.coven_id
        where category='union' and c.active and e.points>0 group by c.id,c.name
    ), placed as (
      select nickname,score,rank() over (order by score desc) as rank,self from totals
    )
    select jsonb_build_object('top',coalesce(
       (select jsonb_agg(to_jsonb(t) order by t.rank,t.nickname) from
         (select nickname,score,rank from placed order by rank,nickname limit 50)t),'[]'::jsonb),
       'me',(select jsonb_build_object('score',score,'rank',rank) from placed where self limit 1))
  );
end
$$;
revoke all on function public.economy_dominion_rank(text) from public,anon,authenticated,service_role;
grant execute on function public.economy_dominion_rank(text) to authenticated;
notify pgrst,'reload schema';
commit;
