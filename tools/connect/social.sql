-- Campus Konnect, part 2: photos, internship history, likes, comments, saved posts and alerts.
-- Run once, after schema.sql. Same idea: every rule is enforced here, not in the web page.

-- ---------- new columns ----------
alter table public.profiles add column photo text not null default '' check (photo = '' or photo ~ ('^' || id::text || '/[0-9a-f-]{36}\.jpg$')),
  add column linkedin text not null default '' check (linkedin = '' or (char_length(linkedin) <= 200 and linkedin ~ '^https://([a-z]{2,3}\.)?linkedin\.com/in/[^\s]+$'));
alter table public.posts add column photo text not null default '' check (photo = '' or photo ~ ('^' || author::text || '/[0-9a-f-]{36}\.jpg$'));
create index on public.profiles (photo) where photo <> '';
create index on public.posts (photo) where photo <> '';
grant insert (linkedin), update (photo, linkedin) on public.profiles to authenticated;
grant insert (photo) on public.posts to authenticated;

-- ---------- tables ----------
create table public.experiences (   -- where someone has worked, so others can find and ask them
  id bigint generated always as identity primary key,
  member uuid not null default auth.uid() references public.profiles on delete cascade,
  org text not null check (char_length(btrim(org)) between 2 and 80),
  role text not null check (char_length(btrim(role)) between 2 and 80),
  period text not null default '' check (char_length(period) <= 40),
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now());
create index on public.experiences (member);

create table public.reactions (
  post bigint not null references public.posts on delete cascade,
  member uuid not null default auth.uid() references public.profiles on delete cascade,
  created_at timestamptz not null default now(), primary key (post, member));
create index on public.reactions (member);

create table public.saves (
  post bigint not null references public.posts on delete cascade,
  member uuid not null default auth.uid() references public.profiles on delete cascade,
  created_at timestamptz not null default now(), primary key (post, member));
create index on public.saves (member);

create table public.comments (
  id bigint generated always as identity primary key,
  post bigint not null references public.posts on delete cascade,
  author uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 600),
  hidden boolean not null default false,
  created_at timestamptz not null default now());
create index on public.comments (post, id);
create index on public.comments (author);

create table public.notices (
  id bigint generated always as identity primary key,
  member uuid not null references public.profiles on delete cascade,   -- who it's for
  actor uuid not null references public.profiles on delete cascade,    -- who did it
  kind text not null check (kind in ('like', 'comment', 'ask', 'yes')),
  post bigint references public.posts on delete cascade,
  seen boolean not null default false,
  created_at timestamptz not null default now());
create index on public.notices (member, id);
create index on public.notices (actor);
create index on public.notices (post);
create unique index one_like_notice on public.notices (actor, post) where kind = 'like';   -- liking twice doesn't alert twice

create trigger daily before insert on public.comments for each row execute function app.limit_rows('author', '100');
create trigger daily before insert on public.experiences for each row execute function app.limit_rows('member', '20');

-- ---------- alerts ----------
create function app.tell() returns trigger language plpgsql security definer set search_path = '' as $$
declare who uuid; doer uuid; what text; about bigint;
begin
  if tg_table_name = 'reactions' then doer := new.member; what := 'like'; about := new.post; select author into who from public.posts where id = new.post;
  elsif tg_table_name = 'comments' then doer := new.author; what := 'comment'; about := new.post; select author into who from public.posts where id = new.post;
  elsif tg_op = 'INSERT' then doer := new.sender; who := new.receiver; what := 'ask';
  elsif new.status = 'accepted' and old.status = 'pending' then doer := new.receiver; who := new.sender; what := 'yes';
  else return null; end if;
  if who is not null and who <> doer then insert into public.notices (member, actor, kind, post) values (who, doer, what, about) on conflict do nothing; end if;
  return null;
end $$;
create trigger tell after insert on public.reactions for each row execute function app.tell();
create trigger tell after insert on public.comments for each row execute function app.tell();
create trigger tell after insert or update on public.requests for each row execute function app.tell();

create function public.seen_notices() returns void language sql security definer set search_path = '' as
$$ update public.notices set seen = true where member = auth.uid() and not seen $$;

-- ---------- counts under each post ----------
create function app.counts(ids bigint[]) returns table (post bigint, likes int, comments int, liked boolean, saved boolean) language sql stable security definer set search_path = '' as $$
  select i, (select count(*)::int from public.reactions r where r.post = i), (select count(*)::int from public.comments c where c.post = i and not c.hidden),
    exists (select 1 from public.reactions r where r.post = i and r.member = auth.uid()), exists (select 1 from public.saves s where s.post = i and s.member = auth.uid())
  from unnest(ids) i $$;
-- runs as the person asking, so it only ever counts posts they can see
create function public.post_stats() returns table (post bigint, likes int, comments int, liked boolean, saved boolean) language sql stable set search_path = '' as
$$ select * from app.counts(coalesce((select array_agg(id) from (select id from public.posts order by created_at desc limit 300) p), '{}')) $$;

