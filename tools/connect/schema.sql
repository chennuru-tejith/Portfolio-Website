-- Campus Connect: database for Supabase. Paste the whole file into SQL Editor and run it once,
-- then import universities.csv into the universities table (Table Editor > universities > Import).
-- Every rule is enforced here, in the database, so changing the web page can't get round it.
-- Tested by test-schema.mjs.

create schema if not exists app;   -- helpers live here, where the web API can't reach them
grant usage on schema app to authenticated;

-- ---------- tables ----------
create table public.universities (domain text primary key check (domain = lower(domain)), name text not null, country text not null);

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 60),
  university text not null,      -- filled in from the email address, so nobody can claim another one
  country text not null,
  audience text not null default 'world' check (audience in ('campus', 'world')),
  school text not null check (char_length(btrim(school)) between 2 and 80),
  year text not null check (char_length(btrim(year)) between 1 and 30),
  about text not null default '' check (char_length(about) <= 400),
  skills text not null default '' check (char_length(skills) <= 200),
  helps text not null default '' check (char_length(helps) <= 200),
  adult boolean not null check (adult),
  suspended boolean not null default false,
  created_at timestamptz not null default now());

create table public.posts (
  id bigint generated always as identity primary key,
  author uuid not null default auth.uid() references public.profiles on delete cascade,
  kind text not null check (kind in ('internship', 'project', 'study', 'exchange', 'club', 'question')),
  title text not null check (char_length(btrim(title)) between 5 and 100),
  body text not null check (char_length(btrim(body)) between 10 and 1500),
  org text not null default '' check (char_length(org) <= 80),
  pay text not null default '' check (char_length(pay) <= 80),
  source text not null default '' check (char_length(source) <= 120),
  audience text not null default 'world' check (audience in ('campus', 'world')),
  closes date,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  check (kind <> 'internship' or (btrim(org) <> '' and btrim(pay) <> '' and btrim(source) <> '')));

create table public.requests (
  id bigint generated always as identity primary key,
  sender uuid not null default auth.uid() references public.profiles on delete cascade,
  receiver uuid not null references public.profiles on delete cascade,
  note text not null check (char_length(btrim(note)) between 10 and 400),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  check (sender <> receiver));
create unique index one_request_per_pair on public.requests (least(sender, receiver), greatest(sender, receiver));

create table public.messages (
  id bigint generated always as identity primary key,
  request bigint not null references public.requests on delete cascade,
  sender uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now());
create index on public.messages (request, id);

create table public.blocks (
  blocker uuid not null default auth.uid() references public.profiles on delete cascade,
  blocked uuid not null references public.profiles on delete cascade,
  primary key (blocker, blocked), check (blocker <> blocked));

create table public.reports (
  id bigint generated always as identity primary key,
  reporter uuid references public.profiles on delete set null,
  about uuid references public.profiles on delete set null,
  kind text not null check (kind in ('post', 'profile', 'message')),
  target text not null,
  copy text not null,            -- the reported words, so moderators never open a private chat
  reason text not null check (char_length(btrim(reason)) between 3 and 400),
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now());
create unique index one_report_each on public.reports (reporter, kind, target);

create table public.moderators (id uuid primary key references auth.users on delete cascade);
create table app.banned (email text primary key);   -- so a suspended person can't free up an address and rejoin with it
create index on public.posts (author);
create index on public.requests (sender);
create index on public.requests (receiver);
create index on public.messages (sender);
create index on public.blocks (blocked);
create index on public.reports (about);

-- ---------- helpers ----------
-- Which university an address belongs to. student.manchester.ac.uk counts as manchester.ac.uk; the longest match wins.
-- One inbox, one account: '+' is refused because name+1@ and name+2@ reach the same inbox.
create function app.university(email text) returns setof public.universities language sql stable security definer set search_path = '' as $$
  select u.* from public.universities u, (select split_part(lower(email), '@', 2) as d) x
  where lower(email) ~ '^[a-z0-9._-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$'
    and u.domain in (select array_to_string(p[i:], '.') from string_to_array(x.d, '.') p, generate_series(1, array_length(string_to_array(x.d, '.'), 1)) i)
  order by length(u.domain) desc limit 1 $$;

-- Only a code from the inbox counts. Supabase also accepts passwords, and someone could set one on an address that isn't theirs.
create function app.verified() returns boolean language sql stable security definer set search_path = '' as
$$ select coalesce(auth.jwt()->'amr' @> '[{"method":"otp"}]', false) and exists (select 1 from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null
  and not exists (select 1 from app.banned b where b.email = lower(u.email)) and exists (select 1 from app.university(u.email))) $$;

create function app.active(who uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles p where p.id = who and not p.suspended) $$;

create function app.member() returns boolean language sql stable security definer set search_path = '' as
$$ select app.verified() and app.active(auth.uid()) $$;

create function app.moderator() returns boolean language sql stable security definer set search_path = '' as
$$ select app.member() and exists (select 1 from public.moderators m where m.id = auth.uid()) $$;

