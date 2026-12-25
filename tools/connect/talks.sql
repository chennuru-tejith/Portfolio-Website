-- Campazz, part 9: free to talk, answers that stay, team rooms, interview notes, what didn't work. Run once, after cv.sql.

-- ---------- free to talk: 15-minute slots ----------
create table public.offers (
  id bigint generated always as identity primary key,
  host uuid not null default auth.uid() references public.profiles on delete cascade,
  topic text not null check (char_length(btrim(topic)) between 3 and 120),
  starts timestamptz not null, slots int not null check (slots between 1 and 8),
  campus boolean not null default false, hidden boolean not null default false, created_at timestamptz not null default now());
create index on public.offers (host);
create index on public.offers (starts);
create table public.bookings (
  id bigint generated always as identity primary key,
  offer bigint not null references public.offers on delete cascade, n int not null,
  member uuid not null default auth.uid() references public.profiles on delete cascade,
  question text not null check (char_length(btrim(question)) between 10 and 300), created_at timestamptz not null default now(),
  unique (offer, n), unique (offer, member));
create index on public.bookings (member);

create function app.sees_offer(o public.offers) returns boolean language sql stable security definer set search_path = '' as
$$ select app.member() and (o.host = auth.uid() or (not o.hidden and app.can_see(o.host) and (not o.campus or app.same_campus(auth.uid(), o.host)))) $$;