-- ---------- a comment on a post for everyone shows who wrote it, like the post itself does ----------
create or replace function app.can_see(who uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select app.member() and not app.blocked(auth.uid(), who) and exists (select 1 from public.profiles p where p.id = who and not p.suspended and (p.audience = 'world' or app.same_campus(auth.uid(), who) or app.in_touch(auth.uid(), who)
  or exists (select 1 from public.posts t where t.author = who and t.audience = 'world' and not t.hidden)
  or exists (select 1 from public.comments c join public.posts t on t.id = c.post where c.author = who and not c.hidden and t.audience = 'world' and not t.hidden))) $$;
create or replace function app.shown_anyway() returns uuid[] language sql stable security definer set search_path = '' as
$$ select coalesce(array_agg(x), '{}') from (select sender from public.requests where receiver = auth.uid() union select receiver from public.requests where sender = auth.uid() union select author from public.posts where audience = 'world' and not hidden
  union select c.author from public.comments c join public.posts t on t.id = c.post where not c.hidden and t.audience = 'world' and not t.hidden) t(x) $$;

-- ---------- who can do what ----------
alter table public.experiences enable row level security;
alter table public.reactions enable row level security;
alter table public.saves enable row level security;
alter table public.comments enable row level security;
alter table public.notices enable row level security;
revoke all on public.experiences, public.reactions, public.saves, public.comments, public.notices from anon, authenticated;
grant select on public.experiences, public.reactions, public.saves, public.comments, public.notices to authenticated;
grant insert (org, role, period, note), delete on public.experiences to authenticated;
grant insert (post), delete on public.reactions, public.saves to authenticated;
grant insert (post, body), delete on public.comments to authenticated;

create policy "seen with the profile" on public.experiences for select to authenticated using (member in (select p.id from public.profiles p));
create policy "add your own" on public.experiences for insert to authenticated with check (member = auth.uid() and app.member());
create policy "remove your own" on public.experiences for delete to authenticated using (member = auth.uid());

create policy "your likes" on public.reactions for select to authenticated using (member = auth.uid());
create policy "like what you can see" on public.reactions for insert to authenticated with check (member = auth.uid() and app.member() and post in (select p.id from public.posts p));
create policy "unlike" on public.reactions for delete to authenticated using (member = auth.uid());

create policy "your saves" on public.saves for select to authenticated using (member = auth.uid());
create policy "save what you can see" on public.saves for insert to authenticated with check (member = auth.uid() and app.member() and post in (select p.id from public.posts p));
create policy "unsave" on public.saves for delete to authenticated using (member = auth.uid());

create policy "seen with the post" on public.comments for select to authenticated using (author = (select auth.uid()) or (select app.moderator())
  or ((select app.member()) and not hidden and not author = any (coalesce((select app.shut_out()), '{}')) and post in (select p.id from public.posts p)));
create policy "comment on what you can see" on public.comments for insert to authenticated with check (author = auth.uid() and app.member() and post in (select p.id from public.posts p));
create policy "delete your own" on public.comments for delete to authenticated using (author = auth.uid());

create policy "your alerts" on public.notices for select to authenticated using (member = (select auth.uid()) and (select app.member()) and not actor = any (coalesce((select app.shut_out()), '{}')));

-- ---------- reports now cover comments ----------
alter table public.reports drop constraint reports_kind_check, add constraint reports_kind_check check (kind in ('post', 'profile', 'message', 'comment'));
create or replace function app.reported(what text, target text) returns table (about uuid, copy text) language sql stable set search_path = '' as $$
  select p.author, p.title || E'\n' || p.body from public.posts p where what = 'post' and p.id::text = target
  union all select p.id, concat_ws(E'\n', p.name, p.about, p.skills, p.helps) from public.profiles p where what = 'profile' and p.id::text = target
  union all select m.sender, m.body from public.messages m where what = 'message' and m.id::text = target
  union all select c.author, c.body from public.comments c where what = 'comment' and c.id::text = target $$;

create or replace function app.save_report(about uuid, what text, target text, copy text, reason text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.reports r where r.reporter = auth.uid() and r.created_at > now() - interval '1 day') >= 20 then raise exception 'Daily limit reached. Try again tomorrow.'; end if;
  insert into public.reports (reporter, about, kind, target, copy, reason) values (auth.uid(), save_report.about, what, save_report.target, save_report.copy, save_report.reason) on conflict do nothing;
  -- three different people reporting a post or comment hides it until a moderator looks
  if (select count(*) from public.reports r where r.kind = what and r.target = save_report.target and r.status = 'open') >= 3 then
    if what = 'post' then update public.posts set hidden = true where id::text = save_report.target; end if;
    if what = 'comment' then update public.comments set hidden = true where id::text = save_report.target; end if;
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
  if action = 'suspend' then
    update public.profiles set suspended = true where id = r.about;
    insert into app.banned select lower(email) from auth.users where id = r.about and email is not null on conflict do nothing;
  end if;
  update public.reports set status = 'closed' where kind = r.kind and target = r.target;
end $$;

-- ---------- photos: a private folder each. You can open a picture only if you can see the post or profile it's on. ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('photos', 'photos', false, 2097152, array['image/jpeg']);
create function app.photo_room() returns boolean language sql stable security definer set search_path = '' as
$$ select count(*) < 200 from storage.objects o where o.bucket_id = 'photos' and (storage.foldername(o.name))[1] = auth.uid()::text $$;
create policy "add to your own folder" on storage.objects for insert to authenticated with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text and app.member() and app.photo_room());
create policy "open what you can see" on storage.objects for select to authenticated using (bucket_id = 'photos' and ((storage.foldername(name))[1] = auth.uid()::text
  or exists (select 1 from public.posts p where p.photo = objects.name) or exists (select 1 from public.profiles p where p.photo = objects.name)));
create policy "delete from your own folder" on storage.objects for delete to authenticated using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

revoke execute on function app.tell, app.counts, app.photo_room, public.post_stats, public.seen_notices from public, anon, authenticated;
grant execute on function app.counts, app.photo_room, public.post_stats, public.seen_notices to authenticated;