create function app.blocked(a uuid, b uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a)) $$;

create function app.same_campus(a uuid, b uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles x join public.profiles y on x.university = y.university and x.country = y.country where x.id = a and y.id = b) $$;

-- someone who asked you to chat is visible to you, even if their profile is for their own campus only
create function app.in_touch(a uuid, b uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.requests where (sender = a and receiver = b) or (sender = b and receiver = a)) $$;

-- a post for everyone shows who wrote it, even if their profile is for their own campus only
create function app.can_see(who uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select app.member() and not app.blocked(auth.uid(), who) and exists (select 1 from public.profiles p where p.id = who and not p.suspended and (p.audience = 'world' or app.same_campus(auth.uid(), who) or app.in_touch(auth.uid(), who)
  or exists (select 1 from public.posts t where t.author = who and t.audience = 'world' and not t.hidden))) $$;

-- The rules below call these once per query rather than once per row, which keeps big lists fast.
create function app.shut_out() returns uuid[] language sql stable security definer set search_path = '' as
$$ select coalesce(array_agg(x), '{}') from (select blocked from public.blocks where blocker = auth.uid() union select blocker from public.blocks where blocked = auth.uid() union select id from public.profiles where suspended) t(x) $$;
create function app.my_campus() returns text language sql stable security definer set search_path = '' as
$$ select university || '|' || country from public.profiles where id = auth.uid() $$;
create function app.shown_anyway() returns uuid[] language sql stable security definer set search_path = '' as
$$ select coalesce(array_agg(x), '{}') from (select sender from public.requests where receiver = auth.uid() union select receiver from public.requests where sender = auth.uid() union select author from public.posts where audience = 'world' and not hidden) t(x) $$;

create function app.set_university() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select u.name, u.country into new.university, new.country from auth.users a, app.university(a.email) u where a.id = new.id;
  if new.university is null then raise exception 'Use your university email address.'; end if;
  return new;
end $$;
create trigger university before insert on public.profiles for each row execute function app.set_university();

-- ---------- limits, so one account can't flood everyone ----------
create function app.limit_rows() returns trigger language plpgsql security definer set search_path = '' as $$
declare n int; who text := tg_argv[0]; most int := tg_argv[1]::int;
begin
  perform pg_advisory_xact_lock(hashtext(tg_table_name || auth.uid()::text));
  execute format('select count(*) from public.%I where %I = auth.uid() and created_at > now() - interval ''1 day''', tg_table_name, who) into n;
  if n >= most then raise exception 'Daily limit reached. Try again tomorrow.'; end if;
  return new;
end $$;
create trigger daily before insert on public.posts for each row execute function app.limit_rows('author', '5');
create trigger daily before insert on public.requests for each row execute function app.limit_rows('sender', '10');
create trigger daily before insert on public.messages for each row execute function app.limit_rows('sender', '300');

-- ---------- who can do what ----------
alter table public.universities enable row level security; -- no policy: only the functions here read it
alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.requests enable row level security;
alter table public.messages enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.moderators enable row level security;

alter table app.banned enable row level security;
revoke all on app.banned from public, anon, authenticated;
revoke all on public.universities, public.profiles, public.posts, public.requests, public.messages, public.blocks, public.reports, public.moderators from anon, authenticated;
grant select on public.profiles, public.posts, public.requests, public.messages, public.blocks, public.reports, public.moderators to authenticated;
grant insert (id, name, audience, school, year, about, skills, helps, adult), update (name, audience, school, year, about, skills, helps) on public.profiles to authenticated;
grant insert (kind, title, body, org, pay, source, audience, closes), update (title, body, org, pay, source, audience, closes), delete on public.posts to authenticated;
grant insert (receiver, note) on public.requests to authenticated;
grant insert (request, body) on public.messages to authenticated;
grant insert (blocked), delete on public.blocks to authenticated;

create policy "join as yourself" on public.profiles for insert to authenticated with check (id = auth.uid() and app.verified());
create policy "members see members" on public.profiles for select to authenticated using (id = (select auth.uid()) or (select app.moderator()) or ((select app.member()) and not id = any (coalesce((select app.shut_out()), '{}'))
  and (audience = 'world' or university || '|' || country = (select app.my_campus()) or id = any (coalesce((select app.shown_anyway()), '{}')))));
create policy "edit your own" on public.profiles for update to authenticated using (id = auth.uid() and app.member()) with check (id = auth.uid());

create policy "members post" on public.posts for insert to authenticated with check (author = auth.uid() and app.member());
create policy "members read posts" on public.posts for select to authenticated using (author = (select auth.uid()) or (select app.moderator()) or ((select app.member()) and not hidden and not author = any (coalesce((select app.shut_out()), '{}'))
  and (audience = 'world' or app.same_campus((select auth.uid()), author))));
create policy "edit your own" on public.posts for update to authenticated using (author = auth.uid() and app.member()) with check (author = auth.uid());
create policy "delete your own" on public.posts for delete to authenticated using (author = auth.uid());

create policy "ask someone" on public.requests for insert to authenticated with check (sender = auth.uid() and app.member() and app.can_see(receiver));
create policy "see your own" on public.requests for select to authenticated using ((select app.member()) and (sender = (select auth.uid()) or receiver = (select auth.uid())) and not app.blocked(sender, receiver));

create policy "only the two people" on public.messages for select to authenticated using (request in (select r.id from public.requests r));
create policy "only after a yes" on public.messages for insert to authenticated with check (sender = auth.uid() and app.member()
  and exists (select 1 from public.requests r where r.id = request and r.status = 'accepted' and app.active(r.sender) and app.active(r.receiver)));

create policy "your blocks" on public.blocks for select to authenticated using (blocker = auth.uid());
create policy "block" on public.blocks for insert to authenticated with check (blocker = auth.uid() and app.member());
create policy "unblock" on public.blocks for delete to authenticated using (blocker = auth.uid());

create policy "moderators read reports" on public.reports for select to authenticated using (app.moderator());
create policy "know if you moderate" on public.moderators for select to authenticated using (id = auth.uid());

-- ---------- actions ----------
create function public.answer_request(request_id bigint, yes boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.member() then raise exception 'Not allowed'; end if;
  update public.requests set status = case when yes then 'accepted' else 'declined' end
    where id = request_id and receiver = auth.uid() and status = 'pending' and not app.blocked(sender, receiver);
  if not found then raise exception 'Not allowed'; end if;
end $$;

-- security invoker on the look-up: you can only report what you can already see
create function app.reported(what text, target text) returns table (about uuid, copy text) language sql stable set search_path = '' as $$
  select p.author, p.title || E'\n' || p.body from public.posts p where what = 'post' and p.id::text = target
  union all select p.id, concat_ws(E'\n', p.name, p.about, p.skills, p.helps) from public.profiles p where what = 'profile' and p.id::text = target
  union all select m.sender, m.body from public.messages m where what = 'message' and m.id::text = target $$;

create function app.save_report(about uuid, what text, target text, copy text, reason text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.reports r where r.reporter = auth.uid() and r.created_at > now() - interval '1 day') >= 20 then raise exception 'Daily limit reached. Try again tomorrow.'; end if;
  insert into public.reports (reporter, about, kind, target, copy, reason) values (auth.uid(), save_report.about, what, save_report.target, save_report.copy, save_report.reason) on conflict do nothing;
  -- three different people reporting a post hides it until a moderator looks
  if what = 'post' and (select count(*) from public.reports r where r.kind = 'post' and r.target = save_report.target and r.status = 'open') >= 3 then
    update public.posts set hidden = true where id::text = save_report.target;
  end if;
end $$;

create function public.report(what text, target text, reason text) returns void language plpgsql set search_path = '' as $$
declare f record;
begin
  if not app.member() then raise exception 'Not allowed'; end if;
  select * into f from app.reported(what, target);
  if f.about is null or f.about = auth.uid() then raise exception 'Not allowed'; end if;
  perform app.save_report(f.about, what, target, f.copy, reason);
end $$;

create function public.moderate(report_id bigint, action text) returns void language plpgsql security definer set search_path = '' as $$
declare r public.reports;
begin
  if not app.moderator() then raise exception 'Not allowed'; end if;
  select * into r from public.reports where id = report_id;
  if not found or action not in ('dismiss', 'hide', 'suspend') then raise exception 'Not allowed'; end if;
  if r.kind = 'post' then update public.posts set hidden = (action <> 'dismiss') where id::text = r.target; end if;
  if action = 'suspend' then
    update public.profiles set suspended = true where id = r.about;
    insert into app.banned select lower(email) from auth.users where id = r.about and email is not null on conflict do nothing;
  end if;
  update public.reports set status = 'closed' where kind = r.kind and target = r.target;
end $$;

-- Deletes the account, profile, posts, requests and messages. A suspended person has to ask a moderator, or they could delete and rejoin.
create function public.delete_me() returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.profiles where id = auth.uid() and suspended) then raise exception 'Ask a moderator to delete this account.'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- Turn this on in Authentication > Hooks > Before User Created. It refuses any other email before an account is made.
create function public.only_universities(event jsonb) returns jsonb language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from app.university(event->'user'->>'email')) then return '{}'::jsonb; end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'Use your university email address.'));
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema app from public, anon, authenticated;
grant execute on function public.answer_request, public.report, public.moderate, public.delete_me to authenticated;
grant execute on function app.verified, app.active, app.member, app.moderator, app.blocked, app.same_campus, app.can_see, app.shut_out, app.my_campus, app.shown_anyway, app.reported to authenticated;
grant execute on function app.save_report to authenticated; -- app isn't exposed to the web API; public.report is the only way in
grant usage on schema app to supabase_auth_admin;
grant execute on function public.only_universities, app.university to supabase_auth_admin;
