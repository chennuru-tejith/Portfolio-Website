-- Campazz, part 12: what India's rules ask for, and alerts on a phone. Run once, after care.sql.
-- IT Rules 2021 (as changed in February 2026): rule 3(1)(c) reminders every three months, 3(1)(g) and (h) records for 180 days, 3(2) complaints. CERT-In directions 2022: logs for 180 days.

-- ---------- who agreed to what, and when ----------
create table app.agreed (member uuid not null references auth.users on delete cascade, what text not null check (what = 'reminder' or what ~ '^terms:\d{4}-\d{2}-\d{2}$'), at timestamptz not null default now(), primary key (member, what));
create function public.agree(what text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.verified() then raise exception 'Not allowed'; end if;
  insert into app.agreed (member, what) values (auth.uid(), agree.what) on conflict on constraint agreed_pkey do update set at = now() where agreed.what = 'reminder';   -- the first yes to a version is the one that counts
end $$;
create function public.my_agreements() returns table (what text, at timestamptz) language sql stable security definer set search_path = '' as $$ select a.what, a.at from app.agreed a where a.member = auth.uid() $$;

-- ---------- a security log: sign-ins, and the few actions worth being able to look back at ----------
create table app.events (id bigint generated always as identity primary key, at timestamptz not null default now(), member uuid, what text not null, ip text not null default '', agent text not null default '');   -- no link to the account, so it lasts its 180 days
create index on app.events (member, at);
create index on app.events (at);
create function app.header(name text) returns text language sql stable set search_path = '' as $$ select coalesce(nullif(current_setting('request.headers', true), '')::json ->> name, '') $$;
create function app.ip() returns text language sql stable set search_path = '' as $$ select left(btrim(split_part(coalesce(nullif(app.header('cf-connecting-ip'), ''), app.header('x-forwarded-for')), ',', 1)), 60) $$;
create function app.note(what text) returns void language sql security definer set search_path = '' as $$ insert into app.events (member, what, ip, agent) values (auth.uid(), what, app.ip(), left(app.header('user-agent'), 300)) $$;
create function public.here() returns void language plpgsql security definer set search_path = '' as $$
begin
  if app.member() and not exists (select 1 from app.events e where e.member = auth.uid() and e.what = 'here' and e.at > now() - interval '12 hours' and e.ip = app.ip() and e.agent = left(app.header('user-agent'), 300)) then perform app.note('here'); end if;
end $$;
create function public.my_signins() returns table (at timestamptz, agent text, ip text) language sql stable security definer set search_path = '' as $$
  select max(e.at), e.agent, e.ip from app.events e where e.member = auth.uid() and e.what = 'here' and e.at > now() - interval '60 days' group by e.agent, e.ip order by 1 desc limit 12 $$;
create function app.joined() returns trigger language plpgsql security definer set search_path = '' as $$ begin perform app.note('joined'); return null; end $$;
create trigger joined after insert on public.profiles for each row execute function app.joined();

-- ---------- when someone leaves: the few sign-up details the rules say to keep, for 180 days, where only the owner of the database can look ----------
create table app.left_us (id uuid primary key, email text not null, name text, university text, country text, joined timestamptz, agreed jsonb, left_at timestamptz not null default now());
alter table public.reports add column about_id uuid;       -- "about" empties when an account goes; this doesn't
update public.reports set about_id = about;
create or replace function app.sign_report() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.about_id := new.about; return new; end if;
  if new.status = 'closed' and old.status = 'open' then new.closed_by := auth.uid(); new.closed_at := now(); perform app.note('closed report ' || new.id); end if; return new;
end $$;
drop trigger sign on public.reports; create trigger sign before insert or update on public.reports for each row execute function app.sign_report();
create or replace function public.delete_me() returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.profiles where id = auth.uid() and suspended) then raise exception 'Ask a moderator to delete this account.'; end if;
  insert into app.left_us (id, email, name, university, country, joined, agreed) select u.id, u.email, p.name, p.university, p.country, p.created_at, (select jsonb_object_agg(a.what, a.at) from app.agreed a where a.member = u.id)
    from auth.users u join public.profiles p on p.id = u.id where u.id = auth.uid() on conflict do nothing;
  perform app.note('left');
  delete from auth.users where id = auth.uid();
end $$;

