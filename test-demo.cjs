const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),crypto=require("node:crypto");
class E{
 constructor(){this.children=[];this.value="";this.textContent="";this.disabled=false;this.handlers={};this.dataset={};this.classes=new Set;this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x),contains:x=>this.classes.has(x)};}
 append(...x){this.children.push(...x)} replaceChildren(...x){this.children=x;this.value=""} add(x){this.children.push(x)} addEventListener(k,fn){this.handlers[k]=fn} reset(){this.formValues={}} click(){(this.onclick||this.handlers.click)?.()} set className(v){this._className=v}
}
const html=fs.readFileSync("workspace.html","utf8"), elements=Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new E()]));
const accounts=["plumbing","cleaning"].map(v=>{const e=new E();e.dataset.business=v;return e;});const storage=new Map();
const context={document:{getElementById:k=>elements[k],createElement:()=>new E,querySelectorAll:()=>accounts},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},Option:function(t,v){this.textContent=t;this.value=v},crypto:crypto.webcrypto,FormData:function(f){this.get=k=>f.formValues[k]},navigator:{clipboard:{writeText:async()=>{}}},setTimeout,alert:()=>{},console,Intl,Date};
vm.createContext(context);vm.runInContext(fs.readFileSync("workspace-demo.js","utf8"),context);
const $=key=>elements[key], text=key=>$(key).textContent, content=node=>node.textContent+node.children.map(content).join(" ");
accounts[0].click();assert.equal(text("business-name"),"John's Plumbing");assert.equal(text("total-balance"),"$1,710.00");
$("draft-invoice").value="plumbing-0";$("draft-invoice").handlers.change();assert.match($("draft-output").value,/John's Plumbing/);
$("invoice-form").formValues={customer:"Fictional Test Customer",number:"TEST-1",dueDate:"2020-01-01",amount:"12.34"};
$("invoice-form").handlers.submit({preventDefault(){}});assert.equal(text("total-balance"),"$1,722.34");
$("sign-out").click();assert.equal($("workspace").classList.contains("hidden"),true);assert.doesNotMatch($("draft-output").value,/Maple Office Park/);
accounts[1].click();assert.equal(text("total-balance"),"$1,305.00");assert.doesNotMatch(content($("invoice-rows")),/Fictional Test Customer/);
$("draft-invoice").value="cleaning-0";$("draft-invoice").handlers.change();assert.match($("draft-output").value,/River City Cleaning/);
$("sign-out").click();accounts[0].click();assert.match(content($("invoice-rows")),/Fictional Test Customer/);
const row=$("invoice-rows").children[0];row.children[5].children[0].click();assert.equal(text("total-balance"),"$1,710.00");
$("invoice-rows").children[0].children[5].children[1].click();assert.doesNotMatch(content($("invoice-rows")),/Fictional Test Customer/);
$("reset-demo").click();assert.equal(text("total-count"),3);
console.log("PASS: account switching, separate storage, persistence, draft reset, invoice add/pay/delete, sample reset.");
