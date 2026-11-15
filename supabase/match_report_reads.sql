create table public.match_report_reads (
  match_statistics_id uuid not null references public.match_statistics(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (match_statistics_id, player_id)
);

create index match_report_reads_player_idx on public.match_report_reads(player_id);
alter table public.match_report_reads enable row level security;
revoke all on public.match_report_reads from anon, authenticated;
grant select on public.match_report_reads to authenticated;
grant insert (match_statistics_id, player_id) on public.match_report_reads to authenticated;

create policy match_report_reads_staff_select on public.match_report_reads
for select to authenticated
using (
  (select public.is_staff()) and exists (
    select 1 from public.match_statistics as report
    where report.id = match_statistics_id and report.club_id = (select public.current_club_id())
  )
);

create policy match_report_reads_player_insert on public.match_report_reads
for insert to authenticated
with check (
  auth.uid() is not null
  and not (select public.is_staff())
  and player_id = (select public.current_player_id())
  and exists (
    select 1 from public.get_published_match_statistics() as report
    where report.id = match_statistics_id and report.payload ? 'report'
  )
);
