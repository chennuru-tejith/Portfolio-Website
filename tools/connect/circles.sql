-- Campazz, part 5: circles, finding a team, and what people are working on today. Run once, after proof.sql.

-- ---------- circles ----------
create table public.circles (
  slug text primary key check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (char_length(btrim(name)) between 3 and 40),
  about text not null check (char_length(btrim(about)) between 5 and 120),
  paths text[] not null default '{}',      -- which kinds of experience count as "done it before" here
  open boolean not null default true,
  created_at timestamptz not null default now());
insert into public.circles (slug, name, about, paths, created_at) values
  ('campus', 'Your campus', 'Anything about your own university. Nobody outside it can read this.', '{}', now()),
  ('startups', 'Startups', 'Ideas, co-founders and first customers', '{startup}', now() + interval '1 second'),
  ('competitions', 'Case competitions', 'Find a team, crack a case, get to the final', '{competition}', now() + interval '2 seconds'),
  ('courses', 'Courses', 'Which course to pick, how hard it is, and exams', '{exam,study}', now() + interval '3 seconds'),
  ('events', 'Events', 'Fests, talks and club events', '{club}', now() + interval '4 seconds'),
  ('internships', 'Internships and jobs', 'Applying, interviews and what the work is like', '{work}', now() + interval '5 seconds'),
  ('abroad', 'Study abroad', 'Exchange, master''s, applications and money', '{exchange,study}', now() + interval '6 seconds');

create table public.circle_members (   -- who joined is private: others only see how many
  circle text not null references public.circles on delete cascade,
  member uuid not null default auth.uid() references public.profiles on delete cascade,
  created_at timestamptz not null default now(), primary key (circle, member), check (circle <> 'campus'));
create index on public.circle_members (member);

-- ---------- a post can sit in one circle; "project" is now "Find a team" ----------
alter table public.posts add column circle text references public.circles,
  add column needs text not null default '' check (char_length(needs) <= 120),
  add column spots int check (spots between 1 and 9),
  add column filled boolean not null default false,      -- the author closed it early
  add constraint posts_campus_check check (circle is distinct from 'campus' or audience = 'campus'),
  add constraint posts_team_check check (case when kind = 'project' then btrim(needs) <> '' and spots is not null else needs = '' and spots is null end);
create index on public.posts (circle, id) where circle is not null;
grant insert (circle, needs, spots), update (filled) on public.posts to authenticated;

create table public.joins (   -- asking to join a team
  id bigint generated always as identity primary key,
  post bigint not null references public.posts on delete cascade,
  member uuid not null default auth.uid() references public.profiles on delete cascade,
  note text not null check (char_length(btrim(note)) between 10 and 400),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(), unique (post, member));
create index on public.joins (member);
create trigger daily before insert on public.joins for each row execute function app.limit_rows('member', '10');

create function app.taken(ids bigint[]) returns table (post bigint, taken int) language sql stable security definer set search_path = '' as
$$ select i, (select count(*)::int from public.joins j where j.post = i and j.status = 'accepted') from unnest(ids) i $$;
-- runs as the person asking, so it only covers posts they can see
create function public.teams() returns table (post bigint, taken int) language sql stable set search_path = '' as
$$ select * from app.taken(coalesce((select array_agg(p.id) from public.posts p where p.kind = 'project'), '{}')) $$;
create function app.can_join(target bigint) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.posts p where p.id = target and p.kind = 'project' and p.author <> auth.uid() and not p.hidden and not p.filled
    and (p.closes is null or p.closes >= current_date) and (select count(*) from public.joins j where j.post = p.id and j.status = 'accepted') < p.spots) $$;

-- asking to join shows your profile to the person who posted, the same as a connect request does
create or replace function app.in_touch(a uuid, b uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.requests where (sender = a and receiver = b) or (sender = b and receiver = a))
    or exists (select 1 from public.joins j join public.posts p on p.id = j.post where p.author = a and j.member = b) $$;
create or replace function app.shown_anyway() returns uuid[] language sql stable security definer set search_path = '' as
$$ select coalesce(array_agg(x), '{}') from (select sender from public.requests where receiver = auth.uid() union select receiver from public.requests where sender = auth.uid() union select author from public.posts where audience = 'world' and not hidden
  union select c.author from public.comments c join public.posts t on t.id = c.post where not c.hidden and t.audience = 'world' and not t.hidden
  union select j.member from public.joins j join public.posts t on t.id = j.post where t.author = auth.uid()) t(x) $$;

-- ---------- today: what someone is working on, one line a day ----------
create table public.journeys (
  id bigint generated always as identity primary key,
  member uuid not null default auth.uid() references public.profiles on delete cascade,
  circle text not null references public.circles check (circle <> 'campus'),
  title text not null check (char_length(btrim(title)) between 3 and 100),
  ended date,
  hidden boolean not null default false,
  created_at timestamptz not null default now());
