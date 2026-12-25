-- Reading a CV at sign-up. Run after sprints.sql. The CV itself is never stored: this only counts how often it was read,
-- so nobody can use up the free allowance (3 a day each, 120 a day for everyone).
create table app.cv_reads (id bigint generated always as identity primary key, member uuid not null references auth.users on delete cascade, at timestamptz not null default now());
create index on app.cv_reads (member);
revoke all on app.cv_reads from public, anon, authenticated;

-- Works before there is a profile, because this happens while joining.
create function public.cv_turn() returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.verified() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.suspended) then raise exception 'Not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext('cv_reads'));
  delete from app.cv_reads where at < now() - interval '1 day';
  if (select count(*) from app.cv_reads r where r.member = auth.uid()) >= 3 then raise exception 'You''ve used your three tries for today. Fill in the rest yourself, or try again tomorrow.'; end if;
  if (select count(*) from app.cv_reads) >= 120 then raise exception 'A lot of people are joining today and CV reading is full. Fill this in yourself, or try again tomorrow.'; end if;
  insert into app.cv_reads (member) values (auth.uid());
end $$;
revoke all on function public.cv_turn from public, anon;
grant execute on function public.cv_turn to authenticated;