create function public.offer_talk(topic text, starts timestamptz, slots int, campus boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.member() then raise exception 'Not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext('offers' || auth.uid()::text));
  if offer_talk.starts < now() - interval '1 minute' or offer_talk.starts > now() + interval '14 days' then raise exception 'Choose a time in the next 14 days.'; end if;
  if (select count(*) from public.offers o where o.host = auth.uid() and o.starts > now()) >= 3 then raise exception 'You already have three open times. Cancel one first.'; end if;
  if (select count(*) from public.offers o where o.host = auth.uid() and o.created_at > now() - interval '1 day') >= 6 then raise exception 'Daily limit reached. Try again tomorrow.'; end if;
  if exists (select 1 from public.offers o where o.host = auth.uid() and tstzrange(o.starts, o.starts + o.slots * interval '15 minutes') && tstzrange(offer_talk.starts, offer_talk.starts + offer_talk.slots * interval '15 minutes')) then raise exception 'You''re already free to talk at that time.'; end if;
  insert into public.offers (host, topic, starts, slots, campus) values (auth.uid(), offer_talk.topic, offer_talk.starts, offer_talk.slots, offer_talk.campus);
end $$;

-- Taking a slot opens a chat, because the host has already said they're free. Someone they turned down before can't use this to get round it.
create function public.take_slot(offer bigint, n int, question text) returns bigint language plpgsql security definer set search_path = '' as $$
declare o public.offers; r public.requests;
begin
  perform pg_advisory_xact_lock(hashtext('bookings' || auth.uid()::text));
  select * into o from public.offers x where x.id = take_slot.offer for update;
  if o.id is null or o.host = auth.uid() or not app.sees_offer(o) then raise exception 'Not allowed'; end if;
  if take_slot.n < 0 or take_slot.n >= o.slots or o.starts + take_slot.n * interval '15 minutes' <= now() then raise exception 'That time has passed. Choose another.'; end if;
  if exists (select 1 from public.bookings b where b.offer = o.id and b.member = auth.uid()) then raise exception 'You already have a time with them.'; end if;
  if exists (select 1 from public.bookings b where b.offer = o.id and b.n = take_slot.n) then raise exception 'Someone just took that time. Choose another.'; end if;
  if (select count(*) from public.bookings b where b.member = auth.uid() and b.created_at > now() - interval '7 days') >= 2 then raise exception 'You can hold two talks a week, so everyone gets a turn.'; end if;
  select * into r from public.requests q where least(q.sender, q.receiver) = least(o.host, auth.uid()) and greatest(q.sender, q.receiver) = greatest(o.host, auth.uid()) for update;
  if r.status = 'declined' then raise exception 'You can''t book this one.'; end if;
  insert into public.bookings (offer, n, member, question) values (o.id, take_slot.n, auth.uid(), take_slot.question);
  perform set_config('app.team', 'yes', true);      -- no second alert: the booking sends its own
  if r.id is null then insert into public.requests (sender, receiver, note, status) values (auth.uid(), o.host, take_slot.question, 'accepted') returning * into r;
  else
    update public.requests set status = 'accepted' where id = r.id and status = 'pending';
    insert into public.messages (request, sender, body) values (r.id, auth.uid(), take_slot.question);
  end if;
  perform set_config('app.team', '', true);
  insert into public.notices (member, actor, kind) values (o.host, auth.uid(), 'slot');
  return r.id;
end $$;

create function public.drop_slot(booking bigint) returns void language plpgsql security definer set search_path = '' as $$
declare b public.bookings; h uuid;
begin
  if not app.member() then raise exception 'Not allowed'; end if;
  select * into b from public.bookings x where x.id = drop_slot.booking; select o.host into h from public.offers o where o.id = b.offer;
  if b.id is null or auth.uid() not in (b.member, h) then raise exception 'Not allowed'; end if;
  delete from public.bookings where id = b.id;
  insert into public.notices (member, actor, kind) values (case when auth.uid() = h then b.member else h end, auth.uid(), 'slotoff');
end $$;
create function public.cancel_talk(offer bigint) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.member() or not exists (select 1 from public.offers o where o.id = cancel_talk.offer and o.host = auth.uid()) then raise exception 'Not allowed'; end if;
  insert into public.notices (member, actor, kind) select b.member, auth.uid(), 'slotoff' from public.bookings b join public.offers o on o.id = b.offer where b.offer = cancel_talk.offer and o.starts + (b.n + 1) * interval '15 minutes' > now();
  delete from public.offers where id = cancel_talk.offer;
end $$;

-- Others see which times are gone, not who took them. The host sees who, and what they want to ask.
create function public.talks() returns table (id bigint, host uuid, topic text, starts timestamptz, slots int, campus boolean, hidden boolean, taken int[], booking bigint, my_n int, booked jsonb) language sql stable security definer set search_path = '' as $$
  select o.id, o.host, o.topic, o.starts, o.slots, o.campus, o.hidden, coalesce((select array_agg(b.n) from public.bookings b where b.offer = o.id), '{}'), m.id, m.n,
    case when o.host = auth.uid() then (select jsonb_agg(jsonb_build_object('id', b.id, 'member', b.member, 'n', b.n, 'question', b.question) order by b.n) from public.bookings b where b.offer = o.id) end
  from public.offers o left join public.bookings m on m.offer = o.id and m.member = auth.uid()
  where app.member() and o.starts + o.slots * interval '15 minutes' > now() and (app.sees_offer(o) or (m.id is not null and app.can_see(o.host)))
  order by o.starts limit 200 $$;

create function app.unbook() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.bookings b using public.offers o where o.id = b.offer and ((o.host = new.blocker and b.member = new.blocked) or (o.host = new.blocked and b.member = new.blocker)); return null;
end $$;
create trigger unbook after insert on public.blocks for each row execute function app.unbook();

-- ---------- answers that stay: both people have to agree ----------
create table public.answers (
  id bigint generated always as identity primary key,
  author uuid not null references public.profiles on delete cascade,             -- who gave the answer
  asker uuid references public.profiles on delete set null, proposer uuid,
  question text not null check (char_length(btrim(question)) between 5 and 200), answer text not null check (char_length(btrim(answer)) between 20 and 1200),
  named boolean not null default false, state text not null default 'waiting' check (state in ('waiting', 'public')), hidden boolean not null default false, created_at timestamptz not null default now());
create index on public.answers (author);
create index on public.answers (asker);

create function public.keep_answer(request bigint, theirs boolean, question text, answer text, named boolean) returns void language plpgsql security definer set search_path = '' as $$
declare r public.requests; o uuid;
begin
  select * into r from public.requests q where q.id = keep_answer.request and q.status = 'accepted' and auth.uid() in (q.sender, q.receiver);
  o := case when r.sender = auth.uid() then r.receiver else r.sender end;
  if r.id is null or not app.member() or not app.active(o) or app.blocked(auth.uid(), o) then raise exception 'Not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext('answers' || auth.uid()::text));
  if (select count(*) from public.answers a where a.proposer = auth.uid() and a.created_at > now() - interval '1 day') >= 5 then raise exception 'Daily limit reached. Try again tomorrow.'; end if;
  -- only the person who gave the answer decides whether their name is on it
  insert into public.answers (author, asker, proposer, question, answer, named) values (case when theirs then o else auth.uid() end, case when theirs then auth.uid() else o end, auth.uid(), keep_answer.question, keep_answer.answer, not theirs and keep_answer.named);
  insert into public.notices (member, actor, kind) values (o, auth.uid(), 'keep');
end $$;
create function public.agree_answer(id bigint, named boolean) returns void language plpgsql security definer set search_path = '' as $$
declare a public.answers;
begin
  select * into a from public.answers x where x.id = agree_answer.id and x.state = 'waiting' for update;
  if a.id is null or not app.member() or auth.uid() not in (a.author, a.asker) or auth.uid() = a.proposer then raise exception 'Not allowed'; end if;
  update public.answers x set state = 'public', named = case when a.author = auth.uid() then agree_answer.named else a.named end where x.id = a.id;
  insert into public.notices (member, actor, kind) values (a.proposer, auth.uid(), 'kept');
end $$;
create function public.drop_answer(id bigint) returns void language plpgsql security definer set search_path = '' as $$      -- either of them, any time
begin
  delete from public.answers x where x.id = drop_answer.id and app.member() and auth.uid() in (x.author, x.asker); if not found then raise exception 'Not allowed'; end if;
end $$;
create function public.answers_list() returns table (id bigint, question text, answer text, author uuid, named boolean, state text, mine boolean, wrote boolean, agree boolean, hidden boolean, written date, partner uuid) language sql stable security definer set search_path = '' as $$
  select a.id, a.question, a.answer, case when s.own or (a.named and app.can_see(a.author)) then a.author end, a.named, a.state, s.own, a.author = auth.uid(), s.own and a.state = 'waiting' and a.proposer <> auth.uid(), a.hidden, date_trunc('month', a.created_at)::date,
    case when s.own then case when a.author = auth.uid() then a.asker else a.author end end
  from public.answers a cross join lateral (select coalesce(auth.uid() in (a.author, a.asker), false) as own) s
  where app.member() and app.active(a.author) and (s.own or (a.state = 'public' and not a.hidden and not (a.named and app.blocked(auth.uid(), a.author)))) order by a.id desc limit 500 $$;

-- ---------- team rooms ----------
alter table public.posts add column due date;
grant update (due) on public.posts to authenticated;
create function app.on_team(p bigint, who uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.posts x where x.id = p and x.kind = 'project' and x.author = who) or exists (select 1 from public.joins j where j.post = p and j.member = who and j.status = 'accepted') $$;
create function app.my_teams() returns bigint[] language sql stable security definer set search_path = '' as
$$ select coalesce(array_agg(x), '{}') from (select id from public.posts where author = auth.uid() and kind = 'project' union select post from public.joins where member = auth.uid() and status = 'accepted') t(x) $$;
create function app.teammates() returns setof uuid language sql stable security definer set search_path = '' as
$$ select p.author from public.posts p where p.id = any (app.my_teams()) union select j.member from public.joins j where j.status = 'accepted' and j.post = any (app.my_teams()) $$;
create table public.room (
  id bigint generated always as identity primary key, post bigint not null references public.posts on delete cascade,
  sender uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000), created_at timestamptz not null default now());
