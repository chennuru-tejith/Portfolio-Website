# Three people use connect-beta.html against fake-server.mjs. Start tools/dev-server.js and fake-server.mjs first. Needs Playwright and Chrome.
import asyncio, urllib.request, json
from playwright.async_api import async_playwright as P
U="http://localhost:5173/connect-beta.html"; F="http://localhost:5199"
def sql(q): return json.loads(urllib.request.urlopen(urllib.request.Request(F+"/sql",json.dumps({"q":q}).encode())).read() or "[]")
async def main():
  async with P() as p:
    b=await p.chromium.launch(executable_path="/usr/bin/google-chrome"); errs=[]
    async def person(w=1280):
      c=await b.new_context(viewport={"width":w,"height":850}); pg=await c.new_page()
      async def fwd(route):
        q=route.request; H={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"*"}
        if q.method=="OPTIONS": return await route.fulfill(status=204,headers=H)
        def go():
          try: r=urllib.request.urlopen(urllib.request.Request(F+q.url.split(".supabase.co")[1],q.post_data_buffer,{"Authorization":q.headers.get("authorization","")},method=q.method)); return r.status,r.read()
          except urllib.error.HTTPError as e: return e.code,e.read()
        s,d=await asyncio.to_thread(go); await route.fulfill(status=s,body=d,headers={**H,"content-type":"application/json"})
      await c.route("https://*.supabase.co/**",fwd); pg.on("pageerror",lambda e:errs.append(str(e))); pg.on("console",lambda m:errs.append(m.text) if m.type=="error" and "400" not in m.text and "403" not in m.text else None); await pg.goto(U); return pg
    async def poll(pg,e,timeout=12000):
      for _ in range(timeout//150):
        try:
          if await pg.evaluate(e): return
        except Exception: pass
        await pg.wait_for_timeout(150)
      raise AssertionError(e+" | "+await pg.inner_text("#say")+" | "+(await pg.inner_text("#app"))[:300])
    async def said(pg,t): await poll(pg,"()=>document.getElementById('say').textContent.includes(%s)"%json.dumps(t),15000)
    async def join(pg,mail,name,reach="world"):
      await pg.fill("#mail",mail); await pg.click("text=Send me a code"); await pg.fill("#code","000000"); await pg.click("text=Continue"); await said(pg,"wrong or too old"); assert await pg.input_value("#code")=="000000"
      await pg.fill("#code","123456"); await pg.click("text=Continue"); await pg.fill("#pName",name); await pg.fill("#pSchool","JGBS"); await pg.fill("#pYear","2nd"); await pg.select_option("#pReach",reach); await pg.check("#pAdult"); await pg.check("#pRules"); await pg.click("button:text-is('Join')"); await said(pg,"You're in")
    A=await person(); B=await person(375); C=await person()
    await A.fill("#mail","x@ox.ac.uk"); await A.click("text=Send me a code"); await A.wait_for_selector("#mailE"); assert "isn't open yet" in await A.inner_text("#mailE")
    await join(A,"asha@jgu.edu.in","Asha <b>x</b>"); assert await A.locator("text=Moderator view").count()==0; await A.screenshot(path="/tmp/l1.png",full_page=True)
    await A.click("text=Write a post"); await A.fill("#nTitle","Finance intern"); await A.fill("#nBody","Eight weeks in Delhi."); await A.fill("#nOrg","Acme"); await A.fill("#nPay","Unpaid"); await A.fill("#nSource","I worked there"); await A.fill("#nCloses","2027-01-20"); await A.click("text=Post it"); await said(A,"Posted")
    await join(B,"bala@jgu.edu.in","Bala","campus"); assert "20 January" in await B.inner_text("#app"), await B.inner_text("#app")
    await B.click("text=Ask to chat"); await B.fill("#note","Hello, could I ask about this role?"); await B.click("text=Send request"); await said(B,"Request sent")
    await poll(A,"()=>document.querySelector('.cc-nav').innerText.includes('1 new')",timeout=12000); await A.click(".cc-nav >> text=Messages"); await A.click("text=Accept"); await said(A,"You can now talk")
    await A.fill("#msg","Sure, ask away"); await A.click("button:text-is('Send')"); await poll(A,"()=>document.querySelector('.log').innerText.includes('ask away')")
    await B.click(".cc-nav >> text=Messages"); await poll(B,"()=>document.querySelector('.log')&&document.querySelector('.log').innerText.includes('ask away')",timeout=12000); await B.fill("#msg","half typed"); 
    await A.fill("#msg","second"); await A.click("button:text-is('Send')"); await poll(B,"()=>document.querySelector('.log').innerText.includes('second')",timeout=12000); assert await B.input_value("#msg")=="half typed"; await B.screenshot(path="/tmp/l2.png",full_page=True)
    print("overflow",await B.evaluate("document.documentElement.scrollWidth-innerWidth"))
    await B.reload(); await B.wait_for_selector(".log"); await B.click("text=Report last message"); await B.fill("#why","testing a report"); await B.click("text=Send report"); await said(B,"Reported")
    await join(C,"mod@jgu.edu.in","Mod"); sql("insert into moderators select id from auth.users where email='mod@jgu.edu.in'"); await C.reload(); await C.click("text=Moderator view"); await C.wait_for_selector("text=“second”"); await C.click(".cc-nav >> text=Messages"); assert await C.locator(".log").count()==0
    await B.click("button:text-is('Block')"); await said(B,"is blocked"); await B.click(".cc-nav >> text=People"); await B.locator("h2:text-is('People')").wait_for(); assert await B.locator(".item",has_text="Asha").count()==0; await B.click(".cc-nav >> text=My profile"); await B.click("text=Unblock everyone"); await said(B,"Unblocked"); await B.click(".cc-nav >> text=People"); await B.locator(".item",has_text="Asha").wait_for(timeout=5000)
    await C.click("text=Moderator view"); await C.click("text=Suspend person"); await said(C,"suspended"); await A.wait_for_selector("#mail",timeout=15000); assert "suspended" in await A.inner_text("#say")
    await B.click(".cc-nav >> text=My profile"); await B.fill("#pAbout","New text"); await B.click("text=Save profile"); await said(B,"saved"); await B.click("text=Delete my account"); await B.click("text=Press again"); await said(B,"deleted"); assert sql("select count(*)::int n from auth.users where email='bala@jgu.edu.in'")[0]["n"]==0
    await C.click(".cc-nav >> text=My profile"); await C.click("text=Sign out"); await C.reload(); assert await C.is_visible("#mail")
    print("live ok",errs); await b.close()
asyncio.run(main())
