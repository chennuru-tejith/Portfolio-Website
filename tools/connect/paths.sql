-- Campus Konnect, part 3: what people have done, and what they want to do. Run once, after social.sql.
-- "experiences" now holds any path someone has been down, not only jobs.
alter table public.experiences add column kind text not null default 'work' check (kind in ('work', 'study', 'exchange', 'startup', 'exam', 'competition', 'research', 'club', 'other')),
  drop constraint experiences_note_check, add constraint experiences_note_check check (char_length(note) <= 600);
grant insert (kind) on public.experiences to authenticated;

alter table public.profiles add column goals text not null default '' check (char_length(goals) <= 200);
grant insert (goals), update (goals) on public.profiles to authenticated;

-- a "story" is someone explaining how they did it
alter table public.posts drop constraint posts_kind_check, add constraint posts_kind_check check (kind in ('story', 'internship', 'project', 'study', 'exchange', 'club', 'question'));

-- a reported profile now includes the goal and what they say they've done
create or replace function app.reported(what text, target text) returns table (about uuid, copy text) language sql stable set search_path = '' as $$
  select p.author, p.title || E'\n' || p.body from public.posts p where what = 'post' and p.id::text = target
  union all select p.id, concat_ws(E'\n', p.name, p.about, p.skills, p.helps, p.goals, (select string_agg(concat_ws(', ', e.role, e.org, e.note), E'\n') from public.experiences e where e.member = p.id)) from public.profiles p where what = 'profile' and p.id::text = target
  union all select m.sender, m.body from public.messages m where what = 'message' and m.id::text = target
  union all select c.author, c.body from public.comments c where what = 'comment' and c.id::text = target $$;