create index on public.room (post, id);
create index on public.room (sender);
create trigger daily before insert on public.room for each row execute function app.limit_rows('sender', '300');
create function public.team_people() returns table (post bigint, member uuid) language sql stable security definer set search_path = '' as $$
  select t.post, t.member from (select p.id as post, p.author as member from public.posts p where p.id = any (app.my_teams()) union select j.post, j.member from public.joins j where j.status = 'accepted' and j.post = any (app.my_teams())) t where app.member() and app.active(t.member) $$;
create function public.leave_team(post bigint) returns void language plpgsql security definer set search_path = '' as $$
begin delete from public.joins j where j.post = leave_team.post and j.member = auth.uid() and j.status = 'accepted'; if not found then raise exception 'Not allowed'; end if; end $$;

-- teammates can see each other, even if a profile is only for its own campus
create or replace function app.in_touch(a uuid, b uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.requests where (sender = a and receiver = b) or (sender = b and receiver = a))
    or exists (select 1 from public.joins j join public.posts p on p.id = j.post where p.author = a and j.member = b)
    or exists (select 1 from public.journeys j join public.journeys k on k.sprint = j.sprint where j.member = a and k.member = b)
    or exists (select 1 from public.joins j join public.joins k on k.post = j.post where j.member = a and k.member = b and j.status = 'accepted' and k.status = 'accepted')
    or exists (select 1 from public.joins j join public.posts p on p.id = j.post where p.author = b and j.member = a and j.status = 'accepted') $$;
