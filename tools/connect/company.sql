-- Campazz, part 6: the company confirms it, and members can doubt an entry. Run once, after circles.sql.
-- A manager gets one email with a private link. The student never sees that link, or they could answer it themselves:
-- only the ask-company function (service_role) can start a check, and only a scrambled copy of the link is stored.

create table public.checks (
  id bigint generated always as identity primary key,
  experience bigint references public.experiences on delete set null,   -- the row stays, so deleting an entry doesn't reset the limits
  member uuid not null references public.profiles on delete cascade,
  domain text not null,                       -- the part of the address after the @. The address itself is never stored.
  mail text,                                  -- scrambled address, only to limit how often one person is asked. Cleared after 30 days.
  token text not null unique,                 -- scrambled link
  state text not null default 'sent' check (state in ('sent', 'yes', 'partly', 'no')),
  answered_at timestamptz,
  created_at timestamptz not null default now());
create index on public.checks (experience);
create index on public.checks (member);
create index on public.checks (mail);
create unique index one_open_check on public.checks (experience) where state in ('sent', 'yes');
create table app.no_mail (mail text primary key);              -- people who said "never ask me again"
create table app.caught (member uuid primary key references public.profiles on delete cascade, created_at timestamptz not null default now());  -- a moderator found a false entry
create function app.caught_out(who uuid) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from app.caught c where c.member = who) $$;

-- Free, throwaway and university addresses don't speak for a company
create function app.company_domain(d text) returns boolean language sql stable security definer set search_path = '' as $$
  select d ~ '^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$' and d !~ '(^|\.)xn--'
    and not d ~ '(^|\.)(gmail|googlemail|yahoo|ymail|rocketmail|outlook|hotmail|live|msn|icloud|me|mac|aol|proton|protonmail|pm|gmx|mail|email|yandex|zohomail|rediffmail|rediff|tutanota|tuta|fastmail|hey|mailinator|guerrillamail|yopmail|tempmail|temp-mail|10minutemail|sharklasers|trashmail|dispostable|maildrop|getnada|moakt|inbox|qq|163|126)\.[a-z]{2,3}(\.[a-z]{2})?$'
    and not exists (select 1 from app.university('x@' || d)) $$;

-- Everything that has to be true before an email goes out. The function asks this as the student, then starts the check itself.
create function app.company_problem(who uuid, exp bigint, d text, m text) returns text language sql stable security definer set search_path = '' as $$
  select case
    when x.id is null then 'Choose something from your own profile.'
    when x.kind <> 'work' or x.started is null then 'Only a job or internship with dates can be confirmed by a company.'
    when x.started > current_date then 'You can ask once it has started.'
    when app.caught_out(who) then 'You can''t ask companies to confirm your profile at the moment.'
    when not app.company_domain(d) then 'Use their work email. Personal and university addresses don''t count.'
    when concat_ws(' ', p.name, x.org, x.role) ~* '(https?:|www\.|@|\.(com|in|net|org|io|co|xyz|ru|info|biz)\M)' then 'Take links and email addresses out of your name, company or role first.'
    when exists (select 1 from public.checks c where c.experience = exp and c.state = 'yes') then 'This is already confirmed.'
    when exists (select 1 from public.checks c where c.experience = exp and c.state = 'sent' and c.created_at > now() - interval '14 days') then 'You''ve already asked. They have 14 days to answer.'
    when exists (select 1 from public.checks c where c.member = who and c.domain = d and c.state = 'no' and c.answered_at > now() - interval '180 days') then 'This company said no recently, so you can''t ask it again yet.'
    when (select count(*) from public.checks c where c.member = who and c.created_at > now() - interval '1 day') >= 3 then 'Daily limit reached. Try again tomorrow.'
    when m is not null and exists (select 1 from app.no_mail n where n.mail = m) then 'This person doesn''t want these emails. Try someone else at the company.'
    when m is not null and (select count(*) from public.checks c where c.mail = m and c.created_at > now() - interval '30 days') >= 10 then 'This person has been asked a lot this month. Try someone else at the company.'
  end from (select 1) one left join public.experiences x on x.id = exp and x.member = who left join public.profiles p on p.id = who $$;
