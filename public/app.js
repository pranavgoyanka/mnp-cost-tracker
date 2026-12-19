(function(){
"use strict";
var openNotes={}, secOpen=false, editingLink=null;
var COLORS=["#d81b72","#f59e0b","#0e9f8e","#7c3aed","#ea580c","#2563eb","#c026d3","#16a34a"];
var WEDDING=new Date(2027,1,19,0,0,0);
var uid=function(){return Math.random().toString(36).slice(2,9);};

/* ---------- default structure ---------- */
var PHOTO_COLS=[{k:"name",l:"Name",t:"text"},{k:"cost",l:"Cost",t:"number"},{k:"people",l:"# of people",t:"number"},{k:"place",l:"Place from",t:"text"},{k:"services",l:"Services",t:"text"},{k:"socials",l:"Socials",t:"text"}];
var VENUE_COLS=[{k:"name",l:"Name",t:"text"},{k:"c2",l:"Cost / person (2 occupancy)",t:"number"},{k:"n2",l:"2-occupancy rooms used",t:"number"},{k:"c3",l:"Cost / person (3 occupancy)",t:"number"},{k:"n3",l:"3-occupancy rooms used",t:"number"},{k:"total",l:"Total cost",t:"calc",calc:[["c2","n2"],["c3","n3"]]}];
var MAKEUP_COLS=[{k:"name",l:"Name",t:"text"},{k:"cost",l:"Cost",t:"number"},{k:"team",l:"Team size",t:"number"},{k:"place",l:"Place from",t:"text"},{k:"services",l:"Services",t:"text"},{k:"socials",l:"Socials",t:"text"}];
function opts(n,names){var a=[];for(var i=0;i<n;i++)a.push({id:uid(),vals:{name:(names&&names[i])||""}});return a;}
function optTask(id,title,cols,n,names,doneText){return {id:id,type:"options",title:title,due:"",done:false,note:"",cols:cols,options:opts(n,names),pick:"",advance:null,doneText:doneText||""};}
function simple(id,title,doneText,extra){var t={id:id,type:"simple",title:title,due:"",done:false,note:"",doneText:doneText};for(var k in extra||{})t[k]=extra[k];return t;}
function checks(id,title,labels,doneText,extra){var t={id:id,type:"checks",title:title,due:"",note:"",doneText:doneText,checks:labels.map(function(l,i){return {id:id+"-c"+i,label:l,done:false};})};for(var k in extra||{})t[k]=extra[k];return t;}
function decor(id,title,doneText){return {id:id,type:"decor",title:title,due:"",done:false,note:"",doneText:doneText,expected:null,advPaid:"",advAmt:null,stalls:[]};}
var SCHED=function(){return {id:"schedule",label:"Schedule",url:""};};
var WHO=["Pragya","Manasvi"], CATS=["General","Mehndi","Sangeet","Haldi","Shaadi"], openStall={}, whoView="Pragya";
function todo(id,text,who){return {id:id,text:text||"",done:false,assignee:who||"",due:"",cost:null};}
function L(id,label,who,names,cost){return {id:id,label:label,who:who,cost:!!cost,items:names.map(function(n,i){return todo(id+i,n,who);})};}
function listTask(id,title,doneText,lists){return {id:id,type:"lists",title:title,due:"",done:false,note:"",doneText:doneText,lists:lists};}
function listCount(t){var n=0,d=0;(t.lists||[]).forEach(function(l){l.items.forEach(function(i){n++;if(i.done)d++;});});return [d,n];}
function listCost(t){var s=0;(t.lists||[]).forEach(function(l){l.items.forEach(function(i){s+=num(i.cost);});});return s;}
function whoSel(v,attr){return '<select class="in who" '+attr+' aria-label="Assign to"><option value="">Unassigned</option>'+WHO.concat(["Both"]).map(function(w){return '<option'+(v===w?' selected':'')+'>'+w+'</option>';}).join("")+'</select>';}
function todoRows(items,o){return items.map(function(x){return '<div class="todo'+(x.done?' on':'')+'" data-xid="'+x.id+'"><input type="checkbox" data-x="done" aria-label="Done"'+(x.done?' checked':'')+'><input class="in" data-x="text" placeholder="To-do" value="'+esc(x.text)+'">'+(o.fixed?'':whoSel(x.assignee,'data-x="assignee"'))+'<input class="in dd" type="date" data-x="due" aria-label="Due" value="'+esc(x.due||"")+'">'+xpill(x)+(o.cost?'<span class="cost-in"><span>\u20B9</span><input type="number" inputmode="decimal" min="0" step="any" data-x="cost" placeholder="Cost" value="'+(x.cost==null?"":esc(x.cost))+'"></span>':"")+'<button class="ibtn" type="button" data-act="delx" aria-label="Delete">'+ICON.del+'</button></div>';}).join("");}
function xpill(x){if(!x.due||x.done)return "";var s=status(x.due,false);return '<span class="pill '+s.c+'" data-xst>'+esc(s.l)+'</span>';}
function tdc(x){var a=x.todos||[];return a.filter(function(i){return i.done;}).length+"/"+a.length;}
function listOf(el,p){var h=el.closest("[data-own]"); if(!h)return null; var o=h.dataset.own; if(o==="page"){p.todos=p.todos||[];return p.todos;}
  var t=findTask(p,h.closest("[data-tid]").dataset.tid);
  if(o==="stall"){var s=t.stalls.filter(function(x){return x.id===h.dataset.sid;})[0];s.todos=s.todos||[];return s.todos;}
  return t.lists.filter(function(l){return l.id===h.dataset.lid;})[0].items;}
function xEdit(el,p){var ar=listOf(el,p); if(!ar)return; var row=el.closest("[data-xid]"), it=ar.filter(function(x){return x.id===row.dataset.xid;})[0]; if(!it)return;
  var k=el.dataset.x; it[k]=k==="done"?el.checked:val(el); if(k==="done")row.classList.toggle("on",el.checked);
  if(k==="done"||k==="due"){var op=row.querySelector("[data-xst]");if(op)op.remove();row.querySelector(".dd").insertAdjacentHTML("afterend",xpill(it));}
  save(p); derived();}
function mine(){var R=[];function ad(w,x,at,pid,due){R.push({w:w,x:x||"(untitled)",at:at,pid:pid,due:due||""});}
  Object.keys(pages).forEach(function(k){var p=pages[k];
    (p.todos||[]).forEach(function(i){if(i.assignee&&!i.done)ad(i.assignee,i.text,p.name,p.id,i.due);});
    (p.tasks||[]).forEach(function(t){
      if(t.assignee&&!taskDone(t)&&t.type!=="lists")ad(t.assignee,t.title,p.name,p.id,t.due);
      (t.lists||[]).forEach(function(l){l.items.forEach(function(i){if(i.assignee&&!i.done)ad(i.assignee,i.text,p.name+" \u00B7 "+t.title,p.id,i.due);});});
      (t.stalls||[]).forEach(function(s){(s.todos||[]).forEach(function(i){if(i.assignee&&!i.done)ad(i.assignee,i.text,p.name+" \u00B7 "+(s.name||"Stall"),p.id,i.due);});});});});
  return R;}
function eventPage(id,name,short,order,o){
  o=o||{};
  var tasks=[
    simple(id+"-1","Select "+short+" colours for outfit",short+" outfit colours selected"),
    checks(id+"-2","Finalize outfits",["Groom","Bride"],"Outfits finalized for groom and bride"),
    listTask(id+"-t","Outfit trials","Outfit trials done",[L(id+"-tb","Bride","Pragya",o.tb||["Trial 1","Final fitting"]),L(id+"-tg","Groom","Manasvi",o.tg||["Trial 1","Final fitting"])]),
    simple(id+"-3","Decide colour theme for "+short,short+" colour theme decided"),
    simple(id+"-4","Ideate d\u00E9cor ideas","D\u00E9cor ideas ideated"),
    decor(id+"-5","Lock in D\u00E9cor ideas","D\u00E9cor ideas locked in")];
  if(o.artists)tasks.push(optTask(id+"-a","Finalize mehndi artists",PHOTO_COLS,2,null,"Mehndi artist finalized"));
  if(o.games)tasks.push(simple(id+"-g","Finalize games","Games finalized"));
  tasks.push(simple(id+"-m","Finalize menu","Menu finalized"));
  return {id:id,name:name,order:order,kind:"tasks",links:[SCHED()],tasks:tasks};
}
var DEFAULTS=[
 {id:"venue",name:"Venue",order:0,kind:"tasks",links:[{id:"rooms",label:"Room allotment",url:""},SCHED()],tasks:[optTask("venue-1","Finalize venue",VENUE_COLS,3,["Royal Ark","Secondary Hotel","Third Hotel"],"Venue finalized")]},
 {id:"photography",name:"Photography",order:1,kind:"tasks",tasks:[
   optTask("ph-1","Finalize photographer",PHOTO_COLS,2,null,"Photographer finalized"),
   simple("ph-2","Ideate wedding photography ideas","Wedding photography ideas finalized"),
   checks("ph-3","Finalize and lock in",["Mehndi","Sangeet","Haldi","Shaadi"],"Final ideas locked-in and discussed",{supersedes:"ph-2"})]},
 {id:"makeup",name:"Make-up",order:2,kind:"hub",children:["makeup-bride","makeup-rest"],tasks:[]},
 {id:"makeup-bride",name:"Bride make-up",parent:"makeup",order:0,kind:"tasks",tasks:[optTask("mb-1","Finalize bride make-up artist",MAKEUP_COLS,2,null,"Bride make-up artist finalized")].concat(["Mehndi","Sangeet","Haldi","Shaadi"].map(function(e,i){return listTask("mb-l"+i,e+" look: things to buy",e+" look items bought",[L("mb-l"+i+"x","Buy list","Pragya",["Jewellery","Hair accessories","Shoes","Bag / potli","Other accessories"],true)]);}))},
 {id:"makeup-rest",name:"Make-up for the rest",parent:"makeup",order:1,kind:"tasks",tasks:[optTask("mr-1","Finalize make-up artist for the rest",MAKEUP_COLS,2,null,"Make-up artist finalized")]},
 eventPage("mehndi","Mehndi","Mehndi",3,{artists:1}),
 eventPage("sangeet","Sangeet","Sangeet",4),
 eventPage("haldi","Haldi","Haldi",5,{games:1}),
 eventPage("wedding","Shaadi","Shaadi",6,{tb:["Shaadi outfit trial","Phere outfit trial","Vidai outfit trial","Final fitting"],tg:["Shaadi outfit trial","Final fitting"]}),
 {id:"shopping",name:"Miscellaneous",order:7,kind:"tasks",shop:1,links:[],tasks:[]}
];
var DEFMAP={}; DEFAULTS.forEach(function(d){DEFMAP[d.id]=d;});
function norm(p){
  p.tasks=p.tasks||[]; if(p.id==="haldi")p.tasks=p.tasks.filter(function(t){return t.id!=="haldi-a";}); if(p.id==="makeup-bride")p.tasks=p.tasks.filter(function(t){return t.id!=="mb-l4"&&t.id!=="mb-l5";});
  if(p.id==="wedding"&&p.name==="Wedding")p.name="Shaadi"; if(p.id==="shopping")p.name="Miscellaneous";
  var d=DEFMAP[p.id];
  if(d){
    if(!p.links)p.links=JSON.parse(JSON.stringify(d.links||[]));
    if(d.shop)p.shop=1;
    var have={}; p.tasks.forEach(function(t){have[t.id]=t;});
    var seq=[]; d.tasks.forEach(function(dt){seq.push(have[dt.id]||JSON.parse(JSON.stringify(dt)));delete have[dt.id];});
    p.tasks.forEach(function(t){if(have[t.id])seq.push(t);});
    p.tasks=seq;
  }
  p.links=p.links||[]; p.order=p.order==null?0:p.order; p.subs=p.subs||[]; p.todos=p.todos||[]; p.todos.forEach(function(i){i.id=i.id||uid();});
  p.tasks.forEach(function(t){t.id=t.id||uid();t.note=t.note||"";t.due=t.due||"";
    (t.options||[]).forEach(function(o){o.id=o.id||uid();o.vals=o.vals||{};});
    (t.checks||[]).forEach(function(c){c.id=c.id||uid();});
    (t.lists||[]).forEach(function(l){l.items.forEach(function(i){i.id=i.id||uid();});});
    if(t.type==="decor"){t.stalls=t.stalls||[];t.stalls.forEach(function(x){x.id=x.id||uid();x.todos=x.todos||[];x.todos.forEach(function(i){i.id=i.id||uid();});});}});
  return p;
}
var pages={}; DEFAULTS.forEach(function(p){pages[p.id]=norm(JSON.parse(JSON.stringify(p)));});

/* ---------- helpers ---------- */
var $=function(s,r){return (r||document).querySelector(s);}, $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));};
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
var nf=new Intl.NumberFormat("en-IN",{maximumFractionDigits:2});
function money(n){return "₹"+nf.format(n||0);}
function num(v){return (v===""||v==null||isNaN(+v))?0:+v;}
function today(){var d=new Date();return new Date(d.getFullYear(),d.getMonth(),d.getDate());}
function daysTo(due){if(!due)return null;var p=due.split("-");return Math.round((new Date(+p[0],+p[1]-1,+p[2])-today())/86400000);}
var WIN=14; try{var w=+localStorage.getItem("wm-win");if(w)WIN=w;}catch(e){}
function status(due,done){
  if(done)return {c:"ok",l:"Done",k:"done"};
  var d=daysTo(due); if(d===null)return {c:"",l:"No deadline",k:"none"};
  if(d<0)return {c:"bad",l:"Overdue "+(-d)+"d",k:"over"};
  if(d===0)return {c:"warn",l:"Due today",k:"soon"};
  return {c:d<=WIN?"warn":"",l:d+" day"+(d>1?"s":"")+" to go",k:d<=WIN?"soon":"later"};
}
function dueText(due){var d=daysTo(due);if(d===null)return "no deadline set";if(d<0)return "overdue by "+(-d)+" day"+(d<-1?"s":"");if(d===0)return "due today";return "due in "+d+" day"+(d>1?"s":"");}
function toast(m){var t=$("#toast");t.textContent=m;t.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(function(){t.hidden=true;},2200);}
var ICON={
 note:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>',
 cal:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
 edit:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4"/></svg>',
 del:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>'
};

