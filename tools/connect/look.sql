-- Campazz, part 14: looking around before the profile is done. Run once, after india.sql.
-- Someone who has signed in but has no profile can read nothing and write nothing: every rule asks app.member(). Startups, research and 'something else' are left out, because those names can point to one person. This one function gives them a taste, without names, roles or anything people wrote.
create function public.look() returns jsonb language sql stable security definer set search_path = '' as $$
  select case when app.verified() then jsonb_build_object(
    'done', coalesce((select jsonb_agg(jsonb_build_object('kind', x.kind, 'org', x.org)) from (select e.kind, e.org from public.experiences e join public.profiles p on p.id = e.member where p.audience = 'world' and not p.suspended and e.kind not in ('startup', 'research', 'other') group by e.kind, e.org order by random() limit 12) x), '[]'),
    'circles', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'about', c.about) order by c.name) from public.circles c where c.open and c.slug <> 'campus'), '[]')) end $$;
revoke execute on function public.look from public, anon, authenticated;
grant execute on function public.look to authenticated;
