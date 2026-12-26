-- Campazz, part 10: the Friday Drop. Once a week, each person who is in gets one other person to talk to. Run once, after talks.sql.
-- Neither side learns what the other answered unless both say yes.

create table public.drop_members (
  member uuid primary key references public.profiles on delete cascade,
  seats int not null default 0 check (seats between 0 and 3),     -- how many people a week they'd talk to about what they've done
  paused boolean not null default false, since timestamptz not null default now());

create table public.drops (
  id bigint generated always as identity primary key, week date not null,
  seeker uuid not null references public.profiles on delete cascade, guide uuid not null references public.profiles on delete cascade,
  peer boolean not null default false,                            -- nobody had done it, so these two want the same thing
  experience bigint references public.experiences on delete set null,
  seeker_yes boolean, guide_yes boolean,
  seeker_hello text not null default '' check (char_length(seeker_hello) <= 300), guide_hello text not null default '' check (char_length(guide_hello) <= 300),
  until timestamptz not null, created_at timestamptz not null default now(), check (seeker <> guide));
create unique index one_drop_per_pair on public.drops (least(seeker, guide), greatest(seeker, guide));   -- the same two people never get each other twice
create unique index one_drop_a_week on public.drops (week, seeker);
create index on public.drops (seeker);
create index on public.drops (guide, week);
create index on public.drops (experience);

-- ---------- matching: the same idea as "words" and "done" in app.js. Keep the two lists of skipped words the same. ----------
create function app.words(t text) returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct case when length(w) > 4 then regexp_replace(w, '(ships?|ing|ies|es|e|s)$', '') else w end), '{}') from regexp_split_to_table(lower(t), '[^[:alnum:]+#]+') w
  where length(w) > 1 and w <> all (string_to_array('a an and are as at be been become do for from get getting go going got have how i in into is it like me my new of on or person someone start starting that the this to try want was who will with work working would you your', ' ')) $$;
create function app.path_words(kind text) returns text language sql immutable set search_path = '' as $$
  select case kind when 'work' then 'jobs internships job career company internship intern placement' when 'study' then 'higher studies study masters degree abroad admission scholarship phd mba' when 'exchange' then 'exchange study abroad semester visit foreign'
    when 'startup' then 'startup business founder company entrepreneur shop brand' when 'exam' then 'exams test certification qualify preparation' when 'competition' then 'competitions case moot hackathon contest win debate'
    when 'research' then 'research writing paper publish thesis journal professor' when 'club' then 'clubs events society committee organise lead student council' else '' end $$;

