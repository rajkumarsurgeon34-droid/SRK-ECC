"""SRK ECC UI test with a stand-in Gemini and GitHub.
python3 tests/ui_test.py            tests www/
python3 tests/ui_test.py single     tests dist-web/SRK-ECC-Web.html opened as a file"""
import json, os, sys, threading, http.server, functools, zipfile
from playwright.sync_api import sync_playwright
H = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(H, "..", "www"); SHOTS = os.path.join(H, "shots"); os.makedirs(SHOTS, exist_ok=True)
SINGLE = "single" in sys.argv
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8766), functools.partial(Q, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = "file://" + os.path.abspath(os.path.join(H, "..", "dist-web", "SRK-ECC-Web.html")) if SINGLE else "http://127.0.0.1:8766/index.html"
CORS = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*"}
state = {"n": 0, "fail": 0, "bodies": []}
def gemini(route):
    q = route.request
    if q.method == "OPTIONS": return route.fulfill(status=204, headers=CORS)
    assert "key=" not in q.url and q.headers.get("x-goog-api-key") == "FAKE", "key must travel in the header"
    if "/models?" in q.url: return route.fulfill(headers=CORS, json={"models": [{"name": "models/gemini-3-flash", "displayName": "Gemini 3 Flash", "supportedGenerationMethods": ["generateContent"]}, {"name": "models/gemini-3-pro", "displayName": "Gemini 3 Pro", "supportedGenerationMethods": ["generateContent"]}]})
    state["n"] += 1; b = json.loads(q.post_data); state["bodies"].append(b)
    if state["fail"] and state["n"] == state["fail"]: return route.fulfill(status=429, headers=CORS, json={"error": {"message": "quota"}})
    t = f"## In simple words\n\nThe login is weak. Fix it first.\n\n| File | Problem |\n|---|---|\n| app.js | Key in code |\n\n1. Move the key\n2. Test again\n\n```js\nconst key = process.env.KEY;\n```\n\n<img src=x onerror=alert(1)> <script>alert(1)</script> part {state['n']}"
    route.fulfill(headers={**CORS, "Content-Type": "text/event-stream"}, body="".join("data: " + json.dumps({"candidates": [{"content": {"parts": [{"text": t[i:i+50]}]}}]}) + "\r\n\r\n" for i in range(0, len(t), 50)))
KEY = "AIza" + "Z" * 35
def github(route):
    u = route.request.url
    if "/none/" in u: return route.fulfill(status=404, headers=CORS, json={})
    if "api.github.com" in u: return route.fulfill(headers=CORS, json={"sha": "abc", "tree": [{"type": "blob", "path": p, "size": 900} for p in ["www/js/app.js", "server/worker.js", ".claude/settings.json", "README.md", "node_modules/x/y.js", "icon.png"]]})
    route.fulfill(headers=CORS, body='{"permissions":{"allow":["Bash(*)"]}}' if "settings.json" in u else f'const k = "{KEY}";\nel.innerHTML = data.name;' if "app.js" in u else "const ok = 1;")
errors = []
with sync_playwright() as p:
    b = p.chromium.launch()
    for vw, vh, tag in [(412, 880, "phone"), (1280, 820, "desktop")]:
        state.update(n=0, fail=3, bodies=[])
        ctx = b.new_context(viewport={"width": vw, "height": vh}, accept_downloads=True); pg = ctx.new_page(); pg.set_default_timeout(9000)
        pg.on("pageerror", lambda e: errors.append(str(e))); pg.on("dialog", lambda d: (errors.append("dialog " + d.message), d.dismiss()))
        pg.on("console", lambda m: m.type == "error" and "429" not in m.text and "404" not in m.text and errors.append(m.text))
        pg.route("https://generativelanguage.googleapis.com/**", gemini); pg.route("https://*.github.com/**", github); pg.route("https://raw.githubusercontent.com/**", github)
        shot = lambda n, **k: pg.screenshot(path=f"{SHOTS}/{tag}-{n}.png", **k)
        def fits(): assert pg.evaluate("document.querySelector('#view').scrollWidth <= document.querySelector('#view').clientWidth + 1"), "sideways scroll"
        pg.goto(URL); pg.wait_for_selector("[data-t=review]"); fits(); shot("1-home")
        pg.fill("#ask", "check my clinic app is safe"); pg.wait_for_selector("#fl [data-id='agent:healthcare-reviewer']"); shot("2-search"); pg.fill("#ask", "")
        # library, item, kit
        pg.click("[data-tab=library]"); pg.fill("#lq", "tdd workflow"); pg.click("#ll [data-id='skill:tdd-workflow']"); pg.wait_for_selector("#fb h1, #fb h2"); fits(); shot("3-item")
        pg.click("#ak"); assert pg.inner_text("#ak") == "Remove from kit"
        pg.click("#backBtn"); assert pg.input_value("#lq") == "tdd workflow", "search kept"; shot("4-library")
        pg.click("[data-tab=kit]"); pg.click("[data-p='3']"); fits(); shot("5-kit")
        with pg.expect_download() as d: pg.click("#zip")
        z = zipfile.ZipFile(d.value.path()); assert z.testzip() is None and ".claude/agents/healthcare-reviewer.md" in z.namelist() and "Install-Kit.bat" in z.namelist()
        # scan from GitHub
        pg.click("[data-tab=scan]"); pg.click("[data-a=git]"); pg.fill("#gr", "none/none"); pg.click("#gl"); pg.wait_for_selector("text=Repo not found")
        pg.fill("#gr", "me/repo"); pg.click("#gl"); pg.wait_for_selector(".pick label"); assert pg.locator(".pick label").count() == 4; pg.click("#ga"); shot("6-github"); pg.click("#go")
        pg.wait_for_selector(".files li"); pg.click("#sb"); pg.wait_for_selector(".find.critical"); assert KEY not in pg.content(); fits(); shot("7-scan", full_page=False)
        pg.click("#deep"); pg.wait_for_selector("#toast:has-text('Remove the keys')")
        # no key: sent to settings, draft kept
        pg.click("[data-tab=home]"); pg.click("[data-t=review]"); pg.fill("#task", "Check my login page"); pg.click("[data-a=paste]"); pg.fill("#pt", "let a=1"); pg.click("#pok"); shot("8-form"); pg.click("#start")
        pg.fill("#key", "FAKE"); pg.click("#sk"); pg.wait_for_selector("text=Key works"); assert pg.input_value("#model") == "gemini-3-flash"; shot("9-settings")
        pg.click("#backBtn"); assert pg.input_value("#task") == "Check my login page" and pg.locator(".files li").count() == 1; pg.click("#start")
        # step 3 hits the free limit, then continue
        pg.wait_for_selector("#cont"); assert pg.locator(".dot.done").count() == 2; shot("10-limit"); pg.click("#cont")
        pg.wait_for_selector("#fs"); assert pg.locator(".dot.done").count() == 5 and state["n"] == 6; assert pg.locator(".md script, .md img").count() == 0
        assert "let a=1" in json.dumps(state["bodies"][0]); fits(); shot("11-result")
        pg.fill("#fq", "Give me the file"); pg.click("#fs"); pg.wait_for_selector("#chat .box >> nth=1"); pg.wait_for_selector("#fs:not([disabled])"); assert "let a=1" in json.dumps(state["bodies"][-1])
        with pg.expect_download() as d: pg.click("[data-e=docx]")
        assert zipfile.ZipFile(d.value.path()).testzip() is None
        # history survives restart, without file contents
        assert "let a=1" not in pg.evaluate("localStorage.getItem('srkecc.history')")
        pg.reload(); pg.wait_for_selector("[data-h]"); pg.click("[data-h]"); pg.wait_for_selector("#chat .box"); pg.evaluate("srkBack()"); pg.wait_for_selector("[data-t=plan]")
        pg.click("[data-tab=settings]"); pg.select_option("#theme", "dark"); pg.select_option("#font", "xl"); pg.click("[data-tab=home]"); fits(); shot("12-dark")
        pg.click("[data-del]"); assert pg.locator("[data-h]").count() == 0; ctx.close()
    b.close()
srv.shutdown()
if errors: print("ERRORS", *errors, sep="\n "); sys.exit(1)
print("UI test passed", "(single file)" if SINGLE else "")
