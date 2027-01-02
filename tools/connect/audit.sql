-- Campazz, part 15: fixes from the audit of 2 January 2027. Run once, after look.sql.

-- 1. A complaint's number ran in order, so with someone's email address you could try numbers and learn that they had complained, and what was decided. Now the number ends in eight letters and digits nobody can guess.
alter table public.complaints add column code text not null default upper(left(replace(gen_random_uuid()::text, '-', ''), 8));
create or replace function public.complain(kind text, name text, email text, place text, words text, trap text default '') returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.complaints; day timestamptz := now() - interval '1 day';
begin
  if coalesce(trap, '') <> '' then return jsonb_build_object('ticket', 'CZ-1000-' || upper(left(replace(gen_random_uuid()::text, '-', ''), 8)), 'due', now() + interval '7 days'); end if;
  perform pg_advisory_xact_lock(hashtext('complaints'));
  if (select count(*) from public.complaints x where x.at > day and (lower(x.email) = lower(btrim(complain.email)) or (x.ip <> '' and x.ip = app.ip()))) >= 5 then raise exception 'You''ve sent five today. We''ll read those first.'; end if;
  if (select count(*) from public.complaints x where x.at > day) >= 80 then raise exception 'This form is very busy. Use the email link on this page instead.'; end if;
  insert into public.complaints (kind, name, email, place, words, member, ip, due) values (complain.kind, btrim(complain.name), btrim(complain.email), btrim(coalesce(complain.place, '')), btrim(complain.words), case when app.member() then auth.uid() end, app.ip(),
    now() + case when complain.kind in ('private', 'child', 'person') then interval '2 hours' when complain.kind = 'content' then interval '36 hours' else interval '7 days' end) returning * into c;
  return jsonb_build_object('ticket', 'CZ-' || (1000 + c.id) || '-' || c.code, 'due', c.due);
end $$;
create or replace function public.complaint_state(ticket text, email text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('sent', c.at, 'due', c.due, 'decided', c.decided_at, 'decision', c.decision) from public.complaints c
  where 'CZ-' || (1000 + c.id) || '-' || c.code = upper(btrim(complaint_state.ticket)) and lower(c.email) = lower(btrim(complaint_state.email)) $$;

-- 2. Daily limits counted what was still there, so writing and deleting over and over got past them and flooded someone with alerts. This keeps its own count.
create table app.tally (member uuid not null references auth.users on delete cascade, what text not null, day date not null default current_date, n int not null default 1, primary key (member, what, day));
alter table app.tally enable row level security;    -- no policy: only the functions here read it
revoke all on app.tally from public, anon, authenticated;
create or replace function app.limit_rows() returns trigger language plpgsql security definer set search_path = '' as $$
declare n int; who text := tg_argv[0]; most int := tg_argv[1]::int;
begin
  perform pg_advisory_xact_lock(hashtext(tg_table_name || auth.uid()::text));
  execute format('select count(*) from public.%I where %I = auth.uid() and created_at > now() - interval ''1 day''', tg_table_name, who) into n;
  if n >= most or coalesce((select t.n from app.tally t where t.member = auth.uid() and t.what = tg_table_name and t.day = current_date), 0) >= most then raise exception 'Daily limit reached. Try again tomorrow.'; end if;
  if auth.uid() is not null then insert into app.tally as t (member, what) values (auth.uid(), tg_table_name) on conflict (member, what, day) do update set n = t.n + 1; end if;
  return new;
end $$;

-- 3. Names and places can't hide letters, turn text around, carry a link, or pose as Campazz staff. A name can change three times in 30 days, and each change is logged.
create function app.hidden_letters(t text) returns boolean language sql immutable set search_path = '' as $$ select t ~ U&'[\0001-\001F\007F-\009F\00AD\200B\200E\200F\2028-\202E\2060-\206F\3164\FEFF]' $$;
create function app.plain_name() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.name <> old.name then
    if app.hidden_letters(new.name) or new.name ~* '(https?:|www\.|@|\.(com|in|org|net)\M)' or new.name !~ '[[:alpha:]]' then raise exception 'Use your own name, with letters only.'; end if;
    if new.name ~* '\m(campazz|admin|administrator|moderator|official|helpdesk|support team)\M' and not app.moderator() then raise exception 'Use your own name. That one looks like Campazz staff.'; end if;
  end if;
  if app.hidden_letters(new.school) then raise exception 'Type your school again. It has hidden letters in it.'; end if;
  if tg_op = 'UPDATE' and new.name <> old.name and auth.uid() = new.id then
    if (select count(*) from app.events e where e.member = new.id and e.what = 'changed name' and e.at > now() - interval '30 days') >= 3 then raise exception 'You''ve changed your name three times this month. Write to us if it''s still wrong.'; end if;
    perform app.note('changed name');
  end if;
  return new;
end $$;
create trigger plain before insert or update of name, school on public.profiles for each row execute function app.plain_name();
create function app.plain_deed() returns trigger language plpgsql set search_path = '' as $$
begin if app.hidden_letters(new.org || new.role) then raise exception 'Type that again. It has hidden letters in it.'; end if; return new; end $$;
create trigger plain before insert on public.experiences for each row execute function app.plain_deed();

-- 4. An address someone typed but never confirmed may belong to somebody else, so it goes after two days.
create or replace function app.tidy() returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from auth.users where email_confirmed_at is null and created_at < now() - interval '2 days';
  delete from app.tally where day < current_date - 2;
  delete from app.asks where at < now() - interval '1 day';
  delete from app.cv_reads where at < now() - interval '1 day';
  delete from app.outbox where at < now() - interval '2 days';
  delete from app.events where at < now() - interval '180 days';
  delete from app.left_us where left_at < now() - interval '180 days';
  delete from public.notices where created_at < now() - interval '180 days';
  delete from public.offers where starts < now() - interval '90 days';
  delete from public.reports where status = 'closed' and closed_at < now() - interval '1 year';
  delete from public.complaints where decided_at < now() - interval '1 year';
  update public.drops set seeker_hello = '', guide_hello = '' where until < now() - interval '30 days' and (seeker_hello <> '' or guide_hello <> '');
end $$;
revoke execute on function app.hidden_letters, app.plain_name, app.plain_deed from public, anon, authenticated;
grant execute on function app.hidden_letters to authenticated;