create unique index one_at_a_time on public.journeys (member, circle) where ended is null;
create index on public.journeys (circle);
create trigger daily before insert on public.journeys for each row execute function app.limit_rows('member', '10');

create table public.days (
  id bigint generated always as identity primary key,
  journey bigint not null references public.journeys on delete cascade,
  member uuid not null default auth.uid() references public.profiles on delete cascade,
  day date not null,                        -- the date where the student is
  line text not null check (char_length(btrim(line)) between 3 and 200),
  stuck boolean not null default false,
  created_at timestamptz not null default now(), unique (journey, day));
create index on public.days (member);
create trigger daily before insert on public.days for each row execute function app.limit_rows('member', '20');

create table public.cheers (   -- "Well done"
  day bigint not null references public.days on delete cascade,
  member uuid not null default auth.uid() references public.profiles on delete cascade,
  created_at timestamptz not null default now(), primary key (day, member));
create index on public.cheers (member);
create trigger daily before insert on public.cheers for each row execute function app.limit_rows('member', '100');

create function app.cheered(target bigint) returns table (cheers int, mine boolean) language sql stable security definer set search_path = '' as
$$ select count(*)::int, coalesce(bool_or(c.member = auth.uid()), false) from public.cheers c where c.day = target $$;
-- everyone you can see who is working on something, with their latest line. Runs as the person asking.
create function public.working() returns table (id bigint, member uuid, circle text, title text, begun date, n int, day_id bigint, day date, line text, stuck boolean, cheers int, cheered boolean, hidden boolean) language sql stable set search_path = '' as $$
  select j.id, j.member, j.circle, j.title, j.created_at::date, (select count(*)::int from public.days d where d.journey = j.id), l.id, l.day, l.line, coalesce(l.stuck, false), c.cheers, c.mine, j.hidden
  from public.journeys j left join lateral (select * from public.days d where d.journey = j.id order by d.day desc limit 1) l on true cross join lateral app.cheered(l.id) c
  where j.ended is null order by coalesce(l.created_at, j.created_at) desc limit 300 $$;

-- ---------- numbers for each circle ----------
create function app.circle_people() returns table (circle text, people int) language sql stable security definer set search_path = '' as $$
  select c.slug, case when c.slug = 'campus' then (select count(*)::int from public.profiles p where not p.suspended and p.university || '|' || p.country = app.my_campus())
    else (select count(*)::int from public.circle_members m where m.circle = c.slug and app.active(m.member)) end
  from public.circles c where app.member() $$;
create function public.circle_stats() returns table (circle text, people int, latest bigint) language sql stable set search_path = '' as
$$ select s.circle, s.people, (select max(p.id) from public.posts p where p.circle = s.circle) from app.circle_people() s $$;

-- only moderators open and close circles
create function public.open_circle(name text, about text) returns void language plpgsql security definer set search_path = '' as $$
declare s text := btrim(regexp_replace(lower(open_circle.name), '[^a-z0-9]+', '-', 'g'), '-');
begin
  if not app.moderator() then raise exception 'Not allowed'; end if;
  insert into public.circles (slug, name, about) values (s, btrim(open_circle.name), btrim(open_circle.about))
    on conflict (slug) do update set name = excluded.name, about = excluded.about, open = true where public.circles.slug <> 'campus';
