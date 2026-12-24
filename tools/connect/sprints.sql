-- Campazz, part 7: sprints and the daily reminder. Run once, after company.sql. Then run remind-cron.sql.
-- A sprint is a group working on the same thing from the same day. Being in one is just having a journey that points at it,
-- so daily lines, "Well done", help and reports all work the way they already did.

create table public.sprints (
  id bigint generated always as identity primary key,
  host uuid references public.profiles on delete set null,        -- the sprint carries on if the person who started it leaves Campazz
  circle text not null references public.circles check (circle <> 'campus'),
  title text not null check (char_length(btrim(title)) between 5 and 80),
  about text not null check (char_length(btrim(about)) between 10 and 400),
  starts date not null,
  length int not null check (length in (7, 14, 21, 30)),
  seats int not null check (seats between 2 and 50),
  campus text,                                                    -- set when it's for one university only
  hidden boolean not null default false,
  created_at timestamptz not null default now());
create index on public.sprints (host);
create index on public.sprints (circle);

-- A sprint's circle comes from the sprint, so it doesn't use up "one thing at a time in each circle"
alter table public.journeys alter column circle drop not null, add column sprint bigint references public.sprints on delete cascade,
  add constraint circle_or_sprint check ((circle is null) = (sprint is not null));
create unique index once_a_sprint on public.journeys (member, sprint) where sprint is not null;
create index on public.journeys (sprint);

create function app.my_sprints() returns bigint[] language sql stable security definer set search_path = '' as
$$ select coalesce(array_agg(j.sprint), '{}') from public.journeys j where j.member = auth.uid() and j.sprint is not null $$;
create function app.sprint_people(target bigint) returns int language sql stable security definer set search_path = '' as
$$ select count(*)::int from public.journeys j where j.sprint = target and app.active(j.member) $$;
create function app.sprint_day(target bigint, d date) returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.journeys j join public.sprints s on s.id = j.sprint where j.id = target and d not between s.starts and s.starts + s.length - 1) $$;

alter table public.sprints enable row level security;
revoke all on public.sprints from anon, authenticated;
grant select on public.sprints to authenticated;
create policy "members see sprints" on public.sprints for select to authenticated using ((select app.member()) and (id = any (coalesce((select app.my_sprints()), '{}')) or (select app.moderator())
  or (not hidden and (campus is null or campus = (select app.my_campus())) and not coalesce(host = any (coalesce((select app.shut_out()), '{}')), false))));
alter policy "write today" on public.days with check (member = auth.uid() and app.member() and day between current_date - 1 and current_date + 1 and journey in (select j.id from public.journeys j where j.member = auth.uid() and j.ended is null) and app.sprint_day(journey, day));

create function public.join_sprint(target bigint) returns void language plpgsql security definer set search_path = '' as $$
declare s public.sprints;
begin
  if not app.member() then raise exception 'Not allowed'; end if;
  select * into s from public.sprints where id = target for update;       -- one at a time, so it can't be overfilled
  if s.id is null or s.hidden or (s.campus is not null and s.campus <> app.my_campus()) or coalesce(s.host = any (app.shut_out()), false) then raise exception 'Not allowed'; end if;
  if s.starts + 3 < current_date then raise exception 'This sprint started more than three days ago, so it''s too late to join.'; end if;
  if (select count(*) from public.journeys j join public.sprints x on x.id = j.sprint where j.member = auth.uid() and j.ended is null and x.starts + x.length > current_date) >= 2 then raise exception 'Two sprints at a time is the most. Finish one first.'; end if;
  if app.sprint_people(target) >= s.seats then raise exception 'This sprint is full.'; end if;
  if exists (select 1 from public.journeys j where j.sprint = target and j.member = auth.uid()) then raise exception 'You''re already in this sprint.'; end if;
  insert into public.journeys (member, sprint, title) values (auth.uid(), target, s.title);
  if s.host <> auth.uid() then insert into public.notices (member, actor, kind, sprint) values (s.host, auth.uid(), 'sprint', target) on conflict do nothing; end if;
