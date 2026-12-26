-- The Friday Drop, every Friday at 8 pm India time (14:30 UTC), and a tidy-up every night. Run once, after care.sql. Needs pg_cron, from remind-cron.sql.
select cron.schedule('campazz-drop', '30 14 * * 5', $$ select app.run_drop() $$);
select cron.schedule('campazz-tidy', '40 21 * * *', $$ select app.tidy() $$);
