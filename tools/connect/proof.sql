-- Campazz, part 4: is it real? People who were there confirm each other's experience, and past interns say how it really was.
-- Run once, after paths.sql.

-- ---------- dates, so we can tell who was somewhere at the same time ----------
alter table public.experiences add column started date check (extract(day from started) = 1), add column ended date check (extract(day from ended) = 1),
  add constraint experiences_dates_check check (ended is null or (started is not null and ended >= started));
grant insert (started, ended) on public.experiences to authenticated;

-- "Acme Bank Pvt. Ltd., Gurugram" and "acme bank" are the same place
create function app.place(org text) returns text language sql immutable set search_path = '' as
$$ select coalesce(nullif(regexp_replace(regexp_replace(lower(split_part(org, ',', 1)), '\m(private|pvt|limited|ltd|llp|inc|corp|corporation|company|co)\M', '', 'g'), '[^[:alnum:]]+', '', 'g'), ''), lower(btrim(org))) $$;
create index on public.experiences (app.place(org));

-- ---------- confirmations ----------
create table public.confirmations (
  experience bigint not null references public.experiences on delete cascade,
  member uuid not null default auth.uid() references public.profiles on delete cascade,   -- who confirms it
  created_at timestamptz not null default now(), primary key (experience, member));
create index on public.confirmations (member);
create trigger daily before insert on public.confirmations for each row execute function app.limit_rows('member', '10');

-- Someone was there if they list the same place, for a time that overlaps. If they later remove that from their profile, their confirmation stops counting.
create function app.was_there(exp bigint, who uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.experiences x join public.experiences y on app.place(y.org) = app.place(x.org)
    where x.id = exp and y.member = who and x.member <> who and x.kind in ('work', 'startup', 'club', 'research') and y.kind in ('work', 'startup', 'club', 'research')
      and x.started <= current_date and y.started <= current_date and x.started <= coalesce(y.ended, 'infinity') and y.started <= coalesce(x.ended, 'infinity')) $$;
create function app.confirmed(exp bigint) returns int language sql stable security definer set search_path = '' as
$$ select count(*)::int from public.confirmations c where c.experience = exp and app.active(c.member) and app.was_there(exp, c.member) $$;

create function app.proofs(ids bigint[]) returns table (experience bigint, n int, mine boolean, can boolean, who uuid[], could uuid[]) language sql stable security definer set search_path = '' as $$
  select x.id, app.confirmed(x.id), exists (select 1 from public.confirmations c where c.experience = x.id and c.member = auth.uid()), app.was_there(x.id, auth.uid()),
    -- names only of people you're allowed to see
    coalesce((select array_agg(c.member) from public.confirmations c where c.experience = x.id and app.was_there(x.id, c.member) and app.can_see(c.member)), '{}'),
    -- for your own: who could confirm it and hasn't
    case when x.member = auth.uid() then coalesce((select array_agg(distinct y.member) from public.experiences y where app.place(y.org) = app.place(x.org) and app.was_there(x.id, y.member) and app.can_see(y.member)
      and not exists (select 1 from public.confirmations c where c.experience = x.id and c.member = y.member)), '{}') else '{}' end
  from public.experiences x where x.id = any (ids) $$;
-- runs as the person asking, so it only covers experience they can see
create function public.proofs() returns table (experience bigint, n int, mine boolean, can boolean, who uuid[], could uuid[]) language sql stable set search_path = '' as
$$ select * from app.proofs(coalesce((select array_agg(id) from (select id from public.experiences order by id desc limit 1000) e), '{}')) $$;

-- ---------- alerts ----------
alter table public.notices add column experience bigint references public.experiences on delete cascade,
  drop constraint notices_kind_check, add constraint notices_kind_check check (kind in ('like', 'comment', 'ask', 'yes', 'vouch', 'proof'));
create index on public.notices (experience);
create unique index one_proof_notice on public.notices (actor, member, experience, kind) where kind in ('vouch', 'proof');
create function app.tell_proof() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notices (member, actor, kind, experience) select x.member, new.member, 'proof', x.id from public.experiences x where x.id = new.experience on conflict do nothing;
  return null;
end $$;
create trigger tell after insert on public.confirmations for each row execute function app.tell_proof();

