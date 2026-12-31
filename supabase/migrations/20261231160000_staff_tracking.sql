create table public.staff_tracking (
 id uuid primary key default gen_random_uuid(),
 team_id uuid not null references public.teams(id) on delete cascade,
 player_id uuid references public.players(id) on delete cascade,
 event_id uuid references public.events(id) on delete cascade,
 author_id uuid not null default auth.uid() references public.profiles(id),
 created_at timestamptz not null default now(),
 goal_one text not null default '' check(length(goal_one)<=160),
 goal_two text not null default '' check(length(goal_two)<=160),
 done_one boolean not null default false,
 done_two boolean not null default false,
 note text not null default '' check(length(note)<=1000),
 target_rpe smallint check(target_rpe between 0 and 10),
 check(num_nonnulls(player_id,event_id)=1),
 check(player_id is null or target_rpe is null),
 check(event_id is null or (goal_one='' and goal_two='' and not done_one and not done_two)),
 check((not done_one or trim(goal_one)<>'') and (not done_two or trim(goal_two)<>''))
);
create index staff_tracking_player on public.staff_tracking(team_id,player_id,created_at desc);
create index staff_tracking_event on public.staff_tracking(team_id,event_id,created_at desc);
alter table public.staff_tracking enable row level security;
revoke all on public.staff_tracking from public,anon,authenticated;
grant select,insert(team_id,player_id,event_id,goal_one,goal_two,done_one,done_two,note,target_rpe) on public.staff_tracking to authenticated;
create policy team_access on public.staff_tracking as restrictive for all to authenticated
 using (exists (select 1 from public.profiles p join public.teams t on t.club_id=p.club_id
 where p.id=(select auth.uid()) and p.active and t.id=staff_tracking.team_id and
 (p.role='administrator' or (p.role='coach' and exists(select 1 from public.team_staff ts where ts.team_id=t.id and ts.profile_id=p.id)))));
create policy read_tracking on public.staff_tracking for select to authenticated using (true);
create policy append_tracking on public.staff_tracking for insert to authenticated with check (
 author_id=(select auth.uid()) and (
 exists(select 1 from public.players p where p.id=staff_tracking.player_id and p.team_id=staff_tracking.team_id and p.active)
 or exists(select 1 from public.events e where e.id=staff_tracking.event_id and e.team_id=staff_tracking.team_id and e.starts_at>now() and e.event_type in ('training','match','friendly','tournament') and e.status::text !~* 'cancel|anulad|eliminad')
 ));
