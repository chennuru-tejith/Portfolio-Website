# The human check, switched on with a stand-in for Cloudflare's script: no code is sent until it passes, and the proof goes with the request. Start serve.mjs first.
import asyncio, json
from playwright.async_api import async_playwright as P
async def main():
  async with P() as p:
    b=await p.chromium.launch(executable_path="/usr/bin/google-chrome"); pg=await b.new_page(); errs=[]; sent=[]
    pg.on("pageerror",lambda e:errs.append(str(e))); pg.on("console",lambda m:errs.append(m.text) if "Security Policy" in m.text else None)
    async def live(route):
      r=await route.fetch(); t=await r.text(); assert 'const HUMAN = "";' in t; await route.fulfill(response=r,body=t.replace('const HUMAN = "";','const HUMAN = "test";'))
    async def api(route):
      H={"access-control-allow-origin":"*","access-control-allow-headers":"*"}
      if route.request.method=="OPTIONS": return await route.fulfill(status=204,headers=H)
      sent.append(json.loads(route.request.post_data)); bad=len(sent)==1
      await route.fulfill(status=400 if bad else 200,headers={**H,"content-type":"application/json"},body='{"error_code":"captcha_failed"}' if bad else "{}")
    await pg.route("**/js/connect-live.js",live); await pg.route("https://*.supabase.co/**",api)
    await pg.route("https://challenges.cloudflare.com/**",lambda r:r.fulfill(content_type="text/javascript",body="window.resets=0;window.turnstile={render:(n,o)=>{n.textContent='check';window.pass=o.callback;return 0},reset:()=>{window.resets++}}"))
    
    async def until(e):
      for _ in range(100):
        if await pg.evaluate(e): return
        await pg.wait_for_timeout(100)
      raise AssertionError(e)
    await pg.goto("http://localhost:5173/beta.html"); await until("!!window.pass"); await pg.fill("#mail","a@jgu.edu.in")
    await pg.click("text=Send me a code"); await pg.wait_for_selector("#mailE"); assert "human check first" in await pg.inner_text("#mailE") and not sent
    await pg.evaluate("pass('one')"); await pg.click("text=Send me a code"); await until("document.body.innerText.includes(\"didn't pass\")"); assert await pg.evaluate("resets>=1")
    await pg.evaluate("pass('two')"); await pg.click("text=Send me a code"); await pg.wait_for_selector("#code")
    assert [x["gotrue_meta_security"]["captcha_token"] for x in sent]==["one","two"]; print("human ok",errs); await b.close()
asyncio.run(main())