end $$;
create function public.start_sprint(circle text, title text, about text, starts date, length int, seats int, campus_only boolean) returns bigint language plpgsql security definer set search_path = '' as $$
declare made bigint;
begin
  if not app.member() or not exists (select 1 from public.circles c where c.slug = start_sprint.circle and c.open and c.slug <> 'campus') then raise exception 'Not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext('sprint' || auth.uid()::text));
  if start_sprint.starts not between current_date and current_date + 31 then raise exception 'Choose a start date in the next 30 days.'; end if;
  if exists (select 1 from public.sprints s where s.host = auth.uid() and s.starts + s.length > current_date) then raise exception 'You''re already running a sprint. Start the next one when it''s over.'; end if;
  insert into public.sprints (host, circle, title, about, starts, length, seats, campus) values (auth.uid(), start_sprint.circle, btrim(start_sprint.title), btrim(start_sprint.about), start_sprint.starts, start_sprint.length, start_sprint.seats, case when campus_only then app.my_campus() end) returning id into made;
  perform public.join_sprint(made);
  return made;
end $$;
-- leaving is deleting your journey. When the last person leaves, the sprint goes too.
create function app.empty_sprint() returns trigger language plpgsql security definer set search_path = '' as $$
begin delete from public.sprints s where s.id = old.sprint and not exists (select 1 from public.journeys j where j.sprint = s.id); return null; end $$;
create trigger empty_sprint after delete on public.journeys for each row when (old.sprint is not null) execute function app.empty_sprint();

create function app.sprint_counts(ids bigint[], d date) returns table (sprint bigint, people int, lines int, wrote int) language sql stable security definer set search_path = '' as $$
  select i, app.sprint_people(i), (select count(*)::int from public.days x join public.journeys j on j.id = x.journey where j.sprint = i and app.active(j.member)),
    (select count(*)::int from public.days x join public.journeys j on j.id = x.journey where j.sprint = i and x.day = d and app.active(j.member)) from unnest(ids) i $$;
create function public.sprint_stats(d date) returns table (sprint bigint, people int, lines int, wrote int) language sql stable set search_path = '' as
$$ select * from app.sprint_counts(coalesce((select array_agg(s.id) from public.sprints s), '{}'), d) $$;
create function public.sprint_work() returns table (id bigint, sprint bigint) language sql stable set search_path = '' as
$$ select j.id, j.sprint from public.journeys j where j.sprint is not null and j.ended is null $$;

-- people in the same sprint see each other's profiles, even one that's for its own campus only. The join button says so.
create function app.sprint_mates() returns setof uuid language sql stable security definer set search_path = '' as
$$ select distinct k.member from public.journeys j join public.journeys k on k.sprint = j.sprint where j.member = auth.uid() $$;
create or replace function app.in_touch(a uuid, b uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.requests where (sender = a and receiver = b) or (sender = b and receiver = a))
    or exists (select 1 from public.joins j join public.posts p on p.id = j.post where p.author = a and j.member = b)
    or exists (select 1 from public.journeys j join public.journeys k on k.sprint = j.sprint where j.member = a and k.member = b) $$;
create or replace function app.shown_anyway() returns uuid[] language sql stable security definer set search_path = '' as
$$ select coalesce(array_agg(x), '{}') from (select sender from public.requests where receiver = auth.uid() union select receiver from public.requests where sender = auth.uid() union select author from public.posts where audience = 'world' and not hidden
  union select c.author from public.comments c join public.posts t on t.id = c.post where not c.hidden and t.audience = 'world' and not t.hidden
  union select j.member from public.joins j join public.posts t on t.id = j.post where t.author = auth.uid()
  union select m from app.sprint_mates() m) t(x) $$;

