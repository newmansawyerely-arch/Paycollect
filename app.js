const STORAGE_KEY = "paycollect-invoices-v1";
const form = document.querySelector("#invoice-form");
const rows = document.querySelector("#invoice-rows");
const draftSelect = document.querySelector("#draft-invoice");
const draftOutput = document.querySelector("#draft-output");
const copyButton = document.querySelector("#copy-draft");
let invoices = loadInvoices();

function loadInvoices() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}
function saveInvoices() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(invoices));
}
function money(value) {
  return new Intl.NumberFormat("en-US", {style:"currency",currency:"USD"}).format(value);
}
function isOverdue(invoice) {
  return invoice.status !== "paid" && invoice.dueDate < new Date().toISOString().slice(0,10);
}
function render() {
  const outstanding = invoices.filter(item => item.status !== "paid");
  document.querySelector("#total-count").textContent = invoices.length;
  document.querySelector("#total-balance").textContent = money(outstanding.reduce((sum,item)=>sum+item.amount,0));
  document.querySelector("#overdue-count").textContent = outstanding.filter(isOverdue).length;
  rows.replaceChildren();
  if (!invoices.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 6; td.className = "empty"; td.textContent = "No invoices yet. Add one to get started.";
    tr.append(td); rows.append(tr);
  }
  invoices.forEach(invoice => {
    const tr = document.createElement("tr");
    const values = [invoice.customer, invoice.number, invoice.dueDate, money(invoice.amount)];
    values.forEach(value => { const td=document.createElement("td");td.textContent=value;tr.append(td); });
    const statusCell = document.createElement("td");
    const badge = document.createElement("span");
    badge.className = "status" + (isOverdue(invoice) ? " overdue" : "");
    badge.textContent = invoice.status === "paid" ? "Paid" : isOverdue(invoice) ? "Overdue" : "Outstanding";
    statusCell.append(badge);tr.append(statusCell);
    const actions = document.createElement("td");
    const toggle = document.createElement("button");
    toggle.className="small-action";toggle.textContent=invoice.status==="paid"?"Mark unpaid":"Mark paid";
    toggle.addEventListener("click",()=>{invoice.status=invoice.status==="paid"?"unpaid":"paid";saveInvoices();render();});
    const remove = document.createElement("button");
    remove.className="small-action";remove.textContent="Delete";
    remove.addEventListener("click",()=>{invoices=invoices.filter(item=>item.id!==invoice.id);saveInvoices();render();});
    actions.append(toggle,remove);tr.append(actions);rows.append(tr);
  });
  draftSelect.replaceChildren(new Option("Choose an invoice",""));
  invoices.filter(item=>item.status!=="paid").forEach(item=>draftSelect.add(new Option(item.customer+" — "+item.number,item.id)));
}
document.querySelector("#show-form").addEventListener("click",()=>form.classList.remove("hidden"));
document.querySelector("#cancel-form").addEventListener("click",()=>{form.reset();form.classList.add("hidden");});
form.addEventListener("submit",event=>{
  event.preventDefault();
  const data=new FormData(form);
  const amount=Number(data.get("amount"));
  if(!Number.isFinite(amount)||amount<=0)return;
  invoices.unshift({id:crypto.randomUUID(),customer:String(data.get("customer")).trim(),number:String(data.get("number")).trim(),amount,dueDate:String(data.get("dueDate")),contact:String(data.get("contact")).trim(),status:"unpaid"});
  saveInvoices();render();form.reset();form.classList.add("hidden");
});
draftSelect.addEventListener("change",()=>{
  const invoice=invoices.find(item=>item.id===draftSelect.value);
  if(!invoice){draftOutput.textContent="Your reminder draft will appear here.";copyButton.disabled=true;return;}
  draftOutput.textContent="Subject: Payment reminder — invoice "+invoice.number+"\n\nHello "+invoice.customer+",\n\nThis is a friendly reminder that invoice "+invoice.number+" for "+money(invoice.amount)+" was due on "+invoice.dueDate+". If you have already made this payment, please disregard this message. Otherwise, please contact us if you need another copy of the invoice or have a question.\n\nThank you.";
  copyButton.disabled=false;
});
copyButton.addEventListener("click",async()=>{
  try{await navigator.clipboard.writeText(draftOutput.textContent);copyButton.textContent="Copied";setTimeout(()=>copyButton.textContent="Copy reminder",1400);}
  catch{copyButton.textContent="Select and copy the draft";}
});
render();