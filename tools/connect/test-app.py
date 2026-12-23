# Three people use the whole app against fake-server.mjs, on a computer and a phone. Start serve.mjs and fake-server.mjs first. Needs Playwright, Pillow and Chrome.
import asyncio, io, json, os, sys, urllib.request
from PIL import Image
from playwright.async_api import async_playwright as P
U="http://localhost:5173/"; F="http://localhost:5199"; SHOTS=os.environ.get("SHOTS","/tmp")
def sql(q): return json.loads(urllib.request.urlopen(urllib.request.Request(F+"/sql",json.dumps({"q":q}).encode())).read() or "[]")
def jpg(name,size,colour): p=f"/tmp/{name}.jpg"; Image.new("RGB",size,colour).save(p); return p
async def main():
  async with P() as p:
    b=await p.chromium.launch(executable_path="/usr/bin/google-chrome"); errs=[]
    async def person(w=1280,h=860,dark=False):
      c=await b.new_context(viewport={"width":w,"height":h},color_scheme="dark" if dark else "light"); pg=await c.new_page()
      async def fwd(route):
        q=route.request; H={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"*"}
        if q.method=="OPTIONS": return await route.fulfill(status=204,headers=H)
        def go():
          try: r=urllib.request.urlopen(urllib.request.Request(F+q.url.split(".supabase.co")[1],q.post_data_buffer,{"Authorization":q.headers.get("authorization",""),"Content-Type":q.headers.get("content-type","application/json")},method=q.method)); return r.status,r.read(),r.headers.get("content-type")
          except urllib.error.HTTPError as e: return e.code,e.read(),"application/json"
        s,d,t=await asyncio.to_thread(go); await route.fulfill(status=s,body=d,headers={**H,"content-type":t or "application/json"})
      await c.route("https://*.supabase.co/**",fwd); pg.on("pageerror",lambda e:errs.append(str(e))); pg.on("console",lambda m:errs.append(m.text) if m.type=="error" and "status of 40" not in m.text else None); await pg.goto(U); return pg
    async def until(pg,e,ms=14000):
      for _ in range(ms//150):
        try:
          if await pg.evaluate(e): return
        except Exception: pass
        await pg.wait_for_timeout(150)
      raise AssertionError(e+" | "+await pg.evaluate("(document.getElementById('say')||{}).textContent||''")+" | "+(await pg.inner_text("body"))[:600])
    said=lambda pg,t: until(pg,"()=>(document.getElementById('say')||{textContent:''}).textContent.includes(%s)"%json.dumps(t))
    has=lambda pg,t,s="main": until(pg,"()=>document.querySelector(%s)?.innerText.includes(%s)"%(json.dumps(s),json.dumps(t)))
    pics=lambda pg: until(pg,"()=>{const l=[...document.querySelectorAll('img[data-p]')];return l.length&&l.every(i=>i.naturalWidth>0)}")
    async def shot(pg,n):
      await pg.wait_for_timeout(350); o=await pg.evaluate("document.documentElement.scrollWidth-innerWidth"); assert o<=0,(n,"too wide",o); await pg.screenshot(path=f"{SHOTS}/{n}.png")
    go=lambda pg,h: pg.evaluate("h=>{location.hash=h}",h)
    async def join(pg,mail,name,done=None,goal="",reach="world"):
      await pg.fill("#mail",mail); await pg.click("text=Join or sign in"); await pg.wait_for_selector("#code"); await pg.fill("#code","000000"); await pg.click("text=Continue"); await pg.wait_for_selector("#codeE"); assert "wrong or too old" in await pg.inner_text("#codeE")
      await pg.fill("#code","123456"); await pg.click("text=Continue"); await pg.wait_for_selector("#pName"); await pg.click("button[type=submit]"); assert await pg.is_visible("#pNameE")
      await pg.fill("#pName",name); await pg.select_option("#pYear","3rd year"); await pg.fill("#pSchool","Jindal Global Business School"); await pg.fill("#pHelps","CV reviews"); assert name in await pg.inner_text(".join .idcard") or await pg.evaluate("innerWidth<821")
      if goal: await pg.fill("#goal",goal)
      if done:
        await pg.select_option("#wKind",done[0]); await pg.click("button[type=submit]"); assert await pg.is_visible("#wOrgE"); await pg.fill("#wOrg",done[1]); await pg.fill("#wRole",done[2]); await pg.fill("#wWhen","Spring 2026"); await pg.fill("#wNote",done[3]); assert done[1] in await pg.inner_text(".join .idcard")
      await pg.select_option("#pReach",reach); await pg.click("button[type=submit]"); assert await pg.is_visible("#pAdultE"); await pg.check("#pAdult"); await pg.check("#pRules")
      if done: await pg.evaluate("scrollTo(0,0)"); await shot(pg,"join")
      await pg.click("button[type=submit]"); await said(pg,"Welcome")

    A=await person(); B=await person(390,800,dark=True); C=await person()
    for m,t in (("x@gmail.com","isn't on our list"),("x@notjgu.edu.in","isn't on our list"),("a+1@jgu.edu.in","Leave out"),("abc","full university")): await A.fill("#mail",m); await A.click("text=Join or sign in"); await A.wait_for_selector("#mailE"); assert t in await A.inner_text("#mailE"),m
    await join(A,"asha@jgu.edu.in","Asha <b>Rao</b>",("exchange","Sciences Po, Paris","One semester","Apply early, and ask for the housing list.")); await has(A,"one of the first here"); await has(A,"What do you want to do next?"); await shot(A,"empty"); await A.click("text=Add what you want to do"); await A.fill("#goal","I want to start a clothing brand"); await A.click("dialog button[type=submit]"); await said(A,"Saved"); await has(A,"Start a clothing brand"); await has(A,"Nobody here has added this yet"); await has(A,"Add a photo")
    # a post with a photo, and an internship
    await A.click("text=Ask, or share how you did it"); await A.click("button[type=submit]"); assert await A.is_visible("#titleE"); await A.fill("#title","Case competition team"); await A.fill("#text","Two seats left. We meet on Sundays."); await A.click("text=Project >> nth=-1"); await A.set_input_files("dialog input[type=file]",jpg("wide",(2600,1500),(220,150,40))); await A.wait_for_selector(".preview img"); await shot(A,"write"); await A.click("dialog button[type=submit]"); await said(A,"Posted"); await pics(A)
    big=sql("select name from storage.objects"); assert len(big)==1; im=Image.open(io.BytesIO(urllib.request.urlopen(F+"/storage/v1/object/sign/photos/"+big[0]["name"]).read())); assert max(im.size)==1600,im.size
    await go(A,"internships"); await has(A,"Case competition team"); await A.click("text=Post one"); await A.fill("#title","Winter finance intern"); await A.fill("#text","Six weeks in Gurugram."); await A.click("dialog button[type=submit]"); assert await A.is_visible("#orgE"); await A.fill("#org","Acme Bank, Gurugram"); await A.fill("#pay","₹15,000 a month"); await A.fill("#source","I interned there"); await A.fill("#closes","2027-02-10"); await A.click("dialog button[type=submit]"); await said(A,"Posted"); await has(A,"10 February")
    # profile photo
    async with A.expect_file_chooser() as fc: await A.click("text=Choose a photo")
    await (await fc.value).set_files(jpg("face",(900,1200),(40,90,160))); await said(A,"Photo updated"); assert await A.locator("text=People are more likely").count()==0; await pics(A); await shot(A,"home")
    # B on a phone: like, comment, save, find the senior, ask
    await join(B,"bala@student.manchester.ac.uk","Bala Iyer",goal="I want to study in Paris for a semester"); await has(B,"O.P. Jindal Global University"); await has(B,"One person here has done something like it"); await has(B,"One semester, Sciences Po, Paris"); await B.evaluate("scrollTo(0,0)"); await shot(B,"phone-match"); await has(B,"Case competition team"); assert "Asha <b>Rao</b>" in await B.inner_text("main"); await pics(B)
    k=B.locator(".post",has_text="Case competition"); await k.locator(".like").click(); await until(B,"()=>document.querySelector('.like.on')"); await k.locator(".keep").click(); await k.locator("button[aria-label^=Comments]").click(); await k.locator(".comments input").fill("Is there space for a second-year?"); await k.locator("text=Send").click(); await has(B,"second-year?"); await until(B,"()=>[...document.querySelectorAll('[aria-label^=Comments] span')].some(x=>x.textContent=='1')"); await shot(B,"phone-home")
    await B.reload(); await has(B,"Case competition team"); assert await B.locator(".like.on").count()==1; await go(B,"saved"); await has(B,"Case competition team"); assert await B.locator(".post").count()==1
    await B.click(".tabs >> text=Find"); await has(B,"Exchange (1)"); await B.click("[data-k=startup]"); await has(B,"Nobody here has added that yet"); await B.click("[data-k=exchange]"); assert await B.locator(".card .person").count()==1; await B.click("[data-k=all]"); await B.fill(".search input","I want to go abroad"); assert await B.locator(".card .person").count()==1; await B.fill(".search input","climb Everest"); await has(B,"Ask everyone instead"); await B.click("main button:text-is('Ask everyone')"); assert await B.input_value("#title")=="Has anyone done this: climb Everest?"; await B.click("text=Cancel"); await B.fill(".search input","study in Paris"); await has(B,"housing list"); await shot(B,"phone-people")
    await B.click("main >> text=Asha"); await has(B,"One semester, Spring 2026"); await has(B,"Start a clothing brand"); await pics(B); await shot(B,"phone-profile"); await B.click("main .idcard >> text=Konnect"); await B.fill("#note","short"); await B.click("text=Send request"); assert await B.is_visible("#noteE"); await B.fill("#note","Hi Asha, could I ask how you prepared for the Acme interview?"); await B.click("text=Send request"); await said(B,"Request sent"); await has(B,"Request sent")
    # A hears about all of it without refreshing
    await until(A,"()=>document.querySelector('.side [data-b=alerts] .dot')&&document.querySelector('.side [data-b=messages] .dot')"); await A.click(".side >> text=Alerts"); await has(A,"liked your post"); await has(A,"commented on your post: Case"); await has(A,"wants to konnect"); await go(A,"messages"); await has(A,"University of Manchester"); await go(A,"alerts"); await shot(A,"alerts"); await until(A,"()=>!document.querySelector('.side [data-b=alerts] .dot')")
    await A.click(".side >> text=Messages"); await A.click("text=Accept"); await said(A,"konnected with Bala"); await A.fill("#msg","Sure. Start with their annual report."); await A.click(".thread >> text=Send"); await has(A,"annual report",".log")
    await B.click(".tabs >> text=Messages"); await has(B,"annual report"); await B.click(".chatrow"); await has(B,"annual report",".log"); await B.fill("#msg","half typed"); await A.fill("#msg","Then practise one case aloud."); await A.click(".thread >> text=Send"); await has(B,"case aloud",".log"); assert await B.input_value("#msg")=="half typed"; await shot(B,"phone-chat"); await B.fill("#msg","Thank you!"); await B.click(".thread >> text=Send"); await has(A,"Thank you!",".log"); await shot(A,"chat")
    # a new post appears as a button, not by moving the page
    await go(B,"home"); await A.click("text=New post"); await A.fill("#title","Spam post here"); await A.fill("#text","Pay me to book your seat."); await A.click("dialog button[type=submit]"); await said(A,"Posted"); await B.wait_for_selector("text=Show 1 new post",timeout=14000); await B.click("text=Show 1 new post"); await has(B,"Spam post here")
    # a post kept to one university stays there
    await A.click("text=New post"); await A.fill("#title","Only for my campus"); await A.fill("#text","Meet at the canteen at five."); await A.select_option("#reach","campus"); await A.click("dialog button[type=submit]"); await said(A,"Posted"); await B.reload(); await has(B,"Spam post here"); assert await B.locator("text=Only for my campus").count()==0
    # reports and moderation
    spam=B.locator(".post",has_text="Spam post here"); await spam.locator("[aria-label='More about this post']").click(); await B.click("text=Report post"); await B.fill("#why","asks for money"); await B.click("text=Send report"); await said(B,"Reported")
    await join(C,"mod@jgu.edu.in","Mo Derator"); assert await C.locator("text=Reports").count()==0; sql("insert into moderators select id from auth.users where email='mod@jgu.edu.in'"); await C.reload(); await C.click(".side >> text=Reports"); await has(C,"asks for money"); await shot(C,"reports"); assert await C.locator("text=annual report").count()==0; await C.click("text=Hide it"); await said(C,"Hidden"); await has(C,"No open reports"); await B.reload(); await has(B,"Case competition team"); assert await B.locator("text=Spam post here").count()==0
    # block and unblock
    await go(B,"home"); await B.locator(".post",has_text="Case competition").locator("[aria-label='More about this post']").click(); await B.click("text=Block Asha"); await B.click("dialog >> text=Block >> nth=-1"); await said(B,"is blocked"); assert await B.locator(".post",has_text="Case competition").count()==0; await go(B,"messages"); await has(B,"No chats yet"); await go(B,"settings"); await shot(B,"phone-settings"); await B.click("text=Unblock everyone"); await said(B,"Unblocked"); await go(B,"messages"); await B.wait_for_selector(".chatrow")
    # edit, bad link, remove, delete post with its photo, sign out
    await go(A,"me"); await A.click("text=Add something you've done"); await A.select_option("#wKind","exam"); await A.fill("#wOrg","CFA Level 1"); await A.fill("#wRole","Passed first time"); await A.click("dialog button[type=submit]"); await said(A,"can now find you"); await has(A,"CFA Level 1"); await A.click("text=Edit profile"); await A.fill("#pLinked","https://evil.com/in/x"); await A.click("text=Save profile"); assert await A.is_visible("#pLinkedE"); await A.fill("#pLinked","www.linkedin.com/in/asha?trk=1"); await A.fill("#pAbout","I like models."); await A.click("text=Save profile"); await said(A,"Profile saved"); assert await A.get_attribute("text=LinkedIn profile","href")=="https://www.linkedin.com/in/asha"; await shot(A,"profile")
    await A.locator(".post",has_text="Case competition").locator("[aria-label='More about this post']").click(); await A.click("text=Delete post"); await A.click("dialog >> text=Delete post >> nth=-1"); await said(A,"Post deleted"); assert len(sql("select 1 from storage.objects"))==1,"the post's photo went too"
    await go(A,"settings"); await A.select_option("#theme","dark"); assert await A.evaluate("document.documentElement.dataset.theme")=="dark"; await go(A,"people"); await shot(A,"dark"); await go(A,"opportunities"); await shot(A,"opps"); await go(A,"settings"); await A.click("text=Delete my account"); await A.click("text=Delete everything"); await said(A,"is deleted"); assert await A.is_visible("#mail"); assert not sql("select 1 from auth.users where email='asha@jgu.edu.in'") and not sql("select 1 from storage.objects")
    await go(C,"settings"); await C.click("text=Sign out"); await C.reload(); await C.wait_for_selector("#mail"); print("app ok",errs); await b.close()
asyncio.run(main())