create function public.company_ready(exp bigint, domain text) returns table (name text, role text, org text, started date, ended date) language plpgsql stable security definer set search_path = '' as $$
declare why text;
begin
  if not app.member() then raise exception 'Not allowed'; end if;
  why := app.company_problem(auth.uid(), exp, company_ready.domain, null); if why is not null then raise exception '%', why; end if;
  return query select p.name, x.role, x.org, x.started, x.ended from public.experiences x join public.profiles p on p.id = x.member where x.id = exp;
end $$;
create function public.begin_company_check(who uuid, exp bigint, domain text, mail text, token text) returns void language plpgsql security definer set search_path = '' as $$
declare why text;
begin
  perform pg_advisory_xact_lock(hashtext('checks' || who::text));
  why := app.company_problem(who, exp, begin_company_check.domain, begin_company_check.mail); if why is not null then raise exception '%', why; end if;
  update public.checks c set mail = null where c.created_at < now() - interval '30 days' and c.mail is not null;
  delete from public.checks c where c.experience = exp and c.state = 'sent';       -- an old one nobody answered
  insert into public.checks (experience, member, domain, mail, token) values (exp, who, begin_company_check.domain, begin_company_check.mail, begin_company_check.token);
end $$;
create function public.cancel_company_check(token text) returns void language sql security definer set search_path = '' as $$ delete from public.checks c where c.token = cancel_company_check.token and c.state = 'sent' $$;

-- ---------- the manager's page. No account: the link is the key, once, for 14 days. ----------
create function app.scramble(t text) returns text language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(t, 'UTF8')), 'hex') $$;
create function public.company_question(link text) returns table (name text, role text, org text, started date, ended date, domain text) language sql stable security definer set search_path = '' as $$
  select p.name, x.role, x.org, x.started, x.ended, c.domain from public.checks c join public.experiences x on x.id = c.experience join public.profiles p on p.id = c.member
  where c.token = app.scramble(link) and c.state = 'sent' and c.created_at > now() - interval '14 days' and not p.suspended $$;
create function public.company_answer(link text, answer text) returns void language plpgsql security definer set search_path = '' as $$
declare c public.checks; x public.experiences;
begin
  select * into c from public.checks k where k.token = app.scramble(link) and k.state = 'sent' and k.created_at > now() - interval '14 days' for update;
  if not found or answer not in ('yes', 'partly', 'no', 'never') then raise exception 'This link has been used or has run out.'; end if;
  if answer = 'never' then insert into app.no_mail select c.mail where c.mail is not null on conflict do nothing; delete from public.checks where id = c.id; return; end if;
  select * into x from public.experiences where id = c.experience;
  if x.id is null then raise exception 'This link has been used or has run out.'; end if;
  update public.checks set state = answer, answered_at = now() where id = c.id;
  insert into public.notices (member, actor, kind, experience) values (c.member, c.member, 'company', x.id);
  if answer = 'no' then insert into public.reports (reporter, about, kind, target, copy, reason) values (null, c.member, 'experience', x.id::text, concat_ws(', ', x.role, x.org, x.started, x.ended), 'Someone at ' || c.domain || ' said this isn''t right'); end if;
end $$;

-- ---------- who sees what: everyone who can see the entry sees a yes; only you see the rest ----------
create function app.companies(ids bigint[]) returns table (experience bigint, domain text, state text) language sql stable security definer set search_path = '' as $$
  select distinct on (c.experience) c.experience, c.domain, case when c.state = 'sent' and c.created_at <= now() - interval '14 days' then 'late' else c.state end from public.checks c
  where c.experience = any (ids) and (c.state = 'yes' or c.member = auth.uid()) order by c.experience, (c.state = 'yes') desc, c.id desc $$;
create function public.companies() returns table (experience bigint, domain text, state text) language sql stable set search_path = '' as
$$ select * from app.companies(coalesce((select array_agg(id) from (select id from public.experiences order by id desc limit 1000) e), '{}')) $$;

