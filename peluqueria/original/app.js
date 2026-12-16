(function(){
var KEY="peluqueria_v1",PK="peluqueria_pin";
var SERV0=[{n:"Corte",p:15,m:30},{n:"Barba",p:10,m:15},{n:"Corte + barba",p:22,m:45},{n:"Tinte",p:35,m:60},{n:"Mechas",p:50,m:90},{n:"Afeitado",p:12,m:20}];
var D={clientes:[],servicios:SERV0.slice(),hist:{},cerrados:{}};
var sel=null,borrar=null,agF="",pe=null,pen=0,pd=null,edV=null,cierre=null,auto=null,unlocked=false,cola=Promise.resolve(),tmr=null;
var $=function(i){return document.getElementById(i)};
var LAB={pend:"Pendiente",silla:"En el sillón",fin:"Hecha",canc:"Cancelada",nov:"No vino"};

function ds(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function hoyStr(){return ds(new Date())}
function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function norm(s){return (s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"")}
function fmt(f){var p=f.split("-");return p[2]+"/"+p[1]+"/"+p[0]}
function est(v){return v.est||"fin"}
function activa(v){return est(v)!=="canc"&&est(v)!=="nov"}
function byId(id){return D.clientes.filter(function(c){return c.id===id})[0]}
function toMin(h){var p=h.split(":");return +p[0]*60+ +p[1]}
function fromMin(m){m=((m%1440)+1440)%1440;return String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0")}
function sumaMin(h,m){return fromMin(toMin(h)+m)}
function mas1h(h){return h?sumaMin(h,60):""}
function rango(v){return (v.ini||"--:--")+(v.fin?"–"+v.fin:"")}
function maxF(){var d=new Date();d.setMonth(d.getMonth()+2);return ds(d)}
function diasDesde(f){return Math.round((new Date(hoyStr()+"T12:00:00")-new Date(f+"T12:00:00"))/864e5)}
function maxStr(a,b){return !a||b>a?b:a}
function lastFin(c){var f=c.ult||null;c.visitas.forEach(function(v){if(est(v)==="fin")f=maxStr(f,v.fecha)});return f}
function citasDe(f){var l=[];D.clientes.forEach(function(c){c.visitas.forEach(function(v){if(v.fecha===f)l.push({c:c,v:v})})});l.sort(function(a,b){return (a.v.ini||"99")<(b.v.ini||"99")?-1:1});return l}
function choque(fe,i,fi,skip){var a=toMin(i),b=fi?toMin(fi):a+60,r=null;D.clientes.forEach(function(c){c.visitas.forEach(function(v){if(v.id===skip||v.fecha!==fe||!v.ini||!activa(v))return;var a2=toMin(v.ini),b2=v.fin?toMin(v.fin):a2+60;if(a<b2&&a2<b&&!r)r={c:c,v:v}})});return r}
function telWa(c){var t=(c.tel||"").replace(/\D/g,"");if(t.length===9)t="34"+t;return t}
function abrirWa(c,txt){var t=telWa(c);if(!t){alert("Falta el teléfono de "+c.nombre);return}window.open("https://wa.me/"+t+"?text="+encodeURIComponent(txt),"_blank")}

function normalize(){
 D.clientes=D.clientes||[];D.servicios=(D.servicios&&D.servicios.length)?D.servicios:SERV0.slice();D.hist=D.hist||{};D.cerrados=D.cerrados||{};
 D.clientes.forEach(function(c){c.visitas=c.visitas||[];c.visitas.forEach(function(v,i){if(!v.id)v.id="v"+Date.now()+i})});
 purgar();
}
function purgar(){var t=hoyStr();D.clientes.forEach(function(c){c.visitas=c.visitas.filter(function(v){return v.fecha>=t||!D.cerrados[v.fecha]})})}
function load(){try{var r=localStorage.getItem(KEY);if(r){var n=JSON.parse(r);for(var k in n)D[k]=n[k]}}catch(e){}normalize()}
function save(){try{localStorage.setItem(KEY,JSON.stringify(D))}catch(e){}escribirAuto()}

/* ---- Copia automática (File System Access, Chrome/Edge) ---- */
function estado(t){$("estado").textContent=t}
function idb(){return new Promise(function(res,rej){var r=indexedDB.open("peluqueria",1);r.onupgradeneeded=function(){r.result.createObjectStore("k")};r.onsuccess=function(){res(r.result)};r.onerror=function(){rej(r.error)}})}
function idbOp(mode,fn){return idb().then(function(db){return new Promise(function(res,rej){var t=db.transaction("k",mode),rq=fn(t.objectStore("k"));t.oncomplete=function(){res(rq.result)};t.onerror=function(){rej(t.error)}})})}
function escribirAuto(){cola=cola.then(hacerCopia)}
function hacerCopia(){if(!auto)return Promise.resolve();return (async function(){try{
 if((await auto.queryPermission({mode:"readwrite"}))!=="granted"){estado("Copia pendiente: pulsa “Activar copia automática”.");return}
 var w=await auto.createWritable();await w.write(JSON.stringify(D));await w.close();
 estado("✓ Guardado "+new Date().toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"})+" en "+auto.name)
}catch(e){estado("Error al guardar la copia: "+e.message)}})()}
async function activarAuto(){try{
 if(!window.showSaveFilePicker){estado("Este navegador no permite copia automática. Usa Chrome o Edge.");return}
 if(!auto){auto=await showSaveFilePicker({suggestedName:"peluqueria-datos.json",types:[{description:"Datos de la peluquería",accept:{"application/json":[".json"]}}]});try{await idbOp("readwrite",function(s){return s.put(auto,"h")})}catch(e){}}
 if((await auto.requestPermission({mode:"readwrite"}))!=="granted"){estado("Permiso denegado.");return}
 escribirAuto()
}catch(e){if(e.name!=="AbortError")estado("No se pudo activar: "+e.message)}}

/* ---- Bloqueo con PIN (protección básica en este ordenador) ---- */
function hp(p){var s="pel:"+p,h=0;for(var i=0;i<s.length;i++)h=(Math.imul(h,31)+s.charCodeAt(i))|0;return "p"+(h>>>0)}
function renderLock(){var has=!!localStorage.getItem(PK);$("lock").hidden=unlocked;$("lkt").textContent=has?"Introduce tu PIN para entrar.":"Crea un PIN de 4 a 6 números para proteger la página.";$("pinok").textContent=has?"Entrar":"Crear PIN";$("pinrst").hidden=!has;$("pin").value="";$("lkm").textContent=""}

/* ---- Render ---- */
function renderBan(){var s={},t=hoyStr(),h="";D.clientes.forEach(function(c){c.visitas.forEach(function(v){if(v.fecha<t&&!D.cerrados[v.fecha])s[v.fecha]=1})});var k=Object.keys(s).sort();
 if(k.length)h='<div class="banner">⚠ Días anteriores sin cerrar (no se borran hasta que descargues su resumen): '+k.map(function(f){return '<button class="s" data-a="cierreDia" data-f="'+f+'">'+fmt(f)+'</button>'}).join(" ")+'</div>';
 $("ban").innerHTML=h}
function renderSem(){var d=new Date(agF+"T12:00:00"),L=["L","M","X","J","V","S","D"],h="";d.setDate(d.getDate()-((d.getDay()+6)%7));
 for(var i=0;i<7;i++){var f=ds(d),n=citasDe(f).filter(function(x){return activa(x.v)}).length;
  h+='<button data-a="dia" data-f="'+f+'" class="'+(f===agF?"act":"")+'">'+L[i]+' '+d.getDate()+'<small>'+(n?n+(n===1?" cita":" citas"):"libre")+'</small></button>';d.setDate(d.getDate()+1)}
 $("sem").innerHTML=h}
function renderHoy(){
 $("ag").value=agF;renderSem();
 var l=citasDe(agF),t=0;l.forEach(function(x){if(est(x.v)==="fin")t+=Number(x.v.precio)||0});
 $("ht").textContent=new Date(agF+"T12:00:00").toLocaleDateString("es-ES",{weekday:"long",day:"numeric",month:"long"})+" · "+l.length+(l.length===1?" cita":" citas")+(t?" · cobrado "+t.toFixed(2):"");
 var h="";
 if(!l.length)h='<div class="vacio">Sin citas este día. Abre una ficha y añade una cita.</div>';
 l.forEach(function(x){var c=x.c,v=x.v,e=est(v),solap=(v.ini&&activa(v)&&choque(v.fecha,v.ini,v.fin,v.id))?' <span class="warn">⚠ se solapa</span>':"",b="";
  if(e==="pend"||e==="silla")b+='<button class="s p" data-a="adv" data-c="'+c.id+'" data-v="'+v.id+'">'+(e==="pend"?"Sentar":"Terminar")+'</button>';
  if(e==="pend")b+='<button class="s" data-a="nov" data-c="'+c.id+'" data-v="'+v.id+'">No vino</button><button class="s" data-a="canc" data-c="'+c.id+'" data-v="'+v.id+'">Cancelar</button>';
  if(activa(v)&&c.tel)b+='<button class="s" data-a="wa" data-c="'+c.id+'" data-v="'+v.id+'">WhatsApp</button>';
  h+='<div class="row" data-open="'+c.id+'"><div><span class="hora">'+rango(v)+'</span> <b class="'+(activa(v)?"":"tach")+'">'+esc(c.nombre)+'</b><br><span class="tag '+e+'">'+LAB[e]+'</span> <small>'+esc(v.servicio||"")+'</small>'+solap+'</div><div class="acc">'+b+'</div></div>'});
 $("hoy").innerHTML=h}
function renderLista(){
 var q=norm($("q").value.trim());
 var l=D.clientes.filter(function(c){return !q||norm(c.nombre).indexOf(q)>-1||(c.tel||"").indexOf(q)>-1}).sort(function(a,b){return norm(a.nombre)<norm(b.nombre)?-1:1});
 $("th").textContent="Clientes ("+l.length+")";
 var h="";
 if(!l.length)h='<div class="vacio">'+(D.clientes.length?"Sin resultados. Pulsa Enter para crear “"+esc($("q").value)+"”.":"Aún no hay clientes. Pulsa “+ Nuevo cliente”.")+'</div>';
 var t=hoyStr();
 l.forEach(function(c){var prox=c.visitas.filter(function(v){return v.fecha>=t&&est(v)!=="fin"&&activa(v)}).sort(function(a,b){return (a.fecha+(a.ini||""))<(b.fecha+(b.ini||""))?-1:1})[0];
  h+='<div class="row'+(c.id===sel?" sel":"")+'" data-open="'+c.id+'"><div><b>'+esc(c.nombre)+'</b><br><small>'+esc(c.tel||"sin teléfono")+'</small></div><small>'+(prox?"Cita "+fmt(prox.fecha).slice(0,5)+(prox.ini?" "+prox.ini:""):"")+'</small></div>'});
 $("lista").innerHTML=h}
function renderFicha(){
 var c=byId(sel),f=$("ficha");
 if(!c){f.innerHTML='<div class="vacio">Busca o elige un cliente para ver su ficha.</div>';return}
 var ev=edV&&c.visitas.filter(function(x){return x.id===edV})[0],X=ev||{fecha:(agF<hoyStr()?hoyStr():agF),ini:"",fin:"",servicio:"",precio:""};
 var vis=c.visitas.slice().sort(function(a,b){return (a.fecha+(a.ini||""))<(b.fecha+(b.ini||""))?1:-1}),tot=0,ult=lastFin(c);
 c.visitas.forEach(function(v){if(est(v)==="fin")tot+=Number(v.precio)||0});
 var info=ult?"Última visita: "+fmt(ult)+" (hace "+diasDesde(ult)+" días)":"Sin visitas hechas todavía";
 var aviso=(ult&&diasDesde(ult)>60)?'<div class="warn" style="margin-bottom:10px">⚠ Lleva más de 2 meses sin venir. <button class="s p" data-a="waRec" data-c="'+c.id+'">Recordarle que venga</button></div>':"";
 var h='<div class="top"><h2 style="margin:0">Ficha</h2><button data-a="del" data-c="'+c.id+'">'+(borrar===c.id?"¿Seguro? Pulsa otra vez":"Eliminar cliente")+'</button></div>'+
 '<div class="g2 g"><div><label>Nombre</label><input id="fn" value="'+esc(c.nombre)+'"></div><div><label>Teléfono (WhatsApp)</label><input id="ft" type="tel" value="'+esc(c.tel||"")+'"></div></div>'+
 '<div class="g"><label>Notas (fórmula de color, alergias, preferencias…)</label><textarea id="fo">'+esc(c.notas||"")+'</textarea></div>'+
 '<p class="vacio" style="margin:0 0 10px">'+info+'</p>'+aviso+
 '<h2>'+(ev?"Editando cita":"Nueva cita")+'</h2>'+
 '<div class="g2 g"><div><label>Servicio de la lista</label><select id="vsv"><option value="">— elegir o escribir —</option>'+D.servicios.map(function(s,i){return '<option value="'+i+'">'+esc(s.n)+' · '+s.p+' € · '+s.m+' min</option>'}).join("")+'</select></div><div><label>Servicio (texto)</label><input id="vs" value="'+esc(X.servicio)+'" placeholder="Corte, tinte, mechas…"></div></div>'+
 '<div class="g3 g"><div><label>Día</label><input id="vf" type="date" min="'+hoyStr()+'" max="'+maxF()+'" value="'+X.fecha+'"></div><div><label>Hora inicio</label><input id="vi" type="time" value="'+(X.ini||"")+'"></div><div><label>Hora fin</label><input id="ve" type="time" value="'+(X.fin||"")+'"></div></div>'+
 '<div class="g2 g"><div><label>Precio</label><input id="vp" type="number" step="0.01" placeholder="0" value="'+esc(X.precio)+'"></div><div></div></div>'+
 (ev?'<button class="p" data-a="savev">Guardar cambios</button> <button data-a="cancv">Cancelar</button>':'<button class="p" data-a="addv">Guardar cita</button>')+'<div id="msg"></div>'+
 '<h2 style="margin-top:18px">Historial · '+vis.length+' citas · cobrado '+tot.toFixed(2)+'</h2>';
 if(!vis.length)h+='<div class="vacio">Sin citas todavía.</div>';
 vis.forEach(function(v){var e=est(v);
  h+='<div class="v"><div class="top" style="margin:0"><span><b>'+fmt(v.fecha)+'</b> <span class="hora">'+rango(v)+'</span> · '+esc(v.servicio||"—")+' <span class="tag '+e+'">'+LAB[e]+'</span></span><span>'+(v.precio!==""&&v.precio!=null?Number(v.precio).toFixed(2):"")+' <button class="s" data-a="ev" data-v="'+v.id+'" data-c="'+c.id+'">'+(pe===v.id?(pen===1?"¿Seguro?":"¿Seguro de verdad?"):"Editar")+'</button> <button class="s" data-a="dv" data-v="'+v.id+'" data-c="'+c.id+'">'+(pd===v.id?"¿Seguro? Pulsa otra vez":"✕")+'</button></span></div></div>'});
 f.innerHTML=h}
function renderAll(){renderBan();renderHoy();renderLista();renderFicha()}

/* ---- Citas ---- */
function aviso(ch){$("msg").innerHTML='⛔ No se puede guardar: ese día ya tiene a <b>'+esc(ch.c.nombre)+'</b> de '+ch.v.ini+' a '+(ch.v.fin||mas1h(ch.v.ini))+'. Para cambiar esa cita, ve a su ficha: <button class="s" data-open="'+ch.c.id+'">Abrir ficha de '+esc(ch.c.nombre)+'</button>'}
function leerForm(){return{fe:$("vf").value,i:$("vi").value,fi:$("ve").value,s:$("vs").value.trim(),p:$("vp").value}}
function validar(d){
 if(!d.fe){return "Falta el día."}
 if(d.fe<hoyStr())return "No se pueden guardar citas en días pasados.";
 if(d.fe>maxF())return "Solo se guardan citas hasta el "+fmt(maxF())+" (dos meses).";
 if(!d.i)return "Falta la hora de inicio.";
 if(!d.fi)return "Falta la hora de fin.";
 if(d.fi<=d.i)return "La hora de fin debe ser posterior al inicio.";
 return null}

/* ---- Cierre de día y resúmenes ---- */
function summ(list){var s={n:0,fin:0,tot:0,canc:0,nov:0};list.forEach(function(x){var e=est(x.v);s.n++;if(e==="fin"){s.fin++;s.tot+=Number(x.v.precio)||0}if(e==="canc")s.canc++;if(e==="nov")s.nov++});return s}
function abrirCierre(f){cierre=f;var s=summ(citasDe(f));$("mt").textContent="Cerrar el día "+fmt(f);$("mr").textContent=s.n+(s.n===1?" cita":" citas")+" · cobrado "+s.tot.toFixed(2)+". Descarga el resumen para guardarlo; al hacerlo el día queda cerrado.";$("mm").textContent="";$("mod").hidden=false}
function descarga(n,t,tipo){var bl=new Blob([t],{type:tipo}),a=document.createElement("a");a.href=URL.createObjectURL(bl);a.download=n;document.body.appendChild(a);a.click();a.remove()}
function cerrarOk(){D.cerrados[cierre]=true;D.hist[cierre]=summ(citasDe(cierre));save();$("mm").textContent="✓ Día cerrado. Guarda el archivo en tu carpeta de Drive u OneDrive.";renderBan()}
function qc(s){return '"'+String(s==null?"":s).replace(/"/g,'""')+'"'}
function csvDia(){var l=citasDe(cierre),t=0,r=[["Día","Inicio","Fin","Cliente","Teléfono","Servicio","Precio","Estado","Notas"].map(qc).join(";")];
 l.forEach(function(x){if(est(x.v)==="fin")t+=Number(x.v.precio)||0;r.push([fmt(cierre),x.v.ini,x.v.fin,x.c.nombre,x.c.tel,x.v.servicio,x.v.precio,LAB[est(x.v)],x.c.notas].map(qc).join(";"))});
 r.push(["","","","","","TOTAL COBRADO",t.toFixed(2),"",""].map(qc).join(";"));return "\ufeff"+r.join("\r\n")}
function txtDia(){var l=citasDe(cierre),t=0,r=["PELUQUERÍA · "+fmt(cierre),""];
 l.forEach(function(x){if(est(x.v)==="fin")t+=Number(x.v.precio)||0;r.push(rango(x.v)+" · "+x.c.nombre+" · "+(x.c.tel||"sin teléfono")+" · "+(x.v.servicio||"—")+" · "+(x.v.precio?Number(x.v.precio).toFixed(2):"")+" · "+LAB[est(x.v)])});
 r.push("","Citas: "+l.length+" · Cobrado: "+t.toFixed(2));return r.join("\r\n")}
function resumenMes(ym){var dias={},porDia={};
 Object.keys(D.hist).forEach(function(f){if(f.slice(0,7)===ym)dias[f]=D.hist[f]});
 D.clientes.forEach(function(c){c.visitas.forEach(function(v){if(v.fecha.slice(0,7)===ym&&!D.hist[v.fecha])(porDia[v.fecha]=porDia[v.fecha]||[]).push({c:c,v:v})})});
 Object.keys(porDia).forEach(function(f){dias[f]=summ(porDia[f])});
 var tot={n:0,fin:0,tot:0,canc:0,nov:0},filas=[];
 Object.keys(dias).sort().forEach(function(f){var s=dias[f];tot.n+=s.n;tot.fin+=s.fin;tot.tot+=s.tot;tot.canc+=s.canc||0;tot.nov+=s.nov||0;filas.push([fmt(f),s.n,s.fin,(s.tot||0).toFixed(2),s.canc||0,s.nov||0])});
 return {filas:filas,tot:tot}}
function csvMes(ym,r){var out=[["Día","Citas","Hechas","Cobrado","Canceladas","No vino"].map(qc).join(";")];r.filas.forEach(function(x){out.push(x.map(qc).join(";"))});out.push(["TOTAL",r.tot.n,r.tot.fin,r.tot.tot.toFixed(2),r.tot.canc,r.tot.nov].map(qc).join(";"));return "\ufeff"+out.join("\r\n")}
function bajar(){descarga("peluqueria-copia-"+hoyStr()+".json",JSON.stringify(D),"application/json")}

/* ---- Mensajes ---- */
function waRec(c){abrirWa(c,"Hola "+c.nombre+", hace tiempo que no te vemos por la peluquería. ¿Te reservo una cita?")}

/* ---- Acciones ---- */
function act(a,b){
 var c=b.dataset.c?byId(b.dataset.c):null,v=null;
 if(c&&b.dataset.v)v=c.visitas.filter(function(x){return x.id===b.dataset.v})[0];
 if(a==="dia"){agF=b.dataset.f;renderHoy();return}
 if(a==="adv"){if(est(v)==="pend")v.est="silla";else{v.est="fin";c.ult=maxStr(c.ult,v.fecha)}save();renderAll();return}
 if(a==="canc"||a==="nov"){v.est=a;save();renderAll();return}
 if(a==="wa"){abrirWa(c,"Hola "+c.nombre+", te recuerdo tu cita el "+fmt(v.fecha)+" a las "+v.ini+" en la peluquería. ¡Hasta pronto!");return}
 if(a==="waRec"){waRec(c);return}
 if(a==="cierreDia"){abrirCierre(b.dataset.f);return}
 if(a==="ev"){var id=b.dataset.v;if(pe!==id){pe=id;pen=1}else if(pen===1){pen=2}else{edV=id;pe=null;pen=0}pd=null;renderFicha();return}
 if(a==="dv"){var id2=b.dataset.v;if(pd!==id2){pd=id2;pe=null;pen=0;renderFicha();return}c.visitas=c.visitas.filter(function(x){return x.id!==id2});pd=null;save();renderAll();return}
 if(a==="cancv"){edV=null;renderFicha();return}
 if(a==="addv"){var d=leerForm(),err=validar(d);if(err){$("msg").textContent=err;return}
  var ch=choque(d.fe,d.i,d.fi,null);if(ch){aviso(ch);return}
  c.visitas.push({id:"v"+Date.now(),fecha:d.fe,ini:d.i,fin:d.fi,servicio:d.s,precio:d.p,est:"pend"});save();agF=d.fe;renderAll();return}
 if(a==="savev"){var d2=leerForm(),err2=validar(d2);if(err2){$("msg").textContent=err2;return}
  var old=c.visitas.filter(function(x){return x.id===edV})[0],ch2=choque(d2.fe,d2.i,d2.fi,edV);if(ch2){aviso(ch2);return}
  old.fecha=d2.fe;old.ini=d2.i;old.fin=d2.fi;old.servicio=d2.s;old.precio=d2.p;edV=null;save();agF=d2.fe;renderAll();return}
 if(a==="del"){if(borrar===c.id){D.clientes=D.clientes.filter(function(x){return x.id!==c.id});sel=null;borrar=null;save();renderAll()}else{borrar=c.id;renderFicha()}return}
 if(a==="svSave"){var lines=$("svt").value.split("\n"),out=[];lines.forEach(function(l){var p=l.split(";").map(function(x){return x.trim()});if(p[0]&&!isNaN(parseFloat(p[1]))&&!isNaN(parseInt(p[2],10)))out.push({n:p[0],p:parseFloat(p[1]),m:parseInt(p[2],10)})});
  if(!out.length){$("svm").textContent="No hay servicios válidos.";return}D.servicios=out;save();$("svm").textContent="✓ Guardado ("+out.length+")";renderFicha();return}
}

/* ---- Listeners ---- */
document.addEventListener("click",function(e){
 var b=e.target.closest("button"),r=e.target.closest("[data-open]");
 if(b&&b.dataset.a){act(b.dataset.a,b);return}
 if(b&&b.id){
  if(b.id==="nuevo"){nuevo($("q").value.trim());$("q").value="";return}
  if(b.id==="cerrar"){abrirCierre(agF);return}
  if(b.id==="bloq"){unlocked=false;renderLock();return}
  if(b.id==="ant"||b.id==="sig"){var d=new Date(agF+"T12:00:00");d.setDate(d.getDate()+(b.id==="sig"?1:-1));agF=ds(d);renderHoy();return}
  if(b.id==="hoyb"){agF=hoyStr();renderHoy();return}
  if(b.id==="actauto"){activarAuto();return}
  if(b.id==="bkd"){bajar();return}
  if(b.id==="resv"||b.id==="resx"){var ym=$("mes").value||hoyStr().slice(0,7),rs=resumenMes(ym);
   if(b.id==="resx"){descarga("peluqueria-mes-"+ym+".csv",csvMes(ym,rs),"text/csv;charset=utf-8");return}
   $("resu").className="";$("resu").innerHTML='Citas: <b>'+rs.tot.n+'</b> · Hechas: <b>'+rs.tot.fin+'</b> · Cobrado: <b>'+rs.tot.tot.toFixed(2)+'</b> · Canceladas: <b>'+rs.tot.canc+'</b> · No vinieron: <b>'+rs.tot.nov+'</b>';return}
  if(b.id==="mz"){$("mod").hidden=true;return}
  if(b.id==="mx"){descarga("peluqueria-"+cierre+".csv",csvDia(),"text/csv;charset=utf-8");cerrarOk();return}
  if(b.id==="mn"){descarga("peluqueria-"+cierre+".txt",txtDia(),"text/plain;charset=utf-8");cerrarOk();return}
  if(b.id==="mc"){bajar();cerrarOk();return}
  if(b.id==="pinok"){pinEntrar();return}
  if(b.id==="pinrst"){if(!confirm("Esto quita el PIN. Tus datos NO se borran. ¿Continuar?"))return;localStorage.removeItem(PK);unlocked=true;renderLock();renderAll();return}
 }
 if(r){sel=r.dataset.open;borrar=null;pe=null;pen=0;pd=null;edV=null;renderLista();renderFicha();return}
});
function nuevo(nombre){var c={id:"c"+Date.now(),nombre:nombre||"Cliente nuevo",tel:"",notas:"",visitas:[]};D.clientes.push(c);save();sel=c.id;borrar=null;edV=null;pe=null;pd=null;renderAll();var n=$("fn");if(n){n.focus();n.select()}}
function pinEntrar(){var p=$("pin").value.trim();if(!/^\d{4,6}$/.test(p)){$("lkm").textContent="Usa entre 4 y 6 números.";return}
 var has=localStorage.getItem(PK);
 if(!has){localStorage.setItem(PK,hp(p))}else if(has!==hp(p)){$("lkm").textContent="PIN incorrecto.";return}
 unlocked=true;renderLock();renderAll();$("q").focus()}
document.addEventListener("keydown",function(e){
 if(e.target.id==="pin"&&e.key==="Enter"){pinEntrar();return}
 if(e.key==="/"&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)&&unlocked){e.preventDefault();$("q").focus()}
});
document.addEventListener("change",function(e){
 if(e.target.id==="bkf"){var fl=e.target.files[0];if(!fl)return;var rd=new FileReader();rd.onload=function(){try{var n=JSON.parse(rd.result);if(!n.clientes)throw 0;D=n;normalize();save();sel=null;renderAll();estado("Archivo cargado.")}catch(x){estado("Archivo no válido.")}};rd.readAsText(fl)}
 if(e.target.id==="vsv"){var s=D.servicios[e.target.value];if(!s)return;$("vs").value=s.n;$("vp").value=s.p;if($("vi").value)$("ve").value=sumaMin($("vi").value,s.m)}
});
document.addEventListener("input",function(e){
 var id=e.target.id;
 if(id==="ag"){if(e.target.value){agF=e.target.value;renderHoy()}return}
 if(id==="vi"){var s=D.servicios[$("vsv").value];$("ve").value=s?sumaMin(e.target.value,s.m):mas1h(e.target.value);return}
 var c=byId(sel);if(!c)return;
 if(id==="fn"){c.nombre=e.target.value;save();renderLista();renderHoy()}
 if(id==="ft"){c.tel=e.target.value;save();renderLista()}
 if(id==="fo"){c.notas=e.target.value;save()}
});
$("q").addEventListener("input",renderLista);
$("q").addEventListener("keydown",function(e){if(e.key==="Enter"){var q=norm($("q").value.trim());if(!q)return;
 var l=D.clientes.filter(function(c){return norm(c.nombre).indexOf(q)>-1});
 if(l.length===1||(l.length&&norm(l[0].nombre)===q)){sel=l[0].id;renderLista();renderFicha()}else if(!l.length){nuevo($("q").value.trim());$("q").value="";renderLista()}}});

/* ---- Arranque ---- */
$("svt").value=D.servicios.map(function(s){return s.n+";"+s.p+";"+s.m}).join("\n");
agF=hoyStr();$("mes").value=hoyStr().slice(0,7);
load();$("svt").value=D.servicios.map(function(s){return s.n+";"+s.p+";"+s.m}).join("\n");
renderLock();renderAll();
(async function(){try{auto=await idbOp("readonly",function(s){return s.get("h")});
 if(auto){if((await auto.queryPermission({mode:"readwrite"}))==="granted")escribirAuto();else estado("Pulsa “Activar copia automática” para reconectar "+auto.name)}}catch(e){}})();
})();
