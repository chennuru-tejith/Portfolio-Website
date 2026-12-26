-- Every 5 minutes: if a reminder is due or an alert is waiting, call the remind function. Also once at the start, so it can make its keys.
-- Running it again replaces the old schedule. Needs law.sql.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('campazz-reminders', '*/5 * * * *', $$
  select net.http_post(url := 'https://ykvkrnykllnjumqtkksq.supabase.co/functions/v1/remind', body := '{}'::jsonb, headers := jsonb_build_object('Content-Type', 'application/json', 'x-remind', p.secret))
  from app.push p where p.pub is null or exists (select 1 from app.due()) or exists (select 1 from app.outbox o where o.sent_at is null) $$);
