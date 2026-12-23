# Walks through the demo, index.html, on desktop and phone. Start tools/connect/serve.mjs first.
import asyncio
from playwright.async_api import async_playwright as P
U="http://localhost:5173/index.html"
async def main():
  async with P() as p:
    b=await p.chromium.launch(executable_path="/usr/bin/google-chrome")
    for name,w,h in (("d",1280,900),("m",375,760)):
      pg=await b.new_page(viewport={"width":w,"height":h}); errs=[]
      pg.on("console",lambda m:errs.append(m.text) if m.type=="error" else None); pg.on("pageerror",lambda e:errs.append(str(e)))
      reqs=[]; pg.on("request",lambda r:reqs.append(r.url) if r.method!="GET" else None)
      say=lambda: pg.inner_text("#say")
      async def shot(n):
        o=await pg.evaluate("document.documentElement.scrollWidth-innerWidth"); print(name,n,"overflow",o) if o>0 else None
        await pg.screenshot(path=f"/tmp/{name}-{n}.png",full_page=True)
      await pg.goto(U); await shot("1signin")
      await pg.fill("#mail","a@gmail.com"); await pg.click("text=Send me a code"); await pg.wait_for_selector("#mailE"); assert "isn't on the university list" in await pg.inner_text("#mailE")
      await pg.fill("#mail","a+1@jgu.edu.in"); await pg.click("text=Send me a code"); assert "Leave out" in await pg.inner_text("#mailE")
      await pg.fill("#mail","x@student.manchester.ac.uk"); await pg.click("text=Send me a code"); await pg.wait_for_selector("#code"); assert "University of Manchester, United Kingdom" in await pg.inner_text("#app"); await pg.click("text=Use another"); await pg.fill("#mail","demo@jgu.edu.in"); await pg.click("text=Send me a code"); await pg.wait_for_selector("#code"); assert "Jindal" in await pg.inner_text("#app"); await pg.fill("#code","111111"); await pg.click("text=Continue"); assert await pg.is_visible("#codeE")
      await pg.fill("#code","482913"); await pg.click("text=Continue"); await pg.click("text=Join"); assert await pg.is_visible("#pNameE"); await shot("2profile")
      await pg.fill("#pName","<img src=x onerror=alert(1)>"); await pg.fill("#pSchool","JGBS"); await pg.fill("#pYear","3rd"); await pg.click("button:text-is('Join')"); assert await pg.is_visible("#pAdultE")
      await pg.check("#pAdult"); await pg.check("#pRules"); await pg.click("button:text-is('Join')"); assert "You're in" in await say(); await shot("3posts")
      # report scam -> hidden
      a=pg.locator(".item",has_text="Guaranteed bank"); await a.get_by_role("button",name="Report").click(); await pg.fill("#why","asks for money"); await pg.click("text=Send report"); assert "third report" in await say(), await say(); assert await a.count()==0
      # new post
      await pg.click("text=Write a post"); await shot("4new"); await pg.fill("#nTitle","Marketing intern"); await pg.fill("#nBody","A real enough body text"); await pg.click("text=Post it"); assert await pg.is_visible("#nOrgE")
      await pg.fill("#nOrg","X"*3); await pg.fill("#nPay","Unpaid"); await pg.fill("#nSource","saw it"); await pg.click("text=Post it"); assert "Posted" in await say()
      await pg.fill("#q","podcast"); assert "1 post" in await pg.inner_text(".count"); await pg.fill("#q",""); await pg.select_option("#from","campus"); assert "3 posts" in await pg.inner_text(".count"), await pg.inner_text(".count"); await pg.select_option("#from",""); await pg.click("[data-kind=question]"); assert "1 post" in await pg.inner_text(".count")
      # ask
      await pg.click(".cc-nav >> text=People"); await pg.fill("#pq","figma"); await pg.click("text=Asked to chat with you"); assert "#messages" in pg.url
      await pg.click(".cc-nav >> text=People"); await pg.fill("#pq",""); await shot("5people"); k=pg.locator(".item",has_text="Kabir"); await k.get_by_role("button",name="Ask to chat").click(); await pg.fill("#note","short"); await pg.click("text=Send request"); assert await pg.is_visible("#noteE"); await pg.fill("#note","Could you tell me about law internships?"); await pg.click("text=Send request"); assert "Request sent" in await say()
      await pg.wait_for_timeout(2700); assert "said yes" in await say(), await say(); assert "new" in await pg.inner_text(".cc-nav")
      await pg.click(".cc-nav >> text=Messages"); await shot("6messages"); await pg.click("text=Accept"); assert "You can now talk" in await say()
      await pg.fill("#msg","hello"); await pg.click("button:text-is('Send')"); await pg.fill("#msg","typing this"); await pg.wait_for_timeout(1800); assert await pg.input_value("#msg")=="typing this"; assert "can't really answer" in await pg.inner_text(".log"); await shot("7chat")
      await pg.click("button:text-is('Block')"); assert "blocked" in await say(); assert await pg.locator(".chatlist",has_text="Meher").count()==0
      await pg.click(".cc-nav >> text=Moderator"); await shot("8mod"); n=await pg.locator(".item").count(); await pg.locator("text=Suspend person").first.click(); assert "suspended" in await say(); assert await pg.locator(".item").count()==n-1
      await pg.click(".cc-nav >> text=My profile"); await shot("9me"); await pg.click("text=Delete my account"); await pg.click("text=Press again"); assert "deleted" in await say(); assert await pg.is_visible("#mail")
      await pg.click("text=Skip and look"); assert await pg.is_visible("text=Write a post"); await pg.go_back() if False else None
      print(name,"ok errors",errs,"posts",reqs); await pg.close()
    await b.close()
asyncio.run(main())
