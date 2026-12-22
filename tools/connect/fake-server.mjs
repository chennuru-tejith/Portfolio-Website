// Stand-in for Supabase, for testing without real emails (code 123456). Run from a folder where @electric-sql/pglite is installed; listens on port 5199.
import { createRequire } from "module"; import fs from "fs"; import http from "http"; const { PGlite } = createRequire(process.cwd()+"/")("@electric-sql/pglite"); const db=new PGlite();
await db.exec(`create role anon;create role authenticated;create role supabase_auth_admin;create schema auth;grant usage on schema auth,public to authenticated,anon;create table auth.users(id uuid primary key default gen_random_uuid(),email text unique,email_confirmed_at timestamptz);create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', coalesce(nullif(current_setting('test.amr', true), ''), 'otp')))) $$;create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.me',true),'')::uuid $$;`);
await db.exec(fs.readFileSync(new URL("./schema.sql", import.meta.url),"utf8")); await db.exec("insert into universities values('jgu.edu.in','O.P. Jindal Global University','India')");
const J=(r,s,d)=>{r.writeHead(s,{"Content-Type":"application/json"});r.end(d===undefined?"":JSON.stringify(d));};
http.createServer(async(q,r)=>{let b="";for await(const c of q)b+=c;b=b?JSON.parse(b):{};const u=new URL(q.url,"http://x"),p=u.pathname;
 try{ if(p==="/sql"){return J(r,200,(await db.query(b.q)).rows);}
 if(p==="/auth/v1/otp"){await db.query("insert into auth.users(email) values($1) on conflict do nothing",[b.email]);return J(r,200,{});}
 const sess=async(w,v)=>{const x=(await db.query(`select * from auth.users where ${w}=$1`,[v])).rows[0];return {access_token:x.id,refresh_token:x.id,expires_in:3600,user:{id:x.id,email:x.email}};};
 if(p==="/auth/v1/verify"){if(b.token!=="123456")return J(r,403,{code:403,error_code:"otp_expired",msg:"Token has expired or is invalid"});await db.query("update auth.users set email_confirmed_at=now() where email=$1",[b.email]);return J(r,200,await sess("email",b.email));}
 if(p==="/auth/v1/token")return J(r,200,await sess("id",b.refresh_token)); if(p==="/auth/v1/logout")return J(r,204);
 const me=(q.headers.authorization||"").slice(7), t=p.split("/").pop();
 const rows=await db.transaction(async x=>{await x.query("select set_config('test.me',$1,true)",[me]);await x.exec("set local role authenticated");
  const f=[...u.searchParams].filter(([k])=>!["select","order","limit"].includes(k)).map(([k,v])=>`"${k}"${v[0]==="g"?">":"="}'${v.slice(3)}'`).join(" and ")||"true", K=Object.keys(b),V=Object.values(b);
  if(p.includes("/rpc/"))return (await x.query(`select ${t}(${K.map((k,i)=>`${k}=>$${i+1}`).join(",")})`,V)).rows;
  if(q.method==="GET")return (await x.query(`select * from ${t} where ${f} order by ${u.searchParams.get("order").replace("."," ")} limit ${u.searchParams.get("limit")}`)).rows.map(o=>{if(o.closes)o.closes=o.closes.toISOString().slice(0,10);return o;});
  if(q.method==="POST")return (await x.query(`insert into ${t}(${K.map(k=>`"${k}"`)}) values(${K.map((_,i)=>"$"+(i+1))})`,V)).rows;
  if(q.method==="PATCH")return (await x.query(`update ${t} set ${K.map((k,i)=>`"${k}"=$${i+1}`)} where ${f}`,V)).rows;
  return (await x.query(`delete from ${t} where ${f}`)).rows;});
 return J(r,200,q.method==="GET"?rows:undefined);
 }catch(e){J(r,400,{code:e.code,message:e.message});}}).listen(5199,()=>console.log("up"));
