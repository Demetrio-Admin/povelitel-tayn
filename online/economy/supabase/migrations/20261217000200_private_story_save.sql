-- Private test story checkpoints only. These snapshots are not an authoritative
-- source for multiplayer rewards, leaderboards, inventory, or payments.
begin;
create table economy_private.story_saves(
  owner_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null check (revision > 0),
  snapshot jsonb not null
);
alter table economy_private.story_saves enable row level security;
revoke all on economy_private.story_saves from public, anon, authenticated, service_role;

create function public.economy_story_read() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); v_revision bigint; v_snapshot jsonb;
begin
  if uid is null or not exists(select 1 from auth.users where id=uid) then
    raise exception 'Sign-in required' using errcode='42501';
  end if;
  select s.revision,s.snapshot into v_revision,v_snapshot from economy_private.story_saves s where s.owner_id=uid;
  return jsonb_build_object('revision',coalesce(v_revision,0),'snapshot',v_snapshot);
end;
$$;

create function public.economy_story_write(expected_revision bigint, checkpoint jsonb) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); next_revision bigint;
begin
  if uid is null or not exists(select 1 from auth.users where id=uid) then
    raise exception 'Sign-in required' using errcode='42501';
  end if;
  if expected_revision is null or expected_revision < 0 or checkpoint is null
      or jsonb_typeof(checkpoint) <> 'object' or pg_column_size(checkpoint) > 400000 then
    raise exception 'Invalid checkpoint' using errcode='22023';
  end if;
  if expected_revision=0 then
    insert into economy_private.story_saves(owner_id,revision,snapshot) values(uid,1,checkpoint)
    on conflict(owner_id) do nothing returning revision into next_revision;
  else
    update economy_private.story_saves s set revision=s.revision+1,snapshot=checkpoint
    where s.owner_id=uid and s.revision=expected_revision returning s.revision into next_revision;
  end if;
  if next_revision is null then raise exception 'Checkpoint changed on another device' using errcode='PT409'; end if;
  return next_revision;
end;
$$;
revoke all on function public.economy_story_read(), public.economy_story_write(bigint,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.economy_story_read(), public.economy_story_write(bigint,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