-- ---------- alerts and reports ----------
alter table public.notices add column sprint bigint references public.sprints on delete cascade,
  drop constraint notices_kind_check, add constraint notices_kind_check check (kind in ('like', 'comment', 'ask', 'yes', 'vouch', 'proof', 'join', 'joined', 'cheer', 'company', 'removed', 'sprint'));
create index on public.notices (sprint);
create unique index one_sprint_notice on public.notices (actor, sprint) where kind = 'sprint';
alter table public.reports drop constraint reports_kind_check, add constraint reports_kind_check check (kind in ('post', 'profile', 'message', 'comment', 'review', 'join', 'journey', 'experience', 'sprint'));
-- three reports hide a sprint from people who aren't in it, and a moderator's answer sets it either way
create function app.sprint_reported() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.reports r where r.kind = 'sprint' and r.target = new.target and r.status = 'open') >= 3 then update public.sprints set hidden = true where id::text = new.target; end if;
  return null;
end $$;
create trigger sprint_reported after insert on public.reports for each row when (new.kind = 'sprint') execute function app.sprint_reported();
create function public.report_sprint(target bigint, reason text) returns void language plpgsql security definer set search_path = '' as $$
declare s public.sprints;
begin
  if not app.member() then raise exception 'Not allowed'; end if;
  select * into s from public.sprints x where x.id = report_sprint.target and (x.id = any (app.my_sprints()) or (not x.hidden and (x.campus is null or x.campus = app.my_campus())));
  if s.id is null or s.host is null or s.host = auth.uid() then raise exception 'Not allowed'; end if;
  perform app.save_report(s.host, 'sprint', s.id::text, concat_ws(E'\n', s.title, s.about), report_sprint.reason);
end $$;
create function public.moderate_sprint(report_id bigint, hide boolean) returns void language plpgsql security definer set search_path = '' as $$
declare r public.reports;
begin
  if not app.moderator() then raise exception 'Not allowed'; end if;
  select * into r from public.reports where id = report_id and kind = 'sprint'; if not found then raise exception 'Not allowed'; end if;
  update public.sprints set hidden = hide where id::text = r.target; update public.reports set status = 'closed' where kind = 'sprint' and target = r.target;
end $$;

-- ---------- the daily reminder. Everything here is in the private schema: the app only gets the functions. ----------
create table app.reminders (
  member uuid primary key references public.profiles on delete cascade,
  minute int not null check (minute between 0 and 1439),         -- minutes after midnight, where the student is
  zone text not null,
  set_at timestamptz not null default now(),
  last date);
create table app.devices (       -- where their browser maker takes the reminder. It carries no words, so nobody on the way learns anything.
  endpoint text primary key check (char_length(endpoint) < 1000 and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)/'),
  member uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now());
