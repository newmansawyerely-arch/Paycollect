const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
class E{
 constructor(){this.children=[];this.value="";this.textContent="";this.disabled=false;this.open=false;this.handlers={};this.classes=new Set;this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x),toggle:(x,force)=>force?this.classes.add(x):this.classes.delete(x)};}
 append(...x){this.children.push(...x)} replaceChildren(...x){this.children=x;this.value=""} add(x){this.children.push(x)} addEventListener(k,fn){this.handlers[k]=fn} reset(){this.formValues={}} focus(){} showModal(){this.open=true} close(){this.open=false} set className(v){this._className=v}
}
const html=fs.readFileSync("workspace-live.html","utf8"),elements=Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new E()]));
elements["auth-form"].elements={email:new E(),password:new E()};
const db={reminder_drafts:[],businesses:[{id:"b1",owner_id:"u1",business_name:"One"},{id:"b2",owner_id:"u2",business_name:"Two"}],invoices:[{id:"i1",business_id:"b1",customer_name:"One Customer",invoice_number:"1",amount_cents:10000,due_date:"2020-01-01",status:"unpaid"},{id:"i2",business_id:"b2",customer_name:"Two Customer",invoice_number:"2",amount_cents:20000,due_date:"2020-01-01",status:"unpaid"}]};
let authCallback, active=null, nextId=3;
function authEvent(id){active=id;authCallback(id?"SIGNED_IN":"SIGNED_OUT",id?{user:{id}}:null)}
function query(table){
 let filters=[],op="read",values,one=false;
 const q={select(){return q},eq(k,v){filters.push(r=>r[k]===v);return q},order(){return q},maybeSingle(){one=true;return q},single(){one=true;return q},insert(v){op="insert";values=v;return q},update(v){op="update";values=v;return q},delete(){op="delete";return q},then(resolve){
   const owner=r=>table==="businesses"?r.owner_id===active:db.businesses.some(b=>b.owner_id===active&&b.id===r.business_id);
   let selected=db[table].filter(r=>owner(r)&&filters.every(f=>f(r)));
   if(op==="insert"){const newRow={id:"new"+nextId++,...values};if(!owner(newRow))return resolve({error:{message:"Denied"}});db[table].push(newRow);selected=[newRow];}
   if(op==="update")for(const r of selected)Object.assign(r,values);
   if(op==="delete")db[table]=db[table].filter(r=>!selected.includes(r));
   resolve({data:one?(selected[0]??null):selected.map(r=>({...r})),error:null});
 }};
 return q;
}
const client={auth:{onAuthStateChange:fn=>{authCallback=fn;authEvent(null)},signOut:async()=>{authEvent(null);return{data:{}}},signInWithPassword:async()=>{authEvent("u1");return{data:{session:{}}}}},from:query};
const ctx={document:{getElementById:k=>elements[k],createElement:()=>new E},window:{PAYCOLLECT_SUPABASE:{url:"https://example.supabase.co",publishableKey:"sb_publishable_test"},supabase:{createClient:()=>client}},URL,location:{origin:"https://example.com",pathname:"/workspace-live.html"},atob,Option:function(t,v){this.textContent=t;this.value=v},FormData:function(f){this.get=k=>f.formValues[k]},navigator:{clipboard:{writeText:async()=>{}}},setTimeout,confirm:()=>true,console,Intl,Date};
const $=id=>elements[id],tick=()=>new Promise(r=>setTimeout(r,20)),text=n=>n.textContent+n.children.map(text).join(" ");
(async()=>{
 vm.createContext(ctx);vm.runInContext(fs.readFileSync("workspace-live.js","utf8"),ctx);await tick();
 assert.match($("notice").textContent,/Sign in/);
 authEvent("u1");await tick();assert.equal($("business-name").textContent,"One");assert.equal($("total-balance").textContent,"$100.00");
 $("draft-invoice").value="i1";$("draft-invoice").handlers.change();assert.match($("draft-output").textContent,/One Customer/);
 $("invoice-form").formValues={customer:"New Test Customer",number:"3",dueDate:"2020-01-01",amount:"12.34"};
 $("invoice-form").handlers.submit({preventDefault(){}});await tick();assert.equal($("total-balance").textContent,"$112.34");
 await $("sign-out").onclick();await tick();assert($("workspace").classes.has("hidden"));assert.doesNotMatch($("draft-output").textContent,/One Customer/);
 authEvent("u2");await tick();assert.equal($("business-name").textContent,"Two");assert.equal($("total-balance").textContent,"$200.00");assert.doesNotMatch(text($("invoice-rows")),/New Test Customer|One Customer/);
 authEvent("u3");await tick();assert.equal($("business-name").textContent,"Create your first workspace");
 $("business-form").formValues={name:"Three"};$("business-form").handlers.submit({preventDefault(){},target:$("business-form")});await tick();assert.equal($("business-name").textContent,"Three");assert.equal($("total-balance").textContent,"$0.00");
 console.log("PASS: mocked sign-in, owner filtering, business creation, invoice insertion, sign-out clearing and account switch.");
})().catch(e=>{console.error(e);process.exitCode=1});