-- Two people can be put together only if each may already see the other, neither blocked the other, and they aren't in touch already
create function app.can_pair(a uuid, b uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select a <> b and not app.blocked(a, b) and not exists (select 1 from public.requests r where least(r.sender, r.receiver) = least(a, b) and greatest(r.sender, r.receiver) = greatest(a, b))
    and not exists (select 1 from public.drops d where least(d.seeker, d.guide) = least(a, b) and greatest(d.seeker, d.guide) = greatest(a, b))
    and (app.same_campus(a, b) or (select count(*) from public.profiles p where p.id in (a, b) and p.audience = 'world') = 2) $$;

create function app.run_drop(wk date default current_date) returns int language plpgsql security definer set search_path = '' as $$
declare x record; made int := 0; ends timestamptz := now() + interval '52 hours';     -- Friday 8 pm to Sunday midnight, India time
begin
  perform pg_advisory_xact_lock(hashtext('drop'));
  -- two Drops in a row left without an answer: stop, so nobody is given someone who isn't here
  update public.drop_members m set paused = true where not m.paused and 2 = (select count(*) from (select case when d.seeker = m.member then d.seeker_yes else d.guide_yes end as said from public.drops d
    where m.member in (d.seeker, d.guide) and d.until < now() and d.created_at > m.since order by d.id desc limit 2) l where l.said is null);
  -- someone who has done it
  for x in with s as (select p.id, app.words(p.goals) as w from public.drop_members m join public.profiles p on p.id = m.member where not m.paused and not p.suspended and btrim(p.goals) <> ''),
      g as (select e.id, e.member, lower(concat_ws(' ', e.org, e.role, e.note, app.path_words(e.kind))) as t from public.drop_members m join public.profiles p on p.id = m.member join public.experiences e on e.member = p.id where not m.paused and m.seats > 0 and not p.suspended),
      hit as (select s.id as seeker, g.member as guide, g.id as experience, cardinality(s.w) as total, (select count(*) from unnest(s.w) k where position(k in g.t) > 0) as n from s join g on g.member <> s.id)
    select * from hit where n > 0 and n * 3 >= total order by n::numeric / total desc, exists (select 1 from public.confirmations c where c.experience = hit.experience) desc, random()
  loop
    continue when exists (select 1 from public.drops d where d.week = wk and d.seeker = x.seeker) or not app.can_pair(x.seeker, x.guide)
      or (select count(*) from public.drops d where d.week = wk and d.guide = x.guide and not d.peer) >= (select m.seats from public.drop_members m where m.member = x.guide);
    insert into public.drops (week, seeker, guide, experience, until) values (wk, x.seeker, x.guide, x.experience, ends); made := made + 1;
  end loop;
  -- nobody has done it: someone else who wants the same thing
  for x in with s as (select p.id, app.words(p.goals) as w from public.drop_members m join public.profiles p on p.id = m.member where not m.paused and not p.suspended and btrim(p.goals) <> ''),
      hit as (select a.id as seeker, b.id as guide, least(cardinality(a.w), cardinality(b.w)) as total, (select count(*) from unnest(a.w) k where k = any (b.w)) as n from s a join s b on a.id < b.id)
    select * from hit where n > 0 and n * 3 >= total order by n::numeric / total desc, random()
  loop
    continue when exists (select 1 from public.drops d where d.week = wk and (d.seeker in (x.seeker, x.guide) or (d.peer and d.guide in (x.seeker, x.guide)))) or not app.can_pair(x.seeker, x.guide);
    insert into public.drops (week, seeker, guide, peer, until) values (wk, x.seeker, x.guide, true, ends); made := made + 1;
  end loop;
  insert into public.notices (member, actor, kind) select d.seeker, d.guide, 'drop' from public.drops d where d.week = wk and d.until = ends union all select d.guide, d.seeker, 'drop' from public.drops d where d.week = wk and d.until = ends;
  return made;
end $$;

-- ---------- what the app can call ----------
create function public.join_drop(seats int) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.member() then raise exception 'Not allowed'; end if;
  if join_drop.seats > 0 and not exists (select 1 from public.experiences e where e.member = auth.uid()) then raise exception 'Add something you''ve done first, so people know what to ask.'; end if;
  if join_drop.seats = 0 and not exists (select 1 from public.profiles p where p.id = auth.uid() and btrim(p.goals) <> '') then raise exception 'Add what you want to do first.'; end if;
  insert into public.drop_members as m (member, seats) values (auth.uid(), join_drop.seats) on conflict (member) do update set seats = excluded.seats, since = case when m.paused then now() else m.since end, paused = false;
end $$;
create function public.leave_drop() returns void language sql security definer set search_path = '' as $$ delete from public.drop_members where member = auth.uid() $$;

create function public.drop_state() returns table (joined boolean, seats int, paused boolean, people int) language sql stable security definer set search_path = '' as $$
  select m.member is not null, coalesce(m.seats, 0), coalesce(m.paused, false), (select count(*)::int from public.drop_members x where not x.paused and app.active(x.member))
  from (select 1) one left join public.drop_members m on m.member = auth.uid() where app.member() $$;

-- "asks" is the one who writes the first question. "met" is the only thing that ever says what the other person answered
create function public.my_drops() returns table (id bigint, week date, other uuid, asks boolean, guiding boolean, peer boolean, experience bigint, said boolean, met boolean, until timestamptz) language sql stable security definer set search_path = '' as $$
  select d.id, d.week, case when d.seeker = auth.uid() then d.guide else d.seeker end, d.seeker = auth.uid(), d.guide = auth.uid() and not d.peer, d.peer, d.experience, case when d.seeker = auth.uid() then d.seeker_yes else d.guide_yes end, coalesce(d.seeker_yes and d.guide_yes, false), d.until
  from public.drops d where auth.uid() in (d.seeker, d.guide) and d.created_at > now() - interval '60 days' and app.can_see(case when d.seeker = auth.uid() then d.guide else d.seeker end) order by d.id desc $$;

create function public.answer_drop(id bigint, yes boolean, hello text) returns boolean language plpgsql security definer set search_path = '' as $$
declare d public.drops; o uuid; lead boolean; r bigint;
begin
  select * into d from public.drops x where x.id = answer_drop.id and auth.uid() in (x.seeker, x.guide) for update;
  lead := d.seeker = auth.uid(); o := case when lead then d.guide else d.seeker end;
  if d.id is null or not app.can_see(o) then raise exception 'Not allowed'; end if;
  if d.until < now() then raise exception 'This Drop has closed. The next one is on Friday.'; end if;
  if (case when lead then d.seeker_yes else d.guide_yes end) is not null then raise exception 'You''ve already answered.'; end if;
  if yes and lead and char_length(btrim(coalesce(hello, ''))) < 10 then raise exception 'Write one real question, so you both know where to start.'; end if;
  if lead then update public.drops x set seeker_yes = yes, seeker_hello = case when yes then btrim(hello) else '' end where x.id = d.id returning * into d;
  else update public.drops x set guide_yes = yes, guide_hello = case when yes then btrim(coalesce(hello, '')) else '' end where x.id = d.id returning * into d; end if;
  if not coalesce(d.seeker_yes and d.guide_yes, false) then return false; end if;
  -- both said yes: open the chat, with the seeker's question first
  perform set_config('app.team', 'yes', true);      -- no second alert: this sends its own
  select q.id into r from public.requests q where least(q.sender, q.receiver) = least(d.seeker, d.guide) and greatest(q.sender, q.receiver) = greatest(d.seeker, d.guide) for update;
  if r is null then insert into public.requests (sender, receiver, note, status) values (d.seeker, d.guide, d.seeker_hello, 'accepted') returning requests.id into r;
  else update public.requests q set status = 'accepted' where q.id = r; insert into public.messages (request, sender, body) values (r, d.seeker, d.seeker_hello); end if;
  if d.guide_hello <> '' then insert into public.messages (request, sender, body) values (r, d.guide, d.guide_hello); end if;
  perform set_config('app.team', '', true);
  insert into public.notices (member, actor, kind) values (o, auth.uid(), 'met');
  return true;
end $$;

alter table public.notices drop constraint notices_kind_check, add constraint notices_kind_check check (kind in ('like', 'comment', 'ask', 'yes', 'vouch', 'proof', 'join', 'joined', 'cheer', 'company', 'removed', 'sprint', 'slot', 'slotoff', 'keep', 'kept', 'drop', 'met'));

-- ---------- who can do what ----------
alter table public.drop_members enable row level security;     -- no policy: only the functions here read these
alter table public.drops enable row level security;
revoke all on public.drop_members, public.drops from public, anon, authenticated;
revoke execute on function app.words, app.path_words, app.can_pair, app.run_drop, public.join_drop, public.leave_drop, public.drop_state, public.my_drops, public.answer_drop from public, anon, authenticated;
grant execute on function public.join_drop, public.leave_drop, public.drop_state, public.my_drops, public.answer_drop to authenticated;