-- Ask one person who was there. Once each, ten a day.
create function public.ask_confirm(exp bigint, who uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.member() or not exists (select 1 from public.experiences x where x.id = exp and x.member = auth.uid()) or not app.was_there(exp, who) or not app.can_see(who) then raise exception 'Not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext('vouch' || auth.uid()::text));
  if (select count(*) from public.notices n where n.actor = auth.uid() and n.kind = 'vouch' and n.created_at > now() - interval '1 day') >= 10 then raise exception 'Daily limit reached. Try again tomorrow.'; end if;
  insert into public.notices (member, actor, kind, experience) values (who, auth.uid(), 'vouch', exp) on conflict do nothing;
end $$;

-- ---------- reality checks: how a job or internship really was ----------
create table public.reviews (
  id bigint generated always as identity primary key,
  experience bigint not null unique references public.experiences on delete cascade,   -- only someone who lists it can review it, once
  member uuid not null default auth.uid() references public.profiles on delete cascade,
  paid text not null check (paid in ('paid', 'unpaid', 'charged')),       -- charged: the student had to pay them
  matched text not null check (matched in ('yes', 'partly', 'no')),       -- was it what they were promised?
  again boolean not null,
  did text not null check (char_length(btrim(did)) between 20 and 600),
  anon boolean not null,
  hidden boolean not null default false,
  created_at timestamptz not null default now());
create index on public.reviews (member);
create trigger daily before insert on public.reviews for each row execute function app.limit_rows('member', '5');

-- An unnamed review never gives away who wrote it: no name, no role, no exact date, and the company spelled the way the first person here spelled it.
-- It also stays visible to someone the writer has blocked, because disappearing would give it away.
create function public.reality() returns table (id bigint, org text, place text, role text, paid text, matched text, again boolean, did text, written date, author uuid, confirmed boolean, mine boolean, unnamed boolean, experience bigint, hidden boolean)
language sql stable security definer set search_path = '' as $$
  select r.id, (select btrim(split_part(e.org, ',', 1)) from public.experiences e where app.place(e.org) = app.place(x.org) order by e.id limit 1), app.place(x.org),
    case when s.named then x.role else '' end, r.paid, r.matched, r.again, r.did, date_trunc('month', r.created_at)::date, case when s.named then r.member end,
    app.confirmed(x.id) > 0, r.member = auth.uid(), r.anon, case when r.member = auth.uid() then x.id end, r.hidden
  from public.reviews r join public.experiences x on x.id = r.experience
    cross join lateral (select r.member = auth.uid() or (not r.anon and app.can_see(r.member)) as named) s
  where app.member() and app.active(r.member) and (not r.hidden or r.member = auth.uid()) and (r.anon or r.member = auth.uid() or not app.blocked(auth.uid(), r.member))
  order by r.id desc limit 500 $$;

-- ---------- who can do what ----------
alter table public.confirmations enable row level security;
alter table public.reviews enable row level security;
revoke all on public.confirmations, public.reviews from anon, authenticated;
grant select, delete on public.confirmations, public.reviews to authenticated;
grant insert (experience) on public.confirmations to authenticated;
grant insert (experience, paid, matched, again, did, anon) on public.reviews to authenticated;

create policy "your confirmations" on public.confirmations for select to authenticated using (member = auth.uid());
create policy "confirm if you were there" on public.confirmations for insert to authenticated with check (member = auth.uid() and app.member() and experience in (select e.id from public.experiences e) and app.was_there(experience, auth.uid()));
create policy "take it back" on public.confirmations for delete to authenticated using (member = auth.uid());

create policy "your reviews" on public.reviews for select to authenticated using (member = auth.uid());   -- everyone else reads them through reality()
create policy "review your own job" on public.reviews for insert to authenticated with check (member = auth.uid() and app.member()
  and experience in (select e.id from public.experiences e where e.member = auth.uid() and e.kind = 'work' and (e.started is null or e.started <= current_date)));
create policy "delete your own" on public.reviews for delete to authenticated using (member = auth.uid());

-- ---------- reports now cover reality checks ----------
alter table public.reports drop constraint reports_kind_check, add constraint reports_kind_check check (kind in ('post', 'profile', 'message', 'comment', 'review'));
create function app.reported_review(target text) returns table (about uuid, copy text) language sql stable security definer set search_path = '' as
$$ select r.member, x.org || E'\n' || r.did from public.reviews r join public.experiences x on x.id = r.experience where r.id::text = target and app.member() and not r.hidden $$;
create or replace function app.reported(what text, target text) returns table (about uuid, copy text) language sql stable set search_path = '' as $$
  select p.author, p.title || E'\n' || p.body from public.posts p where what = 'post' and p.id::text = target
  union all select p.id, concat_ws(E'\n', p.name, p.about, p.skills, p.helps, p.goals, (select string_agg(concat_ws(', ', e.role, e.org, e.note), E'\n') from public.experiences e where e.member = p.id)) from public.profiles p where what = 'profile' and p.id::text = target
  union all select m.sender, m.body from public.messages m where what = 'message' and m.id::text = target
  union all select c.author, c.body from public.comments c where what = 'comment' and c.id::text = target
  union all select r.about, r.copy from app.reported_review(target) r where what = 'review' $$;

create or replace function app.save_report(about uuid, what text, target text, copy text, reason text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.reports r where r.reporter = auth.uid() and r.created_at > now() - interval '1 day') >= 20 then raise exception 'Daily limit reached. Try again tomorrow.'; end if;
  insert into public.reports (reporter, about, kind, target, copy, reason) values (auth.uid(), save_report.about, what, save_report.target, save_report.copy, save_report.reason) on conflict do nothing;
  -- three different people reporting a post, comment or reality check hides it until a moderator looks
  if (select count(*) from public.reports r where r.kind = what and r.target = save_report.target and r.status = 'open') >= 3 then
    if what = 'post' then update public.posts set hidden = true where id::text = save_report.target; end if;
    if what = 'comment' then update public.comments set hidden = true where id::text = save_report.target; end if;
    if what = 'review' then update public.reviews set hidden = true where id::text = save_report.target; end if;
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
  if action = 'suspend' then
    update public.profiles set suspended = true where id = r.about;
    insert into app.banned select lower(email) from auth.users where id = r.about and email is not null on conflict do nothing;
  end if;
  update public.reports set status = 'closed' where kind = r.kind and target = r.target;
end $$;

revoke execute on function app.place, app.was_there, app.confirmed, app.proofs, app.tell_proof, app.reported_review, public.proofs, public.ask_confirm, public.reality from public, anon, authenticated;
grant execute on function app.place, app.was_there, app.proofs, app.reported_review, public.proofs, public.ask_confirm, public.reality to authenticated;
