"use strict";
const $=id=>document.getElementById(id);
const form=$("invoice-form"), rows=$("invoice-rows"), draftSelect=$("draft-invoice"), draftOutput=$("draft-output"), copyButton=$("copy-draft"), saveButton=$("save-draft");
const currency=n=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(n/100);
let client, user=null, business=null, invoices=[], drafts=[], draftsAvailable=true, generation=0, busy=false, authMode="signin";
let pendingEmail="", editingInvoiceId=null;
const openHistoryGroups=new Set(),openHistoryDrafts=new Set();
function setPasswordVisible(show){
  const password=$("auth-password"),toggle=$("toggle-password");password.type=show?"text":"password";toggle.textContent=show?"Hide":"Show";toggle.setAttribute("aria-pressed",String(show));
}
$("toggle-password").onclick=()=>setPasswordVisible($("auth-password").type==="password");
function setAuthMode(mode){
  authMode=mode==="signup"?"signup":"signin";
  const signup=authMode==="signup";
  $("auth-heading").textContent=signup?"Create your account":"Welcome";
  $("auth-description").textContent=signup?"Start your private PayCollect workspace.":"Sign in to your PayCollect workspace.";
  $("auth-submit").textContent=signup?"Create account":"Sign in";
  $("auth-switch-label").textContent=signup?"Already have an account?":"New to PayCollect?";
  $("auth-switch").textContent=signup?"Sign in":"Create an account";
  const password=$("auth-form").elements.password;
  password.value="";setPasswordVisible(false);
  password.autocomplete=signup?"new-password":"current-password";
}
function showConfirmation(email){
  pendingEmail=email;
  $("confirmation-email").textContent=email;
  const dialog=$("confirmation-dialog");
  if(!dialog.open)dialog.showModal();
}
function returnToSignIn(){
  const dialog=$("confirmation-dialog");
  if(dialog.open)dialog.close();
  setAuthMode("signin");
  $("auth-form").elements.email.value=pendingEmail;
  $("auth-form").elements.password.focus();
  notice("After confirming your email, sign in to your account.");
}
$("auth-switch").onclick=()=>{setAuthMode(authMode==="signin"?"signup":"signin");notice(authMode==="signup"?"Create your account to get started.":"Sign in to your development account.");};
$("confirmation-close").onclick=returnToSignIn;
$("confirmation-dialog").addEventListener("cancel",event=>{event.preventDefault();returnToSignIn();});
const visible=(id,show)=>$(id).classList.toggle("hidden",!show);
const notice=msg=>{$("notice").textContent=msg;};
function localDate(){
  const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
}
function overdue(i){return i.status==="unpaid"&&i.due_date<localDate();}
function friendlyDate(iso){
  const [year,month,day]=String(iso).slice(0,10).split("-").map(Number);
  if(!year||!month||!day)return String(iso);
  const suffix=day%100>=11&&day%100<=13?"th":({1:"st",2:"nd",3:"rd"}[day%10]||"th");
  const name=new Intl.DateTimeFormat("en-US",{month:"long",timeZone:"UTC"}).format(new Date(Date.UTC(year,month-1,day)));
  return name+" "+day+suffix+", "+year;
}
function daysOverdue(i){return Math.max(0,Math.round((Date.parse(localDate()+"T00:00:00Z")-Date.parse(i.due_date+"T00:00:00Z"))/86400000));}
function saveDate(ts){const date=new Date(ts);return Number.isNaN(date.getTime())?"Date unavailable":new Intl.DateTimeFormat("en-US",{month:"long",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"}).format(date);}
function el(tag,cls,txt){const node=document.createElement(tag);if(cls)node.className=cls;if(txt!==undefined)node.textContent=txt;return node;}
function renderFollowUps(){
  const list=$("priority-list");
  list.replaceChildren();
  const latest=new Map();for(const d of drafts){if(!latest.has(d.invoice_id))latest.set(d.invoice_id,d);}
  const ordered=invoices.filter(overdue).sort((a,b)=>a.due_date.localeCompare(b.due_date)||Number(b.amount_cents)-Number(a.amount_cents)||String(a.id).localeCompare(String(b.id)));
  $("priority-count").textContent=ordered.length+" overdue";
  if(!ordered.length)list.append(el("p","empty-state","Nothing overdue right now. You're all caught up."));
  for(const i of ordered){
    const item=el("article","priority-item"), identity=el("div"), balance=el("div");
    identity.append(el("h3","",""+i.customer_name),el("p","priority-meta","Invoice "+i.invoice_number+" · Due "+friendlyDate(i.due_date)),el("p","priority-meta",!draftsAvailable?"Reminder history unavailable":latest.has(i.id)?"Last saved draft: "+saveDate(latest.get(i.id).created_at):"No saved reminder"));
    const days=daysOverdue(i);
    balance.append(el("strong","priority-amount",currency(Number(i.amount_cents))),el("span","days-overdue",days+" "+(days===1?"day":"days")+" overdue"));
    const action=el("button","secondary priority-action","Prepare reminder");action.type="button";action.onclick=()=>{$("draft-search").value="";renderDraftOptions();draftSelect.value=i.id;prepareDraft();$("prepare-reminder").scrollIntoView({block:"start",behavior:"smooth"});};
    item.append(identity,balance,action);list.append(item);
  }
  renderHistory();
}
function groupMatches(i,d,query){
  return !query||[i?.customer_name,i?.invoice_number,i?.due_date,i?friendlyDate(i.due_date):"",d.message,saveDate(d.created_at)].some(v=>String(v??"").toLocaleLowerCase().includes(query));
}
function renderHistory(){
  const history=$("reminder-history");history.replaceChildren();
  const query=$("history-search").value.trim().toLocaleLowerCase();
  if(!draftsAvailable){$("history-count").textContent="Unavailable";history.append(el("p","empty-state","Saved reminder history could not load. Refresh workspace to try again."));return;}
  const groups=new Map();
  for(const d of drafts){if(!groups.has(d.invoice_id))groups.set(d.invoice_id,[]);groups.get(d.invoice_id).push(d);}
  $("history-count").textContent=groups.size+" "+(groups.size===1?"invoice":"invoices")+" · "+drafts.length+" saved";
  if(!drafts.length){history.append(el("p","empty-state","No saved reminder drafts yet. Prepare a reminder and choose Save prepared reminder."));return;}
  let matching=0;
  for(const [invoiceId,items] of groups){
    const i=invoices.find(row=>row.id===invoiceId), filtered=items.filter(d=>groupMatches(i,d,query));if(!filtered.length)continue;
    matching+=filtered.length;
    const group=el("details","history-group");group.open=!!query||openHistoryGroups.has(invoiceId);
    group.addEventListener("toggle",()=>{if(!$("history-search").value.trim()){if(group.open)openHistoryGroups.add(invoiceId);else openHistoryGroups.delete(invoiceId);}});
    const title=i?i.customer_name+" · "+i.invoice_number:"Invoice history";
    const summary=el("summary","history-group-title",title+" · "+items.length+" "+(items.length===1?"reminder":"reminders"));
    if(query&&filtered.length!==items.length)summary.append(el("span","history-group-meta",filtered.length+" matching"));
    const body=el("div","history-group-body");
    for(const d of filtered)body.append(renderHistoryRecord(d,invoiceId));
    group.append(summary,body);history.append(group);
  }
  if(!matching)history.append(el("p","empty-state","No reminders match your search."));
}
function renderHistoryRecord(d,invoiceId){
  const record=el("details","history-record");record.open=openHistoryDrafts.has(d.id);
  record.addEventListener("toggle",()=>{if(record.open)openHistoryDrafts.add(d.id);else openHistoryDrafts.delete(d.id);});
  const title=el("summary","","Prepared "+saveDate(d.created_at)), meta=el("p","history-meta","Saved draft · Not sent");
  const body=el("div"), message=el("pre","",d.message), actions=el("div","history-actions");
  const edit=el("button","secondary","Edit reminder"),remove=el("button","secondary history-delete","Delete reminder");
  edit.type=remove.type="button";
  function showRead(){body.replaceChildren(message,actions);actions.replaceChildren(edit,remove);}
  edit.onclick=()=>{
    if(busy)return;
    const input=el("textarea");input.value=d.message;input.maxLength=5000;input.rows=7;input.setAttribute("aria-label","Edit saved reminder");
    const editingActions=el("div","history-actions"),save=el("button","primary","Save changes"),cancel=el("button","secondary","Cancel");
    const status=el("p","history-editor-message","Changes update this same saved reminder.");
    save.type=cancel.type="button";save.disabled=true;
    input.addEventListener("input",()=>{save.disabled=!input.value.trim()||input.value.length>5000||input.value===d.message;});
    cancel.onclick=showRead;
    save.onclick=()=>{
      if(save.disabled||busy||!business)return;
      const value=input.value;save.disabled=true;cancel.disabled=true;input.disabled=true;status.textContent="Saving…";
      changeHistory(d,invoiceId,{message:value},()=>{
        status.textContent="Could not save. Try again.";save.disabled=false;cancel.disabled=false;input.disabled=false;
      });
    };
    editingActions.append(save,cancel);body.replaceChildren(input,editingActions,status);input.focus();
  };
  remove.onclick=()=>{
    if(busy||!business)return;
    const panel=el("div","history-delete-panel"),prompt=el("p","","Delete this saved reminder? The invoice and other reminders will stay.");
    const confirmActions=el("div","history-actions"),yes=el("button","secondary history-delete","Yes, delete reminder"),cancel=el("button","secondary","Cancel");
    yes.type=cancel.type="button";
    const status=el("p","history-editor-message","");
    status.setAttribute("aria-live","polite");
    cancel.onclick=showRead;
    yes.onclick=()=>{
      if(busy||!business)return;
      yes.disabled=cancel.disabled=true;status.textContent="Deleting…";
      changeHistory(d,invoiceId,null,()=>{yes.disabled=cancel.disabled=false;status.textContent="Could not delete. Try again.";});
    };
    confirmActions.append(yes,cancel);panel.append(prompt,confirmActions,status);body.replaceChildren(message,panel);cancel.focus();
  };
  showRead();record.append(title,meta,body);return record;
}
function changeHistory(d,invoiceId,values,onFailure){
  if(!business||busy)return;
  runMutation(async(g,id,b)=>{
    try{
      const table=client.from("reminder_drafts");
      const query=values?table.update(values):table.delete();
      const row=checked(await query.eq("id",d.id).eq("business_id",b.id).eq("invoice_id",invoiceId).select("id,invoice_id,message,created_at").single());
      if(!row||row.id!==d.id)throw new Error("The saved reminder was not changed. Refresh and try again.");
      if(!current(g,id)||business?.id!==b.id)return;
      if(values){drafts=drafts.map(x=>x.id===d.id?row:x);openHistoryGroups.add(invoiceId);openHistoryDrafts.add(d.id);}
      else{drafts=drafts.filter(x=>x.id!==d.id);openHistoryDrafts.delete(d.id);}
      renderFollowUps();$("history-status").textContent=values?"Saved changes to your existing reminder. Nothing was sent.":"Reminder deleted. Other reminders and invoices are unchanged.";
    }catch(e){if(current(g,id)){$("history-status").textContent=(values?"Unable to update reminder: ":"Unable to delete reminder: ")+e.message;onFailure();}}
  });
}
$("history-search").addEventListener("input",()=>{$("history-status").textContent="";renderHistory();});
function checked(result){if(result.error)throw result.error;return result.data;}
function resetDraft(){draftSelect.value="";draftOutput.value="";draftOutput.disabled=true;copyButton.disabled=true;copyButton.textContent="Copy reminder";saveButton.disabled=true;saveButton.textContent="Save prepared reminder";$("draft-status").textContent="Saved drafts stay in your workspace; no messages are sent.";}
function resetForm(){editingInvoiceId=null;form.reset();form.classList.add("hidden");$("invoice-form-title").textContent="Add invoice";$("invoice-save").textContent="Save invoice";}
function openInvoiceForm(i){
  if(!business||busy)return;resetForm();
  if(i){editingInvoiceId=i.id;form.elements.customer.value=i.customer_name;form.elements.number.value=i.invoice_number;form.elements.amount.value=(Number(i.amount_cents)/100).toFixed(2);form.elements.dueDate.value=i.due_date;$("invoice-form-title").textContent="Edit invoice "+i.invoice_number;$("invoice-save").textContent="Save changes";}
  $("invoice-status").textContent="";form.classList.remove("hidden");form.scrollIntoView({block:"center",behavior:"smooth"});form.elements.customer.focus();
}
function clearWorkspace(){business=null;invoices=[];drafts=[];draftsAvailable=true;openHistoryGroups.clear();openHistoryDrafts.clear();$("history-search").value="";$("history-status").textContent="";$("invoice-search").value="";$("invoice-filter").value="all";$("draft-search").value="";$("invoice-status").textContent="";visible("workspace",false);visible("business-form",false);visible("reload-workspace",false);$("business-name").textContent="";resetForm();render();}
function render(){
  const outstanding=invoices.filter(i=>i.status==="unpaid");
  $("total-count").textContent=invoices.length;
  $("total-balance").textContent=currency(outstanding.reduce((sum,i)=>sum+Number(i.amount_cents),0));
  $("overdue-count").textContent=outstanding.filter(overdue).length;
  const paid=invoices.filter(i=>i.status==="paid");
  $("paid-total").textContent=currency(paid.reduce((sum,i)=>sum+Number(i.amount_cents),0));
  $("paid-count").textContent=paid.length+" paid "+(paid.length===1?"invoice":"invoices");
  renderInvoiceRows();
  resetDraft();renderDraftOptions();renderFollowUps();
}
function renderDraftOptions(){
  const selected=draftSelect.value,query=$("draft-search").value.trim().toLocaleLowerCase();
  const unpaid=invoices.filter(i=>i.status==="unpaid");
  const matches=unpaid.filter(i=>!query||[i.customer_name,i.invoice_number,i.due_date,friendlyDate(i.due_date),currency(Number(i.amount_cents)),(Number(i.amount_cents)/100).toFixed(2)].some(v=>String(v).toLocaleLowerCase().includes(query)));
  draftSelect.replaceChildren(new Option(matches.length?"Choose an invoice":"No matching unpaid invoices",""));
  for(const i of matches)draftSelect.add(new Option(i.customer_name+" — "+i.invoice_number,i.id));
  const active=unpaid.find(i=>i.id===selected);
  if(active&&!matches.some(i=>i.id===selected))draftSelect.add(new Option(active.customer_name+" — "+active.invoice_number+" (current selection)",active.id));
  draftSelect.value=active?selected:"";
  $("draft-search-results").textContent=matches.length+" of "+unpaid.length+" unpaid invoices"+(active&&!matches.some(i=>i.id===selected)?" · Current draft kept.":"");

}
function renderInvoiceRows(){
  const query=$("invoice-search").value.trim().toLocaleLowerCase(),filter=$("invoice-filter").value;
  const matching=invoices.filter(i=>(filter==="all"||filter==="overdue"&&overdue(i)||filter===i.status)&&(!query||[i.customer_name,i.invoice_number,i.due_date,friendlyDate(i.due_date),currency(Number(i.amount_cents))].some(v=>String(v).toLocaleLowerCase().includes(query))));
  $("invoice-results").textContent=matching.length+" of "+invoices.length+" invoices";
  rows.replaceChildren();
  if(!matching.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=6;td.className="empty";td.textContent=invoices.length?"No invoices match your search or filter.":"No invoices yet. Add one to get started.";tr.append(td);rows.append(tr);}
  for(const i of matching){
    const tr=document.createElement("tr");
    for(const v of [i.customer_name,i.invoice_number,friendlyDate(i.due_date),currency(Number(i.amount_cents))]){const td=document.createElement("td");td.textContent=v;tr.append(td);}
    const cell=document.createElement("td"),badge=document.createElement("span");
    badge.className="status"+(overdue(i)?" overdue":"");badge.textContent=i.status==="paid"?"Paid":i.status==="void"?"Void":overdue(i)?"Overdue":"Outstanding";cell.append(badge);tr.append(cell);
    const actions=document.createElement("td");
    if(i.status!=="void"){
      const toggle=document.createElement("button");toggle.className="small-action";toggle.type="button";toggle.textContent=i.status==="paid"?"Mark unpaid":"Mark paid";
      toggle.onclick=()=>modify(i.id,{status:i.status==="paid"?"unpaid":"paid",paid_at:i.status==="paid"?null:new Date().toISOString()});actions.append(toggle);
    }
    const edit=el("button","small-action","Edit invoice");edit.type="button";edit.onclick=()=>openInvoiceForm(i);actions.append(edit);
    const remove=el("button","small-action history-delete","Delete");remove.type="button";
    remove.onclick=()=>{
      if(busy||!business)return;
      const panel=el("div","invoice-delete-confirm"),label=el("p","","Delete this invoice and all of its saved reminders?");
      const yes=el("button","small-action history-delete","Yes, delete invoice"),cancel=el("button","small-action","Cancel");
      yes.type=cancel.type="button";cancel.onclick=()=>renderInvoiceRows();
      yes.onclick=()=>{if(!busy){yes.disabled=cancel.disabled=true;modify(i.id,null).finally(()=>{yes.disabled=cancel.disabled=false;});}};
      panel.append(label,yes,cancel);actions.replaceChildren(panel);cancel.focus();
    };actions.append(remove);tr.append(actions);rows.append(tr);
  }
}
$("invoice-search").addEventListener("input",renderInvoiceRows);
$("invoice-filter").addEventListener("change",renderInvoiceRows);
function current(g,id){return g===generation && user?.id===id;}
async function loadInvoices(g,id,b){
  const data=checked(await client.from("invoices").select("id,business_id,customer_name,invoice_number,amount_cents,due_date,status,paid_at").eq("business_id",b.id).order("created_at",{ascending:false}));
  if(!current(g,id)||business?.id!==b.id)return;
  let nextDrafts=[],available=true;
  try{nextDrafts=checked(await client.from("reminder_drafts").select("id,invoice_id,message,created_at").eq("business_id",b.id).order("created_at",{ascending:false}));}catch{available=false;}
  if(!current(g,id)||business?.id!==b.id)return;
  invoices=data;drafts=nextDrafts;draftsAvailable=available;render();visible("workspace",true);notice("Connected to the development database. Use fictional records only.");
}
async function openWorkspace(g,id){
  const b=checked(await client.from("businesses").select("id,business_name,owner_id").eq("owner_id",id).maybeSingle());
  if(!current(g,id))return;
  business=b;visible("business-form",!b);visible("reload-workspace",true);
  if(!b){$("business-name").textContent="Create your first workspace";notice("Signed in. Choose a fictional business name.");return;}
  $("business-name").textContent=b.business_name;await loadInvoices(g,id,b);
}
async function synchronize(session){
  const g=++generation;
  user=session?.user??null;clearWorkspace();setPasswordVisible(false);
  if(user&&$("confirmation-dialog").open)$("confirmation-dialog").close();
  visible("auth-panel",!user);visible("account-bar",!!user);
  if(!user){notice("Sign in to your development account.");return;}
  notice("Loading your workspace…");
  try{await openWorkspace(g,user.id);}catch(e){if(g===generation){visible("reload-workspace",true);notice("Could not load workspace: "+e.message);}}
}
async function runMutation(action){
  if(busy||!user)return;busy=true;
  const g=generation,id=user.id,b=business;
  try{await action(g,id,b);}
  catch(e){if(current(g,id))notice("Unable to complete the change: "+e.message);}
  finally{busy=false;}
}
function modify(invoiceId,values){
  if(!business)return;
  return runMutation(async(g,id,b)=>{
    const table=client.from("invoices");
    const query=values?table.update(values):table.delete();
    const changed=checked(await query.eq("id",invoiceId).eq("business_id",b.id).select("id").single());
    if(current(g,id)&&changed){if(editingInvoiceId===invoiceId&&values===null)resetForm();await loadInvoices(g,id,b);$("invoice-status").textContent=values?"Invoice updated.":"Invoice and its saved reminders deleted.";}
  });
}
$("auth-form").addEventListener("submit",async e=>{
  e.preventDefault();if(!client||busy)return;busy=true;
  const data=new FormData(e.target),email=String(data.get("email")).trim(),password=String(data.get("password"));
  const signup=authMode==="signup";
  try{
    const result=checked(await (signup?client.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}}):client.auth.signInWithPassword({email,password})));
    e.target.reset();setPasswordVisible(false);if(signup&&!result.session){notice("Check your inbox to confirm your email.");showConfirmation(email);}
  }catch(e){notice("Sign-in or registration failed: "+e.message);}
  finally{busy=false;}
});
$("sign-out").onclick=async()=>{
  if(!client)return;
  ++generation;user=null;clearWorkspace();visible("account-bar",false);visible("auth-panel",false);
  notice("Signing out…");
  try{checked(await client.auth.signOut());setAuthMode("signin");visible("auth-panel",true);notice("Signed out.");}
  catch(e){notice("Sign-out could not be confirmed. Refresh the page and try again.");}
};
$("reload-workspace").onclick=()=>{if(user&&!busy){const session={user};synchronize(session);}};
$("business-form").addEventListener("submit",e=>{
  e.preventDefault();const name=String(new FormData(e.target).get("name")).trim();if(!name||business)return;
  runMutation(async(g,id)=>{checked(await client.from("businesses").insert({owner_id:id,business_name:name}));if(current(g,id)){e.target.reset();await openWorkspace(g,id);}});
});
$("show-form").onclick=()=>openInvoiceForm(null);$("cancel-form").onclick=resetForm;
form.addEventListener("submit",e=>{
  e.preventDefault();if(!business)return;
  const data=new FormData(form),customer=String(data.get("customer")).trim(),number=String(data.get("number")).trim(),due=String(data.get("dueDate")),amount=Number(data.get("amount")),cents=Math.round(amount*100);
  if(!customer||!number||!due||!Number.isSafeInteger(cents)||cents<=0)return;
  const target=editingInvoiceId;
  if(busy)return;
  const submit=$("invoice-save");submit.disabled=true;
  runMutation(async(g,id,b)=>{
    try{
      const values={customer_name:customer,invoice_number:number,due_date:due,amount_cents:cents};
      if(target){
        const row=checked(await client.from("invoices").update(values).eq("id",target).eq("business_id",b.id).select("id").single());
        if(!row||row.id!==target)throw new Error("Invoice was not updated. Refresh and try again.");
      }else checked(await client.from("invoices").insert({business_id:b.id,...values,status:"unpaid"}));
      if(current(g,id)){resetForm();await loadInvoices(g,id,b);$("invoice-status").textContent=target?"Invoice changes saved. Existing reminders are unchanged.":"Invoice added.";}
    }catch(e){if(current(g,id))$("invoice-status").textContent="Could not save invoice: "+e.message;}
    finally{submit.disabled=false;}
  });
});
function prepareDraft(){
  const i=invoices.find(x=>x.id===draftSelect.value&&x.status==="unpaid");if(!business||!i){resetDraft();return;}
  const when=overdue(i)?"was due on":"is due on";
  draftOutput.disabled=false;draftOutput.value="Subject: Invoice "+i.invoice_number+" reminder\n\nHello "+i.customer_name+",\n\nA friendly reminder from "+business.business_name+": invoice "+i.invoice_number+" for "+currency(Number(i.amount_cents))+" "+when+" "+friendlyDate(i.due_date)+". If you have already made payment, thank you! Otherwise, "+(overdue(i)?"please arrange payment at your earliest convenience.":"please arrange payment by the due date.")+" If you need a copy of the invoice or have any questions, please contact us.\n\nThank you,\n"+business.business_name;
  copyButton.disabled=false;copyButton.textContent="Copy reminder";saveButton.disabled=false;saveButton.textContent="Save prepared reminder";$("draft-status").textContent="Edit the reminder above, then save or copy your version. No message is sent.";
}
$("draft-search").addEventListener("input",renderDraftOptions);
draftSelect.addEventListener("change",prepareDraft);
draftOutput.addEventListener("input",()=>{
  const valid=!!draftOutput.value.trim()&&draftOutput.value.length<=5000&&!!draftSelect.value&&!draftOutput.disabled;
  copyButton.disabled=!valid;saveButton.disabled=!valid;copyButton.textContent="Copy reminder";saveButton.textContent="Save prepared reminder";
  $("draft-status").textContent=valid?"Edited draft. Save or copy your wording. Nothing will be sent.":"Enter some reminder text to save or copy.";
});
saveButton.onclick=()=>{
  if(!business||saveButton.disabled||busy)return;
  const invoiceId=draftSelect.value, message=draftOutput.value;
  if(!message.trim()||message.length>5000)return;
  if(!invoices.some(i=>i.id===invoiceId&&i.status==="unpaid"))return;
  saveButton.disabled=true;saveButton.textContent="Saving…";
  runMutation(async(g,id,b)=>{
    try{
      const saved=checked(await client.from("reminder_drafts").insert({business_id:b.id,invoice_id:invoiceId,message}).select("id,invoice_id,message,created_at").single());
      if(!current(g,id))return;
      if(draftsAvailable)drafts=[saved,...drafts];renderFollowUps();
      if(draftSelect.value===invoiceId&&draftOutput.value===message){saveButton.disabled=true;saveButton.textContent="Saved";$("draft-status").textContent="Your edited reminder was saved. Nothing was sent.";}else if(draftSelect.value===invoiceId){saveButton.disabled=!draftOutput.value.trim();saveButton.textContent="Save prepared reminder";$("draft-status").textContent="Previous version saved. Save again to include your latest edits.";}
    }catch(e){
      if(current(g,id)&&draftSelect.value===invoiceId){saveButton.disabled=!draftOutput.value.trim();saveButton.textContent="Save prepared reminder";$("draft-status").textContent="Could not save the draft: "+e.message;}
    }
  });
};
copyButton.onclick=async()=>{if(copyButton.disabled||!business)return;try{await navigator.clipboard.writeText(draftOutput.value);copyButton.textContent="Copied";}catch{copyButton.textContent="Select and copy the draft";}};
async function initialize(){
  const cfg=window.PAYCOLLECT_SUPABASE;
  if(!cfg?.url||!cfg.publishableKey){notice("Development database not configured. Add its project URL and browser-safe publishable key to supabase-config.js.");return;}
  if(!window.supabase?.createClient){notice("Unable to load the Supabase client. Check your network connection.");return;}
  try{
    const url=new URL(cfg.url);
    if(url.protocol!=="https:"&&!(url.protocol==="http:"&&["localhost","127.0.0.1"].includes(url.hostname)))throw new Error("Use HTTPS or a local development endpoint.");
    if(cfg.publishableKey.startsWith("sb_secret_"))throw new Error("A secret key must never be used in browser code.");
    if(cfg.publishableKey.startsWith("eyJ")){
      const token=JSON.parse(atob(cfg.publishableKey.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")));
      if(token.role!=="anon")throw new Error("Only an anon or publishable key belongs in browser code.");
    }else if(!cfg.publishableKey.startsWith("sb_publishable_"))throw new Error("Expected a publishable key.");
    client=window.supabase.createClient(cfg.url,cfg.publishableKey);
    client.auth.onAuthStateChange((event,session)=>{
      // Avoid awaiting database calls within the Supabase auth callback.
      if(event==="TOKEN_REFRESHED"&&session?.user.id===user?.id)return;
      setTimeout(()=>synchronize(session),0);
    });
  }catch(e){notice("Configuration error: "+e.message);}
}
initialize();
