// Runs schema.sql in a throwaway database and tries to break its rules.
// npm i @electric-sql/pglite, then: node test-schema.mjs
import { createRequire } from "module"; import fs from "fs"; import test from "node:test"; import assert from "node:assert/strict"; import { createHash } from "node:crypto";
const { PGlite } = createRequire(process.cwd() + "/")("@electric-sql/pglite");
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role supabase_auth_admin; create role service_role; create schema auth; grant usage on schema auth, public to anon, authenticated, supabase_auth_admin, service_role;
create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.me', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', coalesce(nullif(current_setting('test.amr', true), ''), 'otp')))) $$;
alter default privileges in schema public grant all on tables to anon, authenticated; alter default privileges in schema public grant execute on functions to anon, authenticated;`);
for (const f of ["schema.sql", "storage-stub.sql", "social.sql", "paths.sql", "proof.sql", "circles.sql", "company.sql", "sprints.sql", "cv.sql", "talks.sql", "drop.sql", "care.sql", "law.sql", "india.sql", "look.sql", "audit.sql"]) await db.exec(fs.readFileSync(new URL("./" + f, import.meta.url), "utf8"));
await db.exec("delete from app.open_to"); // the older tests use people from three countries
await db.exec("insert into universities values ('jgu.edu.in','O.P. Jindal Global University','India'), ('manchester.ac.uk','University of Manchester','United Kingdom'), ('ox.ac.uk','University of Oxford','United Kingdom')");
const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const as = (n, sql, args = [], role = "authenticated") => db.transaction(async (t) => { await t.query("select set_config('test.me', $1, true)", [n ? id(n) : ""]); await t.exec(`set local role ${role}`); return (await t.query(sql, args)).rows; });
const no = (p, re = /./) => assert.rejects(p, re);
const user = (n, email, ok = true) => db.query("insert into auth.users values ($1,$2,$3)", [id(n), email, ok ? new Date() : null]);
const join = (n, name = "Person " + n) => as(n, "insert into profiles (id,name,school,year,adult) values ($1,$2,'JGBS','2nd year',true)", [id(n), name]);
const ask = (a, b) => as(a, "insert into requests (receiver,note) values ($1,'Could we talk about finance?') returning id", [id(b)]).then((r) => r[0].id);
for (let n = 1; n <= 9; n++) await user(n, `p${n}@jgu.edu.in`);
await user(20, "x@gmail.com"); await user(21, "late@jgu.edu.in", false); await user(22, "p1+2@jgu.edu.in"); await user(23, "x@jgu.edu.in.evil.com");
for (let n = 1; n <= 9; n++) await join(n);
await db.query("insert into moderators values ($1)", [id(9)]);

await user(30, "kim@student.manchester.ac.uk"); await user(31, "lee@ox.ac.uk"); await user(32, "x@notmanchester.ac.uk");
test("any listed university can join, and the name comes from the email", async () => {
  for (const n of [30, 31]) await join(n); await no(join(32), /./); await no(as(30, "update profiles set university='University of Oxford'"), /permission/); await no(as(31, "insert into profiles (id,name,school,year,adult,university) values ($1,'A B','X','1',true,'Fake')", [id(31)]), /permission/);
  assert.deepEqual((await as(1, "select university, country from profiles where id=$1", [id(30)]))[0], { university: "University of Manchester", country: "United Kingdom" }); await no(as(1, "select * from universities"), /permission/);
});
test("campus-only posts and profiles stay on campus", async () => {
  await as(7, "insert into posts (kind,title,body,audience) values ('study','Campus study group','Some body text','campus')"); const seen = async (n) => (await as(n, "select 1 from posts where title='Campus study group'")).length; assert.equal(await seen(8), 1); assert.equal(await seen(30), 0); await db.query("delete from posts");
  await as(7, "update profiles set audience='campus' where id=$1", [id(7)]); const sees = async (n) => (await as(n, "select 1 from profiles where id=$1", [id(7)])).length; assert.equal(await sees(8), 1); assert.equal(await sees(30), 0); await no(ask(30, 7), /row-level/);
  await as(7, "insert into posts (kind,title,body) values ('study','Open to everyone','Some body text')"); assert.equal(await sees(31), 1); await db.query("delete from posts"); assert.equal(await sees(31), 0);
  await ask(7, 30); assert.equal(await sees(30), 1); assert.equal(await sees(31), 0);
});
test("only confirmed university addresses join, one account per inbox", async () => { for (const n of [20, 21, 22, 23]) await no(join(n), /row-level|university email/); await no(as(1, "insert into profiles (id,name,school,year,adult) values ($1,'Fake','JGLS','1',true)", [id(20)])); });
test("the sign-up hook refuses other addresses", async () => {
  const hook = async (email) => (await as(0, "select only_universities($1::jsonb) r", [JSON.stringify({ user: { email } })], "supabase_auth_admin"))[0].r;
  for (const e of ["A.B@JGU.edu.in", "x@ox.ac.uk", "x@student.manchester.ac.uk"]) assert.deepEqual(await hook(e), {}, e); for (const e of ["a@gmail.com", "a@jgu.edu.in.co", "a@evil-jgu.edu.in", "a@edu.in", "a@uk", "a+1@jgu.edu.in", "a@b@jgu.edu.in", ""]) assert.equal((await hook(e)).error.http_code, 403, e);
  await no(as(1, "select only_universities('{}'::jsonb)"));
});
test("a password sign-in gets nothing, only an emailed code does", async () => { await db.query("select set_config('test.amr','password',false)"); try { assert.equal((await as(2, "select * from posts")).length, 0); assert.equal((await as(2, "select * from profiles")).length, 1); await no(ask(2, 6), /row-level/); } finally { await db.query("select set_config('test.amr','',false)"); } });
test("visitors and non-members see nothing", async () => { for (const t of ["profiles", "posts", "requests", "messages", "reports", "blocks", "moderators", "experiences", "reactions", "saves", "comments", "notices"]) { await no(as(0, `select * from ${t}`, [], "anon"), /permission/); assert.equal((await as(20, `select * from ${t}`)).length, 0, t); } });
test("nobody can promote, unsuspend or impersonate", async () => {
  await no(as(1, "update profiles set suspended=false"), /permission/); await no(as(1, "insert into moderators values ($1)", [id(1)]), /permission/); await no(as(1, "insert into posts (author,kind,title,body) values ($1,'question','Hello there','Some body text')", [id(2)]), /permission/);
  await as(1, "update profiles set name='Hacked' where id=$1", [id(2)]); assert.equal((await as(2, "select name from profiles where id=$1", [id(2)]))[0].name, "Person 2");
  await no(as(1, "select moderate(1,'hide')"), /Not allowed/);
});
test("internships must name the company, the pay and the source", async () => { await no(as(1, "insert into posts (kind,title,body) values ('internship','Finance intern','A long enough body')"), /check/); await as(1, "insert into posts (kind,title,body,org,pay,source) values ('internship','Finance intern','A long enough body','Acme','Unpaid','I interned there')"); });
test("people can't edit or delete each other's posts", async () => { await as(2, "delete from posts"); await as(2, "update posts set title='Changed title'"); assert.equal((await as(1, "select title from posts"))[0].title, "Finance intern"); await no(as(1, "update posts set hidden=false"), /permission/); });
test("no messages before a yes, and only the receiver can say yes", async () => {
  const r = await ask(1, 2); await no(as(1, "insert into messages (request,body) values ($1,'hi')", [r])); await no(as(1, "select answer_request($1,true)", [r])); await no(as(3, "select answer_request($1,true)", [r])); await no(as(1, "update requests set status='accepted'"), /permission/);
  await no(ask(1, 2), /unique/); await no(ask(2, 1), /unique/); await no(ask(1, 1));
  await as(2, "select answer_request($1,true)", [r]); await as(1, "insert into messages (request,body) values ($1,'hi')", [r]); await as(2, "insert into messages (request,body) values ($1,'hello')", [r]);
  assert.equal((await as(2, "select * from messages")).length, 2); for (const n of [3, 9]) { assert.equal((await as(n, "select * from messages")).length, 0); assert.equal((await as(n, "select * from requests")).length, 0); await no(as(n, "insert into messages (request,body) values ($1,'me too')", [r])); }
});
test("a no is final", async () => { const r = await ask(3, 4); await as(4, "select answer_request($1,false)", [r]); await no(as(3, "insert into messages (request,body) values ($1,'please')", [r])); await no(as(4, "select answer_request($1,true)", [r])); await no(ask(3, 4)); });
test("a block hides both people and closes the chat", async () => {
  await as(2, "insert into blocks (blocked) values ($1)", [id(1)]); assert.equal((await as(1, "select * from profiles where id=$1", [id(2)])).length, 0); assert.equal((await as(1, "select * from messages")).length, 0); await no(as(1, "insert into messages (request,body) select 1,'hey'"));
  assert.equal((await as(1, "select * from blocks")).length, 0, "they aren't told"); await as(2, "delete from blocks"); assert.equal((await as(1, "select * from messages")).length, 2);
});
test("reports copy only what the reporter could see; moderators don't get the chat", async () => {
  const m = String((await as(1, "select id from messages where sender=$1", [id(1)]))[0].id), rep = (n) => as(n, "select report('message',$1,'rude words')", [m]);
  await no(rep(3), /Not allowed/); await no(rep(1), /Not allowed/); await rep(2);
  assert.equal((await as(2, "select * from reports")).length, 0); const r = await as(9, "select * from reports"); assert.equal(r.length, 1); assert.equal(r[0].copy, "hi"); assert.equal((await as(9, "select * from messages")).length, 0);
});
test("three reports hide a post, and a moderator can put it back", async () => {
  const p = (await as(1, "select id from posts"))[0].id; for (const n of [2, 3, 3]) await as(n, "select report('post',$1,'asks for money')", [String(p)]); assert.equal((await as(4, "select * from posts")).length, 1);
  await as(4, "select report('post',$1,'asks for money')", [String(p)]); assert.equal((await as(5, "select * from posts")).length, 0);
  const rep = (await as(9, "select id from reports where kind='post' limit 1"))[0].id; await as(9, "select moderate($1,'dismiss')", [rep]); assert.equal((await as(5, "select * from posts")).length, 1); assert.equal((await as(9, "select * from reports where kind='post' and status='open'")).length, 0);
});
test("a suspended person is out and can't rejoin", async () => {
  await as(3, "select report('profile',$1,'fake person')", [id(5)]); const rep = (await as(9, "select id from reports where kind='profile'"))[0].id; await as(9, "select moderate($1,'suspend')", [rep]);
  assert.equal((await as(5, "select * from profiles")).length, 1); assert.equal((await as(6, "select * from profiles where id=$1", [id(5)])).length, 0);
  await db.query("update auth.users set email='p5b@jgu.edu.in' where id=$1", [id(5)]); await user(40, "p5@jgu.edu.in"); await no(join(40), /row-level/); await no(ask(5, 6)); await no(ask(6, 5)); await no(as(5, "insert into posts (kind,title,body) values ('question','Hello there','Some body text')")); await no(as(5, "select delete_me()"), /moderator/);
});
test("daily limits hold", async () => { for (let i = 0; i < 5; i++) await as(6, "insert into posts (kind,title,body) values ('question','Hello there','Some body text')"); await no(as(6, "insert into posts (kind,title,body) values ('question','Hello there','Some body text')"), /limit/); });
test("deleting an account removes everything", async () => { await as(1, "select delete_me()"); const c = async (s) => (await db.query(s, [id(1)])).rows.length; assert.equal(await c("select 1 from auth.users where id=$1"), 0); assert.equal(await c("select 1 from profiles where id=$1"), 0); assert.equal(await c("select 1 from messages where sender=$1"), 0); assert.equal(await c("select 1 from posts where author=$1"), 0); });
// ---------- part 2: social.sql. Persons 50 to 56 are at JGU, 60 is in Manchester, 9 moderates. ----------
for (const n of [50, 51, 52, 53, 54, 55, 56]) { await user(n, `s${n}@jgu.edu.in`); await join(n); } await user(60, "s60@manchester.ac.uk"); await join(60);
const write = (n, audience = "world") => as(n, "insert into posts (kind,title,body,audience) values ('question','A social post','Some body text',$1)", [audience]).then(() => db.query("select max(id)::int id from posts")).then((r) => r.rows[0].id);
const pic = (n, k = 1) => `${id(n)}/00000000-0000-0000-0000-${String(k).padStart(12, "0")}.jpg`, count = async (n, sql, a = []) => (await as(n, sql, a)).length;
test("likes, saves and comments only on posts you can see, and only as yourself", async () => {
  const p = await write(50, "campus"); for (const t of ["reactions", "saves"]) { await as(51, `insert into ${t} (post) values ($1)`, [p]); await no(as(51, `insert into ${t} (post) values ($1)`, [p]), /unique/); await no(as(60, `insert into ${t} (post) values ($1)`, [p]), /row-level/); await no(as(51, `insert into ${t} (post,member) values ($1,$2)`, [p, id(52)]), /permission/); }
  await as(51, "insert into comments (post,body) values ($1,'Useful, thanks')", [p]); await no(as(60, "insert into comments (post,body) values ($1,'me too')", [p]), /row-level/); assert.equal(await count(60, "select 1 from comments"), 0); assert.equal(await count(52, "select 1 from comments"), 1);
  await as(52, "delete from comments"); assert.equal(await count(52, "select 1 from comments"), 1); assert.equal(await count(52, "select 1 from saves"), 0, "saves are private");
  const st = async (n) => (await as(n, "select * from post_stats()")).find((x) => Number(x.post) === p); assert.deepEqual({ ...(await st(51)), post: 0 }, { post: 0, likes: 1, comments: 1, liked: true, saved: true }); assert.equal((await st(52)).liked, false); assert.equal(await st(60), undefined);
});
test("alerts reach the right person once, and nobody can write one", async () => {
  const kinds = async (n) => (await as(n, "select kind from notices order by id")).map((x) => x.kind); assert.deepEqual(await kinds(50), ["like", "comment"]); assert.deepEqual(await kinds(51), []);
  await as(51, "delete from reactions"); await as(51, "insert into reactions (post) select max(id) from posts"); assert.deepEqual(await kinds(50), ["like", "comment"]);
  await no(as(51, "insert into notices (member,actor,kind) values ($1,$2,'yes')", [id(50), id(51)]), /permission/); await no(as(50, "update notices set seen=true"), /permission/); await as(51, "select seen_notices()"); assert.equal(await count(50, "select 1 from notices where seen"), 0); await as(50, "select seen_notices()"); assert.equal(await count(50, "select 1 from notices where seen"), 2);
  const r = await ask(52, 53); await as(53, "select answer_request($1,true)", [r]); assert.deepEqual(await kinds(53), ["ask"]); assert.deepEqual(await kinds(52), ["yes"]); const d = await ask(52, 54); await as(54, "select answer_request($1,false)", [d]); assert.deepEqual(await kinds(52), ["yes"], "a no isn't announced");
});
test("a block hides comments and alerts too", async () => { await as(50, "insert into blocks (blocked) values ($1)", [id(51)]); assert.equal(await count(50, "select 1 from comments"), 0); assert.equal(await count(50, "select 1 from notices"), 0); assert.equal(await count(51, "select 1 from posts where author=$1", [id(50)]), 0); await as(50, "delete from blocks"); });
test("internship history follows the profile", async () => {
  await as(55, "insert into experiences (org,role,period) values ('Acme','Finance intern','Summer 2026')"); await no(as(55, "insert into experiences (org,role,member) values ('Acme','X intern',$1)", [id(56)]), /permission/); assert.equal(await count(60, "select 1 from experiences"), 1);
  await as(55, "update profiles set audience='campus' where id=$1", [id(55)]); assert.equal(await count(60, "select 1 from experiences"), 0); assert.equal(await count(56, "select 1 from experiences"), 1); await as(56, "delete from experiences"); assert.equal(await count(56, "select 1 from experiences"), 1);
  const w = await write(56); await as(55, "insert into comments (post,body) values ($1,'Hello from campus')", [w]); assert.equal(await count(60, "select 1 from profiles where id=$1", [id(55)]), 1, "commenting in public shows who wrote it");
});
test("photos open only for people who can see the post or profile", async () => {
  const add = (n, name) => as(n, "insert into storage.objects (bucket_id,name) values ('photos',$1)", [name]), sees = (n, name) => count(n, "select 1 from storage.objects where name=$1", [name]);
  await add(50, pic(50)); await no(add(51, pic(50, 2)), /row-level/); await no(add(20, pic(20)), /row-level/); assert.equal(await sees(51, pic(50)), 0, "not posted yet");
  await as(50, "insert into posts (kind,title,body,audience,photo) values ('club','With a picture','Some body text','campus',$1)", [pic(50)]); assert.equal(await sees(51, pic(50)), 1); assert.equal(await sees(60, pic(50)), 0);
  await no(as(51, "insert into posts (kind,title,body,photo) values ('club','Stolen picture','Some body text',$1)", [pic(50)]), /check/); await no(as(51, "update profiles set photo=$1 where id=$2", [pic(50), id(51)]), /check/);
  await as(51, "delete from storage.objects"); assert.equal(await sees(51, pic(50)), 1); await add(52, pic(52)); await as(52, "update profiles set photo=$1 where id=$2", [pic(52), id(52)]); assert.equal(await sees(60, pic(52)), 1);
});
test("LinkedIn links go to LinkedIn", async () => { for (const u of ["javascript:alert(1)", "https://evil.com/linkedin.com/in/x", "https://linkedin.com.evil.com/in/x", "http://linkedin.com/in/x"]) await no(as(52, "update profiles set linkedin=$1 where id=$2", [u, id(52)]), /check/); await as(52, "update profiles set linkedin='https://www.linkedin.com/in/someone' where id=$1", [id(52)]); });
test("three reports hide a comment, and a moderator decides", async () => {
  const w = await write(53); await as(54, "insert into comments (post,body) values ($1,'Pay me first')", [w]); const c = String((await as(53, "select id from comments where post=$1", [w]))[0].id), seen = () => count(56, "select 1 from comments where id=$1", [c]);
  await no(as(54, "select report('comment',$1,'my own')", [c]), /Not allowed/); for (const n of [50, 51]) await as(n, "select report('comment',$1,'asks for money')", [c]); assert.equal(await seen(), 1); await as(52, "select report('comment',$1,'asks for money')", [c]); assert.equal(await seen(), 0);
  const r = (await as(9, "select id from reports where kind='comment' limit 1"))[0].id; await as(9, "select moderate($1,'dismiss')", [r]); assert.equal(await seen(), 1); await as(9, "select moderate($1,'hide')", [r]); assert.equal(await seen(), 0); await no(as(50, "update comments set hidden=false"), /permission/);
});
test("deleting an account takes likes, comments, history and alerts with it", async () => { await as(55, "select delete_me()"); for (const [t, c] of [["experiences", "member"], ["comments", "author"], ["notices", "actor"], ["reactions", "member"]]) assert.equal((await db.query(`select 1 from ${t} where ${c}=$1`, [id(55)])).rows.length, 0, t); });

// ---------- part 3: paths.sql ----------
test("what people have done and want to do", async () => {
  await as(56, "insert into experiences (kind,org,role,note) values ('exchange','Sciences Po','One semester',$1)", ["x".repeat(600)]); await no(as(56, "insert into experiences (kind,org,role) values ('bragging','Acme','Boss')"), /check/); await no(as(56, "insert into experiences (kind,org,role,note) values ('exam','CFA','Level 1',$1)", ["x".repeat(601)]), /check/);
  await as(56, "update profiles set goals='Study in Paris' where id=$1", [id(56)]); await no(as(56, "update profiles set goals=$1 where id=$2", ["x".repeat(201), id(56)]), /check/); await as(54, "update profiles set goals='Hacked' where id=$1", [id(56)]);
  assert.equal((await as(54, "select goals from profiles where id=$1", [id(56)]))[0].goals, "Study in Paris"); await as(54, "insert into posts (kind,title,body) values ('story','How I did it','Some body text')"); await no(as(54, "insert into posts (kind,title,body) values ('advert','Buy my course','Some body text')"), /check/);
  await as(54, "select report('profile',$1,'made it up')", [id(56)]); assert.match((await as(9, "select copy from reports where kind='profile' and about=$1", [id(56)]))[0].copy, /Study in Paris\nOne semester, Sciences Po/);
});

// ---------- part 4: proof.sql. Persons 70 to 75 at JGU, 76 in Manchester. ----------
for (const n of [70, 71, 72, 73, 74, 75]) { await user(n, `v${n}@jgu.edu.in`); await join(n); } await user(76, "v76@manchester.ac.uk"); await join(76);
const job = async (n, org, from, to, kind = "work", role = "Finance intern") => { await as(n, "insert into experiences (kind,org,role,started,ended) values ($1,$2,$3,$4,$5)", [kind, org, role, from, to]); return (await db.query("select max(id)::int id from experiences")).rows[0].id; };
const vouch = (n, e) => as(n, "insert into confirmations (experience) values ($1)", [e]), proofOf = async (n, e) => (await as(n, "select * from proofs()")).find((x) => Number(x.experience) === e);
let mineJob;
test("only someone who was there at the same time can confirm it", async () => {
  mineJob = await job(70, "Acme Bank Pvt. Ltd., Gurugram", "2026-05-01", "2026-07-01"); await job(71, "acme bank", "2026-07-01", null); await job(72, "Acme Bank", "2025-01-01", "2025-03-01"); await job(73, "Other Bank", "2026-05-01", "2026-07-01"); await job(75, "Acme Bank", null, null);
  for (const n of [70, 72, 73, 74, 75]) await no(vouch(n, mineJob), /row-level/); await no(as(71, "insert into confirmations (experience,member) values ($1,$2)", [mineJob, id(72)]), /permission/);
  assert.equal((await proofOf(74, mineJob)).n, 0); assert.deepEqual((await proofOf(70, mineJob)).could, [id(71)]); assert.deepEqual((await proofOf(74, mineJob)).could, [], "only the owner sees who could confirm"); assert.equal((await proofOf(71, mineJob)).can, true); assert.equal((await proofOf(72, mineJob)).can, false);
  await vouch(71, mineJob); await no(vouch(71, mineJob), /unique/); const p = await proofOf(74, mineJob); assert.equal(p.n, 1); assert.deepEqual(p.who, [id(71)]); assert.equal(p.mine, false); assert.deepEqual((await proofOf(70, mineJob)).could, []);
  await no(as(70, "update experiences set role='CEO'"), /permission/); await no(job(70, "Acme", "2026-05-02", null), /check/); await no(job(70, "Acme", "2026-05-01", "2026-04-01"), /check/);
});
test("asking for a confirmation alerts the right person once", async () => {
  const e = await job(70, "Fest Club", "2026-01-01", null, "club"); await job(74, "Fest Club", "2026-02-01", null, "club"); await no(as(70, "select ask_confirm($1,$2)", [e, id(73)]), /Not allowed/); await no(as(74, "select ask_confirm($1,$2)", [e, id(74)]), /Not allowed/);
  await as(70, "select ask_confirm($1,$2)", [e, id(74)]); await as(70, "select ask_confirm($1,$2)", [e, id(74)]); assert.equal(await count(74, "select 1 from notices where kind='vouch'"), 1); assert.equal(await count(70, "select 1 from notices where kind='proof'"), 1);
  await as(74, "insert into blocks (blocked) values ($1)", [id(70)]); await no(vouch(74, e), /row-level/); await no(as(70, "select ask_confirm($1,$2)", [e, id(74)]), /Not allowed/); await as(74, "delete from blocks");
});
test("a confirmation stops counting when the person removes the job, or is suspended, and hidden people aren't named", async () => {
  await as(71, "update profiles set audience='campus' where id=$1", [id(71)]); const p = await proofOf(76, mineJob); assert.equal(p.n, 1); assert.deepEqual(p.who, []); await as(71, "update profiles set audience='world' where id=$1", [id(71)]);
  await db.query("update profiles set suspended=true where id=$1", [id(71)]); assert.equal((await proofOf(74, mineJob)).n, 0); await db.query("update profiles set suspended=false where id=$1", [id(71)]); assert.equal((await proofOf(74, mineJob)).n, 1);
  await as(71, "delete from experiences"); assert.equal((await proofOf(74, mineJob)).n, 0); await job(71, "Acme Bank", "2026-06-01", null); assert.equal((await proofOf(74, mineJob)).n, 1); await as(71, "delete from confirmations"); assert.equal((await proofOf(74, mineJob)).n, 0);
});
const review = (n, e, anon = true, did = "Mostly data entry, and one good project.") => as(n, "insert into reviews (experience,paid,matched,again,did,anon) values ($1,'unpaid','partly',false,$2,$3)", [e, did, anon]);
test("reality checks: only your own job, and an unnamed one stays unnamed", async () => {
  await no(review(71, mineJob), /row-level/); await no(review(70, mineJob, true, "bad"), /check/); const later = await job(70, "Future Co", "2999-01-01", null); await no(review(70, later), /row-level/); const club = (await as(70, "select id from experiences where kind='club'"))[0].id; await no(review(70, club), /row-level/);
  await review(70, mineJob); await no(review(70, mineJob), /unique/); const seen = async (n) => (await as(n, "select * from reality()")).find((x) => x.place === "acmebank"); const r = await seen(74);
  assert.equal(r.author, null); assert.equal(r.role, ""); assert.equal(r.experience, null); assert.equal(r.mine, false); assert.equal(r.org, "Acme Bank Pvt. Ltd."); assert.equal((await seen(70)).mine, true); assert.equal(await count(74, "select 1 from reviews"), 0); assert.equal(await count(9, "select 1 from reviews"), 0);
  await as(70, "insert into blocks (blocked) values ($1)", [id(74)]); assert.ok(await seen(74), "vanishing would give the writer away"); await as(70, "delete from blocks");
  const e = await job(76, "Globex", "2026-05-01", null); await review(76, e, false); const g = async (n) => (await as(n, "select * from reality()")).find((x) => x.place === "globex"); assert.equal((await g(74)).author, id(76)); assert.equal((await g(74)).role, "Finance intern");
  await as(76, "update profiles set audience='campus' where id=$1", [id(76)]); assert.equal((await g(74)).author, null); assert.equal((await g(74)).role, ""); await as(76, "insert into blocks (blocked) values ($1)", [id(74)]); assert.equal(await g(74), undefined);
  await no(as(null, "select * from reality()", [], "anon"), /permission/); await no(as(20, "select * from proofs()").then((x) => { if (!x.length) throw new Error("nothing"); }), /nothing/); assert.equal(await count(20, "select * from reality()"), 0);
});
test("reported reality checks hide after three, and the writer isn't told apart", async () => {
  const r = String((await as(74, "select id from reality() where place='acmebank'"))[0].id); await no(as(70, "select report('review',$1,'my own one')", [r]), /Not allowed/); for (const n of [72, 73, 74]) await as(n, "select report('review',$1,'not true')", [r]); assert.equal(await count(75, "select 1 from reality() where place='acmebank'"), 0);
  const m = (await as(9, "select id, copy from reports where kind='review' limit 1"))[0]; assert.match(m.copy, /data entry/); await as(9, "select moderate($1,'dismiss')", [m.id]); assert.equal(await count(75, "select 1 from reality() where place='acmebank'"), 1);
});
test("company names match however they're typed", async () => { for (const [a, b] of [["Tata Consultancy Services Ltd", "tata consultancy services"], ["J.P. Morgan, Mumbai", "JP Morgan"], ["The Company", "the"]]) assert.equal((await db.query("select app.place($1) = app.place($2) same", [a, b])).rows[0].same, true, a); assert.equal((await db.query("select app.place('Cocoon Labs') p")).rows[0].p, "cocoonlabs"); });
test("deleting an account takes confirmations and reality checks with it", async () => { await vouch(71, mineJob); await as(70, "select delete_me()"); for (const t of ["reviews", "experiences"]) assert.equal((await db.query(`select 1 from ${t} where member=$1`, [id(70)])).rows.length, 0, t); assert.equal((await db.query("select 1 from confirmations where experience=$1", [mineJob])).rows.length, 0); });

// ---------- part 5: circles.sql. Persons 80 to 88 are at JGU, 90 and 91 in Manchester, 9 moderates. ----------
test("part 5: everyone joins", async () => { for (const n of [80, 81, 82, 83, 84, 85, 86, 87, 88]) { await user(n, `c${n}@jgu.edu.in`); await join(n); } for (const n of [90, 91]) { await user(n, `c${n}@manchester.ac.uk`); await join(n); } });
const last = async (t) => Number((await db.query(`select max(id) id from ${t}`)).rows[0].id);
const team = async (n, spots = 1, more = {}) => { const v = { kind: "project", title: "Need a finance person", body: "For a case competition", needs: "Finance", spots, circle: "competitions", ...more }, k = Object.keys(v); await as(n, `insert into posts (${k}) values (${k.map((_, i) => "$" + (i + 1))})`, Object.values(v)); return last("posts"); };
const want = (n, p) => as(n, "insert into joins (post,note) values ($1,'I did two valuations last year')", [p]).then(() => last("joins"));
test("campus circle posts never leave campus, whatever the app sends", async () => {
  await no(as(80, "insert into posts (kind,title,body,circle) values ('question','Campus talk','Some body text','campus')"), /campus_check/);
  await as(80, "insert into posts (kind,title,body,circle,audience) values ('question','Campus talk','Some body text','campus','campus')"); const p = await last("posts");
  assert.equal(await count(81, "select 1 from posts where id=$1", [p]), 1); assert.equal(await count(90, "select 1 from posts where id=$1", [p]), 0); await no(as(80, "update posts set audience='world' where id=$1", [p]), /campus_check/);
  const latest = async (n) => (await as(n, "select latest from circle_stats() where circle='campus'"))[0].latest; assert.equal(Number(await latest(81)), p); assert.equal(await latest(90), null);
});
test("joining a circle is private, and only moderators open or close one", async () => {
  await as(80, "insert into circle_members (circle) values ('startups')"); await as(90, "insert into circle_members (circle) values ('startups')"); assert.equal(await count(81, "select 1 from circle_members"), 0); assert.equal(await count(80, "select 1 from circle_members"), 1);
  assert.equal((await as(81, "select people from circle_stats() where circle='startups'"))[0].people, 2); await no(as(80, "insert into circle_members (circle) values ('campus')")); await no(as(80, "insert into circle_members (circle,member) values ('events',$1)", [id(81)]), /permission/);
  await no(as(80, "select open_circle('Music','Bands and open mics')"), /Not allowed/); await as(9, "select open_circle('Music & Bands','Bands and open mics')"); assert.equal(await count(80, "select 1 from circles where slug='music-bands' and open"), 1);
  await no(as(80, "select close_circle('music-bands')"), /Not allowed/); await as(9, "select close_circle('music-bands')"); await no(as(80, "insert into posts (kind,title,body,circle) values ('question','Hello band','Some body text','music-bands')"), /row-level/); await no(as(80, "insert into circle_members (circle) values ('music-bands')"), /row-level/); await no(as(9, "select close_circle('campus')"), /Not allowed/);
});
test("a team post says who it needs and for how many spots", async () => { await no(team(80, null)); await no(team(80, 0)); await no(team(80, 10)); await no(team(80, 2, { needs: " " })); await no(team(80, 2, { kind: "question" }), /team_check/); });
test("asking to join: once, not your own, only the author answers, and a full team refuses", async () => {
  const p = await team(80), a = await want(81, p), b = await want(90, p); await no(want(81, p), /unique/); await no(want(80, p), /row-level/);
  assert.equal(await count(80, "select 1 from joins"), 2); assert.equal(await count(81, "select 1 from joins"), 1); assert.equal(await count(82, "select 1 from joins"), 0); await no(as(81, "update joins set status='accepted'"), /permission/); await no(as(81, "select answer_join($1,true)", [a]), /Not allowed/); await no(as(82, "select answer_join($1,true)", [a]), /Not allowed/);
  await as(80, "select answer_join($1,true)", [a]); await no(as(80, "select answer_join($1,true)", [b]), /full/); await no(want(82, p), /row-level/); assert.equal((await as(83, "select taken from teams() where post=$1", [p]))[0].taken, 1);
  const r = await as(81, "select id,status from requests where receiver=$1", [id(80)]); assert.equal(r[0].status, "accepted"); await as(81, "insert into messages (request,body) values ($1,'hi team')", [r[0].id]); assert.equal(await count(82, "select 1 from messages"), 0);
  const kinds = async (n) => (await as(n, "select kind from notices order by id")).map((x) => x.kind); assert.deepEqual(await kinds(80), ["join", "join"]); assert.deepEqual(await kinds(81), ["joined"]);
  await as(90, "delete from joins"); assert.equal(await count(90, "select 1 from joins"), 0); await as(81, "delete from joins"); assert.equal(await count(81, "select 1 from joins"), 1, "an accepted one stays");
});
test("a declined, closed, late or hidden team post takes no more requests", async () => {
  const p = await team(82, 2), a = await want(83, p); await as(82, "select answer_join($1,false)", [a]); await as(83, "delete from joins"); await no(want(83, p), /unique/); assert.equal(await count(83, "select 1 from requests"), 0);
  await as(82, "update posts set filled=true where id=$1", [p]); await no(want(84, p), /row-level/); await as(82, "update posts set filled=false where id=$1", [p]);
  await db.query("update posts set closes=current_date-1 where id=$1", [p]); await no(want(84, p), /row-level/); await db.query("update posts set closes=null, hidden=true where id=$1", [p]); await no(want(84, p), /row-level/);
});
test("blocked people and other campuses can't ask, and asking shows a campus-only profile to the author only", async () => {
  const p = await team(84, 3); await as(84, "insert into blocks (blocked) values ($1)", [id(85)]); await no(want(85, p), /row-level/); const q = await team(84, 3, { circle: "campus", audience: "campus" }); await no(want(90, q), /row-level/);
  await as(91, "update profiles set audience='campus' where id=$1", [id(91)]); const sees = (n) => count(n, "select 1 from profiles where id=$1", [id(91)]); assert.equal(await sees(84), 0); await want(91, p); assert.equal(await sees(84), 1); assert.equal(await sees(86), 0);
  const j = await want(86, p); await as(84, "insert into blocks (blocked) values ($1)", [id(86)]); assert.equal(await count(84, "select 1 from joins where id=$1", [j]), 0); await no(as(84, "select answer_join($1,true)", [j]), /Not allowed/);
});
test("saying yes works even after an earlier no, or a chat that's already open", async () => {
  const r = await ask(87, 88); await as(88, "select answer_request($1,false)", [r]); const p = await team(88, 2); await as(88, "select answer_join($1,true)", [await want(87, p)]); assert.equal((await as(87, "select status from requests where id=$1", [r]))[0].status, "accepted");
  await as(88, "select answer_join($1,true)", [await want(90, p)]); const s = await team(88, 2); await as(88, "select answer_join($1,true)", [await want(90, s)]); assert.equal(await count(90, "select 1 from requests where receiver=$1", [id(88)]), 1);
});
test("today: one line a day, on your own work only", async () => {
  await as(80, "insert into journeys (circle,title) values ('startups','Open a clothing brand')"); const j = await last("journeys"); await no(as(80, "insert into journeys (circle,title) values ('startups','Another one')"), /unique/); await no(as(80, "insert into journeys (circle,title) values ('campus','On campus')"));
  const log = (n, off, line = "Called two tailors") => as(n, "insert into days (journey,day,line) values ($1,current_date+$2::int,$3)", [j, off, line]); await log(80, 0); await no(log(80, 0), /unique/); await no(log(81, 0), /row-level/); await no(log(80, -5), /row-level/); await no(log(80, 3), /row-level/); await log(80, -1, "Drew the logo");
  const w = (await as(90, "select * from working() where id=$1", [j]))[0]; assert.equal(w.n, 2); assert.equal(w.line, "Called two tailors"); await as(81, "update days set line='Hacked line'"); await as(81, "delete from days"); assert.equal((await as(80, "select line from days where day=current_date"))[0].line, "Called two tailors");
  await as(80, "update journeys set ended=current_date where id=$1", [j]); assert.equal(await count(90, "select 1 from working() where id=$1", [j]), 0); await no(log(80, 1), /row-level/); await as(80, "insert into journeys (circle,title) values ('startups','The next brand')");
});
test("well done: not for yourself, once, and it reaches the right person", async () => {
  await as(81, "insert into journeys (circle,title) values ('courses','Pass the CFA')"); await as(81, "insert into days (journey,day,line,stuck) values ($1,current_date,'Stuck on bonds',true)", [await last("journeys")]); const d = await last("days"); await no(as(81, "insert into cheers (day) values ($1)", [d]), /row-level/); await as(82, "insert into cheers (day) values ($1)", [d]); await no(as(82, "insert into cheers (day) values ($1)", [d]), /unique/);
  const see = async (n) => (await as(n, "select cheers,cheered,stuck from working() where day_id=$1", [d]))[0]; assert.deepEqual({ ...(await see(82)) }, { cheers: 1, cheered: true, stuck: true }); assert.equal((await see(83)).cheered, false); assert.equal(await count(81, "select 1 from notices where kind='cheer'"), 1); assert.equal(await count(83, "select 1 from cheers"), 0);
});
test("work on a campus-only profile stays on campus, and blocks hide it", async () => {
  await as(83, "update profiles set audience='campus' where id=$1", [id(83)]); await as(83, "insert into journeys (circle,title) values ('events','Run the fest')"); const j = await last("journeys"), sees = (n) => count(n, "select 1 from working() where id=$1", [j]); assert.equal(await sees(81), 1);
  await db.query("delete from posts where author=$1", [id(83)]); await db.query("delete from comments where author=$1", [id(83)]); assert.equal(await sees(90), 0); await as(83, "insert into blocks (blocked) values ($1)", [id(81)]); assert.equal(await sees(81), 0);
});
test("requests to join and daily work can be reported; three reports hide the work", async () => {
  const j = String((await as(81, "select id from journeys where circle='courses'"))[0].id); for (const n of [82, 84, 85]) await as(n, "select report('journey',$1,'rude words')", [j]); assert.equal(await count(86, "select 1 from working() where id=$1", [j]), 0); assert.equal(await count(81, "select 1 from working() where id=$1", [j]), 1);
  const r = (await as(9, "select id,copy from reports where kind='journey' limit 1"))[0]; assert.match(r.copy, /Pass the CFA\nStuck on bonds/); await as(9, "select moderate($1,'dismiss')", [r.id]); assert.equal(await count(86, "select 1 from working() where id=$1", [j]), 1);
  const p = await team(85, 2), k = String(await want(82, p)); await no(as(86, "select report('join',$1,'rude words')", [k]), /Not allowed/); await as(85, "select report('join',$1,'rude words')", [k]); assert.match((await as(9, "select copy from reports where kind='join'"))[0].copy, /valuations/);
});
test("visitors and non-members see none of part 5", async () => { for (const t of ["circles", "circle_members", "joins", "journeys", "days", "cheers"]) { await no(as(0, `select * from ${t}`, [], "anon"), /permission/); assert.equal((await as(20, `select * from ${t}`)).length, 0, t); } for (const f of ["teams()", "working()", "circle_stats()"]) { await no(as(0, `select * from ${f}`, [], "anon"), /permission/); assert.equal((await as(20, `select * from ${f}`)).length, 0, f); } });
test("leaving Campazz takes circles, team requests and daily lines too", async () => { await as(81, "select delete_me()"); for (const t of ["circle_members", "joins", "journeys", "days", "cheers"]) assert.equal((await db.query(`select 1 from ${t} where member=$1`, [id(81)])).rows.length, 0, t); });

// ---------- part 6: company.sql. Persons 170 to 175 at JGU, 176 in Manchester, 9 moderates. ----------
test("part 6: everyone joins", async () => { for (const n of [170, 171, 172, 173, 174, 175]) { await user(n, `k${n}@jgu.edu.in`); await join(n, "Kiran " + n); } await user(176, "k176@manchester.ac.uk"); await join(176); });
const gig = async (n, org = "NSE India Ltd", role = "Finance intern", from = "2026-05-01", to = "2026-07-01") => { await as(n, "insert into experiences (kind,org,role,started,ended) values ('work',$1,$2,$3,$4)", [org, role, from, to]); return last("experiences"); };
const sha = (t) => createHash("sha256").update(t).digest("hex"), begin = (n, exp, dom, link, mail = "boss@" + dom) => as(0, "select begin_company_check($1,$2,$3,$4,$5)", [id(n), exp, dom, sha(mail), sha(link)], "service_role"), answer = (link, a) => as(0, "select company_answer($1,$2)", [link, a], "anon");
const state = async (n, exp) => (await as(n, "select domain,state from companies() where experience=$1", [exp]))[0];
test("a student can never start or answer their own company check", async () => {
  const e = await gig(170); await no(as(170, "select begin_company_check($1,$2,'nseindia.com','m','t')", [id(170), e]), /permission/); await no(as(170, "select * from checks"), /permission/); await no(as(170, "insert into checks (experience,member,domain,token) values (1,$1,'x.com','t')", [id(170)]), /permission/); await no(as(0, "select begin_company_check($1,$2,'nseindia.com','m','t')", [id(170), e], "anon"), /permission/);
  await begin(170, e, "nseindia.com", "secret-1"); const c = (await db.query("select * from checks where experience=$1", [e])).rows[0]; assert.ok(!JSON.stringify(c).includes("secret-1") && !JSON.stringify(c).includes("boss@"), "neither the link nor the address is stored");
  await no(as(170, "select company_answer($1,'yes')", [c.token]), /used or has run out/); await no(answer("guess", "yes"), /used or has run out/); assert.deepEqual({ ...(await state(170, e)) }, { domain: "nseindia.com", state: "sent" }); assert.equal(await state(171, e), undefined);
});
test("a yes shows to everyone who can see the entry, once, and tells the student", async () => {
  const e = await last("experiences"), q = (await as(0, "select * from company_question('secret-1')", [], "anon"))[0]; assert.equal(q.name, "Kiran 170"); assert.equal(q.domain, "nseindia.com"); await no(answer("secret-1", "maybe")); await answer("secret-1", "yes"); await no(answer("secret-1", "no"), /used/); assert.equal((await as(0, "select * from company_question('secret-1')", [], "anon")).length, 0);
  assert.equal((await state(176, e)).state, "yes"); assert.equal(await count(170, "select 1 from notices where kind='company'"), 1); await no(begin(170, e, "nseindia.com", "again"), /already confirmed/); await no(as(170, "select * from company_ready($1,'nseindia.com')", [e]), /already confirmed/);
});
test("only a real work address will do", async () => {
  const e = await gig(171), ok = (d) => as(171, "select * from company_ready($1,$2)", [e, d]); for (const d of ["gmail.com", "yahoo.co.in", "outlook.com", "mailinator.com", "jgu.edu.in", "student.manchester.ac.uk", "xn--nse-abc.com", "localhost", "a b.com", ""]) await no(ok(d), /work email/, d); for (const d of ["nseindia.com", "in.ey.com", "tcs.com", "live-events.in", "mailchimp.com"]) assert.equal((await ok(d))[0].org, "NSE India Ltd", d);
  await no(as(172, "select * from company_ready($1,'nseindia.com')", [e]), /your own/); await no(begin(172, e, "nseindia.com", "x1"), /your own/); await no(as(20, "select * from company_ready($1,'nseindia.com')", [e]), /Not allowed/); await no(as(171, "select * from company_ready($1,'nseindia.com')", [await gig(171, "Win a prize at evil.com")]), /links/);
  await as(171, "insert into experiences (kind,org,role) values ('exam','CFA','Passed')"); await no(as(171, "select * from company_ready($1,'nseindia.com')", [await last("experiences")]), /job or internship/);
});
test("one open question each, three a day, and a person can opt out for good", async () => {
  const a = await gig(172), b = await gig(172, "Beta"), c = await gig(172, "Gamma"), d = await gig(172, "Delta"); await begin(172, a, "nseindia.com", "l1"); await no(begin(172, a, "nseindia.com", "l2"), /already asked/); await begin(172, b, "beta.com", "l3"); await begin(172, c, "gamma.com", "l4"); await no(begin(172, d, "delta.com", "l5"), /limit/);
  await as(172, "delete from experiences where id=$1", [b]); await no(begin(172, d, "delta.com", "l5"), /limit/); await no(answer("l3", "yes"), /run out/);
  await answer("l4", "never"); await no(begin(173, await gig(173, "Gamma"), "gamma.com", "l6"), /doesn't want/); await db.query("update checks set created_at=now()-interval '15 days' where token=$1", [sha("l1")]); await no(answer("l1", "yes"), /run out/); assert.equal((await state(172, a)).state, "late");
});
test("a no goes to the moderators, not onto the profile, and can't be shopped around", async () => {
  const e = await gig(173, "Acme Corp"); await begin(173, e, "acme.com", "n1"); await answer("n1", "no"); assert.equal(await state(174, e), undefined); assert.equal((await state(173, e)).state, "no"); await no(begin(173, e, "acme.com", "n2", "friend@acme.com"), /said no/); assert.match((await as(9, "select reason from reports where kind='experience' and target=$1", [String(e)]))[0].reason, /acme.com/);
});
test("a false entry goes, and so does everything that person confirmed", async () => {
  const x = await gig(174, "Zeta Works"), y = await gig(175, "Zeta Works"); await as(175, "insert into confirmations (experience) values ($1)", [x]); const n = async () => (await as(176, "select n from proofs() where experience=$1", [x]))[0].n; assert.equal(await n(), 1);
  await no(as(175, "select report('experience',$1,'not true')", [String(y)]), /Not allowed/); await as(176, "select report('experience',$1,'he never worked there')", [String(y)]); const r = (await as(9, "select id,copy from reports where kind='experience' and target=$1", [String(y)]))[0]; assert.match(r.copy, /Zeta Works/); await no(as(176, "select moderate($1,'hide')", [r.id]), /Not allowed/);
  await as(9, "select moderate($1,'hide')", [r.id]); assert.equal(await count(175, "select 1 from experiences where id=$1", [y]), 0); assert.equal(await n(), 0); assert.equal(await count(175, "select 1 from notices where kind='removed'"), 1); await gig(175, "Zeta Works"); await no(as(175, "insert into confirmations (experience) values ($1)", [x]), /row-level/); await no(as(175, "select * from company_ready($1,'zeta.com')", [await last("experiences")]), /at the moment/);
});
test("an unnamed reality check never says the company confirmed it", async () => {
  const e = (await as(170, "select id from experiences where member=$1", [id(170)]))[0].id, put = (anon) => as(170, "insert into reviews (experience,paid,matched,again,did,anon) values ($1,'paid','yes',true,'Six weeks of real work on filings',$2)", [e, anon]), see = async () => (await as(176, "select company,author from reality() where did like 'Six weeks of real%'"))[0];
  await put(true); assert.deepEqual({ ...(await see()) }, { company: false, author: null }); await as(170, "delete from reviews"); await put(false); assert.equal((await see()).company, true);
});

// ---------- part 7: sprints.sql. Persons 180 to 186 at JGU, 187 and 188 in Manchester, 9 moderates. ----------
test("part 7: everyone joins", async () => { for (const n of [180, 181, 182, 183, 184, 185, 186]) { await user(n, `s${n}@jgu.edu.in`); await join(n); } for (const n of [187, 188]) { await user(n, `s${n}@manchester.ac.uk`); await join(n); } });
const sprint = async (n, o = {}) => { const v = { circle: "startups", title: "Test an idea in 14 days", about: "One small test of your idea every day", off: 0, length: 14, seats: 20, campus: false, ...o }; return Number((await as(n, "select start_sprint($1,$2,$3,current_date+$4::int,$5,$6,$7) id", [v.circle, v.title, v.about, v.off, v.length, v.seats, v.campus]))[0].id); }, enter = (n, s) => as(n, "select join_sprint($1)", [s]);
const mineIn = async (n, s) => (await db.query("select id from journeys where member=$1 and sprint=$2", [id(n), s])).rows[0]?.id, line = (n, j, off = 0) => as(n, "insert into days (journey,day,line) values ($1,current_date+$2::int,'Asked ten people')", [j, off]), seesSprint = (n, s) => count(n, "select 1 from sprints where id=$1", [s]);
let S;
test("a sprint: started once at a time, joined once, never overfilled", async () => {
  await no(sprint(180, { circle: "campus" }), /Not allowed/); await no(sprint(180, { off: -1 }), /next 30 days/); await no(sprint(180, { off: 40 }), /next 30 days/); await no(sprint(180, { length: 5 })); await no(sprint(180, { seats: 1 })); await no(as(180, "insert into sprints (circle,title,about,starts,length,seats) values ('startups','Sneaky one','Some words here',current_date,7,5)"), /permission/); await no(as(20, "select start_sprint('startups','Sneaky one','Some words here',current_date,7,5,false)"), /Not allowed/);
  S = await sprint(180, { seats: 3 }); await no(sprint(180), /already running/); await no(enter(180, S), /already in/); await enter(181, S); await enter(187, S); await no(enter(182, S), /full/); assert.equal(await count(180, "select 1 from notices where kind='sprint'"), 2);
  const c = (await as(182, "select * from sprint_stats(current_date) where sprint=$1", [S]))[0]; assert.deepEqual({ ...c, sprint: 0 }, { sprint: 0, people: 3, lines: 0, wrote: 0 });
  await no(as(182, "insert into journeys (circle,title) values (null,'Sneak in')")); await no(as(182, "insert into journeys (sprint,title) values ($1,'Sneak in')", [S]), /permission/);
});
test("a sprint doesn't stop you working on something else in the same circle", async () => { await as(181, "insert into journeys (circle,title) values ('startups','My own brand')"); assert.equal(await count(181, "select 1 from working() where member=$1", [id(181)]), 2); });
test("lines only count on the sprint's own days", async () => {
  const j = await mineIn(180, S); await no(line(180, j, -1), /row-level/); await line(180, j); await no(line(180, j), /unique/); await no(line(181, j), /row-level/); assert.equal((await as(182, "select wrote from sprint_stats(current_date) where sprint=$1", [S]))[0].wrote, 1);
  const later = await sprint(183, { off: 5 }); await no(line(183, await mineIn(183, later)), /row-level/); await db.query("update sprints set starts=current_date-20 where id=$1", [later]); await no(line(183, await mineIn(183, later)), /row-level/); await no(enter(184, later), /too late/);
});
test("campus sprints stay on campus; blocks and hiding work", async () => {
  const s = await sprint(184, { campus: true }); assert.equal(await seesSprint(185, s), 1); assert.equal(await seesSprint(188, s), 0); await no(enter(188, s), /Not allowed/); await as(184, "insert into blocks (blocked) values ($1)", [id(186)]); assert.equal(await seesSprint(186, s), 0); await no(enter(186, s), /Not allowed/);
  for (const n of [181, 182, 183]) await as(n, "select report_sprint($1,'spam spam')", [s]); await no(as(184, "select report_sprint($1,'my own')", [s]), /Not allowed/); await no(as(188, "select report_sprint($1,'not mine')", [s]), /Not allowed/); assert.equal(await seesSprint(185, s), 0); assert.equal(await seesSprint(184, s), 1); await no(enter(185, s), /Not allowed/);
  const r = (await as(9, "select id,copy from reports where kind='sprint' limit 1"))[0]; assert.match(r.copy, /Test an idea/); await no(as(181, "select moderate_sprint($1,false)", [r.id]), /Not allowed/); await as(9, "select moderate_sprint($1,false)", [r.id]); assert.equal(await seesSprint(185, s), 1); assert.equal(await count(9, "select 1 from reports where kind='sprint' and status='open'"), 0);
});
test("people in a sprint see each other, others don't gain anything", async () => {
  const see = (n) => count(n, "select 1 from profiles where id=$1", [id(188)]); await as(188, "update profiles set audience='campus' where id=$1", [id(188)]); const s = await sprint(185); assert.equal(await see(185), 0); await enter(188, s); assert.equal(await see(185), 1); assert.equal(await see(182), 0); await as(188, "delete from journeys where sprint=$1", [s]); assert.equal(await see(185), 0);
  await as(185, "delete from journeys where sprint=$1", [s]); assert.equal((await db.query("select 1 from sprints where id=$1", [s])).rows.length, 0, "an empty sprint goes");
});
test("the sprint carries on when the person who started it deletes their account", async () => { await as(180, "select delete_me()"); assert.equal(await seesSprint(181, S), 1); assert.equal((await as(181, "select host from sprints where id=$1", [S]))[0].host, null); assert.equal(await mineIn(181, S) > 0, true); });
const secret = async () => (await db.query("select secret from app.push")).rows[0].secret, E1 = "https://fcm.googleapis.com/fcm/send/one", due = async () => (await as(0, "select endpoint from remind_due($1)", [await secret()], "service_role")).map((x) => x.endpoint), clock = async (z) => (await db.query("select (extract(hour from t)*60+extract(minute from t))::int m from (select now() at time zone $1 t) x", [z])).rows[0].m;
test("reminders: your own only, real push addresses only, and the keys stay secret", async () => {
  const set = (n, m, z, e) => as(n, "select set_reminder($1,$2,$3)", [m, z, e]); await no(set(182, 1500, "Asia/Kolkata", E1)); await no(set(182, 600, "Mars/Base", E1), /time zone/); for (const bad of ["http://fcm.googleapis.com/x", "https://evil.com/x", "https://fcm.googleapis.com.evil.com/x", "https://169.254.169.254/x"]) await no(set(182, 600, "Asia/Kolkata", bad), /check/, bad);
  await no(as(182, "select * from app.reminders"), /permission/); await no(as(182, "select * from app.push"), /permission/); await no(as(182, "select * from remind_due('x')"), /permission/); await no(as(0, "select push_key()", [], "anon"), /permission/); await no(as(0, "select * from remind_due('wrong')", [], "service_role"), /Not allowed/); await no(as(0, "select remind_key('wrong')", [], "service_role"), /Not allowed/);
  const k = await secret(); await as(0, "select remind_save_key($1,'PUB','{\"d\":\"x\"}')", [k], "service_role"); await as(0, "select remind_save_key($1,'OTHER','{}')", [k], "service_role"); assert.equal((await as(182, "select push_key() k"))[0].k, "PUB"); assert.equal((await as(20, "select push_key() k"))[0].k, null);
});
test("a reminder comes once, at your time, only if you're working on something and haven't written", async () => {
  const z = "Asia/Kolkata", m = await clock(z), set = (min) => as(182, "select set_reminder($1,$2,$3)", [min, z, E1]); await set(m); assert.deepEqual(await due(), [], "nothing to work on"); await as(182, "insert into journeys (circle,title) values ('events','Run the fest')"); const j = await last("journeys");
  if (m > 5 && m < 1430) { await set(m + 5); assert.deepEqual(await due(), [], "too early"); if (m > 70) { await set(m - 65); assert.deepEqual(await due(), [], "long past"); } }
  await set(m); assert.deepEqual(await due(), [E1]); assert.deepEqual(await due(), [], "once a day"); await set(m); await db.query("insert into days (journey,member,day,line) values ($1,$2,(now() at time zone $3)::date,'Booked the hall')", [j, id(182), z]); assert.deepEqual(await due(), [], "already written");
  await db.query("delete from days where journey=$1", [j]); await db.query("update app.reminders set last=null, set_at=now()-interval '8 days'"); await db.query("update journeys set created_at=now()-interval '9 days' where id=$1", [j]); assert.deepEqual(await due(), [], "goes quiet after a week"); await set(m); assert.deepEqual(await due(), [E1]);
  assert.equal((await as(182, "select devices from my_reminder()"))[0].devices, 1); await as(0, "select remind_gone($1,$2)", [await secret(), E1], "service_role"); assert.equal((await as(182, "select devices from my_reminder()"))[0].devices, 0); await set(m); await as(182, "select stop_reminder()"); assert.equal(await count(182, "select 1 from my_reminder()"), 0); assert.deepEqual(await due(), []);
});
test("a device belongs to whoever signed in last, and five is the most", async () => { const set = (n, e) => as(n, "select set_reminder(600,'Asia/Kolkata',$1)", [e]); await set(183, E1); await set(186, E1); assert.equal((await as(183, "select devices from my_reminder()"))[0].devices, 0); for (let i = 0; i < 7; i++) await set(186, E1 + i); assert.equal((await as(186, "select devices from my_reminder()"))[0].devices, 5); });

test("reading a CV: three a day each, before or after joining, and never for a stranger or someone suspended", async () => {
  await db.query("insert into auth.users values ($1,'cv@jgu.edu.in',now()),($2,'cv@gmail.com',now()),($3,'new@jgu.edu.in',null)", [id(401), id(402), id(403)]); const turn = (n, r) => as(n, "select cv_turn()", [], r);
  for (let i = 0; i < 3; i++) await turn(401); await no(turn(401), /three tries/); await no(turn(402), /Not allowed/); await no(turn(403), /Not allowed/); await no(turn(0, "anon"), /permission/); await no(as(401, "select * from app.cv_reads"), /permission/);
  await db.query("update app.cv_reads set at = now() - interval '25 hours'"); await turn(401); await db.query("insert into app.cv_reads (member) select $1 from generate_series(1,125)", [id(402)]); await db.query("delete from app.cv_reads where member=$1", [id(401)]); await no(turn(401), /full/); await db.query("delete from app.cv_reads");
});

const joined = async (n, uni = "jgu.edu.in", audience = "world") => { await db.query("insert into auth.users values ($1,$2,now())", [id(n), `p${n}@${uni}`]); await as(n, "insert into profiles (id,name,audience,school,year,adult) values ($1,$2,$3,'Law','2nd year',true)", [id(n), "Person " + n, audience]); };
const soon = (h) => new Date(Date.now() + h * 36e5).toISOString(), offer = (n, h, campus = false, slots = 2) => as(n, "select offer_talk('Exchange in Germany',$1,$2,$3)", [soon(h), slots, campus]), talks = (n) => as(n, "select * from talks()"), Q = "How did you choose your university?";
test("free to talk: a slot is taken once, opens a chat, and only the host sees who took it", async () => {
  await joined(501); await joined(502); await joined(503); await joined(504, "manchester.ac.uk"); await joined(505);
  await no(offer(501, -1), /14 days/); await no(offer(501, 24 * 15), /14 days/); await offer(501, 3); await no(offer(501, 3.2), /already free/); await offer(501, 30, true); const [a, b] = await talks(501);
  assert.equal((await talks(504)).length, 1, "campus only stays on campus"); const take = (n, o, s, q = Q) => as(n, "select take_slot($1,$2,$3) r", [o, s, q]);
  await no(take(501, a.id, 0), /Not allowed/); await no(take(504, b.id, 0), /Not allowed/); await no(take(502, a.id, 2), /passed/); await no(take(502, a.id, 0, "Hi")); const r = (await take(502, a.id, 0))[0].r;
  await no(take(503, a.id, 0), /just took/); await no(take(502, a.id, 1), /already have/); assert.equal((await as(502, "select status from requests where id=$1", [r]))[0].status, "accepted"); await as(502, "insert into messages (request,body) values ($1,'Hello')", [r]);
  const seen = (await talks(503))[0]; assert.deepEqual(seen.taken, [0]); assert.equal(seen.booked, null); assert.equal((await talks(501))[0].booked[0].question, Q); assert.equal((await talks(502))[0].my_n, 0);
  await take(502, b.id, 0); await offer(505, 5); const c = (await talks(505)).find((x) => x.host === id(505)); await no(take(502, c.id, 0), /two talks a week/); await no(as(503, "select drop_slot($1)", [(await talks(502))[0].booking]), /Not allowed/);
  assert.equal((await db.query("select body from messages where request=$1 order by id desc limit 1", [r])).rows[0].body, Q, "a second question goes into the chat"); await no(as(503, "select * from bookings"), /permission/); await no(as(503, "select * from offers"), /permission/);
  await as(501, "select cancel_talk($1)", [a.id]); assert.equal((await db.query("select count(*)::int n from notices where member=$1 and kind='slotoff'", [id(502)])).rows[0].n, 1); await no(as(502, "select cancel_talk($1)", [b.id]), /Not allowed/);
  await as(502, "insert into blocks (blocked) values ($1)", [id(501)]); assert.equal((await db.query("select count(*)::int n from bookings where member=$1", [id(502)])).rows[0].n, 0, "blocking cancels it"); assert.equal((await talks(502)).filter((x) => x.host === id(501)).length, 0);
});
test("free to talk: someone who was turned down can't book their way in", async () => {
  await as(503, "insert into requests (receiver,note) values ($1,'Please can we talk?')", [id(505)]); const q = await last("requests"); await as(505, "select answer_request($1,false)", [q]); const o = (await talks(505)).find((x) => x.host === id(505)); await no(as(503, "select take_slot($1,0,$2)", [o.id, Q]), /can't book/);
});
test("a saved answer needs both people, and only the person who answered decides about their name", async () => {
  await joined(511); await joined(512); await joined(513); await as(511, "insert into requests (receiver,note) values ($1,'Please can we talk?')", [id(512)]); const r = await last("requests"), A = "Start with the deadline and work back from it, week by week.";
  const keep = (n, theirs, named) => as(n, "select keep_answer($1,$2,'When should I start?',$3,$4)", [r, theirs, A, named]), list = (n) => as(n, "select * from answers_list()"); await no(keep(511, true, true), /Not allowed/); await as(512, "select answer_request($1,true)", [r]); await no(keep(513, true, true), /Not allowed/);
  await keep(511, true, true); const a = await last("answers"); assert.equal((await list(513)).length, 0); assert.equal((await list(512))[0].agree, true); await no(as(511, "select agree_answer($1,true)", [a]), /Not allowed/); await no(as(513, "select agree_answer($1,true)", [a]), /Not allowed/);
  await as(512, "select agree_answer($1,false)", [a]); const x = (await list(513))[0]; assert.equal(x.author, null); assert.equal(x.partner, null); assert.equal(x.answer, A); await no(as(513, "select drop_answer($1)", [a]), /Not allowed/); await no(as(513, "select * from answers"), /permission/);
  await keep(512, false, true); const b = await last("answers"); await as(511, "select agree_answer($1,false)", [b]); assert.equal((await list(513))[0].author, id(512), "their own choice stands"); await as(511, "select drop_answer($1)", [a]); assert.equal((await list(513)).length, 1);
});
test("a team room is for the team, and teammates can see each other", async () => {
  await joined(521); await joined(522, "manchester.ac.uk", "campus"); await joined(523, "ox.ac.uk", "campus"); await joined(524); await as(521, "insert into posts (kind,title,body,needs,spots) values ('project','Case team needed','We need two people to join','Finance',2)"); const p = await last("posts");
  for (const n of [522, 523]) { await as(n, "insert into joins (post,note) values ($1,'I can do finance')", [p]); } await no(as(522, "insert into room (post,body) values ($1,'Hi')", [p])); for (const n of [522, 523]) await as(521, "select answer_join((select id from joins where post=$1 and member=$2),true)", [p, id(n)]);
  for (const n of [521, 522, 523]) await as(n, "insert into room (post,body) values ($1,'Hello team')", [p]); await no(as(524, "insert into room (post,body) values ($1,'Hi')", [p])); assert.equal((await as(523, "select * from room")).length, 3); assert.equal((await as(524, "select * from room")).length, 0); assert.equal((await as(524, "select * from team_people()")).length, 0); assert.equal((await as(522, "select * from team_people()")).length, 3);
  assert.equal((await as(522, "select 1 from profiles where id=$1", [id(523)])).length, 1); assert.equal((await as(524, "select 1 from profiles where id=$1", [id(523)])).length, 0); await as(521, "update posts set due='2027-02-01' where id=$1", [p]); await as(523, "select leave_team($1)", [p]); assert.equal((await as(523, "select * from room")).length, 0); await no(as(521, "select leave_team($1)", [p]), /Not allowed/);
});
test("interview notes: unnamed stays unnamed, and you can only delete your own", async () => {
  await joined(531); await joined(532); const add = (n, anon, held = "2026-11-01") => as(n, "insert into interviews (org,role,held,rounds,asked,result,anon) values ('Acme Bank Pvt Ltd, Pune','Analyst intern',$1,3,'They asked me to walk through a balance sheet.','yes',$2)", [held, anon]);
  await add(531, true); await no(add(531, true)); await no(add(531, true, "2090-01-01")); await no(add(531, true, "2026-11-05")); const x = (await as(532, "select * from interview_notes()"))[0]; assert.equal(x.author, null); assert.equal(x.place, "acmebank"); assert.equal(x.org, "Acme Bank Pvt Ltd"); await no(as(532, "select asked from interviews"), /permission/); assert.equal((await as(532, "select id, member from interviews")).length, 0); await as(532, "delete from interviews where id=$1", [x.id]); assert.equal((await as(532, "select * from interview_notes()")).length, 1);
});
test("reports on the new things: three hide it, a moderator decides, and AI words can be reported", async () => {
  for (const n of [541, 542, 543, 544]) await joined(n); await db.query("insert into moderators values ($1)", [id(544)]); const i = (await as(541, "select id from interview_notes()"))[0].id, rep = (n, w, t) => as(n, "select report_item($1,$2,'Not true')", [w, t]); await no(rep(531, "interview", i), /Not allowed/); for (const n of [541, 542, 543]) await rep(n, "interview", i);
  assert.equal((await as(532, "select * from interview_notes()")).length, 0); const r = await last("reports"); await no(as(541, "select moderate_item($1,false)", [r]), /Not allowed/); await as(544, "select moderate_item($1,false)", [r]); assert.equal((await as(532, "select * from interview_notes()")).length, 1); const m = (await db.query("select max(id) id from room")).rows[0].id; await no(rep(541, "room", m), /Not allowed/);
  await as(541, "select report_ai('Some odd words','Rude')"); const z = await last("reports"); await as(544, "select moderate_item($1,false)", [z]); await as(541, "insert into posts (kind,title,body) values ('setback','I did not get in','Here is what I would change')");
});
test("ten suggested questions a day", async () => { for (let k = 0; k < 10; k++) await as(541, "select ask_turn()"); await no(as(541, "select ask_turn()"), /ten for today/); await no(as(0, "select ask_turn()", [], "anon"), /permission/); });
// ---------- the Friday Drop ----------
const goal = (n, t) => as(n, "update profiles set goals=$1 where id=$2", [t, id(n)]), did = (n, org, role, kind = "work") => as(n, "insert into experiences (org,role,kind) values ($1,$2,$3)", [org, role, kind]), mineDrops = (n) => as(n, "select * from my_drops()"), H = "Which part surprised you most?";
let week = 0; const drop = async () => { await db.query("update drops set until = now() - interval '1 hour'"); return (await db.query("select app.run_drop($1::date) n", [`2027-01-${String(++week).padStart(2, "0")}`])).rows[0].n; };
const say = (n, d, yes, hello = "") => as(n, "select answer_drop($1,$2,$3) met", [d, yes, hello]).then((r) => r[0].met);
test("the Drop gives a student someone who has done it, up to the number that person chose", async () => {
  for (const n of [601, 602, 603, 604]) await joined(n); await no(as(601, "select join_drop(0)"), /want to do first/); await no(as(602, "select join_drop(2)"), /you've done first/); await no(as(20, "select join_drop(0)"), /Not allowed/); await no(as(0, "select join_drop(0)", [], "anon"), /permission/);
  for (const n of [601, 603, 604]) { await goal(n, "Study volcanology in Iceland"); await as(n, "select join_drop(0)"); } await did(602, "University of Iceland", "Volcanology master's", "study"); await as(602, "select join_drop(1)"); await no(as(602, "select join_drop(4)"));
  assert.equal(await drop(), 2, "one with the person who did it, and the two left over together"); const g = await mineDrops(602); assert.equal(g.length, 1); assert.equal(g[0].guiding, true); const seeker = g[0].other, s = await mineDrops(Number(seeker.slice(-4))); assert.equal(s[0].other, id(602)); assert.equal(s[0].guiding, false); assert.ok(s[0].experience);
  const left = [601, 603, 604].filter((n) => id(n) !== seeker); for (const n of left) { const l = await mineDrops(n); assert.equal(l.length, 1); assert.equal(l[0].peer, true); } assert.equal((await as(602, "select * from drop_state()"))[0].people, 4); assert.equal((await as(601, "select * from notices where kind='drop'")).length, 1);
  await no(as(601, "select * from drops"), /permission/); await no(as(601, "select * from drop_members"), /permission/); await no(as(601, "select app.run_drop()"), /permission/);
});
test("a yes stays private until both say yes, then a chat opens", async () => {
  const g = (await mineDrops(602))[0], s = Number(g.other.slice(-4)), out = [601, 603, 604].find((n) => n !== s); await no(say(out, g.id, true, H), /Not allowed/); await no(say(s, g.id, true, "Hi"), /one real question/);
  assert.equal(await say(s, g.id, true, H), false); const seen = (await mineDrops(602))[0]; assert.equal(seen.said, null); assert.equal(seen.met, false); assert.ok(!JSON.stringify(seen).includes("surprised")); assert.ok(!Object.keys(seen).some((k) => /yes|hello/.test(k))); await no(say(s, g.id, false), /already answered/);
  assert.equal(await say(602, g.id, true, "Happy to help."), true); const r = (await as(602, "select * from requests where sender=$1", [id(s)]))[0]; assert.equal(r.status, "accepted"); assert.equal(r.note, H); assert.equal((await as(s, "select body from messages where request=$1", [r.id]))[0].body, "Happy to help."); assert.equal((await as(s, "select 1 from notices where kind='met'")).length, 1); assert.equal((await as(602, "select 1 from notices where kind='ask'")).length, 0); assert.equal((await mineDrops(s))[0].met, true);
});
test("a no is never shown, and a closed Drop can't be answered", async () => {
  const s = (await mineDrops(602))[0].other, l = [601, 603, 604].filter((n) => id(n) !== s), d = (await mineDrops(l[0]))[0]; assert.equal(await say(l[0], d.id, false), false); const x = (await mineDrops(l[1]))[0]; assert.equal(x.met, false); assert.equal(x.said, null); await db.query("update drops set until = now() - interval '1 hour' where id=$1", [d.id]); await no(say(l[1], d.id, true, H), /closed/);
});
test("nobody gets the same person twice, someone they blocked, someone from another campus who is private, or someone they already know", async () => {
  await as(602, "select join_drop(3)"); const was = (await mineDrops(602))[0].other; const n = await drop(); assert.ok(n >= 1); const l = (await mineDrops(602)).filter((x) => new Date(x.until) > new Date()); assert.ok(!l.some((x) => x.other === was));
  await joined(611); await joined(612); await joined(613, "ox.ac.uk", "campus"); await joined(614); for (const k of [611]) { await goal(k, "Breed alpacas commercially"); await as(k, "select join_drop(0)"); } for (const k of [612, 613, 614]) { await did(k, "Alpaca Farm", "Breeder"); await as(k, "select join_drop(3)"); }
  await as(612, "insert into blocks (blocked) values ($1)", [id(611)]); await ask(611, 614); await drop(); assert.equal((await mineDrops(611)).length, 0); await as(612, "delete from blocks"); await drop(); assert.equal((await mineDrops(611))[0].other, id(612)); await as(612, "insert into blocks (blocked) values ($1)", [id(611)]); assert.equal((await mineDrops(611)).length, 0);
});
test("one shared word out of many isn't a match", async () => { await joined(621); await joined(622); await goal(621, "Restore antique grandfather clocks professionally near Jaipur"); await did(622, "Jaipur Zoo", "Keeper"); await as(621, "select join_drop(0)"); await as(622, "select join_drop(1)"); await drop(); assert.equal((await mineDrops(621)).length, 0); });
test("two unanswered Drops in a row pause you, and leaving stops it", async () => {
  await joined(631); for (const n of [632, 633, 634]) { await joined(n); await did(n, "Kitesurf Club", "Instructor", "club"); await as(n, "select join_drop(1)"); } await goal(631, "Teach kitesurf"); await as(631, "select join_drop(0)"); await drop(); await drop(); assert.equal((await mineDrops(631)).length, 2); await drop(); assert.equal((await as(631, "select * from drop_state()"))[0].paused, true); assert.equal((await mineDrops(631)).length, 2);
  await as(631, "select join_drop(0)"); assert.equal((await as(631, "select * from drop_state()"))[0].paused, false); await as(631, "select leave_drop()"); await drop(); assert.equal((await mineDrops(631)).length, 2); assert.equal((await as(631, "select * from drop_state()"))[0].joined, false);
});
test("the words in the database match the words in the app", async () => {
  const src = fs.readFileSync(new URL("../../campus/js/app.js", import.meta.url), "utf8"), skip = /const SKIP = new Set\("([^"]+)"/.exec(src)[1].split(" ").filter((w) => !w.includes("'")).sort(), sql = /string_to_array\('([^']+)', ' '\)/.exec(fs.readFileSync(new URL("./drop.sql", import.meta.url), "utf8"))[1].split(" ").sort(); assert.deepEqual(sql, skip);
  const words = async (t) => (await db.query("select app.words($1) w", [t])).rows[0].w.sort(); assert.deepEqual(await words("Do a master's in Finance, then internships!"), ["financ", "intern", "master", "then"].sort());
});
// ---------- looking after people's data ----------
test("a copy of your data holds yours, and nobody else's answers", async () => {
  const s = Number((await mineDrops(602)).find((x) => x.met).other.slice(-4)), d = (await as(602, "select my_data() d"))[0].d, t = JSON.stringify(d); assert.equal(d.profile[0].name, "Person 602"); assert.equal(d.email, "p602@jgu.edu.in"); assert.equal(d.messages_you_sent[0].body, "Happy to help."); assert.ok(!t.includes("surprised"), "the other person's words"); assert.ok(!t.includes("closed_by")); assert.ok(JSON.stringify((await as(s, "select my_data() d"))[0].d).includes("surprised"));
  await no(as(20, "select my_data()"), /Not allowed/); await no(as(0, "select my_data()", [], "anon"), /permission/);
});
test("a closed report says who decided, and old things are tidied away", async () => {
  await as(601, "select report('profile',$1,'Not a real person')", [id(604)]); const r = await last("reports"); await as(9, "select moderate($1,'dismiss')", [r]); const x = (await db.query("select closed_by, closed_at from reports where id=$1", [r])).rows[0]; assert.equal(x.closed_by, id(9)); assert.ok(x.closed_at);
  await db.query("update reports set closed_at = now() - interval '2 years' where id=$1", [r]); await db.query("update notices set created_at = now() - interval '1 year' where member=$1", [id(604)]); const open = (await db.query("select count(*)::int n from reports where status='open'")).rows[0].n; await db.query("select app.tidy()");
  assert.equal((await db.query("select 1 from reports where id=$1", [r])).rows.length, 0); assert.equal((await db.query("select count(*)::int n from reports where status='open'")).rows[0].n, open); assert.equal((await db.query("select 1 from notices where member=$1", [id(604)])).rows.length, 0); await no(as(601, "select app.tidy()"), /permission/);
});
// ---------- what the rules ask for ----------
const headers = (ip, agent) => db.query("select set_config('request.headers', $1, false)", [JSON.stringify({ "x-forwarded-for": ip + ", 10.0.0.1", "user-agent": agent })]);
test("agreeing is written down once per version, and leaving keeps only the sign-up details, for 180 days", async () => {
  await joined(701); await as(701, "select agree('terms:2026-12-27')"); const at = (await as(701, "select at from my_agreements()"))[0].at; await as(701, "select agree('terms:2026-12-27')"); assert.deepEqual((await as(701, "select at from my_agreements()"))[0].at, at); await no(as(701, "select agree('anything')")); await no(as(20, "select agree('reminder')"), /Not allowed/); assert.equal((await as(1, "select * from my_agreements()")).length, 0);
  await as(701, "insert into posts (kind,title,body) values ('question','Something rude here','Some body text here')"); const p = await last("posts"); await as(601, "select report('post',$1,'Rude')", [String(p)]); await as(701, "select delete_me()"); const l = (await db.query("select * from app.left_us where id=$1", [id(701)])).rows[0]; assert.equal(l.email, "p701@jgu.edu.in"); assert.equal(l.name, "Person 701"); assert.ok(l.agreed["terms:2026-12-27"]); assert.deepEqual(Object.keys(l).sort(), ["agreed", "country", "email", "id", "joined", "left_at", "name", "university"]);
  const r = (await db.query("select about, about_id, copy from reports where target=$1", [String(p)])).rows[0]; assert.equal(r.about, null); assert.equal(r.about_id, id(701)); assert.match(r.copy, /rude/); await no(as(1, "select * from app.left_us"), /permission/); await no(as(9, "select * from app.left_us"), /permission/);
  await db.query("update app.left_us set left_at = now() - interval '179 days'"); await db.query("select app.tidy()"); assert.equal((await db.query("select 1 from app.left_us where id=$1", [id(701)])).rows.length, 1); await db.query("update app.left_us set left_at = now() - interval '181 days'"); await db.query("select app.tidy()"); assert.equal((await db.query("select 1 from app.left_us")).rows.length, 0);
});
test("the security log shows people their own sign-ins only", async () => {
  await joined(711); await headers("203.0.113.9", "Phone"); await as(711, "select here()"); await as(711, "select here()"); await headers("198.51.100.7", "Laptop"); await as(711, "select here()"); await as(20, "select here()"); const l = await as(711, "select * from my_signins()"); assert.deepEqual(l.map((x) => [x.ip, x.agent]).sort(), [["198.51.100.7", "Laptop"], ["203.0.113.9", "Phone"]]); assert.equal((await as(1, "select * from my_signins()")).length, 0); await no(as(711, "select * from app.events"), /permission/); await no(as(711, "select app.note('x')"), /permission/);
  assert.equal((await db.query("select count(*)::int n from app.events where member=$1 and what='here'", [id(711)])).rows[0].n, 2); const d = (await as(711, "select my_data() d"))[0].d; assert.equal(d.security_log.filter((x) => x.what === "here").length, 2); await no(as(711, "select app.all_my_data()"), /permission/);
});
test("anyone can complain, each kind has its deadline, and only the right people see it", async () => {
  await headers("192.0.2.1", "Browser"); const send = (n, kind, mail = "ana@example.com", trap = "") => as(n, "select complain($1,'Ana Rao',$2,'a link','Someone is using my picture',$3) c", [kind, mail, trap], n ? "authenticated" : "anon").then((r) => r[0].c), hours = (c) => Math.round((new Date(c.due) - Date.now()) / 36e5);
  const a = await send(0, "private"); assert.match(a.ticket, /^CZ-\d+-[0-9A-F]{8}$/); assert.equal(hours(a), 2); assert.equal(hours(await send(0, "content")), 36); assert.equal(hours(await send(711, "data")), 168); await no(send(0, "nonsense")); await no(send(0, "other", "not-an-email")); const n0 = (await db.query("select count(*)::int n from complaints")).rows[0].n; await send(0, "other", "bot@example.com", "I am a bot"); assert.equal((await db.query("select count(*)::int n from complaints")).rows[0].n, n0);
  await send(0, "other"); await send(0, "other"); await no(send(0, "other"), /five today/); const st = (t, m) => as(0, "select complaint_state($1,$2) s", [t, m], "anon").then((r) => r[0].s); assert.equal((await st(a.ticket, "ANA@example.com")).decided, null); assert.equal(await st(a.ticket, "other@example.com"), null); assert.equal(await st(a.ticket.slice(0, 7), "ana@example.com"), null, "the running number alone says nothing"); assert.equal(await st(a.ticket.slice(0, 8) + "00000000", "ana@example.com"), null);
  await no(as(0, "select * from complaints", [], "anon"), /permission/); assert.equal((await as(711, "select * from complaints_list()")).length, 0); const l = await as(9, "select * from complaints_list()"); assert.equal(l.length, 5); assert.equal(l[0].kind, "private", "the nearest deadline first"); await no(as(711, "select decide_complaint($1,'We took it down.')", [l[0].id]), /Not allowed/); await no(as(9, "select decide_complaint($1,'ok')", [l[0].id]), /what you decided/); await as(9, "select decide_complaint($1,'We took the picture down.')", [l[0].id]); await no(as(9, "select decide_complaint($1,'Changed my mind now')", [l[0].id]), /Not allowed/); assert.equal((await st(a.ticket, "ana@example.com")).decision, "We took the picture down.");
});
test("alerts ring only the phones that asked, once each, and only the push function can collect them", async () => {
  const KEY = "B" + "a".repeat(86), S = (await db.query("select secret from app.push")).rows[0].secret, take = () => as(0, "select * from remind_outbox($1)", [S], "service_role"); await take(); await joined(721); await joined(722); const E = "https://fcm.googleapis.com/fcm/send/a721"; await no(as(721, "select alerts_on('https://evil.example/x',$1,$2)", [KEY, "a".repeat(22)])); await as(721, "select alerts_on($1,$2,$3)", [E, KEY, "a".repeat(22)]); assert.equal((await as(721, "select my_alerts() n"))[0].n, 1);
  await ask(722, 721); await ask(721, 711); const l = await take(); assert.deepEqual(l, [{ endpoint: E, p256dh: KEY, auth: "a".repeat(22), kind: "ask" }]); assert.equal((await take()).length, 0); await no(as(721, "select * from remind_outbox($1)", [S]), /permission/); await no(as(0, "select * from remind_outbox('no')", [], "service_role"), /Not allowed/);
  await as(721, "select set_reminder(600,'Asia/Kolkata',$1)", [E]); await as(721, "select stop_reminder()"); assert.equal((await as(721, "select my_alerts() n"))[0].n, 1, "stopping the reminder keeps alerts"); await as(9, "select alerts_on($1,$2,$3)", [E + "9", KEY, "a".repeat(22)]); await db.query("select set_config('request.headers','',false)"); await as(0, "select complain('child','Ana Rao','zed@example.com','','Please look at this now')", [], "anon"); assert.deepEqual((await take()).map((x) => x.kind), ["complaint"]); await as(721, "select alerts_off()"); assert.equal((await as(721, "select my_alerts() n"))[0].n, 0);
});
test("the numbers are for moderators, and are only counts", async () => { await no(as(1, "select numbers()"), /Not allowed/); const n = (await as(9, "select numbers() n"))[0].n; assert.ok(Object.values(n).every((x) => typeof x === "number")); assert.ok(n.people > 10); });
test("only universities in an open country can join, and people already in stay in", async () => {
  await db.exec("insert into app.open_to values ('India')"); const hook = async (email) => (await as(0, "select only_universities($1::jsonb) r", [JSON.stringify({ user: { email } })], "supabase_auth_admin"))[0].r; assert.deepEqual(await hook("new@jgu.edu.in"), {}); assert.match((await hook("new@ox.ac.uk")).error.message, /in India for now/); assert.match((await hook("new@gmail.com")).error.message, /university email/);
  await no(joined(801, "ox.ac.uk"), /in India for now/); await joined(802); assert.equal((await as(31, "select 1 from profiles where id=$1", [id(31)])).length, 1); assert.ok((await as(31, "select * from profiles")).length > 1, "an Oxford member still sees people"); await no(as(1, "select * from app.open_to"), /permission/); await db.exec("delete from app.open_to");
});
// ---------- skipping the profile ----------
test("someone who skipped their profile sees no names and can't do anything until it's done", async () => {
  await db.query("insert into auth.users values ($1,$2,now())", [id(901), "p901@jgu.edu.in"]); await joined(902); await did(902, "Glacier Institute", "Secret role", "study"); await did(902, "My Tiny Shop", "Owner", "startup"); await joined(903, "jgu.edu.in", "campus"); await did(903, "Private Place", "Helper", "work");
  let seen = ""; for (let i = 0; i < 30; i++) { const l = (await as(901, "select look() l"))[0].l; assert.ok(l.circles.length > 0); assert.ok(l.done.length <= 12); assert.ok(l.done.every((x) => Object.keys(x).sort().join() === "kind,org")); seen += JSON.stringify(l); } assert.ok(!/Person \d|Secret role|Private Place|Tiny Shop/.test(seen));
  for (const t of ["profiles", "posts", "experiences", "circles", "requests", "messages", "comments", "sprints", "journeys", "days"]) assert.equal((await as(901, `select 1 from ${t}`)).length, 0, t); for (const f of ["my_drops()", "drop_state()", "complaints_list()"]) assert.equal((await as(901, "select * from " + f)).length, 0, f);
  await no(as(901, "insert into posts (kind,title,body) values ('question','Can I post yet?','I skipped my profile')"), /policy/); await no(as(901, "insert into requests (receiver,note) values ($1,'Hello, can we talk?')", [id(902)]), /policy/); await no(as(901, "select join_drop(0)"), /Not allowed/); await no(as(901, "insert into circle_members (circle) select 'startups'"), /policy/); await no(as(0, "select look()", [], "anon"), /permission/);
  await as(901, "insert into profiles (id,name,audience,school,year,adult) values ($1,'Now Done','world','Law','2nd year',true)", [id(901)]); assert.ok((await as(901, "select 1 from profiles")).length > 1); await as(901, "insert into posts (kind,title,body) values ('question','Can I post now?','My profile is done')");
});
test("someone who skipped can leave, and nothing of them stays", async () => { await db.query("insert into auth.users values ($1,$2,now())", [id(905), "p905@jgu.edu.in"]); await as(905, "select delete_me()"); assert.equal((await db.query("select 1 from auth.users where id=$1", [id(905)])).rows.length, 0); assert.equal((await db.query("select 1 from app.left_us where id=$1", [id(905)])).rows.length, 0); });
// ---------- the audit of 2 January 2027 ----------
test("writing and deleting over and over doesn't get past the daily limit", async () => {
  await joined(920); await joined(921); const [{ id: p }] = await as(920, "insert into posts (kind,title,body) values ('question','A calm question','Please be kind here') returning id"); let sent = 0;
  for (let i = 0; i < 400; i++) { try { const [c] = await as(921, "insert into comments (post,body) values ($1,'hey') returning id", [p]); sent++; await as(921, "delete from comments where id=$1", [c.id]); } catch (e) { assert.match(e.message, /Daily limit/); break; } }
  assert.ok(sent > 5 && sent < 200, String(sent)); await no(as(921, "select * from app.tally"), /permission/); await as(920, "insert into comments (post,body) values ($1,'mine still works')", [p]);
});
test("a name can't hide letters, carry a link, pose as staff or keep changing", async () => {
  await db.query("insert into auth.users values ($1,$2,now())", [id(925), "p925@jgu.edu.in"]); const make = (n) => as(925, "insert into profiles (id,name,audience,school,year,adult) values ($1,$2,'world','Law','2nd year',true)", [id(925), n]);
  for (const n of ["Asha\u202E Rao", "Asha\u200BRao", "Asha\nRao", "asha.com", "www.asha", "a@b.co", "12345"]) await no(make(n), /your own name/); for (const n of ["Campazz Team", "The Moderator", "Admin"]) await no(make(n), /staff/);
  await make("ఆశ రావు"); for (const n of ["आशा राव", "Zoë O'Neil-Rao", "Adminath Rao"]) await as(925, "update profiles set name=$1", [n]); await no(as(925, "update profiles set name='One More'"), /three times/); await as(925, "update profiles set about='Still fine'");
  await no(did(925, "Acme\u202EknaB", "Intern", "work"), /hidden letters/);
});
test("an address nobody confirmed is forgotten after two days", async () => {
  await db.query("insert into auth.users (id,email,email_confirmed_at,created_at) values ($1,'typo@jgu.edu.in',null,now()-interval '3 days'),($2,'fresh@jgu.edu.in',null,now())", [id(930), id(931)]);
  await db.query("select app.tidy()"); assert.deepEqual((await db.query("select id from auth.users where id in ($1,$2)", [id(930), id(931)])).rows.map((x) => x.id), [id(931)]); assert.ok((await db.query("select 1 from auth.users where id=$1", [id(925)])).rows.length);
});
