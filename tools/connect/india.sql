-- Campazz, part 13: which countries can join. Run once, after law.sql. An empty list means every country on the university list.
-- To open another country: insert into app.open_to values ('United Kingdom'); and add it to OPEN in campus/js/api.js. Check that country's rules first.
create table app.open_to (country text primary key);
insert into app.open_to values ('India');
create function app.open_country(c text) returns boolean language sql stable security definer set search_path = '' as $$ select not exists (select 1 from app.open_to) or exists (select 1 from app.open_to o where o.country = c) $$;
create function app.join_problem(email text) returns text language sql stable security definer set search_path = '' as $$
  select case when u.country is null then 'Use your university email address.' when not app.open_country(u.country) then 'Campazz is open to universities in India for now.' end from (select 1) one left join lateral app.university(email) u on true $$;   -- null means yes
create or replace function app.set_university() returns trigger language plpgsql security definer set search_path = '' as $$
declare no text;
begin
  select u.name, u.country, app.join_problem(a.email) into new.university, new.country, no from auth.users a left join lateral app.university(a.email) u on true where a.id = new.id;
  if new.university is null or no is not null then raise exception '%', coalesce(no, 'Use your university email address.'); end if;
  return new;
end $$;
create or replace function public.only_universities(event jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare no text := app.join_problem(event->'user'->>'email');
begin
  if no is null then return '{}'::jsonb; end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', no));
end $$;
alter table app.open_to enable row level security;
revoke all on app.open_to from public, anon, authenticated;
revoke execute on function app.open_country, app.join_problem from public, anon, authenticated;
grant execute on function app.join_problem to supabase_auth_admin;