/* ---------- task math ---------- */
function taskDone(t){if(t.type==="lists"){var c=listCount(t);return c[1]>0&&c[0]===c[1];}return t.type==="checks"?(t.checks.length>0&&t.checks.every(function(c){return c.done;})):!!t.done;}
function optCost(t,o){
  var calc=t.cols.filter(function(c){return c.t==="calc";});
  if(calc.length)return calc[0].calc.reduce(function(s,pr){return s+num(o.vals[pr[0]])*num(o.vals[pr[1]]);},0);
  return num(o.vals.cost);
}
function pickOpt(t){return (t.options||[]).filter(function(o){return o.id===t.pick;})[0];}
function pickIdx(t){var i=-1;(t.options||[]).forEach(function(o,k){if(o.id===t.pick)i=k;});return i;}
function stallsTotal(t){return (t.stalls||[]).reduce(function(a,x){return a+num(x.cost);},0);}
function taskCost(t){
  if(t.type==="options"){var o=pickOpt(t);return o?optCost(t,o):0;}
  if(t.type==="decor")return num(t.expected)+stallsTotal(t);
  if(t.type==="extra")return num(t.cost);
  if(t.type==="lists")return listCost(t);
  return 0;
}
function taskAdv(t){
  if(t.type==="options")return num(t.advance);
  if(t.type==="decor")return t.advPaid==="yes"?num(t.advAmt):0;
  return 0;
}
function leaves(p){ // pages whose tasks count
  if(p.kind==="hub")return p.children.map(function(id){return pages[id];}).filter(Boolean);
  return [p];
}
function todoCount(q){var d=0,n=0;function a(r){(r||[]).forEach(function(i){n++;if(i.done)d++;});}a(q.todos);(q.tasks||[]).forEach(function(t){(t.lists||[]).forEach(function(l){a(l.items);});(t.stalls||[]).forEach(function(s){a(s.todos);});});return [d,n];}
function stats(p){var s=stats0(p);leaves(p).forEach(function(q){var c=todoCount(q);s.td+=c[1];s.tdDone+=c[0];});return s;}
function stats0(p){
  var s={total:0,done:0,soon:0,over:0,cost:0,adv:0,td:0,tdDone:0,pending:[]};
  leaves(p).forEach(function(q){q.tasks.forEach(function(t){
    s.total++; var d=taskDone(t), st=status(t.due,d);
    if(d)s.done++; else {s.pending.push((p.kind==="hub"?q.name+": ":"")+t.title); if(st.k==="over")s.over++; else if(st.k==="soon")s.soon++;}
    s.cost+=taskCost(t); s.adv+=taskAdv(t);
  });});
  return s;
}
function nextDue(p){
  var best=null; leaves(p).forEach(function(q){q.tasks.forEach(function(t){if(!taskDone(t)&&t.due&&(best===null||t.due<best))best=t.due;});});
  return best;
}
function tops(){return Object.keys(pages).map(function(k){return pages[k];}).filter(function(p){return !p.parent;}).sort(function(a,b){return a.order-b.order;});}
function optSummary(t){
  var o=pickOpt(t);
  if(!o)return t.title+": no final pick yet · Total cost "+money(0)+" · Advance paid "+money(num(t.advance));
  var nm=o.vals.name||("Option "+(pickIdx(t)+1));
  return t.title+": Final pick is "+nm+" · Total cost "+money(optCost(t,o))+" · Advance paid "+money(num(t.advance));
}
function summaryLines(p){
  var L=[], skip={};
  p.tasks.forEach(function(t){if(t.supersedes&&taskDone(t))skip[t.supersedes]=1;});
  p.tasks.forEach(function(t){
    if(skip[t.id])return;
    var d=taskDone(t);
    if(t.type==="options"){L.push({c:o2c(t),x:optSummary(t)});return;}
    if(t.type==="extra"){L.push({c:d?"ok":"",x:d?(t.title||"Task")+" done":(t.title||"Task")+": "+dueText(t.due)});return;}
    var x;
    if(d)x=t.doneText||(t.title+" done");
    else{x=t.title+": "+dueText(t.due); if(t.type==="checks"){x+=" ("+t.checks.filter(function(c){return c.done;}).length+"/"+t.checks.length+" done)";} if(t.type==="lists"){var lc=listCount(t);x+=" ("+lc[0]+"/"+lc[1]+" done)";}}
    if(t.type==="decor"){if((t.stalls||[]).length)x+=" · Stalls: "+t.stalls.length+" ("+money(stallsTotal(t))+")";x+=" · Expected cost "+money(num(t.expected))+" · Advance paid "+(t.advPaid==="yes"?money(num(t.advAmt)):(t.advPaid==="no"?"none":"not answered"));}
    var st=status(t.due,d);
    L.push({c:d?"ok":(st.k==="over"?"bad":(st.k==="soon"?"warn":"")),x:x});
  });
  return L;
}
function o2c(t){return taskDone(t)?"ok":(pickOpt(t)?"warn":"");}

