import re
# Run only against a disposable, preconfirmed test account.
# Provide PAYCOLLECT_QA_EMAIL and PAYCOLLECT_QA_PASSWORD in your local environment.
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import os, urllib.request, urllib.error, re
assert os.environ["PAYCOLLECT_QA_EMAIL"].endswith("@example.invalid"), "Use a disposable fictional QA account only"
server=ThreadingHTTPServer(("127.0.0.1",0),SimpleHTTPRequestHandler)
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("PAYCOLLECT_CHROMIUM"),args=["--no-sandbox"])
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]; page.on("pageerror",lambda error:errors.append(str(error)))
    # The cloud test browser cannot send direct HTTPS requests. Forward only
    # requests to the owned development API through this test-only transport.
    def owned_api(route):
        r=route.request
        cors={"access-control-allow-origin":"*","access-control-allow-headers":"authorization,apikey,content-type,prefer,x-client-info,accept,range,range-unit","access-control-allow-methods":"GET,POST,PATCH,DELETE,OPTIONS","access-control-expose-headers":"content-range"}
        if r.method=="OPTIONS":
            route.fulfill(status=204,headers=cors);return
        headers={k:v for k,v in r.headers.items() if k.lower() in {"authorization","apikey","content-type","prefer","x-client-info","accept","range","range-unit"}}
        req=urllib.request.Request(r.url,data=r.post_data_buffer,headers=headers,method=r.method)
        try:
            with urllib.request.urlopen(req,timeout=20) as result:
                response_headers={**cors,"content-type":result.headers.get("content-type","application/json")}
                if result.headers.get("content-range"): response_headers["content-range"]=result.headers["content-range"]
                route.fulfill(status=result.status,headers=response_headers,body=result.read())
        except urllib.error.HTTPError as e:
            route.fulfill(status=e.code,headers={**cors,"content-type":"application/json"},body=e.read())
    if os.environ.get("PAYCOLLECT_TEST_TRANSPORT")=="1":
        project_url=re.search(r'url: "([^"]+)"',open("supabase-config.js").read()).group(1).rstrip("/")
        page.route(project_url+"/**",owned_api)
    page.goto(f"http://127.0.0.1:{server.server_port}/workspace-live.html")
    expect(page.locator("#auth-panel")).to_be_visible(timeout=10000)
    page.locator("[name=email]").fill(os.environ["PAYCOLLECT_QA_EMAIL"])
    page.locator("[name=password]").fill(os.environ["PAYCOLLECT_QA_PASSWORD"])
    page.get_by_role("button",name="Sign in",exact=True).click()
    try: expect(page.locator("#business-form")).to_be_visible(timeout=30000)
    except Exception:
        print("NOTICE:",page.locator("#notice").inner_text())
        raise
    page.locator("[name=name]").fill("Fictional Browser QA")
    page.get_by_role("button",name="Create workspace").click()
    expect(page.locator("#workspace")).to_be_visible(timeout=20000)
    expect(page.locator("#business-name")).to_have_text("Fictional Browser QA")
    page.get_by_role("button",name="Add invoice").click()
    page.locator("[name=customer]").fill("Fictional Test Customer")
    page.locator("[name=number]").fill("BROWSER-1")
    page.locator("[name=amount]").fill("54.32")
    page.locator("[name=dueDate]").fill("2020-01-01")
    page.get_by_role("button",name="Save invoice").click()
    expect(page.locator("#total-balance")).to_have_text("$54.32",timeout=20000)
    page.locator("#draft-invoice").select_option(label="Fictional Test Customer — BROWSER-1")
    expect(page.locator("#draft-output")).to_have_value(re.compile("Fictional Browser QA"))
    page.reload();expect(page.locator("#total-balance")).to_have_text("$54.32",timeout=20000)
    page.get_by_role("button",name="Mark paid").click()
    expect(page.locator("#total-balance")).to_have_text("$0.00",timeout=20000)
    page.on("dialog",lambda dialog:dialog.accept())
    page.get_by_role("button",name="Delete",exact=True).click()
    expect(page.locator("#total-count")).to_have_text("0",timeout=20000)
    page.get_by_role("button",name="Sign out",exact=True).click()
    expect(page.locator("#auth-panel")).to_be_visible(timeout=20000)
    expect(page.locator("#workspace")).to_be_hidden()
    assert not errors,errors
    browser.close()
print("PASS: full live browser sign-in, account creation, invoice save/read/reload, draft, mark paid, delete, logout; mobile viewport.")
