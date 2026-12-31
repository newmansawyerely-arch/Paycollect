"use strict";
const businesses = {
  plumbing: {name:"John's Plumbing", customers:["Maple Office Park","Oak Street Properties","Northside Supply"], amounts:[1250,460,210]},
  cleaning: {name:"River City Cleaning", customers:["Cedar Business Center","Elm Dental Offices","Westside Realty"], amounts:[980,325,150]}
};
const $ = id => document.getElementById(id);
const form = $("invoice-form"), rows = $("invoice-rows"), draftSelect = $("draft-invoice"), draftOutput = $("draft-output"), copyButton = $("copy-draft");
let account = null;
let invoices = [];
const currency = n => new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(n/100);
function localDate(offset=0) {
  const d=new Date(); d.setDate(d.getDate()+offset);
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
}
function friendlyDate(iso){
  const [year,month,day]=String(iso).slice(0,10).split("-").map(Number);
  if(!year||!month||!day)return String(iso);
  const suffix=day%100>=11&&day%100<=13?"th":({1:"st",2:"nd",3:"rd"}[day%10]||"th");
  const name=new Intl.DateTimeFormat("en-US",{month:"long",timeZone:"UTC"}).format(new Date(Date.UTC(year,month-1,day)));
  return name+" "+day+suffix+", "+year;
}
function sample(id){
  const b=businesses[id];
  return b.customers.map((customer,i)=>({id:id+"-"+i,customer,number:id.toUpperCase().slice(0,3)+"-10"+(i+1),amountCents:b.amounts[i]*100,dueDate:localDate([-10,7,-2][i]),status:i===2?"paid":"unpaid"}));
}
function key(){return "paycollect-demo-v1:"+account;}
function load(){
  try {
    const saved=localStorage.getItem(key());
    if(saved!==null){const list=JSON.parse(saved);if(Array.isArray(list))return list;}
  } catch {}
  return sample(account);
}
function persist(){
  try {localStorage.setItem(key(),JSON.stringify(invoices));}
  catch {alert("Browser storage is unavailable. This change will last only until you switch accounts.");}
}
function clearDraft(){
  draftSelect.value=""; draftOutput.value="";draftOutput.disabled=true; copyButton.disabled=true; copyButton.textContent="Copy reminder";
}
function resetForm(){form.reset();form.classList.add("hidden");}
function overdue(i){return i.status==="unpaid" && i.dueDate<localDate();}
function render(){
  const outstanding=invoices.filter(i=>i.status==="unpaid");
  $("total-count").textContent=invoices.length;
  $("total-balance").textContent=currency(outstanding.reduce((s,i)=>s+i.amountCents,0));
  $("overdue-count").textContent=outstanding.filter(overdue).length;
  const paid=invoices.filter(i=>i.status==="paid");$("paid-total").textContent=currency(paid.reduce((sum,i)=>sum+i.amountCents,0));$("paid-count").textContent=paid.length+" paid "+(paid.length===1?"invoice":"invoices");
  rows.replaceChildren();
  if(!invoices.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=6;td.className="empty";td.textContent="No invoices yet. Add one to get started.";tr.append(td);rows.append(tr);}
  for(const i of invoices){
    const tr=document.createElement("tr");
    for(const v of [i.customer,i.number,friendlyDate(i.dueDate),currency(i.amountCents)]){const td=document.createElement("td");td.textContent=v;tr.append(td);}
    const cell=document.createElement("td"), badge=document.createElement("span");
    badge.className="status"+(overdue(i)?" overdue":"");badge.textContent=i.status==="paid"?"Paid":overdue(i)?"Overdue":"Outstanding";cell.append(badge);tr.append(cell);
    const actions=document.createElement("td"),toggle=document.createElement("button"),remove=document.createElement("button");
    toggle.className=remove.className="small-action";toggle.type=remove.type="button";toggle.textContent=i.status==="paid"?"Mark unpaid":"Mark paid";remove.textContent="Delete";
    toggle.onclick=()=>{i.status=i.status==="paid"?"unpaid":"paid";persist();render();};
    remove.onclick=()=>{invoices=invoices.filter(item=>item.id!==i.id);persist();render();};
    actions.append(toggle,remove);tr.append(actions);rows.append(tr);
  }
  draftSelect.replaceChildren(new Option("Choose an invoice",""));
  outstanding.forEach(i=>draftSelect.add(new Option(i.customer+" — "+i.number,i.id)));
  clearDraft();
}
function signIn(id){
  if(!Object.hasOwn(businesses,id))return;
  account=id;invoices=load();resetForm();
  $("business-name").textContent=businesses[id].name;
  $("account-picker").classList.add("hidden");$("account-bar").classList.remove("hidden");$("workspace").classList.remove("hidden");
  render();
}
function signOut(){
  $("workspace").classList.add("hidden");$("account-bar").classList.add("hidden");$("account-picker").classList.remove("hidden");
  account=null;invoices=[];resetForm();render();$("business-name").textContent="";
}
document.querySelectorAll("[data-business]").forEach(b=>b.addEventListener("click",()=>signIn(b.dataset.business)));
$("sign-out").onclick=signOut;
$("reset-demo").onclick=()=>{if(!account)return;invoices=sample(account);persist();resetForm();render();};
$("show-form").onclick=()=>{if(account)form.classList.remove("hidden");};
$("cancel-form").onclick=resetForm;
form.addEventListener("submit",e=>{
  e.preventDefault();if(!account)return;
  const data=new FormData(form),customer=String(data.get("customer")).trim(),number=String(data.get("number")).trim(),dueDate=String(data.get("dueDate"));
  const amount=Number(data.get("amount")),amountCents=Math.round(amount*100);
  if(!customer||!number||!dueDate||!Number.isSafeInteger(amountCents)||amountCents<=0)return;
  if(invoices.some(i=>i.number.toLowerCase()===number.toLowerCase())){alert("That invoice number is already in use in this business.");return;}
  invoices.unshift({id:crypto.randomUUID(),customer,number,amountCents,dueDate,status:"unpaid"});persist();render();resetForm();
});
draftSelect.addEventListener("change",()=>{
  const i=invoices.find(item=>item.id===draftSelect.value && item.status==="unpaid");
  if(!account||!i){clearDraft();return;}
  const when=overdue(i)?"was due on":"is due on";
  draftOutput.disabled=false;draftOutput.value="Subject: Invoice "+i.number+" reminder\n\nHello "+i.customer+",\n\nA friendly reminder from "+businesses[account].name+": invoice "+i.number+" for "+currency(i.amountCents)+" "+when+" "+friendlyDate(i.dueDate)+". If you have already made payment, thank you! Otherwise, "+(overdue(i)?"please arrange payment at your earliest convenience.":"please arrange payment by the due date.")+" If you need a copy of the invoice or have any questions, please contact us.\n\nThank you,\n"+businesses[account].name;
  copyButton.disabled=false;
});
draftOutput.addEventListener("input",()=>{copyButton.disabled=!draftOutput.value.trim()||!draftSelect.value;copyButton.textContent="Copy reminder";});
copyButton.addEventListener("click",async()=>{
  if(!account||copyButton.disabled)return;
  try{await navigator.clipboard.writeText(draftOutput.value);copyButton.textContent="Copied";setTimeout(()=>copyButton.textContent="Copy reminder",1400);}
  catch{copyButton.textContent="Select and copy the draft";}
});
