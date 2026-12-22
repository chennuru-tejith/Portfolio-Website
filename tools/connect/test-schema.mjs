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
await db.exec(fs.readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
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
test("visitors and non-members see nothing", async () => { for (const t of ["profiles", "posts", "requests", "messages", "reports", "blocks", "moderators"]) { await no(as(0, `select * from ${t}`, [], "anon"), /permission/); assert.equal((await as(20, `select * from ${t}`)).length, 0, t); } });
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