end $$;
create function public.close_circle(circle text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.moderator() or close_circle.circle = 'campus' then raise exception 'Not allowed'; end if;
  update public.circles set open = false where slug = close_circle.circle;
end $$;

-- ---------- alerts ----------
alter table public.notices add column day bigint references public.days on delete cascade,
  drop constraint notices_kind_check, add constraint notices_kind_check check (kind in ('like', 'comment', 'ask', 'yes', 'vouch', 'proof', 'join', 'joined', 'cheer'));
create index on public.notices (day);
create unique index one_join_notice on public.notices (actor, member, post, kind) where kind in ('join', 'joined');
create unique index one_cheer_notice on public.notices (actor, day) where kind = 'cheer';
create function app.tell_circle() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'cheers' then insert into public.notices (member, actor, kind, day) select d.member, new.member, 'cheer', d.id from public.days d where d.id = new.day on conflict do nothing;
  elsif tg_op = 'INSERT' then insert into public.notices (member, actor, kind, post) select p.author, new.member, 'join', p.id from public.posts p where p.id = new.post on conflict do nothing;
  elsif new.status = 'accepted' and old.status = 'pending' then insert into public.notices (member, actor, kind, post) select new.member, p.author, 'joined', p.id from public.posts p where p.id = new.post on conflict do nothing; end if;
  return null;
end $$;
create trigger tell after insert on public.cheers for each row execute function app.tell_circle();
create trigger tell after insert or update on public.joins for each row execute function app.tell_circle();

-- Saying yes to a teammate opens their chat too. That isn't a connect request, so it sends no second alert and doesn't use up the daily limit.
drop trigger tell on public.requests;
create trigger tell after insert or update on public.requests for each row when (coalesce(current_setting('app.team', true), '') <> 'yes') execute function app.tell();
drop trigger daily on public.requests;
create trigger daily before insert on public.requests for each row when (new.status = 'pending') execute function app.limit_rows('sender', '10');

create function public.answer_join(join_id bigint, yes boolean) returns void language plpgsql security definer set search_path = '' as $$
declare j public.joins; p public.posts;
begin
  if not app.member() then raise exception 'Not allowed'; end if;
  select * into j from public.joins where id = join_id;
  select * into p from public.posts where id = j.post for update;      -- one answer at a time, so a team can't be overfilled
  select * into j from public.joins where id = join_id for update;
  if p.id is null or j.id is null or p.author <> auth.uid() or j.status <> 'pending' or app.blocked(j.member, p.author) or not app.active(j.member) then raise exception 'Not allowed'; end if;
  if not yes then update public.joins set status = 'declined' where id = j.id; return; end if;
  if (select count(*) from public.joins x where x.post = p.id and x.status = 'accepted') >= p.spots then raise exception 'Your team is already full.'; end if;
  update public.joins set status = 'accepted' where id = j.id;
  perform set_config('app.team', 'yes', true);
  update public.requests set status = 'accepted' where least(sender, receiver) = least(j.member, p.author) and greatest(sender, receiver) = greatest(j.member, p.author);
  if not found then insert into public.requests (sender, receiver, note, status) values (j.member, p.author, j.note, 'accepted'); end if;
  perform set_config('app.team', '', true);
end $$;

-- ---------- who can do what ----------
alter table public.circles enable row level security;
alter table public.circle_members enable row level security;
alter table public.joins enable row level security;
alter table public.journeys enable row level security;
alter table public.days enable row level security;
alter table public.cheers enable row level security;
revoke all on public.circles, public.circle_members, public.joins, public.journeys, public.days, public.cheers from anon, authenticated;
grant select on public.circles, public.circle_members, public.joins, public.journeys, public.days, public.cheers to authenticated;
grant insert (circle), delete on public.circle_members to authenticated;
grant insert (post, note), delete on public.joins to authenticated;
grant insert (circle, title), update (title, ended), delete on public.journeys to authenticated;
grant insert (journey, day, line, stuck), update (line, stuck), delete on public.days to authenticated;
grant insert (day), delete on public.cheers to authenticated;

create policy "members see circles" on public.circles for select to authenticated using ((select app.member()));
drop policy "members post" on public.posts;
create policy "members post" on public.posts for insert to authenticated with check (author = auth.uid() and app.member() and (circle is null or circle in (select c.slug from public.circles c where c.open)));

create policy "your circles" on public.circle_members for select to authenticated using (member = (select auth.uid()));
create policy "join a circle" on public.circle_members for insert to authenticated with check (member = auth.uid() and app.member() and circle in (select c.slug from public.circles c where c.open));
create policy "leave a circle" on public.circle_members for delete to authenticated using (member = auth.uid());

create policy "only the two people" on public.joins for select to authenticated using ((select app.member()) and post in (select p.id from public.posts p where p.author = (select auth.uid()) or public.joins.member = (select auth.uid())) and not member = any (coalesce((select app.shut_out()), '{}')));
create policy "ask to join" on public.joins for insert to authenticated with check (member = auth.uid() and app.member() and post in (select p.id from public.posts p) and app.can_join(post));
create policy "take it back" on public.joins for delete to authenticated using (member = auth.uid() and status = 'pending');

create policy "seen with the profile" on public.journeys for select to authenticated using (member = (select auth.uid()) or (select app.moderator()) or ((select app.member()) and not hidden and member in (select p.id from public.profiles p)));
create policy "start your own" on public.journeys for insert to authenticated with check (member = auth.uid() and app.member() and circle in (select c.slug from public.circles c where c.open));
create policy "change your own" on public.journeys for update to authenticated using (member = auth.uid() and app.member()) with check (member = auth.uid());
create policy "delete your own" on public.journeys for delete to authenticated using (member = auth.uid());

create policy "seen with the journey" on public.days for select to authenticated using (journey in (select j.id from public.journeys j));
-- a day either side of the server's date covers every time zone
create policy "write today" on public.days for insert to authenticated with check (member = auth.uid() and app.member() and day between current_date - 1 and current_date + 1 and journey in (select j.id from public.journeys j where j.member = auth.uid() and j.ended is null));
create policy "fix a recent line" on public.days for update to authenticated using (member = auth.uid() and app.member() and day >= current_date - 1) with check (member = auth.uid());
create policy "delete your own" on public.days for delete to authenticated using (member = auth.uid());

create policy "your cheers" on public.cheers for select to authenticated using (member = (select auth.uid()));
create policy "cheer someone else" on public.cheers for insert to authenticated with check (member = auth.uid() and app.member() and day in (select d.id from public.days d where d.member <> auth.uid()));
create policy "take back a cheer" on public.cheers for delete to authenticated using (member = auth.uid());

-- ---------- reports now cover requests to join and what someone is working on ----------
alter table public.reports drop constraint reports_kind_check, add constraint reports_kind_check check (kind in ('post', 'profile', 'message', 'comment', 'review', 'join', 'journey'));
create or replace function app.reported(what text, target text) returns table (about uuid, copy text) language sql stable set search_path = '' as $$
  select p.author, concat_ws(E'\n', p.title, p.body, nullif(p.needs, '')) from public.posts p where what = 'post' and p.id::text = target
  union all select p.id, concat_ws(E'\n', p.name, p.about, p.skills, p.helps, p.goals, (select string_agg(concat_ws(', ', e.role, e.org, e.note), E'\n') from public.experiences e where e.member = p.id)) from public.profiles p where what = 'profile' and p.id::text = target
  union all select m.sender, m.body from public.messages m where what = 'message' and m.id::text = target
  union all select c.author, c.body from public.comments c where what = 'comment' and c.id::text = target
  union all select r.about, r.copy from app.reported_review(target) r where what = 'review'
  union all select j.member, j.note from public.joins j where what = 'join' and j.id::text = target
  union all select j.member, concat_ws(E'\n', j.title, (select string_agg(d.line, E'\n' order by d.day desc) from (select * from public.days d where d.journey = j.id order by d.day desc limit 5) d)) from public.journeys j where what = 'journey' and j.id::text = target $$;

create or replace function app.save_report(about uuid, what text, target text, copy text, reason text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.reports r where r.reporter = auth.uid() and r.created_at > now() - interval '1 day') >= 20 then raise exception 'Daily limit reached. Try again tomorrow.'; end if;
  insert into public.reports (reporter, about, kind, target, copy, reason) values (auth.uid(), save_report.about, what, save_report.target, save_report.copy, save_report.reason) on conflict do nothing;
  -- three different people reporting something public hides it until a moderator looks
  if (select count(*) from public.reports r where r.kind = what and r.target = save_report.target and r.status = 'open') >= 3 then
    if what = 'post' then update public.posts set hidden = true where id::text = save_report.target; end if;
    if what = 'comment' then update public.comments set hidden = true where id::text = save_report.target; end if;
    if what = 'review' then update public.reviews set hidden = true where id::text = save_report.target; end if;
    if what = 'journey' then update public.journeys set hidden = true where id::text = save_report.target; end if;
  end if;
end $$;

create or replace function public.moderate(report_id bigint, action text) returns void language plpgsql security definer set search_path = '' as $$
declare r public.reports;
begin
  if not app.moderator() then raise exception 'Not allowed'; end if;
  select * into r from public.reports where id = report_id;
  if not found or action not in ('dismiss', 'hide', 'suspend') then raise exception 'Not allowed'; end if;
  if r.kind = 'post' then update public.posts set hidden = (action <> 'dismiss') where id::text = r.target; end if;
  if r.kind = 'comment' then update public.comments set hidden = (action <> 'dismiss') where id::text = r.target; end if;
  if r.kind = 'review' then update public.reviews set hidden = (action <> 'dismiss') where id::text = r.target; end if;
  if r.kind = 'journey' then update public.journeys set hidden = (action <> 'dismiss') where id::text = r.target; end if;
  if action = 'suspend' then
    update public.profiles set suspended = true where id = r.about;
    insert into app.banned select lower(email) from auth.users where id = r.about and email is not null on conflict do nothing;
  end if;
  update public.reports set status = 'closed' where kind = r.kind and target = r.target;
end $$;

revoke execute on function app.taken, app.can_join, app.cheered, app.circle_people, app.tell_circle, public.teams, public.working, public.circle_stats, public.open_circle, public.close_circle, public.answer_join from public, anon, authenticated;
grant execute on function app.taken, app.can_join, app.cheered, app.circle_people, public.teams, public.working, public.circle_stats, public.open_circle, public.close_circle, public.answer_join to authenticated;