create or replace function app.shown_anyway() returns uuid[] language sql stable security definer set search_path = '' as
$$ select coalesce(array_agg(x), '{}') from (select sender from public.requests where receiver = auth.uid() union select receiver from public.requests where sender = auth.uid() union select author from public.posts where audience = 'world' and not hidden
  union select c.author from public.comments c join public.posts t on t.id = c.post where not c.hidden and t.audience = 'world' and not t.hidden
  union select j.member from public.joins j join public.posts t on t.id = j.post where t.author = auth.uid()
  union select m from app.sprint_mates() m union select m from app.teammates() m) t(x) $$;

-- ---------- interview notes ----------
create table public.interviews (
  id bigint generated always as identity primary key,
  member uuid not null default auth.uid() references public.profiles on delete cascade,
  org text not null check (char_length(btrim(org)) between 2 and 80), role text not null check (char_length(btrim(role)) between 2 and 80),
  held date not null check (extract(day from held) = 1), rounds int not null check (rounds between 1 and 10),
  asked text not null check (char_length(btrim(asked)) between 20 and 1000), result text not null check (result in ('yes', 'no', 'waiting')),
  anon boolean not null default false, hidden boolean not null default false, created_at timestamptz not null default now(), unique (member, org, role, held));
create trigger daily before insert on public.interviews for each row execute function app.limit_rows('member', '5');
create function public.interview_notes() returns table (id bigint, org text, place text, role text, held date, rounds int, asked text, result text, author uuid, mine boolean, unnamed boolean, hidden boolean) language sql stable security definer set search_path = '' as $$
  select i.id, btrim(split_part(i.org, ',', 1)), app.place(i.org), i.role, i.held, i.rounds, i.asked, i.result, case when i.member = auth.uid() or (not i.anon and app.can_see(i.member)) then i.member end, i.member = auth.uid(), i.anon, i.hidden
  from public.interviews i where app.member() and app.active(i.member) and (not i.hidden or i.member = auth.uid()) and (i.anon or i.member = auth.uid() or not app.blocked(auth.uid(), i.member)) order by i.held desc, i.id desc limit 500 $$;

-- ---------- what didn't work ----------
alter table public.posts drop constraint posts_kind_check, add constraint posts_kind_check check (kind in ('story', 'setback', 'internship', 'project', 'study', 'exchange', 'club', 'question'));

-- ---------- help with a first question: only counts how often it's used ----------
create table app.asks (id bigint generated always as identity primary key, member uuid not null references auth.users on delete cascade, at timestamptz not null default now());
create index on app.asks (member);
create function public.ask_turn() returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.member() then raise exception 'Not allowed'; end if;
  perform pg_advisory_xact_lock(hashtext('asks')); delete from app.asks where at < now() - interval '1 day';
  if (select count(*) from app.asks a where a.member = auth.uid()) >= 10 then raise exception 'That''s ten for today. Write this one yourself.'; end if;
  if (select count(*) from app.asks) >= 150 then raise exception 'This is busy today. Write your own question, or try tomorrow.'; end if;
  insert into app.asks (member) values (auth.uid());
end $$;