/* ---------- persistence (shared storage via /api/data, see boot.js) ---------- */
var dbReady=false, dbc=null, mode="pending", dirty={}, timers={}, inflight={}, again={}, LS="wm2-pages", fails=0, unsub=null;
function setSync(t,bad){var s=$("#sync");if(!s)return;s.textContent=t;s.classList.toggle("bad",!!bad);}
function persistLocal(){try{localStorage.setItem(LS,JSON.stringify(pages));}catch(e){}}
function resetPages(){pages={};DEFAULTS.forEach(function(p){pages[p.id]=norm(JSON.parse(JSON.stringify(p)));});}
function write(id){
  if(inflight[id]){again[id]=true;return;}
  var p=pages[id]; if(!p||!dbc)return;
  inflight[id]=true; again[id]=false;
  dbc.doc("wm2/"+id).set(JSON.parse(JSON.stringify(p))).then(function(){
    inflight[id]=false; fails=0;
    if(again[id]){write(id);return;}
    delete dirty[id];
    setSync(Object.keys(dirty).length?"Saving…":"All changes saved");
  },function(err){
    inflight[id]=false; fails++;
    try{console.error("Save failed for",id,err);}catch(e){}
    setSync("Not saved – retrying",true);
    if(fails===1||fails%5===0)toast("Could not save: "+((err&&err.message)||err));
    clearTimeout(timers[id]); timers[id]=setTimeout(function(){write(id);},Math.min(30000,2000*fails));
  });
}
function save(p){
  if(mode==="pending"||(mode==="db"&&!dbReady)){toast("Still connecting – that change was not saved");return;}
  if(mode==="db"){dirty[p.id]=true;clearTimeout(timers[p.id]);setSync("Saving…");timers[p.id]=setTimeout(function(){write(p.id);},600);return;}
  persistLocal(); setSync("Saved on this device only",true);
}
function applyDoc(id,data){
  if(dirty[id]||inflight[id]||!data||!pages[id])return false;
  data=JSON.parse(JSON.stringify(data)); data.id=id; var n=norm(data);
  if(JSON.stringify(pages[id])===JSON.stringify(n))return false;
  pages[id]=n; return true;
}
var needRender=false;
function maybeRender(){
  var a=document.activeElement;
  if(a&&$("#main").contains(a)&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)){needRender=true;return;}
  render();
}
function startLocal(reason){
  if(mode!=="pending")return;
  mode="local";
  try{var raw=JSON.parse(localStorage.getItem(LS)||"null");if(raw)Object.keys(raw).forEach(function(k){if(pages[k])pages[k]=norm(raw[k]);});}catch(e){}
  setSync("Saved on this device only",true);
  toast(reason+" – changes will only be saved on this device");
  render();
}
function startDb(db){
  var wasLocal=mode==="local";
  if(wasLocal)resetPages();
  dbc=db; mode="db"; dbReady=false; setSync("Loading shared data…");
  unsub=db.collection("wm2").onSnapshot(function(snap){
    var ch=false; snap.docs.forEach(function(d){if(applyDoc(d.id,d.data()))ch=true;});
    if(!snap.metadata.fromCache){
      if(!dbReady){dbReady=true;ch=true;if(wasLocal)toast("Connected – now showing shared data");}
      if(!Object.keys(dirty).length)setSync("All changes saved");
    }
    if(ch)maybeRender();
  },function(err){
    try{console.error("Load failed",err);}catch(e){}
    setSync("Could not load shared data",true);
    toast("Could not load shared data: "+((err&&err.message)||err));
  });
}
(function init(){
  var store=window.wmStore;
  if(!store){startLocal("Shared storage isn't available here");return;}
  setSync("Connecting…");
  var to=setTimeout(function(){if(mode==="pending"){setSync("Still connecting…",true);toast("Still connecting to shared storage – please wait");}},15000);
  store.connect().then(function(db){
    clearTimeout(to);
    if(db)startDb(db); else startLocal("Shared storage unavailable");
  },function(e){clearTimeout(to);try{console.error(e);}catch(x){}startLocal("Couldn't connect to shared storage");});
  window.addEventListener("beforeunload",function(e){if(Object.keys(dirty).length){e.preventDefault();e.returnValue="";}});
})();

