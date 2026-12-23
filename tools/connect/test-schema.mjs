// Runs schema.sql in a throwaway database and tries to break its rules.
// npm i @electric-sql/pglite, then: node test-schema.mjs
import { createRequire } from "module"; import fs from "fs"; import test from "node:test"; import assert from "node:assert/strict";
const { PGlite } = createRequire(process.cwd() + "/")("@electric-sql/pglite");
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role supabase_auth_admin; create schema auth; grant usage on schema auth, public to anon, authenticated, supabase_auth_admin;
create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.me', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', coalesce(nullif(current_setting('test.amr', true), ''), 'otp')))) $$;
alter default privileges in schema public grant all on tables to anon, authenticated; alter default privileges in schema public grant execute on functions to anon, authenticated;`);
for (const f of ["schema.sql", "storage-stub.sql", "social.sql", "paths.sql"]) await db.exec(fs.readFileSync(new URL("./" + f, import.meta.url), "utf8"));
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