-- ---------- complaints: anyone can send one, and each has a deadline ----------
create table public.complaints (
  id bigint generated always as identity primary key, at timestamptz not null default now(),
  kind text not null check (kind in ('private', 'child', 'person', 'content', 'mine', 'data', 'security', 'other')),
  name text not null check (char_length(btrim(name)) between 2 and 80), email text not null check (char_length(email) <= 180 and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  place text not null default '' check (char_length(place) <= 300), words text not null check (char_length(btrim(words)) between 10 and 3000),
  member uuid references public.profiles on delete set null, ip text not null default '', due timestamptz not null,
  decision text not null default '' check (char_length(decision) <= 2000), decided_at timestamptz, decided_by uuid references public.profiles on delete set null);
create index on public.complaints (member);
create index on public.complaints (decided_by);
create function public.complain(kind text, name text, email text, place text, words text, trap text default '') returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.complaints; day timestamptz := now() - interval '1 day';
begin
  if coalesce(trap, '') <> '' then return jsonb_build_object('ticket', 'CZ-1000', 'due', now() + interval '7 days'); end if;    -- a hidden box that only a bot fills in
  perform pg_advisory_xact_lock(hashtext('complaints'));
  if (select count(*) from public.complaints x where x.at > day and (lower(x.email) = lower(btrim(complain.email)) or (x.ip <> '' and x.ip = app.ip()))) >= 5 then raise exception 'You''ve sent five today. We''ll read those first.'; end if;
  if (select count(*) from public.complaints x where x.at > day) >= 80 then raise exception 'This form is very busy. Use the email link on this page instead.'; end if;
  insert into public.complaints (kind, name, email, place, words, member, ip, due) values (complain.kind, btrim(complain.name), btrim(complain.email), btrim(coalesce(complain.place, '')), btrim(complain.words), case when app.member() then auth.uid() end, app.ip(),
    now() + case when complain.kind in ('private', 'child', 'person') then interval '2 hours' when complain.kind = 'content' then interval '36 hours' else interval '7 days' end) returning * into c;
  return jsonb_build_object('ticket', 'CZ-' || (1000 + c.id), 'due', c.due);
end $$;
-- how it's going, for the person who sent it: they need the number and the email address they used
create function public.complaint_state(ticket text, email text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('sent', c.at, 'due', c.due, 'decided', c.decided_at, 'decision', c.decision) from public.complaints c
  where 'CZ-' || (1000 + c.id) = upper(btrim(complaint_state.ticket)) and lower(c.email) = lower(btrim(complaint_state.email)) $$;
create function public.complaints_list() returns setof public.complaints language sql stable security definer set search_path = '' as $$ select * from public.complaints where app.moderator() order by decided_at is not null, due limit 100 $$;
create function public.decide_complaint(id bigint, decision text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.moderator() then raise exception 'Not allowed'; end if;
  if char_length(btrim(decision)) < 10 then raise exception 'Say what you decided and why.'; end if;
  update public.complaints c set decision = btrim(decide_complaint.decision), decided_at = now(), decided_by = auth.uid() where c.id = decide_complaint.id and c.decided_at is null; if not found then raise exception 'Not allowed'; end if;
  perform app.note('decided complaint ' || decide_complaint.id);
end $$;

-- ---------- alerts on a phone, for people who turn them on. What goes out is one word, encrypted; the sentence is in campus/sw.js. ----------
alter table app.devices add column p256dh text check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'), add column auth text check (auth ~ '^[A-Za-z0-9_-]{16,40}$'), add column alerts boolean not null default false;
create table app.outbox (id bigint generated always as identity primary key, member uuid not null references public.profiles on delete cascade, kind text not null, at timestamptz not null default now(), sent_at timestamptz);
create index on app.outbox (at) where sent_at is null;
create index on app.outbox (member);
create function public.alerts_on(endpoint text, p256dh text, auth text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.member() then raise exception 'Not allowed'; end if;
  insert into app.devices (endpoint, member, p256dh, auth, alerts) values (alerts_on.endpoint, auth.uid(), alerts_on.p256dh, alerts_on.auth, true) on conflict on constraint devices_pkey do update set member = excluded.member, p256dh = excluded.p256dh, auth = excluded.auth, alerts = true, created_at = now();
  delete from app.devices d where d.member = auth.uid() and d.endpoint not in (select x.endpoint from app.devices x where x.member = auth.uid() order by x.created_at desc, x.endpoint limit 5);
end $$;
create function public.alerts_off() returns void language sql security definer set search_path = '' as $$
  update app.devices set alerts = false where member = auth.uid(); delete from app.devices d where d.member = auth.uid() and not exists (select 1 from app.reminders r where r.member = d.member) $$;
create or replace function public.stop_reminder() returns void language sql security definer set search_path = '' as $$ delete from app.reminders where member = auth.uid(); delete from app.devices where member = auth.uid() and not alerts $$;
create function public.my_alerts() returns int language sql stable security definer set search_path = '' as $$ select count(*)::int from app.devices d where d.member = auth.uid() and d.alerts $$;
create function app.ring(who uuid, kind text) returns void language sql security definer set search_path = '' as $$
  insert into app.outbox (member, kind) select who, ring.kind where exists (select 1 from app.devices d where d.member = who and d.alerts) and not exists (select 1 from app.outbox o where o.member = who and o.kind = ring.kind and o.sent_at is null) $$;
create function app.ring_notice() returns trigger language plpgsql security definer set search_path = '' as $$ begin if new.kind in ('drop', 'met', 'ask', 'yes', 'slot') then perform app.ring(new.member, new.kind); end if; return null; end $$;
create trigger ring after insert on public.notices for each row execute function app.ring_notice();
create function app.ring_moderators() returns trigger language plpgsql security definer set search_path = '' as $$ begin perform app.ring(m.id, case when tg_table_name = 'complaints' then 'complaint' else 'report' end) from public.moderators m; return null; end $$;
create trigger ring after insert on public.complaints for each row execute function app.ring_moderators();
create trigger ring after insert on public.reports for each row execute function app.ring_moderators();
create function public.remind_outbox(secret text) returns table (endpoint text, p256dh text, auth text, kind text) language plpgsql security definer set search_path = '' as $$
begin
  perform app.push_ok(secret);
  return query with o as (update app.outbox x set sent_at = now() where x.id in (select y.id from app.outbox y where y.sent_at is null order by y.id limit 400 for update skip locked) returning x.member, x.kind, x.at)
    select d.endpoint, d.p256dh, d.auth, o.kind from o join app.devices d on d.member = o.member where d.alerts and d.p256dh is not null and o.at > now() - interval '6 hours' and app.active(o.member);
end $$;

-- ---------- how it's going, for the people who run it. Counts only. ----------
create function public.numbers() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare w timestamptz := now() - interval '7 days';
begin
  if not app.moderator() then raise exception 'Not allowed'; end if;
  return jsonb_build_object('people', (select count(*) from public.profiles where not suspended), 'new', (select count(*) from public.profiles where created_at > w), 'active', (select count(distinct e.member) from app.events e join public.profiles p on p.id = e.member where e.what = 'here' and e.at > w), 'done', (select count(distinct member) from public.experiences),
    'chats', (select count(*) from public.requests where status = 'accepted'), 'messages', (select count(*) from public.messages where created_at > w), 'posts', (select count(*) from public.posts where created_at > w), 'drop', (select count(*) from public.drop_members where not paused), 'dropped', (select count(*) from public.drops), 'met', (select count(*) from public.drops where seeker_yes and guide_yes));
end $$;

-- ---------- my_data grows, and is written down; tidy keeps to the new limits ----------
create or replace function app.tidy() returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from app.asks where at < now() - interval '1 day';
  delete from app.cv_reads where at < now() - interval '1 day';
  delete from app.outbox where at < now() - interval '2 days';
  delete from app.events where at < now() - interval '180 days';
  delete from app.left_us where left_at < now() - interval '180 days';
  delete from public.notices where created_at < now() - interval '180 days';
  delete from public.offers where starts < now() - interval '90 days';          -- and who booked them
  delete from public.reports where status = 'closed' and closed_at < now() - interval '1 year';
  delete from public.complaints where decided_at < now() - interval '1 year';
  update public.drops set seeker_hello = '', guide_hello = '' where until < now() - interval '30 days' and (seeker_hello <> '' or guide_hello <> '');
end $$;
alter function public.my_data() volatile;
alter function public.my_data() rename to all_my_data;
alter function public.all_my_data() set schema app;
create function public.my_data() returns jsonb language plpgsql security definer set search_path = '' as $$
declare o jsonb := app.all_my_data(); me uuid := auth.uid();
begin
  perform app.note('copied own data');
  return o || jsonb_build_object('what_you_agreed_to', coalesce((select jsonb_object_agg(a.what, a.at) from app.agreed a where a.member = me), '{}'), 'security_log', coalesce((select jsonb_agg(jsonb_build_object('at', e.at, 'what', e.what, 'ip', e.ip, 'device', e.agent) order by e.at) from app.events e where e.member = me), '[]'),
    'complaints_you_sent', coalesce((select jsonb_agg(to_jsonb(c) - 'decided_by') from public.complaints c where c.member = me), '[]'));
end $$;

-- ---------- who can do what ----------
alter table app.agreed enable row level security; alter table app.events enable row level security; alter table app.left_us enable row level security; alter table app.outbox enable row level security; alter table public.complaints enable row level security;    -- no policy: only the functions here read these
revoke all on app.agreed, app.events, app.left_us, app.outbox, public.complaints from public, anon, authenticated;
revoke execute on function app.header, app.ip, app.note, app.joined, app.ring, app.ring_notice, app.ring_moderators, app.all_my_data, public.agree, public.my_agreements, public.here, public.my_signins, public.complain, public.complaint_state, public.complaints_list, public.decide_complaint, public.alerts_on, public.alerts_off, public.my_alerts, public.remind_outbox, public.numbers, public.my_data from public, anon, authenticated;
grant execute on function public.agree, public.my_agreements, public.here, public.my_signins, public.complaints_list, public.decide_complaint, public.alerts_on, public.alerts_off, public.my_alerts, public.numbers, public.my_data to authenticated;
grant execute on function public.complain, public.complaint_state to anon, authenticated;
grant execute on function public.remind_outbox to service_role;