create index on app.devices (member);
create table app.push (one boolean primary key default true check (one), secret text not null, pub text, priv jsonb);
insert into app.push (secret) values (encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex'));
alter table app.reminders enable row level security;
alter table app.devices enable row level security;
alter table app.push enable row level security;
revoke all on app.reminders, app.devices, app.push from public, anon, authenticated;

create function public.push_key() returns text language sql stable security definer set search_path = '' as $$ select pub from app.push where app.member() $$;
create function public.my_reminder() returns table (minute int, devices int) language sql stable security definer set search_path = '' as
$$ select r.minute, (select count(*)::int from app.devices d where d.member = r.member) from app.reminders r where r.member = auth.uid() $$;
create function public.set_reminder(minute int, zone text, endpoint text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.member() then raise exception 'Not allowed'; end if;
  begin perform now() at time zone zone; exception when others then raise exception 'Your device didn''t give a time zone we know.'; end;
  insert into app.reminders (member, minute, zone) values (auth.uid(), set_reminder.minute, set_reminder.zone) on conflict (member) do update set minute = excluded.minute, zone = excluded.zone, set_at = now(), last = null;
  insert into app.devices (endpoint, member) values (set_reminder.endpoint, auth.uid()) on conflict on constraint devices_pkey do update set member = excluded.member, created_at = now();
  delete from app.devices d where d.member = auth.uid() and d.endpoint not in (select x.endpoint from app.devices x where x.member = auth.uid() order by x.created_at desc, x.endpoint limit 5);
end $$;
create function public.stop_reminder() returns void language sql security definer set search_path = '' as
$$ delete from app.devices where member = auth.uid(); delete from app.reminders where member = auth.uid() $$;

-- Due: it's their time (or up to an hour after), they're working on something, and they haven't written today.
-- After a week without a line it goes quiet by itself. It starts again when they write or set it again.
create function app.due() returns table (member uuid, today date) language sql stable security definer set search_path = '' as $$
  select r.member, t.now::date from app.reminders r cross join lateral (select now() at time zone r.zone as now) t
  where extract(hour from t.now) * 60 + extract(minute from t.now) between r.minute and r.minute + 59 and r.last is distinct from t.now::date and app.active(r.member)
    and exists (select 1 from app.devices d where d.member = r.member)
    and exists (select 1 from public.journeys j left join public.sprints s on s.id = j.sprint where j.member = r.member and j.ended is null and (s.id is null or t.now::date between s.starts and s.starts + s.length - 1))
    and not exists (select 1 from public.days d where d.member = r.member and d.day = t.now::date)
    and greatest(r.set_at, (select max(d.created_at) from public.days d where d.member = r.member), (select max(greatest(j.created_at, s.starts)) from public.journeys j left join public.sprints s on s.id = j.sprint where j.member = r.member and j.ended is null)) > now() - interval '7 days' $$;
create function app.push_ok(secret text) returns void language plpgsql stable security definer set search_path = '' as
$$ begin if not exists (select 1 from app.push p where p.secret = push_ok.secret) then raise exception 'Not allowed'; end if; end $$;
-- only the remind function calls these four
create function public.remind_key(secret text) returns jsonb language plpgsql stable security definer set search_path = '' as $$ begin perform app.push_ok(secret); return (select jsonb_build_object('pub', p.pub, 'priv', p.priv) from app.push p); end $$;
create function public.remind_save_key(secret text, pub text, priv jsonb) returns void language plpgsql security definer set search_path = '' as $$ begin perform app.push_ok(secret); update app.push p set pub = remind_save_key.pub, priv = remind_save_key.priv where p.pub is null; end $$;
create function public.remind_due(secret text) returns table (endpoint text) language plpgsql security definer set search_path = '' as $$
begin
  perform app.push_ok(secret);
  return query with d as (update app.reminders r set last = x.today from app.due() x where x.member = r.member and r.last is distinct from x.today returning r.member) select v.endpoint from app.devices v join d on d.member = v.member;
end $$;
create function public.remind_gone(secret text, endpoint text) returns void language plpgsql security definer set search_path = '' as $$ begin perform app.push_ok(secret); delete from app.devices d where d.endpoint = remind_gone.endpoint; end $$;

revoke execute on function app.my_sprints, app.sprint_people, app.sprint_day, app.sprint_counts, app.sprint_mates, app.empty_sprint, app.sprint_reported, app.due, app.push_ok, public.join_sprint, public.start_sprint, public.sprint_stats, public.sprint_work, public.report_sprint, public.moderate_sprint,
  public.push_key, public.my_reminder, public.set_reminder, public.stop_reminder, public.remind_key, public.remind_save_key, public.remind_due, public.remind_gone from public, anon, authenticated;
grant execute on function app.my_sprints, app.sprint_day, app.sprint_counts, public.join_sprint, public.start_sprint, public.sprint_stats, public.sprint_work, public.report_sprint, public.moderate_sprint, public.push_key, public.my_reminder, public.set_reminder, public.stop_reminder to authenticated;
grant execute on function public.remind_key, public.remind_save_key, public.remind_due, public.remind_gone to service_role;
