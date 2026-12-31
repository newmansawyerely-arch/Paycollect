from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import os
ROOT=Path(__file__).resolve().parent.parent
WEBROOT=ROOT/"dist" if (ROOT/"dist").exists() else ROOT
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(WEBROOT)))
Thread(target=server.serve_forever,daemon=True).start()
SDK_MOCK="""
let authCallback;
window.supabase={createClient:()=>({
 auth:{
  onAuthStateChange(fn){authCallback=fn;fn('INITIAL_SESSION',null)},
  async signUp(){return {data:{session:null},error:null}},
  async signInWithPassword(){authCallback('SIGNED_IN',{user:{id:'fictional'}});return {data:{session:{}},error:null}},
  async signOut(){authCallback('SIGNED_OUT',null);return {data:{},error:null}}
 },
 from(){const q={select(){return q},eq(){return q},maybeSingle(){return Promise.resolve({data:null,error:null})}};return q}
})};
window.confirmFictionalEmail=()=>authCallback('SIGNED_IN',{user:{id:'fictional'}});
"""
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv("PAYCOLLECT_CHROMIUM"),args=["--no-sandbox"])
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
    page.route("**/supabase-config.js",lambda route:route.fulfill(status=200,content_type="application/javascript",body='window.PAYCOLLECT_SUPABASE={url:"https://example.supabase.co",publishableKey:"sb_publishable_test"};'))
    page.route("**/vendor/supabase.js",lambda route:route.fulfill(status=200,content_type="application/javascript",body=SDK_MOCK))
    page.goto(f"http://127.0.0.1:{server.server_port}/"+("index.html" if WEBROOT.name=="dist" else "workspace-live.html"))
    expect(page.get_by_role("heading",name="Welcome",exact=True)).to_be_visible()
    expect(page.locator("#auth-submit")).to_have_text("Sign in")
    page.locator("[name=password]").fill("Fictional1!")
    page.locator("#toggle-password").click()
    expect(page.locator("[name=password]")).to_have_attribute("type","text")
    expect(page.locator("[name=password]")).to_have_value("Fictional1!")
    page.locator("#toggle-password").click()
    expect(page.locator("[name=password]")).to_have_attribute("type","password")
    page.locator("#auth-switch").click()
    expect(page.get_by_role("heading",name="Create your account")).to_be_visible()
    expect(page.locator("#auth-submit")).to_have_text("Create account")
    expect(page.locator("[name=password]")).to_have_attribute("autocomplete","new-password")
    expect(page.locator("[name=password]")).to_have_attribute("type","password")
    page.locator("[name=email]").fill("fictional@example.invalid")
    page.locator("[name=password]").fill("Fictional1!")
    page.locator("#auth-submit").click()
    expect(page.get_by_role("dialog")).to_be_visible()
    expect(page.get_by_role("heading",name="Check your inbox")).to_be_visible()
    expect(page.locator("#confirmation-email")).to_have_text("fictional@example.invalid")
    expect(page.locator("#confirmation-instructions")).to_contain_text("Confirm email address")
    page.screenshot(path="/tmp/paycollect-signup-confirmation.png",full_page=True)
    page.get_by_role("button",name="Back to sign in").click()
    expect(page.get_by_role("dialog")).not_to_be_visible()
    expect(page.locator("#auth-submit")).to_have_text("Sign in")
    expect(page.locator("[name=email]")).to_have_value("fictional@example.invalid")
    expect(page.locator("[name=password]")).to_have_value("")
    # Simulated return from a successful email confirmation signs in directly.
    page.locator("#auth-switch").click()
    page.locator("[name=password]").fill("Fictional1!")
    page.locator("#auth-submit").click()
    expect(page.get_by_role("dialog")).to_be_visible()
    page.evaluate("window.confirmFictionalEmail()")
    expect(page.get_by_role("dialog")).not_to_be_visible()
    expect(page.locator("#business-form")).to_be_visible()
    expect(page.locator(".workspace-welcome")).to_have_text("Welcome back")
    expect(page.locator("#install-tip")).not_to_have_attribute("open","")
    page.locator("#install-tip summary").click()
    expect(page.locator("#install-tip .install-tip-body")).to_be_visible()
    expect(page.locator("#install-tip")).to_contain_text("Add to Home Screen")
    expect(page.locator("#install-tip li")).to_have_count(5)
    expect(page.locator("#install-tip .install-step-icon")).to_have_count(3)
    expect(page.locator("#install-tip")).to_contain_text("bottom-right corner")
    expect(page.locator("#install-tip")).not_to_contain_text("skip to step 3")
    page.locator("#install-tip summary").click()
    expect(page.locator("#install-tip .install-tip-body")).not_to_be_visible()
    expect(page.locator("#business-name")).to_have_text("Create your first workspace")
    assert not errors,errors
    browser.close()
print("PASS: distinct signup/login screens, modal, return to sign in, automatic confirmed-session entry, mobile view")