/* ---------- views ---------- */
function sheetOf(){
  var h=location.hash.replace(/^#/,""); if(h.indexOf("sheet-")!==0)return null;
  var ks=Object.keys(pages); for(var i=0;i<ks.length;i++){var p=pages[ks[i]];for(var j=0;j<(p.links||[]).length;j++){if("sheet-"+p.id+"-"+p.links[j].id===h)return {p:p,l:p.links[j]};}}
  return null;
}
function route(){var sh=sheetOf();if(sh)return sh.p.id;var h=location.hash.replace(/^#/,"");return pages[h]?h:"";}
function colorOf(p){var i=tops().indexOf(p);return COLORS[(i<0?0:i)%COLORS.length];}
function renderMenu(r){
  var dv=dueOf();
  var h='<a href="#" '+(r===""&&!dv?'aria-current="page"':"")+'><span class="dot" style="--c:#2d1236"></span>Home</a>'+
    '<a href="#due" '+(dv?'aria-current="page"':"")+'><span class="dot" style="--c:#a85200"></span>Due tasks</a>';
  tops().forEach(function(p){
    h+='<a href="#'+p.id+'" '+(p.id===r?'aria-current="page"':"")+'><span class="dot" style="--c:'+colorOf(p)+'"></span>'+esc(p.name)+'</a>';
    (p.children||[]).forEach(function(id){var c=pages[id];if(c)h+='<a class="sub" href="#'+id+'" '+(id===r?'aria-current="page"':"")+'>'+esc(c.name)+'</a>';});
  });
  $("#menu").innerHTML=h;
}
function closeMenu(){$("#menu").hidden=true;$("#menuBtn").setAttribute("aria-expanded","false");}
function tile(cls,k,v,s,key,skey,href){var tg=href?'a':'div';return '<'+tg+' class="tile '+cls+(href?' link':'')+'"'+(href?' href="'+href+'"':'')+'><div class="k">'+k+(href?' <span class="go" aria-hidden="true">›</span>':'')+'</div><div class="v" data-t="'+key+'">'+v+'</div><div class="s'+(skey==="adv"?" adv":"")+'" '+(skey?'data-t="'+skey+'"':"")+'>'+s+'</div></'+tg+'>';}
function tilesHTML(s,label,extra,links){
  return (extra||"")+tile("ok","Completed tasks",s.done+" / "+s.total,label,"done")+
   tile("warn","Approaching tasks",s.approach!=null?s.approach:s.soon,"due within <span data-t=\"win\">"+WIN+"</span> days","soon",null,links?"#due-soon":null)+
   tile("pend","To-dos",s.tdDone+" / "+s.td,(s.td-s.tdDone)+" pending","td","tdp")+
   tile("bad","Overdue",s.over,"not done, past deadline","over",null,links?"#due-over":null)+
   tile("money",extra?"Total cost till now":"Total cost",money(s.cost),"Advance paid "+money(s.adv),"cost","adv");
}
function fmtDate(d){var p=d.split("-");return new Date(+p[0],+p[1]-1,+p[2]).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"});}

function renderHome(){
  var list=tops(), all={total:0,done:0,soon:0,over:0,cost:0,adv:0,td:0,tdDone:0}, secs=[], cnt=0;
  list.forEach(function(p){var s=stats(p);all.total+=s.total;all.done+=s.done;all.soon+=s.soon;all.over+=s.over;all.cost+=s.cost;all.adv+=s.adv;all.td+=s.td;all.tdDone+=s.tdDone;if(s.total)cnt++;if(s.pending.length)secs.push({p:p,s:s});});
  var h='<section class="hero"><div><div class="lbl">Wedding day · 19 February 2027</div><h1>Wedding Masterfile</h1><p class="lead" id="cdlead"></p></div>'+
    '<div class="cd" role="timer" aria-label="Countdown to the wedding"><div><b data-cd="d">0</b><span>Days</span></div><div><b data-cd="h">0</b><span>Hours</span></div><div><b data-cd="m">0</b><span>Minutes</span></div><div><b data-cd="s">0</b><span>Seconds</span></div></div></section>';
  h+='<div class="tiles five">'+tilesHTML(all,"tasks across all sections"," ",true)+'</div>';
  var ml=mine();
  h+='<section class="panel"><div class="panel-h"><h2>Assigned to</h2><span class="links">'+WHO.map(function(w){return '<button type="button" class="btn'+(whoView===w?" primary":"")+'" data-act="who" data-w="'+w+'">'+w+' ('+ml.filter(function(x){return x.w===w||x.w==="Both";}).length+')</button>';}).join("")+'</span></div><div class="secs">'+(function(){var g={},r=[];ml.filter(function(x){return x.w===whoView||x.w==="Both";}).forEach(function(x){var tp=pages[x.pid].parent||x.pid;g[tp]=g[tp]||{pid:tp,n:0,o:0};g[tp].n++;if(x.due&&status(x.due,false).k==="over")g[tp].o++;});r=tops().filter(function(p){return g[p.id];}).map(function(p){return g[p.id];});return r.length?r.map(function(x){return '<a href="#'+x.pid+'"><b>'+esc(pages[x.pid].name)+'</b><span class="pill '+(x.o?"bad":"warn")+'">'+x.n+' pending'+(x.o?' \u00B7 '+x.o+' overdue':'')+'</span></a>';}).join(""):'<div class="empty">Nothing open for '+whoView+'.</div>';})()+'</div></section>';
  h+='<section><div class="panel-h"><h2>Sections</h2></div><div class="grid">';
  list.forEach(function(p){
    var s=stats(p), nd=nextDue(p), pct=s.total?Math.round(s.done/s.total*100):0;
    h+='<a class="card'+(s.total&&!s.pending.length?" is-done":"")+'" href="#'+p.id+'" style="--c:'+colorOf(p)+'"><div class="head"><span class="av">'+esc(p.name.charAt(0))+'</span><span class="nm">'+esc(p.name)+'</span></div>'+
     '<div class="nd">'+(!s.total?"No tasks yet":s.pending.length===0?"All tasks done":'Next deadline on: <b>'+(nd?esc(fmtDate(nd)):"not set")+'</b>')+'</div>'+
     '<div class="nd"><b>'+s.pending.length+'</b> tasks pending \u00B7 <b>'+s.td+'</b> to-dos ('+(s.td-s.tdDone)+' pending)</div>'+
     '<div class="bar" title="'+pct+'% done"><i style="width:'+pct+'%"></i></div>'+
     '<div class="mini"><span><b>'+s.done+'/'+s.total+'</b>Completed</span><span><b>'+s.soon+'</b>Approaching</span><span><b>'+s.over+'</b>Overdue</span></div>'+
     '<div class="costbox"><span class="cl">Total cost till now</span><span class="cbig">'+money(s.cost)+'</span><span class="csm">Advance paid '+money(s.adv)+'</span></div></a>';
  });
  h+='</div></section>';
  $("#main").innerHTML=h; tick();
}
/* ---------- due tasks, sorted by deadline ---------- */
var DUE_VIEWS={"due":"all","due-soon":"soon","due-over":"over"}, focusTask=null;
function dueOf(){return DUE_VIEWS[location.hash.replace(/^#/,"")]||null;}
function dueTasks(){ // every unfinished task with a deadline, earliest first
  var R=[];
  tops().forEach(function(tp){leaves(tp).forEach(function(q){q.tasks.forEach(function(t){
    if(!t.due||taskDone(t))return;
    var sub=q.shop&&t.sub?(q.subs.filter(function(g){return g.id===t.sub;})[0]||{}).name:"";
    R.push({t:t,q:q,tp:tp,k:status(t.due,false).k,where:(q.parent?pages[q.parent].name+" · "+q.name:q.name)+(sub?" · "+sub:"")});
  });});});
  return R.sort(function(a,b){return a.t.due<b.t.due?-1:a.t.due>b.t.due?1:0;}); // stable: section order breaks ties
}
function renderDue(view){
  var all=dueTasks(), by={over:[],soon:[],later:[]};
  all.forEach(function(x){(by[x.k]||by.later).push(x);});
  var nodl=0; tops().forEach(function(tp){leaves(tp).forEach(function(q){q.tasks.forEach(function(t){if(!t.due&&!taskDone(t))nodl++;});});});
  var chip=function(hash,label,n,v){return '<a class="btn'+(view===v?" primary":"")+'" href="#'+hash+'">'+label+' ('+n+')</a>';};
  var h='<div><a class="crumb" href="#">← Home</a><h1 style="margin-top:4px">Due tasks</h1><p class="lead">Unfinished tasks with a deadline, earliest first. Tap a task to open it.</p></div>';
  h+='<div class="links">'+chip("due-over","Overdue",by.over.length,"over")+chip("due-soon","Approaching",by.soon.length,"soon")+chip("due","All with deadlines",all.length,"all")+'</div>';
  var groups=view==="all"?[["over","Overdue"],["soon","Approaching · due within "+WIN+" days"],["later","Later"]]:[[view,view==="over"?"Overdue":"Approaching · due within "+WIN+" days"]];
  groups.forEach(function(g){
    var L=by[g[0]]; if(view==="all"&&!L.length)return;
    h+='<section class="panel"><div class="panel-h"><h2>'+g[1]+'</h2></div><div class="due-list">'+(L.length?L.map(function(x){
      var st=status(x.t.due,false), who=x.t.type==="lists"?"":(x.t.assignee||"");
      return '<a class="due-row" href="#'+x.q.id+'" data-focus="'+x.t.id+'" style="--c:'+colorOf(x.tp)+'">'+
        '<span class="due-date"><b>'+esc(fmtDate(x.t.due).replace(/ \d{4}$/,""))+'</b><small>'+x.t.due.slice(0,4)+'</small></span>'+
        '<span class="due-main"><b>'+esc(x.t.title||"(untitled task)")+'</b><small><i class="dot"></i>'+esc(x.where)+(who?' · '+esc(who):'')+'</small></span>'+
        '<span class="pill '+st.c+'">'+esc(st.l)+'</span></a>';
    }).join(""):'<div class="empty">'+(g[0]==="over"?"Nothing overdue.":"Nothing due in the next "+WIN+" days.")+'</div>')+'</div></section>';
  });
  if(view==="all"&&!all.length)h+='<section class="panel"><div class="empty">No unfinished tasks have a deadline yet.</div></section>';
  if(nodl)h+='<p class="hint">'+nodl+' unfinished task'+(nodl>1?"s have":" has")+' no deadline and '+(nodl>1?"aren't":"isn't")+' listed here.</p>';
  $("#main").innerHTML=h;
}
function showFocus(){
  if(!focusTask)return false; var el=$('[data-tid="'+focusTask+'"]'); focusTask=null; if(!el)return false;
  el.scrollIntoView({block:"center"}); el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
  return true;
}
document.addEventListener("click",function(e){var a=e.target.closest("[data-focus]");if(a)focusTask=a.dataset.focus;},true);

function tick(){
  var els=$$("[data-cd]"); if(!els.length)return;
  var ms=WEDDING-new Date(), over=ms<=0; if(over)ms=0;
  var v={d:Math.floor(ms/864e5),h:Math.floor(ms/36e5)%24,m:Math.floor(ms/6e4)%60,s:Math.floor(ms/1e3)%60};
  els.forEach(function(e){var k=e.dataset.cd;e.textContent=k==="d"?v.d:String(v[k]).padStart(2,"0");});
  var l=$("#cdlead"); if(l)l.textContent=over?"The big day is here. Congratulations!":v.d+" days to go until the wedding.";
}
setInterval(tick,1000);

function optTable(t){
  var h='<div class="tbl-wrap"><table><thead><tr>'+t.cols.map(function(c){return '<th class="'+(c.t==="number"||c.t==="calc"?"num":"")+'">'+esc(c.l)+'</th>';}).join("")+'<th>Final choice</th><th></th></tr></thead><tbody>';
  t.options.forEach(function(o){
    h+='<tr data-oid="'+o.id+'">'+t.cols.map(function(c){
      if(c.t==="calc")return '<td class="calc" data-calc>'+money(optCost(t,o))+'</td>';
      return '<td class="'+(c.t==="number"?"num":"")+'"><input class="in" data-of="'+c.k+'" type="'+(c.t==="number"?"number":"text")+'" '+(c.t==="number"?'inputmode="decimal" step="any"':"")+' value="'+esc(o.vals[c.k]==null?"":o.vals[c.k])+'" aria-label="'+esc(c.l)+'" '+(c.k==="name"?'placeholder="Name"':"")+'></td>';
    }).join("")+'<td class="pk"><input type="radio" name="pick-'+t.id+'" data-pick="'+o.id+'" aria-label="Select as final choice"'+(t.pick===o.id?" checked":"")+'></td>'+
    '<td><button class="ibtn" type="button" data-act="delopt" aria-label="Delete option">'+ICON.del+'</button></td></tr>';
  });
  return h+'</tbody></table></div>';
}
function taskCard(t,i,shop){
  var d=taskDone(t), st=status(t.due,d), extra=t.type==="extra", ck=t.type==="checks";
  var h='<div class="tcard'+(d?" is-done":"")+'" data-tid="'+t.id+'"><div class="th">'+
   (extra?"":'<span class="tnum">'+(i+1)+'</span>')+
   '<input class="chk" type="checkbox" data-f="done" aria-label="Mark task done"'+(d?" checked":"")+(ck||t.type==="lists"?' disabled title="Completes when every item is ticked"':"")+'>'+
   (extra?'<input class="in ttl" data-f="title" placeholder="Task name" value="'+esc(t.title)+'" aria-label="Task name">':'<h3 class="ttl">'+esc(t.title)+'</h3>')+
   (t.type==="lists"?"":whoSel(t.assignee,'data-f="assignee"'))+
   '<button class="datebtn'+(t.due?"":" empty")+'" type="button" data-act="date" aria-label="Pick deadline from calendar">'+ICON.cal+'<span class="dt">'+(t.due?esc(fmtDate(t.due)):"Set deadline")+'</span></button>'+
   '<span class="pill '+st.c+'" data-st>'+esc(st.l)+'</span>'+
   '<button class="ibtn b-note'+(t.note?" has":"")+'" type="button" data-act="note" aria-label="Comments" aria-expanded="'+(!!openNotes[t.id])+'">'+ICON.note+'</button>'+
   (extra?'<button class="ibtn" type="button" data-act="deltask" aria-label="Delete task">'+ICON.del+'</button>':"")+'</div>';
  if(t.type==="options"){
    h+=optTable(t)+'<div class="foot ctr row2" style="margin:0"><button class="btn" type="button" data-act="addopt">+ Add option</button></div>'+
     '<div class="row2 ctr"><label class="fld"><span>Advance paid</span><span class="cost-in"><span>₹</span><input type="number" inputmode="decimal" min="0" step="any" data-f="advance" value="'+(t.advance==null?"":esc(t.advance))+'" placeholder="0"></span></label></div>'+
     '<div class="osum" data-osum></div>';
  }
  if(ck){
    h+='<div class="checks">'+t.checks.map(function(c){return '<label class="ck'+(c.done?" on":"")+'"><input type="checkbox" data-cid="'+c.id+'"'+(c.done?" checked":"")+'><span>'+esc(c.label)+'</span></label>';}).join("")+'</div>';
  }
  if(t.type==="decor"){
    h+='<div class="row2"><label class="fld"><span>Expected cost</span><span class="cost-in"><span>₹</span><input type="number" inputmode="decimal" min="0" step="any" data-f="expected" value="'+(t.expected==null?"":esc(t.expected))+'" placeholder="0"></span></label>'+
     '<label class="fld"><span>Advance paid?</span><select class="in" data-f="advPaid"><option value="">Select…</option><option value="yes"'+(t.advPaid==="yes"?" selected":"")+'>Yes</option><option value="no"'+(t.advPaid==="no"?" selected":"")+'>No</option></select></label>'+
     '<label class="fld" data-advamt '+(t.advPaid==="yes"?"":"hidden")+'><span>Advance amount</span><span class="cost-in"><span>₹</span><input type="number" inputmode="decimal" min="0" step="any" data-f="advAmt" value="'+(t.advAmt==null?"":esc(t.advAmt))+'" placeholder="0"></span></label></div>'+
     '<div class="stalls"><h4>Stalls</h4>'+(t.stalls.length?t.stalls.map(function(x){return '<div class="stall" data-sid="'+x.id+'"><input class="in" data-sf="name" placeholder="Stall (e.g. Chaat counter)" value="'+esc(x.name||"")+'" aria-label="Stall name"><span class="cost-in"><span>\u20B9</span><input type="number" inputmode="decimal" min="0" step="any" data-sf="cost" value="'+(x.cost==null?"":esc(x.cost))+'" placeholder="Cost" aria-label="Stall cost"></span><span class="sbtns"><button class="ibtn" type="button" data-act="delstall" aria-label="Delete stall">'+ICON.del+'</button></span></div>'+'<div class="stalls" data-own="stall" data-sid="'+x.id+'" style="margin-left:12px;background:var(--surface)"><div class="hint">To-dos for this stall</div>'+todoRows(x.todos||[],{})+'<div class="row2"><button class="btn" type="button" data-act="addx">+ Add to-do</button></div></div>';}).join(""):'<div class="hint">No stalls added yet.</div>')+
     '<div class="row2"><button class="btn" type="button" data-act="addstall">+ Add stall</button><span class="stall-tot" data-stallt></span></div></div>';
  }
  if(t.type==="lists"){h+=t.lists.map(function(l){return '<div class="stalls" data-own="task" data-lid="'+l.id+'"><h4>'+esc(l.label)+'</h4>'+todoRows(l.items,{cost:l.cost,fixed:!l.cost})+'<div class="row2"><button class="btn" type="button" data-act="addx">+ Add</button></div></div>';}).join("");}
  if(extra){
    h+='<div class="row2">'+(shop?'<label class="fld"><span>For</span><select class="in" data-f="cat">'+CATS.map(function(c){return '<option'+((t.cat||"General")===c?' selected':'')+'>'+c+'</option>';}).join("")+'</select></label>':"")+'<label class="fld"><span>Cost</span><span class="cost-in"><span>₹</span><input type="number" inputmode="decimal" min="0" step="any" data-f="cost" value="'+(t.cost==null?"":esc(t.cost))+'" placeholder="0"></span></label></div>';
  }
  h+='<div class="note" '+(openNotes[t.id]?"":"hidden")+'><textarea class="in" data-f="note" placeholder="Comments…" aria-label="Comments">'+esc(t.note)+'</textarea></div></div>';
  return h;
}
function renderHub(p){
  var s=stats(p);
  var h='<div><a class="crumb" href="#">← All sections</a><h1 style="margin-top:4px">'+esc(p.name)+'</h1><p class="lead">Choose which make-up you want to work on. Overall numbers cover both.</p></div>';
  h+='<div class="tiles">'+tilesHTML(s,"tasks in both make-up views")+'</div>';
  h+='<section><div class="panel-h"><h2>Make-up options</h2></div><div class="grid">';
  p.children.forEach(function(id){
    var c=pages[id], cs=stats(c), t=c.tasks[0], o=pickOpt(t), nm=o?(o.vals.name||("Option "+(pickIdx(t)+1))):"Not selected yet";
    var st=status(t.due,taskDone(t));
    h+='<a class="card" href="#'+c.id+'"><div class="row"><span class="nm">'+esc(c.name)+'</span><span class="pill '+st.c+'">'+esc(st.l)+'</span></div>'+
     '<div><span class="lead" style="margin:0;font-size:12px">FINAL PICK</span><div style="font-weight:600">'+esc(nm)+'</div></div>'+
     '<div class="row"><span class="lead" style="margin:0;font-size:13px">Total cost<br>Advance paid</span><span class="cost" style="text-align:right">'+money(cs.cost)+'<br><span style="font-weight:500;color:var(--muted)">'+money(cs.adv)+'</span></span></div></a>';
  });
  h+='</div></section>';
  $("#main").innerHTML=h;
}
function lkEdit(l){
  return '<div class="lkedit"><label class="fld"><span>Spreadsheet link for "'+esc(l.label)+'"</span><input class="in" id="lkurl" type="url" placeholder="https://docs.google.com/spreadsheets/..." value="'+esc(l.url||"")+'"></label><button class="btn primary" type="button" data-act="savelink">Save link</button><button class="btn" type="button" data-act="cancellink">Cancel</button><span class="hint" id="lkerr">Paste the share link of your sheet. Leave empty to remove.</span></div>';
}
function linksHTML(p){
  if(!p.links||!p.links.length)return "";
  var h='<div class="links">'+p.links.map(function(l){
    var ok=/^https:\/\//i.test(l.url||"");
    return '<span class="lk">'+(ok?'<a class="linkbtn" href="'+esc(l.url)+'" target="_blank" rel="noopener noreferrer">'+esc(l.label)+'</a>':'<a class="linkbtn" href="#sheet-'+p.id+'-'+l.id+'">'+esc(l.label)+'</a>')+'<button class="ibtn" type="button" data-act="editlink" data-lid="'+l.id+'" aria-label="Set spreadsheet link for '+esc(l.label)+'" title="Set spreadsheet link">'+ICON.edit+'</button></span>';
  }).join("")+'</div>';
  if(editingLink){var l=p.links.filter(function(x){return x.id===editingLink;})[0]; if(l)h+=lkEdit(l);}
  return h;
}
function renderSheet(sh){
  var p=sh.p,l=sh.l, ok=/^https:\/\//i.test(l.url||"");
  var h='<div><a class="crumb" href="#'+p.id+'">\u2190 '+esc(p.name)+'</a><h1 style="margin-top:4px">'+esc(p.name)+' \u00B7 '+esc(l.label)+'</h1></div>';
  h+='<section class="panel blank">'+(ok?
    '<p class="lead" style="margin:0 0 12px">Your spreadsheet is linked.</p><div class="links"><span class="lk"><a class="linkbtn" href="'+esc(l.url)+'" target="_blank" rel="noopener noreferrer">Open '+esc(l.label)+' spreadsheet \u2197</a></span></div>':
    '<p class="lead" style="margin:0">This page is blank for now. Once a spreadsheet link is added, the '+esc(l.label)+' button opens it directly.</p>')+
    '<div style="margin-top:14px"><button class="btn" type="button" data-act="editlink" data-lid="'+l.id+'">'+(ok?"Change":"Add")+' spreadsheet link</button></div></section>';
  if(editingLink===l.id)h+=lkEdit(l);
  $("#main").innerHTML=h;
}
function miscHTML(p){var h="";
  [{id:"",name:"General"}].concat(p.subs).forEach(function(g){
    var ts=p.tasks.filter(function(t){return (t.sub||"")===g.id;});
    if(g.id===""&&!ts.length&&p.subs.length)return;
    h+='<section class="panel" data-subid="'+g.id+'"><div class="panel-h">'+(g.id?'<input class="in" data-sn="1" value="'+esc(g.name)+'" aria-label="Sub-section name" style="font-weight:700;max-width:320px">':'<h2>General</h2>')+'<span><button class="btn" type="button" data-act="addextra" data-sub="'+g.id+'">+ Add task</button>'+(g.id?' <button class="ibtn" type="button" data-act="delsub" aria-label="Delete sub-section" title="Delete sub-section (tasks move to General)">'+ICON.del+'</button>':'')+'</span></div><div class="tasks">'+(ts.length?ts.map(function(t){return taskCard(t,0,false);}).join(""):'<div class="empty">No tasks yet.</div>')+'</div></section>';});
  return h+'<div><button class="btn primary" type="button" data-act="addsub">+ Add sub-section</button></div>';}
function renderPage(id){
  var p=pages[id]; if(p.kind==="hub")return renderHub(p);
  var s=stats(p), back=p.parent?'<a class="crumb" href="#'+p.parent+'">← '+esc(pages[p.parent].name)+'</a>':'<a class="crumb" href="#">← All sections</a>';
  var h='<div>'+back+'<h1 style="margin-top:4px">'+esc(p.name)+'</h1></div>';
  h+=linksHTML(p);
  h+='<div class="tiles" data-tiles>'+tilesHTML(s,"tasks on this page")+'</div>';
  h+='<section class="panel"><div class="panel-h"><h2>Summary</h2></div><ul class="sum" id="sum"></ul></section>';
  if(p.shop)h+=miscHTML(p);else{
  h+='<section class="tasks">'+p.tasks.map(function(t,i){return taskCard(t,i,false);}).join("")+'</section>';
  h+='<div><button class="btn" type="button" data-act="addextra">+ Add another task</button></div>';}
  if(!p.shop)h+='<section class="panel"><div class="panel-h"><h2>To-dos</h2><span class="hint">Quick to-dos for this page, e.g. buy jhumkas</span></div><div class="stalls" data-own="page">'+todoRows(p.todos,{})+'<div class="row2"><button class="btn" type="button" data-act="addx">+ Add to-do</button></div></div></section>';
  $("#main").innerHTML=h; derived();
}
function derived(){
  var r=route(); if(!r)return; var p=pages[r]; if(!p||p.kind==="hub")return; var s=stats(p);
  var set=function(k,v){var e=$('[data-t="'+k+'"]');if(e)e.textContent=v;};
  set("done",s.done+" / "+s.total); set("soon",s.soon); set("over",s.over); set("cost",money(s.cost)); set("td",s.tdDone+" / "+s.td); set("tdp",(s.td-s.tdDone)+" pending"); set("adv","Advance paid "+money(s.adv)); set("win",WIN);
  var sum=$("#sum"); if(sum)sum.innerHTML=summaryLines(p).map(function(l){return '<li class="'+l.c+'"><i></i><span>'+esc(l.x)+'</span></li>';}).join("");
  $$("[data-tid]").forEach(function(card){
    var t=p.tasks.filter(function(x){return x.id===card.dataset.tid;})[0]; if(!t)return;
    var d=taskDone(t), st=status(t.due,d), pill=$("[data-st]",card);
    pill.className="pill "+st.c; pill.textContent=st.l; card.classList.toggle("is-done",d);
    var cb=$(".th .chk",card); if(cb)cb.checked=d;
    var dt=$(".datebtn",card); if(dt){$(".dt",dt).textContent=t.due?fmtDate(t.due):"Set deadline";dt.classList.toggle("empty",!t.due);}
    $(".b-note",card).classList.toggle("has",!!t.note);
    var os=$("[data-osum]",card); if(os)os.textContent=optSummary(t);
    var stt=$("[data-stallt]",card); if(stt)stt.textContent="Stalls total: "+money(stallsTotal(t));
    var aa=$("[data-advamt]",card); if(aa)aa.hidden=t.advPaid!=="yes";
    $$("tr[data-oid]",card).forEach(function(tr){
      var o=t.options.filter(function(x){return x.id===tr.dataset.oid;})[0]; if(!o)return;
      var c=$("[data-calc]",tr); if(c)c.textContent=money(optCost(t,o));
      tr.classList.toggle("picked",o.id===t.pick);
    });
    $$("[data-cid]",card).forEach(function(i){var c=t.checks.filter(function(x){return x.id===i.dataset.cid;})[0];i.closest(".ck").classList.toggle("on",!!(c&&c.done));});
  });
}
function render(){
  needRender=false; var r=route(); renderMenu(r);
  var sh=sheetOf();
  var dv=dueOf();
  if(sh)renderSheet(sh); else if(r)renderPage(r); else if(dv)renderDue(dv); else renderHome();
  $("#win").value=String(WIN);
}

/* ---------- calendar picker ---------- */
var MONTHS=["January","February","March","April","May","June","July","August","September","October","November","December"];
var cal={y:0,m:0,tid:null,btn:null}, calEl=document.createElement("div");
calEl.className="cal"; calEl.hidden=true; calEl.setAttribute("role","dialog"); calEl.setAttribute("aria-label","Choose a date"); document.body.appendChild(calEl);
function iso(y,m,d){return y+"-"+String(m+1).padStart(2,"0")+"-"+String(d).padStart(2,"0");}
function drawCal(sel){
  var first=new Date(cal.y,cal.m,1).getDay(), dim=new Date(cal.y,cal.m+1,0).getDate(), td=today(), tiso=iso(td.getFullYear(),td.getMonth(),td.getDate());
  var h='<div class="cal-h"><button type="button" data-c="py" aria-label="Previous year">\u00AB</button><button type="button" data-c="pm" aria-label="Previous month">\u2039</button><b>'+MONTHS[cal.m]+" "+cal.y+'</b><button type="button" data-c="nm" aria-label="Next month">\u203A</button><button type="button" data-c="ny" aria-label="Next year">\u00BB</button></div><div class="cal-g">';
  ["S","M","T","W","T","F","S"].forEach(function(d){h+='<span class="wd">'+d+'</span>';});
  for(var i=0;i<first;i++)h+='<span></span>';
  for(var d=1;d<=dim;d++){var v=iso(cal.y,cal.m,d);h+='<button type="button" data-d="'+v+'" class="'+(v===tiso?"today ":"")+(v===sel?"sel":"")+'">'+d+'</button>';}
  h+='</div><div class="cal-f"><button type="button" data-c="today">Today</button><button type="button" data-c="clear">Clear</button><button type="button" data-c="close">Close</button></div>';
  calEl.innerHTML=h;
}
function openCal(btn){
  var p=curPage(), card=btn.closest("[data-tid]"), t=findTask(p,card.dataset.tid);
  var base=t.due?new Date(t.due+"T00:00:00"):today(); cal.y=base.getFullYear(); cal.m=base.getMonth(); cal.tid=t.id; cal.btn=btn;
  drawCal(t.due); calEl.hidden=false;
  var r=btn.getBoundingClientRect(), w=calEl.offsetWidth, h=calEl.offsetHeight;
  var left=Math.max(8,Math.min(r.left,window.innerWidth-w-8)), top=r.bottom+6; if(top+h>window.innerHeight-8)top=Math.max(8,r.top-h-6);
  calEl.style.left=left+"px"; calEl.style.top=top+"px";
}
function closeCal(){calEl.hidden=true;cal.btn=null;}
function setDue(v){var p=curPage(); if(!p)return; var t=findTask(p,cal.tid); if(!t)return; t.due=v; save(p); derived(); closeCal();}
calEl.addEventListener("click",function(e){
  var b=e.target.closest("button"); if(!b)return; e.stopPropagation();
  if(b.dataset.d){setDue(b.dataset.d);return;}
  var c=b.dataset.c; var p=curPage(), t=p&&findTask(p,cal.tid);
  if(c==="pm"){cal.m--;if(cal.m<0){cal.m=11;cal.y--;}}
  else if(c==="nm"){cal.m++;if(cal.m>11){cal.m=0;cal.y++;}}
  else if(c==="py")cal.y--; else if(c==="ny")cal.y++;
  else if(c==="today"){var td=today();setDue(iso(td.getFullYear(),td.getMonth(),td.getDate()));return;}
  else if(c==="clear"){setDue("");return;}
  else if(c==="close"){closeCal();return;}
  drawCal(t&&t.due);
});
document.addEventListener("click",function(e){if(!calEl.hidden&&!e.target.closest(".cal")&&!e.target.closest(".datebtn"))closeCal();});
document.addEventListener("keydown",function(e){if(e.key==="Escape")closeCal();});
window.addEventListener("scroll",function(){if(!calEl.hidden)closeCal();},{passive:true});

/* ---------- events ---------- */
var main=$("#main");
function curPage(){return pages[route()];}
function findTask(p,id){return p.tasks.filter(function(t){return t.id===id;})[0];}
function val(el){return el.type==="number"?(el.value===""?null:parseFloat(el.value)):el.value;}
main.addEventListener("input",function(e){
  var el=e.target, p=curPage(); if(!p)return;
  if(el.dataset.sn){var sb=p.subs.filter(function(x){return x.id===el.closest("[data-subid]").dataset.subid;})[0];if(sb){sb.name=el.value;save(p);}return;}
  if(el.dataset.x){xEdit(el,p);return;}
  var card=el.closest("[data-tid]"); if(!card)return; var t=findTask(p,card.dataset.tid); if(!t)return;
  if(el.dataset.of){var o=t.options.filter(function(x){return x.id===el.closest("[data-oid]").dataset.oid;})[0];o.vals[el.dataset.of]=val(el);save(p);derived();return;}
  if(el.dataset.sf){var sx=t.stalls.filter(function(x){return x.id===el.closest("[data-sid]").dataset.sid;})[0];sx[el.dataset.sf]=val(el);save(p);derived();return;}
  var f=el.dataset.f; if(!f||f==="done"||f==="advPaid")return;
  t[f]=val(el); save(p); derived();
});
main.addEventListener("change",function(e){
  var el=e.target, p=curPage(); if(!p)return;
  if(el.dataset.x){xEdit(el,p);return;}
  var card=el.closest("[data-tid]"); if(!card)return; var t=findTask(p,card.dataset.tid); if(!t)return;
  if(el.dataset.f==="done"){t.done=el.checked;save(p);derived();return;}
  if(el.dataset.f==="advPaid"){t.advPaid=el.value;save(p);derived();return;}
  if(el.dataset.pick){t.pick=el.dataset.pick;save(p);derived();return;}
  if(el.dataset.cid){t.checks.forEach(function(c){if(c.id===el.dataset.cid)c.done=el.checked;});save(p);derived();return;}
});
main.addEventListener("focusout",function(){setTimeout(function(){if(needRender)maybeRender();},50);});
main.addEventListener("click",function(e){
  var b=e.target.closest("[data-act]"); if(!b)return; var act=b.dataset.act;
  if(act==="secs"){secOpen=!secOpen;b.setAttribute("aria-expanded",String(secOpen));$("#secs").hidden=!secOpen;$("[data-t=sechint]").textContent=secOpen?"Click to hide the list":"Click to see which";return;}
  if(act==="who"){whoView=b.dataset.w;render();return;}
  var p=curPage(); if(!p)return;
  if(act==="addx"){var hd=b.closest("[data-own]"),ar=listOf(b,p),w="";if(hd.dataset.own==="task"){w=findTask(p,hd.closest("[data-tid]").dataset.tid).lists.filter(function(l){return l.id===hd.dataset.lid;})[0].who||"";}ar.push(todo(uid(),"",w));save(p);render();return;}
  if(act==="delx"){var ar2=listOf(b,p),xi=b.closest("[data-xid]").dataset.xid;ar2.splice(ar2.findIndex(function(x){return x.id===xi;}),1);save(p);render();return;}
  if(act==="addsub"){p.subs.push({id:uid(),name:"New sub-section"});save(p);render();return;}
  if(act==="delsub"){var di=b.closest("[data-subid]").dataset.subid;p.tasks.forEach(function(t){if(t.sub===di)t.sub="";});p.subs=p.subs.filter(function(x){return x.id!==di;});save(p);render();return;}
  if(act==="stodo"){var si=b.closest("[data-sid]").dataset.sid;openStall[si]=!openStall[si];render();return;}
  if(act==="date"){if(!calEl.hidden&&cal.btn===b){closeCal();}else openCal(b);return;}
  if(act==="editlink"){editingLink=b.dataset.lid;render();var u=$("#lkurl");if(u)u.focus();return;}
  if(act==="cancellink"){editingLink=null;render();return;}
  if(act==="savelink"){
    var v=$("#lkurl").value.trim();
    if(v&&!/^https:\/\//i.test(v)){var er=$("#lkerr");er.textContent="The link must start with https://";er.className="hint err";return;}
    p.links.forEach(function(l){if(l.id===editingLink)l.url=v;}); editingLink=null; save(p); render(); return;
  }
  var card=b.closest("[data-tid]"), t=card&&findTask(p,card.dataset.tid);
  if(act==="addstall"){t.stalls.push({id:uid(),name:"",cost:null});save(p);render();var rows=$$('[data-tid="'+t.id+'"] [data-sid]');var lr=rows.pop();if(lr)$("input",lr).focus();return;}
  if(act==="delstall"){var sid=b.closest("[data-sid]").dataset.sid;t.stalls=t.stalls.filter(function(x){return x.id!==sid;});save(p);render();return;}
  if(act==="note"){openNotes[t.id]=!openNotes[t.id];var nb=$(".note",card);nb.hidden=!openNotes[t.id];b.setAttribute("aria-expanded",String(!!openNotes[t.id]));if(openNotes[t.id])$("textarea",nb).focus();return;}
  if(act==="addopt"){t.options.push({id:uid(),vals:{}});save(p);render();var rows=$$("[data-tid=\""+t.id+"\"] tr[data-oid]");var last=rows.pop();if(last)$("input",last).focus();return;}
  if(act==="delopt"){var oid=b.closest("[data-oid]").dataset.oid;t.options=t.options.filter(function(o){return o.id!==oid;});if(t.pick===oid)t.pick="";save(p);render();return;}
  if(act==="addextra"){var nt={id:uid(),type:"extra",title:"",due:"",done:false,note:"",cost:null,sub:b.dataset.sub||""};p.tasks.push(nt);save(p);render();var n=$("[data-tid=\""+nt.id+"\"] .ttl");if(n)n.focus();return;}
  if(act==="deltask"){p.tasks=p.tasks.filter(function(x){return x.id!==t.id;});save(p);render();return;}
});
$("#win").addEventListener("change",function(e){WIN=+e.target.value;try{localStorage.setItem("wm-win",WIN);}catch(x){}render();});
window.addEventListener("hashchange",function(){editingLink=null;closeMenu();render();if(!showFocus())window.scrollTo(0,0);});
$("#menuBtn").addEventListener("click",function(e){e.stopPropagation();var m=$("#menu");m.hidden=!m.hidden;this.setAttribute("aria-expanded",String(!m.hidden));});
document.addEventListener("click",function(e){if(!e.target.closest("#menu")&&!e.target.closest("#menuBtn"))closeMenu();});
document.addEventListener("keydown",function(e){if(e.key==="Escape")closeMenu();});
$("#menu").addEventListener("click",function(e){if(e.target.closest("a"))closeMenu();});
render();
})();
