from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import os, re
ROOT=Path(__file__).resolve().parent.parent
WEBROOT=ROOT/"dist" if (ROOT/"dist").exists() else ROOT
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(WEBROOT)))
Thread(target=server.serve_forever,daemon=True).start()
SDK_MOCK="""
const seed={businesses:[{id:'b1',owner_id:'u1',business_name:'Fictional Business'}],invoices:[
 {id:'old',business_id:'b1',customer_name:'Oldest invoice',invoice_number:'OLD-1',amount_cents:15000,due_date:'2020-01-01',status:'unpaid'},
 {id:'recent',business_id:'b1',customer_name:'Later invoice',invoice_number:'LATE-1',amount_cents:90000,due_date:'2025-01-01',status:'unpaid'},
 {id:'paid',business_id:'b1',customer_name:'Paid invoice',invoice_number:'PAID-1',amount_cents:6000,due_date:'2019-01-01',status:'paid'},
 {id:'future',business_id:'b1',customer_name:'February invoice',invoice_number:'FEB-1',amount_cents:7000,due_date:'2027-02-28',status:'unpaid'}
],reminder_drafts:[{id:'d1',business_id:'b1',invoice_id:'recent',message:'Previously saved fictional draft',created_at:'2026-12-20T10:00:00Z'}]};
const db=JSON.parse(localStorage.getItem('test-db')||JSON.stringify(seed));
const persist=()=>localStorage.setItem('test-db',JSON.stringify(db));
let callback;
function query(table){
 let filters=[],operation='read',values,one=false,orderBy=null,ascending=true;
 const q={select(){return q},eq(k,v){filters.push(row=>row[k]===v);return q},order(k,opt){orderBy=k;ascending=opt?.ascending!==false;return q},maybeSingle(){one=true;return q},single(){one=true;return q},insert(v){operation='insert';values=v;return q},update(v){operation='update';values=v;return q},delete(){operation='delete';return q},then(resolve){
  let result=db[table].filter(row=>filters.every(f=>f(row)));
  if(operation==='insert'){const item={id:'new-'+Date.now(),created_at:new Date().toISOString(),...values};db[table].push(item);result=[item];persist();}
  if(operation==='update'){result.forEach(row=>Object.assign(row,values));persist();}
  if(operation==='delete'){db[table]=db[table].filter(row=>!result.includes(row));persist();}
  if(orderBy)result.sort((a,b)=>String(a[orderBy]).localeCompare(String(b[orderBy]))*(ascending?1:-1));
  resolve({data:one?result[0]??null:result.map(row=>({...row})),error:null});
 }};return q;
}
window.supabase={createClient:()=>({from:query,auth:{onAuthStateChange(fn){callback=fn;fn('INITIAL_SESSION',{user:{id:'u1'}})},async signOut(){callback('SIGNED_OUT',null);return{data:{},error:null}}}})};
"""
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv("PAYCOLLECT_CHROMIUM"),args=["--no-sandbox"])
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
    page.add_init_script("Object.defineProperty(navigator, 'clipboard', {value:{writeText:async text=>{window.testCopied=text;}}});")
    page.route("**/supabase-config.js",lambda r:r.fulfill(status=200,content_type="application/javascript",body='window.PAYCOLLECT_SUPABASE={url:"https://example.supabase.co",publishableKey:"sb_publishable_test"};'))
    page.route("**/vendor/supabase.js",lambda r:r.fulfill(status=200,content_type="application/javascript",body=SDK_MOCK))
    page.goto(f"http://127.0.0.1:{server.server_port}/"+("index.html" if WEBROOT.name=="dist" else "workspace-live.html"))
    expect(page.locator("#workspace")).to_be_visible()
    expect(page.locator("#paid-total")).to_have_text("$60.00")
    page.locator("#invoice-filter").select_option("paid")
    expect(page.locator("#invoice-results")).to_have_text("1 of 4 invoices")
    expect(page.locator("#invoice-rows")).to_contain_text("Paid invoice")
    page.locator("#invoice-filter").select_option("overdue")
    expect(page.locator("#invoice-results")).to_have_text("2 of 4 invoices")
    page.locator("#invoice-filter").select_option("unpaid")
    expect(page.locator("#invoice-results")).to_have_text("3 of 4 invoices")
    page.locator("#invoice-filter").select_option("all")
    page.locator("#invoice-search").fill("FEB-1")
    expect(page.locator("#invoice-results")).to_have_text("1 of 4 invoices")
    page.locator("#invoice-rows").get_by_role("button",name="Edit invoice").click()
    expect(page.locator("#invoice-form-title")).to_have_text("Edit invoice FEB-1")
    page.locator("#invoice-form input[name=customer]").fill("February invoice updated")
    page.locator("#invoice-form input[name=amount]").fill("85.25")
    page.locator("#invoice-save").click()
    expect(page.locator("#invoice-status")).to_contain_text("Invoice changes saved")
    expect(page.locator("#invoice-rows")).to_contain_text("February invoice updated")
    expect(page.locator("#invoice-rows")).to_contain_text("$85.25")
    page.locator("#invoice-search").fill("nonexistent")
    expect(page.locator("#invoice-rows")).to_contain_text("No invoices match")
    page.reload()
    expect(page.locator("#invoice-rows")).to_contain_text("February invoice updated")
    expect(page.locator("#total-count")).to_have_text("4")
    expect(page.locator("#priority-list .priority-item").first).to_contain_text("Oldest invoice")
    expect(page.locator("#priority-list .priority-item").nth(1)).to_contain_text("Later invoice")
    expect(page.locator("#priority-list")).not_to_contain_text("Paid invoice")
    expect(page.locator("#priority-list .priority-item").first).to_contain_text("No saved reminder")
    expect(page.locator("#priority-list .priority-item").nth(1)).to_contain_text("Last saved draft")
    expect(page.locator("#reminder-history")).to_contain_text("Later invoice")
    page.locator("#invoice-search").fill("LATE-1")
    page.locator("#invoice-rows").get_by_role("button",name="Edit invoice").click()
    page.locator("#invoice-form input[name=number]").fill("LATE-2")
    page.locator("#invoice-save").click()
    expect(page.locator("#reminder-history")).to_contain_text("LATE-2")
    expect(page.locator("#reminder-history")).to_contain_text("Previously saved fictional draft")
    expect(page.locator("#total-count")).to_have_text("4")
    expect(page.locator("#paid-total")).to_have_text("$60.00")
    page.locator("#invoice-search").fill("")

    page.locator("#priority-list .priority-item").first.get_by_role("button",name="Prepare reminder").click()
    expect(page.locator("#draft-output")).to_have_value(re.compile("January 1st, 2020"))
    expect(page.locator("#draft-output")).to_have_value(re.compile("please arrange payment at your earliest convenience"))
    expect(page.locator("#draft-output")).to_have_value(re.compile("If you need a copy of the invoice"))
    expect(page.locator("#draft-output")).not_to_have_value(re.compile("2020-01-01"))
    page.locator("#draft-output").fill("")
    expect(page.locator("#save-draft")).to_be_disabled()
    expect(page.locator("#copy-draft")).to_be_disabled()
    page.locator("#draft-output").fill("Custom fictional reminder: please reply when convenient.")
    page.locator("#copy-draft").click()
    assert page.evaluate("window.testCopied") == "Custom fictional reminder: please reply when convenient."
    page.get_by_role("button",name="Save prepared reminder").click()
    expect(page.locator("#draft-status")).to_contain_text("Your edited reminder was saved. Nothing was sent.")
    expect(page.locator("#priority-list .priority-item").first).to_contain_text("Last saved draft")
    expect(page.locator("#history-count")).to_have_text("2 invoices · 2 saved")
    page.locator("#draft-output").fill("Second reminder for the same job.")
    page.get_by_role("button",name="Save prepared reminder").click()
    expect(page.locator("#history-count")).to_have_text("2 invoices · 3 saved")
    expect(page.locator(".history-group")).to_have_count(2)
    oldest=page.locator(".history-group").filter(has_text="Oldest invoice")
    expect(oldest.locator(".history-record")).to_have_count(2)
    page.locator("#history-search").fill("Custom fictional")
    expect(page.locator(".history-group")).to_have_count(1)
    expect(page.locator(".history-record")).to_have_count(1)
    page.locator("#history-search").fill("OLD-1")
    expect(page.locator(".history-record")).to_have_count(2)
    record=page.locator(".history-record").filter(has_text="Second reminder for the same job.")
    record.locator("summary").click()
    record.get_by_role("button",name="Edit reminder").click()
    page.get_by_label("Edit saved reminder").fill("Updated reminder without a duplicate.")
    page.get_by_role("button",name="Save changes").click()
    expect(page.locator("#history-status")).to_contain_text("Saved changes to your existing reminder")
    expect(page.locator("#history-count")).to_have_text("2 invoices · 3 saved")
    expect(page.locator(".history-record").filter(has_text="Updated reminder without a duplicate.")).to_have_count(1)
    page.locator("#history-search").fill("notfound-555")
    expect(page.locator("#reminder-history")).to_contain_text("No reminders match your search.")
    page.locator("#history-search").fill("Updated reminder")
    expect(page.locator(".history-record")).to_have_count(1)
    page.reload()
    expect(page.locator("#history-count")).to_have_text("2 invoices · 3 saved")
    page.locator("#history-search").fill("Updated reminder")
    record=page.locator(".history-record").filter(has_text="Updated reminder without a duplicate.")
    record.locator("summary").click()
    page.on("dialog",lambda d:(_ for _ in ()).throw(AssertionError("Native dialog must not be needed")))
    record.get_by_role("button",name="Delete reminder",exact=True).click()
    expect(record).to_contain_text("The invoice and other reminders will stay.")
    record.get_by_role("button",name="Cancel",exact=True).click()
    expect(page.locator("#history-count")).to_have_text("2 invoices · 3 saved")
    record.get_by_role("button",name="Delete reminder",exact=True).click()
    record.get_by_role("button",name="Yes, delete reminder",exact=True).click()
    expect(page.locator("#history-status")).to_contain_text("Reminder deleted")
    expect(page.locator("#history-count")).to_have_text("2 invoices · 2 saved")
    expect(page.locator("#reminder-history")).to_contain_text("No reminders match your search.")
    page.reload()
    expect(page.locator("#history-count")).to_have_text("2 invoices · 2 saved")
    page.locator("#history-search").fill("")
    expect(page.locator(".history-group")).to_have_count(2)
    expect(page.locator("#priority-list .priority-item").first).to_contain_text("Last saved draft")
    page.locator("#draft-search").fill("FEB-1")
    expect(page.locator("#draft-search-results")).to_have_text("1 of 3 unpaid invoices")
    expect(page.locator("#draft-invoice option")).to_have_count(2)
    page.locator("#draft-invoice").select_option("future")
    expect(page.locator("#draft-output")).to_have_value(re.compile("February 28th, 2027"))
    expect(page.locator("#draft-output")).to_have_value(re.compile("please arrange payment by the due date"))
    page.locator("#draft-output").fill("An unsaved custom reminder")
    page.locator("#draft-search").fill("not-a-match")
    expect(page.locator("#draft-search-results")).to_contain_text("0 of 3 unpaid invoices")
    expect(page.locator("#draft-output")).to_have_value("An unsaved custom reminder")
    page.locator("#draft-search").fill("")
    page.locator("#priority-list .priority-item").first.get_by_role("button",name="Prepare reminder").click()
    page.locator("#draft-invoice").select_option("future")
    expect(page.locator("#draft-output")).to_have_value(re.compile("February 28th, 2027"))
    expect(page.locator("#invoice-rows")).to_contain_text("February 28th, 2027")
    page.locator("#invoice-rows tr").filter(has_text="Oldest invoice").get_by_role("button",name="Mark paid").click()
    expect(page.locator("#priority-list")).not_to_contain_text("Oldest invoice")
    expect(page.locator("#history-count")).to_have_text("2 invoices · 2 saved")
    expect(page.locator("#paid-total")).to_have_text("$210.00")
    expect(page.locator("#paid-count")).to_have_text("2 paid invoices")
    paid_row=page.locator("#invoice-rows tr").filter(has_text="Oldest invoice")
    paid_row.get_by_role("button",name="Mark unpaid").click()
    expect(page.locator("#paid-total")).to_have_text("$60.00")
    paid_row.get_by_role("button",name="Mark paid").click()
    expect(page.locator("#paid-total")).to_have_text("$210.00")
    page.locator("#history-heading").scroll_into_view_if_needed()
    page.screenshot(path="/tmp/paycollect-followup-mobile.png",full_page=True)
    page.get_by_role("button",name="Sign out").click()
    expect(page.locator("#workspace")).to_be_hidden()
    expect(page.locator("#reminder-history")).not_to_contain_text("Oldest invoice")
    assert not errors,errors
    browser.close()
print("PASS: priorities, aging, last draft, editable text, grouped history, search, edit without duplicate, individual deletion, paid totals, date format, logout clearing")
