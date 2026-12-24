// Stand-in for Supabase, for testing without real emails (code 123456). Run from a folder where @electric-sql/pglite is installed; listens on port 5199.
import { createRequire } from "module"; import fs from "fs"; import http from "http"; const { PGlite } = createRequire(process.cwd()+"/")("@electric-sql/pglite"); const db=new PGlite();
await db.exec(`create role anon;create role authenticated;create role supabase_auth_admin;create role service_role;create schema auth;grant usage on schema auth,public to authenticated,anon,service_role;create table auth.users(id uuid primary key default gen_random_uuid(),email text unique,email_confirmed_at timestamptz);create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', coalesce(nullif(current_setting('test.amr', true), ''), 'otp')))) $$;create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.me',true),'')::uuid $$;`);
for(const f of ["schema.sql","storage-stub.sql","social.sql", "paths.sql", "proof.sql", "circles.sql", "company.sql"]) await db.exec(fs.readFileSync(new URL("./"+f, import.meta.url),"utf8")); await db.exec("insert into universities values('jgu.edu.in','O.P. Jindal Global University','India'),('manchester.ac.uk','University of Manchester','United Kingdom')");
// the real ask-company function, with a pretend mailbox
let ask;const mails=[],real=fetch;globalThis.Deno={serve:f=>{ask=f;},env:{get:k=>({SUPABASE_URL:"http://localhost:5199",SUPABASE_ANON_KEY:"",SUPABASE_SERVICE_ROLE_KEY:"boss",RESEND_API_KEY:"x",MAIL_FROM:"Campazz <confirm@campazz.com>"})[k]}};
globalThis.fetch=async(u,o)=>{if(!String(u).startsWith("https://api.resend.com"))return real(u,o);const m=JSON.parse(o.body);if(m.to[0].startsWith("bounce"))return new Response("{}",{status:422});mails.push(m);return new Response("{}");};
fs.writeFileSync("/tmp/ask-company.mjs",fs.readFileSync(new URL("./functions/ask-company/index.ts",import.meta.url)));await import("/tmp/ask-company.mjs");
const files=new Map(); const J=(r,s,d)=>{r.writeHead(s,{"Content-Type":"application/json"});r.end(d===undefined?"":JSON.stringify(d));};
http.createServer(async(q,r)=>{const parts=[];for await(const c of q)parts.push(c);const rawBody=Buffer.concat(parts);let b={};if(rawBody.length&&!/image/.test(q.headers["content-type"]||""))b=JSON.parse(rawBody.toString());const u=new URL(q.url,"http://x"),p=u.pathname;
 try{ if(p==="/sql"){return J(r,200,(await db.query(b.q)).rows);}
 if(p==="/mails")return J(r,200,mails); if(p==="/auth/v1/user")return J(r,200,{id:(q.headers.authorization||"").slice(7)});
 if(p==="/functions/v1/ask-company"){const o=await ask(new Request("http://x/",{method:q.method,headers:{authorization:q.headers.authorization||"",origin:"https://campazz.vercel.app"},body:rawBody}));return J(r,o.status,await o.json());}
 if(p==="/auth/v1/otp"){await db.query("insert into auth.users(email) values($1) on conflict do nothing",[b.email]);return J(r,200,{});}
 const sess=async(w,v)=>{const x=(await db.query(`select * from auth.users where ${w}=$1`,[v])).rows[0];return {access_token:x.id,refresh_token:x.id,expires_in:3600,user:{id:x.id,email:x.email}};};
 if(p==="/auth/v1/verify"){if(b.token!=="123456")return J(r,403,{code:403,error_code:"otp_expired",msg:"Token has expired or is invalid"});await db.query("update auth.users set email_confirmed_at=now() where email=$1",[b.email]);return J(r,200,await sess("email",b.email));}
 if(p==="/auth/v1/token")return J(r,200,await sess("id",b.refresh_token)); if(p==="/auth/v1/logout")return J(r,204);
 if(q.method==="GET"&&p.startsWith("/storage/v1/object/sign/photos/")){const f=files.get(p.slice(31));r.writeHead(f?200:404,{"Content-Type":"image/jpeg"});return r.end(f);}
 const me=(q.headers.authorization||"").slice(7), t=p.split("/").pop();
 if(p.startsWith("/storage/")){const out=await db.transaction(async x=>{await x.query("select set_config('test.me',$1,true)",[me]);await x.exec("set local role authenticated");
  if(p.endsWith("/object/sign/photos")){const see=new Set((await x.query("select name from storage.objects where name=any($1)",[b.paths])).rows.map(o=>o.name));return b.paths.map(n=>see.has(n)?{path:n,signedURL:"/object/sign/photos/"+n+"?token=x",error:null}:{path:n,signedURL:null,error:"Either the object does not exist or you do not have access to it"});}
  if(p.endsWith("/object/list/photos"))return (await x.query("select name from storage.objects where name like $1",[b.prefix+"/%"])).rows.map(o=>({name:o.name.split("/")[1]}));
  if(q.method==="DELETE"){for(const n of (await x.query("delete from storage.objects where name=any($1) returning name",[b.prefixes])).rows)files.delete(n.name);return [];}
  const n=p.slice(26);await x.query("insert into storage.objects(bucket_id,name) values('photos',$1)",[n]);files.set(n,rawBody);return {Key:"photos/"+n};});return J(r,200,out);}
 const rows=await db.transaction(async x=>{await x.query("select set_config('test.me',$1,true)",[me==="boss"?"":me]);await x.exec("set local role "+(me==="boss"?"service_role":me?"authenticated":"anon"));
  const f=[...u.searchParams].filter(([k])=>!["select","order","limit"].includes(k)).map(([k,v])=>`"${k}"${v[0]==="g"?">":"="}'${v.slice(3)}'`).join(" and ")||"true", K=Object.keys(b),V=Object.values(b);
  if(p.includes("/rpc/")){const o=(await x.query(`select * from ${t}(${K.map((k,i)=>`${k}=>$${i+1}`).join(",")})`,V)).rows;return ["post_stats","proofs","reality","teams","working","circle_stats","companies","company_ready","company_question"].includes(t)?{table:o.map(w=>{for(const k of ["day","begun","started","ended"])if(w[k] instanceof Date)w[k]=w[k].toISOString().slice(0,10);return w;})}:o;}
  if(q.method==="GET")return (await x.query(`select * from ${t} where ${f} order by ${u.searchParams.get("order").replace("."," ")} limit ${u.searchParams.get("limit")}`)).rows.map(o=>{for(const k of ["closes","day","ended"])if(o[k] instanceof Date)o[k]=o[k].toISOString().slice(0,10);return o;});
  if(q.method==="POST")return (await x.query(`insert into ${t}(${K.map(k=>`"${k}"`)}) values(${K.map((_,i)=>"$"+(i+1))})`,V)).rows;
  if(q.method==="PATCH")return (await x.query(`update ${t} set ${K.map((k,i)=>`"${k}"=$${i+1}`)} where ${f}`,V)).rows;
  return (await x.query(`delete from ${t} where ${f}`)).rows;});
 return J(r,200,q.method==="GET"?rows:rows.table);
 }catch(e){J(r,400,{code:e.code,message:e.message});}}).listen(5199,()=>console.log("up"));
