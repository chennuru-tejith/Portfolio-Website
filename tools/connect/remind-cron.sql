-- Every 15 minutes: if somebody is due a reminder, call the remind function. Also once at the start, so it can make its keys.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('campazz-reminders', '*/15 * * * *', $$
  select net.http_post(url := 'https://ykvkrnykllnjumqtkksq.supabase.co/functions/v1/remind', body := '{}'::jsonb, headers := jsonb_build_object('Content-Type', 'application/json', 'x-remind', p.secret))
  from app.push p where p.pub is null or exists (select 1 from app.due()) $$);
