-- Campazz, part 11: looking after people's data. Run once, after drop.sql.

-- ---------- a copy of what we keep about you ----------
create function public.my_data() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); o jsonb := '{}'; x record; got jsonb;
begin
  if not app.verified() then raise exception 'Not allowed'; end if;
  for x in select * from (values ('profile', 'public.profiles', 'id'), ('what_you_have_done', 'public.experiences', 'member'), ('posts', 'public.posts', 'author'), ('comments', 'public.comments', 'author'), ('likes', 'public.reactions', 'member'), ('saved_posts', 'public.saves', 'member'),
      ('requests_you_sent', 'public.requests', 'sender'), ('messages_you_sent', 'public.messages', 'sender'), ('confirmations_you_gave', 'public.confirmations', 'member'), ('reality_checks', 'public.reviews', 'member'), ('interview_notes', 'public.interviews', 'member'),
      ('circles', 'public.circle_members', 'member'), ('team_requests', 'public.joins', 'member'), ('team_messages', 'public.room', 'sender'), ('working_on', 'public.journeys', 'member'), ('daily_lines', 'public.days', 'member'), ('well_done', 'public.cheers', 'member'), ('sprints_you_started', 'public.sprints', 'host'),
      ('times_you_offered', 'public.offers', 'host'), ('times_you_booked', 'public.bookings', 'member'), ('answers_you_gave', 'public.answers', 'author'), ('friday_drop', 'public.drop_members', 'member'), ('alerts', 'public.notices', 'member'), ('people_you_blocked', 'public.blocks', 'blocker'), ('reports_you_made', 'public.reports', 'reporter'),
      ('daily_reminder', 'app.reminders', 'member'), ('reminder_devices', 'app.devices', 'member')) v(label, tab, col)
  loop execute format('select jsonb_agg(to_jsonb(t) - ''closed_by'') from %s t where t.%I = $1', x.tab, x.col) into got using me; o := o || jsonb_build_object(x.label, coalesce(got, '[]')); end loop;
  -- your own side of each Drop only: the other person's answer stays theirs
  select jsonb_agg(jsonb_build_object('week', d.week, 'you_said_yes', case when d.seeker = me then d.seeker_yes else d.guide_yes end, 'you_wrote', case when d.seeker = me then d.seeker_hello else d.guide_hello end)) into got from public.drops d where me in (d.seeker, d.guide);
  return o || jsonb_build_object('friday_drops', coalesce(got, '[]'), 'email', (select u.email from auth.users u where u.id = me), 'made_at', now());
end $$;

-- ---------- which moderator decided, and when ----------
alter table public.reports add column closed_by uuid references public.profiles on delete set null, add column closed_at timestamptz;
create index on public.reports (closed_by);
create function app.sign_report() returns trigger language plpgsql security definer set search_path = '' as $$ begin if new.status = 'closed' and old.status = 'open' then new.closed_by := auth.uid(); new.closed_at := now(); end if; return new; end $$;
create trigger sign before update on public.reports for each row execute function app.sign_report();

-- ---------- nothing is kept longer than it's needed ----------
create function app.tidy() returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from app.asks where at < now() - interval '1 day';
  delete from app.cv_reads where at < now() - interval '1 day';
  delete from public.notices where created_at < now() - interval '180 days';
  delete from public.offers where starts < now() - interval '90 days';          -- and who booked them
  delete from public.reports where status = 'closed' and closed_at < now() - interval '1 year';
  update public.drops set seeker_hello = '', guide_hello = '' where until < now() - interval '30 days' and (seeker_hello <> '' or guide_hello <> '');
end $$;

alter table app.cv_reads enable row level security;
revoke all on app.cv_reads from public, anon, authenticated;
revoke execute on function public.my_data, app.sign_report, app.tidy from public, anon, authenticated;
grant execute on function public.my_data to authenticated;