-- Reality checks say when the company confirmed the job, but only if the writer is named: on an unnamed one it could give them away.
drop function public.reality();
create function public.reality() returns table (id bigint, org text, place text, role text, paid text, matched text, again boolean, did text, written date, author uuid, confirmed boolean, mine boolean, unnamed boolean, experience bigint, hidden boolean, company boolean)
language sql stable security definer set search_path = '' as $$
  select r.id, (select btrim(split_part(e.org, ',', 1)) from public.experiences e where app.place(e.org) = app.place(x.org) order by e.id limit 1), app.place(x.org),
    case when s.named then x.role else '' end, r.paid, r.matched, r.again, r.did, date_trunc('month', r.created_at)::date, case when s.named then r.member end,
    app.confirmed(x.id) > 0, r.member = auth.uid(), r.anon, case when r.member = auth.uid() then x.id end, r.hidden,
    not r.anon and s.named and exists (select 1 from public.checks c where c.experience = x.id and c.state = 'yes')
  from public.reviews r join public.experiences x on x.id = r.experience
    cross join lateral (select r.member = auth.uid() or (not r.anon and app.can_see(r.member)) as named) s
  where app.member() and app.active(r.member) and (not r.hidden or r.member = auth.uid()) and (r.anon or r.member = auth.uid() or not app.blocked(auth.uid(), r.member))
  order by r.id desc limit 500 $$;

-- ---------- "I doubt this": a moderator can take a false entry off ----------
alter table public.notices drop constraint notices_kind_check, add constraint notices_kind_check check (kind in ('like', 'comment', 'ask', 'yes', 'vouch', 'proof', 'join', 'joined', 'cheer', 'company', 'removed'));
alter table public.reports drop constraint reports_kind_check, add constraint reports_kind_check check (kind in ('post', 'profile', 'message', 'comment', 'review', 'join', 'journey', 'experience'));
drop policy "confirm if you were there" on public.confirmations;
create policy "confirm if you were there" on public.confirmations for insert to authenticated with check (member = auth.uid() and app.member() and not app.caught_out(auth.uid()) and experience in (select e.id from public.experiences e) and app.was_there(experience, auth.uid()));

create or replace function app.reported(what text, target text) returns table (about uuid, copy text) language sql stable set search_path = '' as $$
  select p.author, concat_ws(E'\n', p.title, p.body, nullif(p.needs, '')) from public.posts p where what = 'post' and p.id::text = target
  union all select p.id, concat_ws(E'\n', p.name, p.about, p.skills, p.helps, p.goals, (select string_agg(concat_ws(', ', e.role, e.org, e.note), E'\n') from public.experiences e where e.member = p.id)) from public.profiles p where what = 'profile' and p.id::text = target
  union all select m.sender, m.body from public.messages m where what = 'message' and m.id::text = target
  union all select c.author, c.body from public.comments c where what = 'comment' and c.id::text = target
  union all select r.about, r.copy from app.reported_review(target) r where what = 'review'
  union all select j.member, j.note from public.joins j where what = 'join' and j.id::text = target
  union all select e.member, concat_ws(', ', e.role, e.org, coalesce(e.started::text, nullif(e.period, '')), e.ended) from public.experiences e where what = 'experience' and e.id::text = target
  union all select j.member, concat_ws(E'\n', j.title, (select string_agg(d.line, E'\n' order by d.day desc) from (select * from public.days d where d.journey = j.id order by d.day desc limit 5) d)) from public.journeys j where what = 'journey' and j.id::text = target $$;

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
  if r.kind = 'experience' and action <> 'dismiss' then        -- it was false: it goes, and so does everything this person confirmed for others
    delete from public.experiences where id::text = r.target and member = r.about;
    if found then
      delete from public.confirmations where member = r.about; insert into app.caught (member) values (r.about) on conflict do nothing;
      insert into public.notices (member, actor, kind) values (r.about, r.about, 'removed');
    end if;
  end if;
  if action = 'suspend' then
    update public.profiles set suspended = true where id = r.about;
    insert into app.banned select lower(email) from auth.users where id = r.about and email is not null on conflict do nothing;
  end if;
  update public.reports set status = 'closed' where kind = r.kind and target = r.target;
end $$;

alter table public.checks enable row level security;   -- no policy: only the functions here read it
alter table app.no_mail enable row level security;
alter table app.caught enable row level security;
revoke all on public.checks, app.no_mail, app.caught from public, anon, authenticated;
revoke execute on function app.caught_out, app.company_domain, app.company_problem, app.scramble, app.companies, public.company_ready, public.begin_company_check, public.cancel_company_check, public.company_question, public.company_answer, public.companies, public.reality from public, anon, authenticated;
grant execute on function app.caught_out, app.companies, public.companies, public.company_ready, public.reality to authenticated;
grant execute on function public.company_question, public.company_answer to anon, authenticated;
grant execute on function public.begin_company_check, public.cancel_company_check to service_role;