-- ---------- alerts and reports ----------
alter table public.notices drop constraint notices_kind_check, add constraint notices_kind_check check (kind in ('like', 'comment', 'ask', 'yes', 'vouch', 'proof', 'join', 'joined', 'cheer', 'company', 'removed', 'sprint', 'slot', 'slotoff', 'keep', 'kept'));
alter table public.reports drop constraint reports_kind_check, add constraint reports_kind_check check (kind in ('post', 'profile', 'message', 'comment', 'review', 'join', 'journey', 'experience', 'sprint', 'offer', 'answer', 'interview', 'room', 'ai'));
create function public.report_item(what text, target bigint, reason text) returns void language plpgsql security definer set search_path = '' as $$
declare about uuid; copy text;
begin
  if not app.member() then raise exception 'Not allowed'; end if;
  if what = 'offer' then select o.host, o.topic into about, copy from public.offers o where o.id = report_item.target and app.sees_offer(o);
  elsif what = 'answer' then select a.author, concat_ws(E'\n', a.question, a.answer) into about, copy from public.answers a where a.id = report_item.target and ((a.state = 'public' and not a.hidden) or auth.uid() in (a.author, a.asker));
  elsif what = 'interview' then select i.member, concat_ws(E'\n', concat_ws(', ', i.role, i.org), i.asked) into about, copy from public.interviews i where i.id = report_item.target and not i.hidden;
  elsif what = 'room' then select m.sender, m.body into about, copy from public.room m where m.id = report_item.target and m.post = any (app.my_teams()); end if;
  if about is null or about = auth.uid() then raise exception 'Not allowed'; end if;
  perform app.save_report(about, what, target::text, copy, reason);
  if (select count(*) from public.reports r where r.kind = what and r.target = report_item.target::text and r.status = 'open') >= 3 then perform app.hide_item(what, report_item.target, true); end if;
end $$;
create function app.hide_item(what text, target bigint, hide boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if what = 'offer' then update public.offers set hidden = hide where id = target; elsif what = 'answer' then update public.answers set hidden = hide where id = target; elsif what = 'interview' then update public.interviews set hidden = hide where id = target;
  elsif what = 'room' and hide then delete from public.room where id = target; end if;
end $$;
create function public.moderate_item(report_id bigint, hide boolean) returns void language plpgsql security definer set search_path = '' as $$
declare r public.reports;
begin
  if not app.moderator() then raise exception 'Not allowed'; end if;
  select * into r from public.reports where id = report_id and kind in ('offer', 'answer', 'interview', 'room', 'ai'); if not found then raise exception 'Not allowed'; end if;
  if r.kind <> 'ai' then perform app.hide_item(r.kind, r.target::bigint, hide); end if;
  update public.reports set status = 'closed' where kind = r.kind and target = r.target;
end $$;
-- a bad suggestion from the AI. It's about nobody.
create function public.report_ai(words text, reason text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.member() then raise exception 'Not allowed'; end if;
  perform app.save_report(null, 'ai', gen_random_uuid()::text, left(words, 1500), reason);
end $$;

-- ---------- who can do what ----------
alter table public.offers enable row level security;     -- no policy: only the functions here read these
alter table public.bookings enable row level security;
alter table public.answers enable row level security;
alter table public.room enable row level security;
alter table public.interviews enable row level security;
alter table app.asks enable row level security;
revoke all on public.offers, public.bookings, public.answers, public.room, public.interviews, app.asks from public, anon, authenticated;
grant select, insert (post, body) on public.room to authenticated;
grant insert (org, role, held, rounds, asked, result, anon), delete on public.interviews to authenticated;
grant select (id, member) on public.interviews to authenticated;
create policy "only the team" on public.room for select to authenticated using ((select app.member()) and post = any (coalesce((select app.my_teams()), '{}')) and not sender = any (coalesce((select app.shut_out()), '{}')));
create policy "only the team writes" on public.room for insert to authenticated with check (sender = auth.uid() and app.member() and app.on_team(post, auth.uid()));
create policy "your own" on public.interviews for select to authenticated using (member = auth.uid());
create policy "write your own" on public.interviews for insert to authenticated with check (member = auth.uid() and app.member() and held <= current_date + 1);
create policy "delete your own" on public.interviews for delete to authenticated using (member = auth.uid());

revoke execute on function app.sees_offer, app.unbook, app.on_team, app.my_teams, app.teammates, app.hide_item, public.offer_talk, public.take_slot, public.drop_slot, public.cancel_talk, public.talks, public.keep_answer, public.agree_answer, public.drop_answer, public.answers_list, public.team_people, public.leave_team, public.interview_notes, public.ask_turn, public.report_item, public.moderate_item, public.report_ai from public, anon, authenticated;
grant execute on function app.on_team, app.my_teams, public.offer_talk, public.take_slot, public.drop_slot, public.cancel_talk, public.talks, public.keep_answer, public.agree_answer, public.drop_answer, public.answers_list, public.team_people, public.leave_team, public.interview_notes, public.ask_turn, public.report_item, public.moderate_item, public.report_ai to authenticated;
