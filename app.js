/* Мой бюджет — учёт доходов/расходов + дневной лимит. Данные хранятся только на этом устройстве. */
(function(){
'use strict';
var APP_VERSION='17.17.10'; /* = version in version.json and CACHE in sw.js. После 17 — 17.1 … 17.17, затем 17.17.1 */
/* сравнение версий вида 15, 17.1, 17.17.1: <0, 0, >0 */
/* версия для компьютера: окно шире 1024 px — боковое меню, две колонки, окна по центру, клавиатура */
var DESK=false,TOUCH=!!(window.matchMedia&&matchMedia('(pointer:coarse)').matches),ANDROID=/Android/i.test(navigator.userAgent);
/* Android (версия 17.8): Apple Pay и команд iPhone нет — тот же сервер нужен для синхронизации, уведомлений и чеков */
var AP_T=ANDROID?'Сервер и чеки':'Apple Pay и чеки',AP_SAME=ANDROID?'':' — тот же, что для Apple Pay';
function deskCheck(){var d=!!(window.matchMedia&&matchMedia('(min-width:1024px)').matches);if(d===DESK)return;DESK=d;document.documentElement.classList.toggle('desk',d);if(typeof UI!=='undefined'&&UI.loaded)render()}
function DEV(){return DESK||!TOUCH?'этом устройстве':'этом телефоне'}
function vcmp(a,b){a=String(a).split('.');b=String(b).split('.');for(var i=0;i<Math.max(a.length,b.length);i++){var x=+(a[i]||0),y=+(b[i]||0);if(x!==y)return x-y}return a.length-b.length}
var app=document.getElementById('app'),ov=document.getElementById('ov'),tipEl=document.getElementById('tip'),toastEl=document.getElementById('toast');

/* ================= utils ================= */
function pad(n){return String(n).padStart(2,'0')}
function ds(y,m,d){return y+'-'+pad(m)+'-'+pad(d)}
function P(s){var a=s.split('-').map(Number);return{y:a[0],m:a[1],d:a[2]}}
function U(s){var p=P(s);return Date.UTC(p.y,p.m-1,p.d)}
function fromU(t){var D=new Date(t);return ds(D.getUTCFullYear(),D.getUTCMonth()+1,D.getUTCDate())}
function addDays(s,n){return fromU(U(s)+n*864e5)}
function diff(a,b){return Math.round((U(b)-U(a))/864e5)}
function today(){var D=new Date();return ds(D.getFullYear(),D.getMonth()+1,D.getDate())}
function localDay(t){var D=new Date(t);return ds(D.getFullYear(),D.getMonth()+1,D.getDate())}
function dim(y,m){return new Date(Date.UTC(y,m,0)).getUTCDate()}
/* время операции «ЧЧ:ММ»: из t, если оно настоящее (не условный полдень для прошлых дат и в тот же день) */
function txTime(x){var t=x&&x.t;if(!(t>1e11)||!isDate(x.date)||t===U(x.date)+12*36e5||localDay(t)!==x.date)return '';return hm(t)}
function isTime(s){return /^([01]\d|2[0-3]):[0-5]\d$/.test(s||'')}
function atTime(date,tm){var p=P(date),a=tm.split(':');return new Date(p.y,p.m-1,p.d,+a[0],+a[1]).getTime()}
function isDate(s){return /^\d{4}-\d{2}-\d{2}$/.test(s||'')}
function wdi(s){return (new Date(U(s)).getUTCDay()+6)%7}
function weekStart(s){return addDays(s,-wdi(s))}
function mkOf(s){return s.slice(0,7)}
function addMonths(mk,n){var a=mk.split('-').map(Number),y=a[0],m=a[1]+n;while(m>12){m-=12;y++}while(m<1){m+=12;y--}return y+'-'+pad(m)}
function mRange(mk){var a=mk.split('-').map(Number);return{from:mk+'-01',to:ds(a[0],a[1],dim(a[0],a[1]))}}
var MON=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
var MONS=['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
var MONG=['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
var WD=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
function mTitle(mk){var a=mk.split('-').map(Number);return MON[a[1]-1]+' '+a[0]}
function shortDate(s){var p=P(s);return p.d+' '+MONS[p.m-1]}
function longDate(s){var p=P(s);return ['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'][wdi(s)]+', '+p.d+' '+MONG[p.m-1]}
function range(p){return shortDate(p.start)+' – '+shortDate(p.end)}
var nf=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0});
function fmt(n){n=Math.round(n);return (n<0?'−':'')+nf.format(Math.abs(n))}
function fmtS(n){return (Math.round(n)>0?'+':'')+fmt(n)}
function cls(n){n=Math.round(n);return n<0?'neg':n>0?'pos':''}
function fmtK(n){var a=Math.abs(n),s=n<0?'−':'';if(a<1000)return s+Math.round(a);if(a<1e4)return s+(a/1e3).toFixed(1).replace('.0','').replace('.',',')+'к';if(a<1e6)return s+Math.round(a/1e3)+'к';return s+(a/1e6).toFixed(a<1e7?1:0).replace('.0','').replace('.',',')+'м'}
function digits(v){return String(v==null?'':v).replace(/\D/g,'')}
function hm(t){var D=new Date(t);return pad(D.getHours())+':'+pad(D.getMinutes())}
function newId(){return Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4)}
function plural(n,a,b,c){n=Math.abs(n)%100;var n1=n%10;if(n>10&&n<20)return c;if(n1>1&&n1<5)return b;if(n1===1)return a;return c}
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
function clone(o){return JSON.parse(JSON.stringify(o))}
function draft(k,def){return UI.d[k]!==undefined?UI.d[k]:def}
function money(k,def){var v=digits(draft(k,def==null?'':String(def)));return v===''?'':nf.format(+v)}
var ICRE=/^\s*((?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|‍|️|⃣)+)\s*/u;
function splitName(n){n=String(n||'').trim();var m=n.match(ICRE);if(m){var rest=n.slice(m[0].length).trim();return{icon:m[1],label:rest||n}}return{icon:null,label:n}}
function cap(s){return s?s.charAt(0).toUpperCase()+s.slice(1):s}

/* ================= state ================= */
var D=null; /* data */
var UI={tab:'ops',ov:'days',month:mkOf(today()),year:+today().slice(0,4),calSel:null,search:null,
  sp:'month',sAnchor:today(),sType:'exp',sCat:null,sShop:null,
  rp:'pl',rPer:'month',rAnchor:today(),rSort:null,rFrom:null,rTo:null,
  lv:'today',pgT:'d',pgA:today(),hist:null,sheet:null,flt:null,editor:null,catEdit:null,setView:null,catType:'exp',
  d:{},pending:null,pendingKind:null,resetArm:false,loaded:false,focusK:null,lastDay:null,dismiss:{}};
var C={cat:{},byDate:{},top:{}};

function randKey(){var a=new Uint8Array(18),r='';try{crypto.getRandomValues(a)}catch(e){for(var i=0;i<a.length;i++)a[i]=Math.random()*256}for(var j=0;j<a.length;j++)r+='abcdefghijkmnpqrstuvwxyz23456789'.charAt(a[j]%32);return r}
function emptyData(){return{v:2,cats:[],tx:[],limit:null,zero:{},lastBackup:null,importedAt:null}}
/* v17.17.5: перенос в следующий период — у каждого периода свой (p.np — остаток не переходит, p.nm — недостаток не переходит).
   Прежние общие флаги (noNextPlus/noNextMinus, а также noPlus/noMinus, которые действовали и между периодами) раскладываются
   по уже существующим периодам; p.cf — период считается по-старому (переходит остаток последнего дня), чтобы прошлые цифры не изменились.
   true — данные изменились: вызывающий увеличивает mt.limit на 1, чтобы при синхронизации победил новый вид. */
function migCarry(st){
  if(!st||!(st.noNextPlus||st.noNextMinus||(!st.cv&&(st.noPlus||st.noMinus))))return false;
  var day=!st.cv,np=st.noNextPlus||day&&st.noPlus,nm=st.noNextMinus||day&&st.noMinus,cf=day&&!!st.noPlus!==!!st.noMinus;
  st.periods.forEach(function(p){if(np)p.np=1;if(nm)p.nm=1;if(cf)p.cf=1});
  delete st.noNextPlus;delete st.noNextMinus;st.cv=1;return true;
}
function normalize(d){
  d=d||emptyData();
  d.v=2;d.cats=Array.isArray(d.cats)?d.cats:[];d.tx=Array.isArray(d.tx)?d.tx:[];d.zero=d.zero||{};
  if(d.limit&&(!Array.isArray(d.limit.periods)||!d.limit.periods.length))d.limit=null;
  d.mt=d.mt&&typeof d.mt==='object'?d.mt:{};if(migCarry(d.limit))d.mt.limit=(d.mt.limit||0)+1;
  d.inbox=Array.isArray(d.inbox)?d.inbox:[];d.goals=Array.isArray(d.goals)?d.goals:[];d.debts=Array.isArray(d.debts)?d.debts:[];d.dops=Array.isArray(d.dops)?d.dops:[];d.mcat=d.mcat||{};d.mname=d.mname||{};d.apSeen=Array.isArray(d.apSeen)?d.apSeen:[];d.rcSeen=Array.isArray(d.rcSeen)?d.rcSeen:[];
  d.del=d.del&&typeof d.del==='object'?d.del:{};d.ap=d.ap||{url:'',key:''};if(!d.ap.key)d.ap.key=randKey();
  return d;
}
function rebuild(){
  C.cat={};C.byDate={};
  D.cats.forEach(function(c){C.cat[c.id]=c});
  D.tx.forEach(function(t){(C.byDate[t.date]||(C.byDate[t.date]=[])).push(t)});
  Object.keys(C.byDate).forEach(function(k){C.byDate[k].sort(function(a,b){return (b.t||0)-(a.t||0)})});
  /* fixed colour slot per top-level category (by order, active first) */
  C.slot={};
  var vol={};D.tx.forEach(function(t){var k=topId(t.cat);vol[k]=(vol[k]||0)+t.amount});
  ['exp','inc'].forEach(function(type){
    tops(type,true).sort(function(a,b){return (vol[b.id]||0)-(vol[a.id]||0)||a.order-b.order}).forEach(function(c,i){C.slot[c.id]=i});
  });
}
function tops(type,withArch){return D.cats.filter(function(c){return c.type===type&&!c.parent&&(withArch||!c.archived)}).sort(function(a,b){return (a.archived-b.archived)||(a.order-b.order)})}
function subs(pid,withArch){return D.cats.filter(function(c){return c.parent===pid&&(withArch||!c.archived)}).sort(function(a,b){return (a.archived-b.archived)||(a.order-b.order)})}
function topId(id){var c=C.cat[id];return c&&c.parent&&C.cat[c.parent]?c.parent:id}
function catLabel(id){var c=C.cat[id];if(!c)return 'Без категории';var p=c.parent&&C.cat[c.parent];return p?splitName(p.name).label+' · '+splitName(c.name).label:splitName(c.name).label}
/* category icons: Lucide v0.460.0 (lucide.dev), ISC License, © Lucide Contributors — see LICENSES.md */
var ICONS={"hand-coins":"<path d=\"M11 15h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 17\"/><path d=\"m7 21 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9\"/><path d=\"m2 16 6 6\"/><circle cx=\"16\" cy=\"9\" r=\"2.9\"/><circle cx=\"6\" cy=\"5\" r=\"3\"/>","shopping-cart":"<svg class=\"lucide lucide-shopping-cart\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <circle cx=\"8\" cy=\"21\" r=\"1\"/> <circle cx=\"19\" cy=\"21\" r=\"1\"/> <path d=\"M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12\"/>","shopping-basket":"<svg class=\"lucide lucide-shopping-basket\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"m15 11-1 9\"/> <path d=\"m19 11-4-7\"/> <path d=\"M2 11h20\"/> <path d=\"m3.5 11 1.6 7.4a2 2 0 0 0 2 1.6h9.8a2 2 0 0 0 2-1.6l1.7-7.4\"/> <path d=\"M4.5 15.5h15\"/> <path d=\"m5 11 4-7\"/> <path d=\"m9 11 1 9\"/>","utensils":"<svg class=\"lucide lucide-utensils\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2\"/> <path d=\"M7 2v20\"/> <path d=\"M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7\"/>","coffee":"<svg class=\"lucide lucide-coffee\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M10 2v2\"/> <path d=\"M14 2v2\"/> <path d=\"M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1\"/> <path d=\"M6 2v2\"/>","pizza":"<svg class=\"lucide lucide-pizza\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"m12 14-1 1\"/> <path d=\"m13.75 18.25-1.25 1.42\"/> <path d=\"M17.775 5.654a15.68 15.68 0 0 0-12.121 12.12\"/> <path d=\"M18.8 9.3a1 1 0 0 0 2.1 7.7\"/> <path d=\"M21.964 20.732a1 1 0 0 1-1.232 1.232l-18-5a1 1 0 0 1-.695-1.232A19.68 19.68 0 0 1 15.732 2.037a1 1 0 0 1 1.232.695z\"/>","car-taxi-front":"<svg class=\"lucide lucide-car-taxi-front\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M10 2h4\"/> <path d=\"m21 8-2 2-1.5-3.7A2 2 0 0 0 15.646 5H8.4a2 2 0 0 0-1.903 1.257L5 10 3 8\"/> <path d=\"M7 14h.01\"/> <path d=\"M17 14h.01\"/> <rect width=\"18\" height=\"8\" x=\"3\" y=\"10\" rx=\"2\"/> <path d=\"M5 18v2\"/> <path d=\"M19 18v2\"/>","bus":"<svg class=\"lucide lucide-bus\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M8 6v6\"/> <path d=\"M15 6v6\"/> <path d=\"M2 12h19.6\"/> <path d=\"M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3\"/> <circle cx=\"7\" cy=\"18\" r=\"2\"/> <path d=\"M9 18h5\"/> <circle cx=\"16\" cy=\"18\" r=\"2\"/>","car":"<svg class=\"lucide lucide-car\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2\"/> <circle cx=\"7\" cy=\"17\" r=\"2\"/> <path d=\"M9 17h6\"/> <circle cx=\"17\" cy=\"17\" r=\"2\"/>","fuel":"<svg class=\"lucide lucide-fuel\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <line x1=\"3\" x2=\"15\" y1=\"22\" y2=\"22\"/> <line x1=\"4\" x2=\"14\" y1=\"9\" y2=\"9\"/> <path d=\"M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18\"/> <path d=\"M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 2 2a2 2 0 0 0 2-2V9.83a2 2 0 0 0-.59-1.42L18 5\"/>","train-front":"<svg class=\"lucide lucide-train-front\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M8 3.1V7a4 4 0 0 0 8 0V3.1\"/> <path d=\"m9 15-1-1\"/> <path d=\"m15 15 1-1\"/> <path d=\"M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z\"/> <path d=\"m8 19-2 3\"/> <path d=\"m16 19 2 3\"/>","house":"<svg class=\"lucide lucide-house\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8\"/> <path d=\"M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\"/>","zap":"<svg class=\"lucide lucide-zap\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z\"/>","droplet":"<svg class=\"lucide lucide-droplet\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z\"/>","flame":"<svg class=\"lucide lucide-flame\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z\"/>","smartphone":"<svg class=\"lucide lucide-smartphone\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <rect width=\"14\" height=\"20\" x=\"5\" y=\"2\" rx=\"2\" ry=\"2\"/> <path d=\"M12 18h.01\"/>","wifi":"<svg class=\"lucide lucide-wifi\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M12 20h.01\"/> <path d=\"M2 8.82a15 15 0 0 1 20 0\"/> <path d=\"M5 12.859a10 10 0 0 1 14 0\"/> <path d=\"M8.5 16.429a5 5 0 0 1 7 0\"/>","shirt":"<svg class=\"lucide lucide-shirt\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z\"/>","pill":"<svg class=\"lucide lucide-pill\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z\"/> <path d=\"m8.5 8.5 7 7\"/>","stethoscope":"<svg class=\"lucide lucide-stethoscope\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M11 2v2\"/> <path d=\"M5 2v2\"/> <path d=\"M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1\"/> <path d=\"M8 15a6 6 0 0 0 12 0v-3\"/> <circle cx=\"20\" cy=\"10\" r=\"2\"/>","heart-pulse":"<svg class=\"lucide lucide-heart-pulse\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z\"/> <path d=\"M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27\"/>","dumbbell":"<svg class=\"lucide lucide-dumbbell\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M14.4 14.4 9.6 9.6\"/> <path d=\"M18.657 21.485a2 2 0 1 1-2.829-2.828l-1.767 1.768a2 2 0 1 1-2.829-2.829l6.364-6.364a2 2 0 1 1 2.829 2.829l-1.768 1.767a2 2 0 1 1 2.828 2.829z\"/> <path d=\"m21.5 21.5-1.4-1.4\"/> <path d=\"M3.9 3.9 2.5 2.5\"/> <path d=\"M6.404 12.768a2 2 0 1 1-2.829-2.829l1.768-1.767a2 2 0 1 1-2.828-2.829l2.828-2.828a2 2 0 1 1 2.829 2.828l1.767-1.768a2 2 0 1 1 2.829 2.829z\"/>","sparkles":"<svg class=\"lucide lucide-sparkles\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z\"/> <path d=\"M20 3v4\"/> <path d=\"M22 5h-4\"/> <path d=\"M4 17v2\"/> <path d=\"M5 18H3\"/>","scissors":"<svg class=\"lucide lucide-scissors\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <circle cx=\"6\" cy=\"6\" r=\"3\"/> <path d=\"M8.12 8.12 12 12\"/> <path d=\"M20 4 8.12 15.88\"/> <circle cx=\"6\" cy=\"18\" r=\"3\"/> <path d=\"M14.8 14.8 20 20\"/>","clapperboard":"<svg class=\"lucide lucide-clapperboard\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3Z\"/> <path d=\"m6.2 5.3 3.1 3.9\"/> <path d=\"m12.4 3.4 3.1 4\"/> <path d=\"M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z\"/>","gamepad-2":"<svg class=\"lucide lucide-gamepad-2\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <line x1=\"6\" x2=\"10\" y1=\"11\" y2=\"11\"/> <line x1=\"8\" x2=\"8\" y1=\"9\" y2=\"13\"/> <line x1=\"15\" x2=\"15.01\" y1=\"12\" y2=\"12\"/> <line x1=\"18\" x2=\"18.01\" y1=\"10\" y2=\"10\"/> <path d=\"M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z\"/>","music":"<svg class=\"lucide lucide-music\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M9 18V5l12-2v13\"/> <circle cx=\"6\" cy=\"18\" r=\"3\"/> <circle cx=\"18\" cy=\"16\" r=\"3\"/>","gift":"<svg class=\"lucide lucide-gift\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <rect x=\"3\" y=\"8\" width=\"18\" height=\"4\" rx=\"1\"/> <path d=\"M12 8v13\"/> <path d=\"M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7\"/> <path d=\"M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5\"/>","baby":"<svg class=\"lucide lucide-baby\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M9 12h.01\"/> <path d=\"M15 12h.01\"/> <path d=\"M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5\"/> <path d=\"M19 6.3a9 9 0 0 1 1.8 3.9 2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1\"/>","graduation-cap":"<svg class=\"lucide lucide-graduation-cap\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z\"/> <path d=\"M22 10v6\"/> <path d=\"M6 12.5V16a6 3 0 0 0 12 0v-3.5\"/>","book-open":"<svg class=\"lucide lucide-book-open\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M12 7v14\"/> <path d=\"M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z\"/>","plane":"<svg class=\"lucide lucide-plane\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z\"/>","bed":"<svg class=\"lucide lucide-bed\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M2 4v16\"/> <path d=\"M2 8h18a2 2 0 0 1 2 2v10\"/> <path d=\"M2 17h20\"/> <path d=\"M6 8v9\"/>","repeat":"<svg class=\"lucide lucide-repeat\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"m17 2 4 4-4 4\"/> <path d=\"M3 11v-1a4 4 0 0 1 4-4h14\"/> <path d=\"m7 22-4-4 4-4\"/> <path d=\"M21 13v1a4 4 0 0 1-4 4H3\"/>","laptop":"<svg class=\"lucide lucide-laptop\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9m16 0H4m16 0 1.28 2.55a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45L4 16\"/>","paw-print":"<svg class=\"lucide lucide-paw-print\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <circle cx=\"11\" cy=\"4\" r=\"2\"/> <circle cx=\"18\" cy=\"8\" r=\"2\"/> <circle cx=\"20\" cy=\"16\" r=\"2\"/> <path d=\"M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z\"/>","landmark":"<svg class=\"lucide lucide-landmark\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <line x1=\"3\" x2=\"21\" y1=\"22\" y2=\"22\"/> <line x1=\"6\" x2=\"6\" y1=\"18\" y2=\"11\"/> <line x1=\"10\" x2=\"10\" y1=\"18\" y2=\"11\"/> <line x1=\"14\" x2=\"14\" y1=\"18\" y2=\"11\"/> <line x1=\"18\" x2=\"18\" y1=\"18\" y2=\"11\"/> <polygon points=\"12 2 20 7 4 7\"/>","receipt":"<svg class=\"lucide lucide-receipt\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z\"/> <path d=\"M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8\"/> <path d=\"M12 17.5v-11\"/>","hand-heart":"<svg class=\"lucide lucide-hand-heart\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M11 14h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 16\"/> <path d=\"m7 20 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9\"/> <path d=\"m2 15 6 6\"/> <path d=\"M19.5 8.5c.7-.7 1.5-1.6 1.5-2.7A2.73 2.73 0 0 0 16 4a2.78 2.78 0 0 0-5 1.8c0 1.2.8 2 1.5 2.8L16 12Z\"/>","users":"<svg class=\"lucide lucide-users\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\"/> <circle cx=\"9\" cy=\"7\" r=\"4\"/> <path d=\"M22 21v-2a4 4 0 0 0-3-3.87\"/> <path d=\"M16 3.13a4 4 0 0 1 0 7.75\"/>","beer":"<svg class=\"lucide lucide-beer\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M17 11h1a3 3 0 0 1 0 6h-1\"/> <path d=\"M9 12v6\"/> <path d=\"M13 12v6\"/> <path d=\"M14 7.5c-1 0-1.44.5-3 .5s-2-.5-3-.5-1.72.5-2.5.5a2.5 2.5 0 0 1 0-5c.78 0 1.57.5 2.5.5S9.44 2 11 2s2 1.5 3 1.5 1.72-.5 2.5-.5a2.5 2.5 0 0 1 0 5c-.78 0-1.5-.5-2.5-.5Z\"/> <path d=\"M5 8v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8\"/>","cigarette":"<svg class=\"lucide lucide-cigarette\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M17 12H3a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h14\"/> <path d=\"M18 8c0-2.5-2-2.5-2-5\"/> <path d=\"M21 16a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1\"/> <path d=\"M22 8c0-2.5-2-2.5-2-5\"/> <path d=\"M7 12v4\"/>","sofa":"<svg class=\"lucide lucide-sofa\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3\"/> <path d=\"M2 16a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0z\"/> <path d=\"M4 18v2\"/> <path d=\"M20 18v2\"/> <path d=\"M12 4v9\"/>","wrench":"<svg class=\"lucide lucide-wrench\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z\"/>","briefcase":"<svg class=\"lucide lucide-briefcase\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16\"/> <rect width=\"20\" height=\"14\" x=\"2\" y=\"6\" rx=\"2\"/>","wallet":"<svg class=\"lucide lucide-wallet\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1\"/> <path d=\"M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4\"/>","banknote":"<svg class=\"lucide lucide-banknote\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <rect width=\"20\" height=\"12\" x=\"2\" y=\"6\" rx=\"2\"/> <circle cx=\"12\" cy=\"12\" r=\"2\"/> <path d=\"M6 12h.01M18 12h.01\"/>","trending-up":"<svg class=\"lucide lucide-trending-up\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <polyline points=\"22 7 13.5 15.5 8.5 10.5 2 17\"/> <polyline points=\"16 7 22 7 22 13\"/>","percent":"<svg class=\"lucide lucide-percent\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <line x1=\"19\" x2=\"5\" y1=\"5\" y2=\"19\"/> <circle cx=\"6.5\" cy=\"6.5\" r=\"2.5\"/> <circle cx=\"17.5\" cy=\"17.5\" r=\"2.5\"/>","tag":"<svg class=\"lucide lucide-tag\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z\"/> <circle cx=\"7.5\" cy=\"7.5\" r=\".5\" fill=\"currentColor\"/>","piggy-bank":"<svg class=\"lucide lucide-piggy-bank\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5z\"/> <path d=\"M2 9v1c0 1.1.9 2 2 2h1\"/> <path d=\"M16 11h.01\"/>","coins":"<svg class=\"lucide lucide-coins\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <circle cx=\"8\" cy=\"8\" r=\"6\"/> <path d=\"M18.09 10.37A6 6 0 1 1 10.34 18\"/> <path d=\"M7 6h1v4\"/> <path d=\"m16.71 13.88.7.71-2.82 2.82\"/>","package":"<svg class=\"lucide lucide-package\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z\"/> <path d=\"M12 22V12\"/> <path d=\"m3.3 7 7.703 4.734a2 2 0 0 0 1.994 0L20.7 7\"/> <path d=\"m7.5 4.27 9 5.15\"/>","circle-ellipsis":"<svg class=\"lucide lucide-circle-ellipsis\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <circle cx=\"12\" cy=\"12\" r=\"10\"/> <path d=\"M17 12h.01\"/> <path d=\"M12 12h.01\"/> <path d=\"M7 12h.01\"/>","store":"<svg class=\"lucide lucide-store\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7\"/> <path d=\"M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8\"/> <path d=\"M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4\"/> <path d=\"M2 7h20\"/> <path d=\"M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7\"/>","ticket":"<svg class=\"lucide lucide-ticket\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z\"/> <path d=\"M13 5v2\"/> <path d=\"M13 17v2\"/> <path d=\"M13 11v2\"/>","palette":"<svg class=\"lucide lucide-palette\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <circle cx=\"13.5\" cy=\"6.5\" r=\".5\" fill=\"currentColor\"/> <circle cx=\"17.5\" cy=\"10.5\" r=\".5\" fill=\"currentColor\"/> <circle cx=\"8.5\" cy=\"7.5\" r=\".5\" fill=\"currentColor\"/> <circle cx=\"6.5\" cy=\"12.5\" r=\".5\" fill=\"currentColor\"/> <path d=\"M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z\"/>","glasses":"<svg class=\"lucide lucide-glasses\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <circle cx=\"6\" cy=\"15\" r=\"4\"/> <circle cx=\"18\" cy=\"15\" r=\"4\"/> <path d=\"M14 15a2 2 0 0 0-2-2 2 2 0 0 0-2 2\"/> <path d=\"M2.5 13 5 7c.7-1.3 1.4-2 3-2\"/> <path d=\"M21.5 13 19 7c-.7-1.3-1.5-2-3-2\"/>","cake":"<svg class=\"lucide lucide-cake\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8\"/> <path d=\"M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1\"/> <path d=\"M2 21h20\"/> <path d=\"M7 8v3\"/> <path d=\"M12 8v3\"/> <path d=\"M17 8v3\"/> <path d=\"M7 4h.01\"/> <path d=\"M12 4h.01\"/> <path d=\"M17 4h.01\"/>","dog":"<svg class=\"lucide lucide-dog\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M11.25 16.25h1.5L12 17z\"/> <path d=\"M16 14v.5\"/> <path d=\"M4.42 11.247A13.152 13.152 0 0 0 4 14.556C4 18.728 7.582 21 12 21s8-2.272 8-6.444a11.702 11.702 0 0 0-.493-3.309\"/> <path d=\"M8 14v.5\"/> <path d=\"M8.5 8.5c-.384 1.05-1.083 2.028-2.344 2.5-1.931.722-3.576-.297-3.656-1-.113-.994 1.177-6.53 4-7 1.923-.321 3.651.845 3.651 2.235A7.497 7.497 0 0 1 14 5.277c0-1.39 1.844-2.598 3.767-2.277 2.823.47 4.113 6.006 4 7-.08.703-1.725 1.722-3.656 1-1.261-.472-1.855-1.45-2.239-2.5\"/>","tree-palm":"<svg class=\"lucide lucide-tree-palm\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <path d=\"M13 8c0-2.76-2.46-5-5.5-5S2 5.24 2 8h2l1-1 1 1h4\"/> <path d=\"M13 7.14A5.82 5.82 0 0 1 16.5 6c3.04 0 5.5 2.24 5.5 5h-3l-1-1-1 1h-3\"/> <path d=\"M5.89 9.71c-2.15 2.15-2.3 5.47-.35 7.43l4.24-4.25.7-.7.71-.71 2.12-2.12c-1.95-1.96-5.27-1.8-7.42.35\"/> <path d=\"M11 15.5c.5 2.5-.17 4.5-1 6.5h4c2-5.5-.5-12-1-14\"/>","smile":"<svg class=\"lucide lucide-smile\" xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" > <circle cx=\"12\" cy=\"12\" r=\"10\"/> <path d=\"M8 14s1.5 2 4 2 4-2 4-2\"/> <line x1=\"9\" x2=\"9.01\" y1=\"9\" y2=\"9\"/> <line x1=\"15\" x2=\"15.01\" y1=\"9\" y2=\"9\"/>"};
var ICON_RULES=[
  [/кофе|чай\b|кофейн/,'coffee'],[/пицц/,'pizza'],[/кафе|ресторан|обед|ужин|фастфуд|еда|питани|столов/,'utensils'],
  [/продукт|супермаркет|бакале/,'shopping-cart'],[/такси/,'car-taxi-front'],[/поезд|жд\b|электрич/,'train-front'],
  [/транспорт|автобус|метро|проезд/,'bus'],[/бензин|топлив|заправ/,'fuel'],[/авто|машин|парковк/,'car'],
  [/товары для дома|мебел|хозтовар|быт/,'sofa'],[/ремонт|инструмент/,'wrench'],[/дом|квартир|аренд|жиль|ипотек/,'house'],
  [/коммунал|свет\b|электр/,'zap'],[/вода/,'droplet'],[/газ\b/,'flame'],[/интернет/,'wifi'],[/телефон|связь|мобил/,'smartphone'],
  [/одежд|обув/,'shirt'],[/аптек|лекарств/,'pill'],[/здоров|врач|медиц|больниц|стомат|клиник/,'heart-pulse'],
  [/спорт|зал\b|фитнес/,'dumbbell'],[/стрижк|парикмах|барбер/,'scissors'],[/красот|салон|космет|уход/,'sparkles'],
  [/кино|театр|культур|развлеч/,'clapperboard'],[/игр/,'gamepad-2'],[/музык/,'music'],[/праздн|торт|день рожд/,'cake'],[/подар/,'gift'],
  [/дет|ребен|ребён/,'baby'],[/образован|учеб|курс|школ|универ/,'graduation-cap'],[/книг/,'book-open'],
  [/путешеств|отпуск|авиа|перелет|перелёт/,'plane'],[/отел|гостиниц/,'bed'],[/мероприят|концерт|билет/,'ticket'],[/подписк/,'repeat'],
  [/техник|электрон|гаджет|компьют/,'laptop'],[/собак/,'dog'],[/питом|животн|кошк|кот\b/,'paw-print'],
  [/налог|штраф|пошлин|счет|счёт/,'receipt'],[/кредит|долг|банк|займ/,'landmark'],[/благотвор|помощ|пожертв|садака|закят/,'hand-heart'],
  [/социальн|друз|семь|родител/,'users'],[/алкогол|пиво|бар\b/,'beer'],[/сигарет|табак|кальян/,'cigarette'],
  [/зарплат|аванс|оклад/,'wallet'],[/премия|бонус/,'banknote'],[/инвест|дивиденд|вклад|процент/,'trending-up'],
  [/кэшбэк|кешбэк|кешбек|скидк/,'percent'],[/продаж/,'tag'],[/сбереж|копил/,'piggy-bank'],[/карманн|наличн/,'coins'],
  [/работ|бизнес|подработ|фриланс/,'briefcase'],[/посылк|почт|доставк/,'package'],[/магазин|покупк|маркет/,'store'],
  [/хобби|творч/,'palette'],[/оптик|очки/,'glasses'],[/отдых|пляж|море/,'tree-palm'],[/прочее|другое|разное|остальн/,'circle-ellipsis']];
function autoIcon(c){var n=splitName(c.name).label.toLowerCase().replace(/ё/g,'е');for(var i=0;i<ICON_RULES.length;i++)if(ICON_RULES[i][0].test(n))return ICON_RULES[i][1];return null}
function iconKey(c){if(!c)return 'circle-ellipsis';if(c.icon&&ICONS[c.icon])return c.icon;var k=autoIcon(c);if(k)return k;var p=c.parent&&C.cat[c.parent];return p?iconKey(p):'tag'}
function svgI(k){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+(ICONS[k]||ICONS.tag)+'</svg>'}
function catBadge(c){return '<div class="cic" style="--cc:'+colorOf(c?topId(c.id):'')+'">'+svgI(iconKey(c))+'</div>'}
function catIcon(id){return catBadge(C.cat[id]||null)}
/* «не расход»: категории-вложения (инвестиции, вклады, переводы себе) — не расход и не доход, идут в запас */
function isNX(id){var c=C.cat[id];if(!c)return false;if(c.nx)return true;var p=c.parent&&C.cat[c.parent];return !!(p&&p.nx)}
function isExp(t){return t.type==='exp'&&!isNX(t.cat)}
function isInc(t){return t.type==='inc'&&!isNX(t.cat)}
function counts(id){var c=C.cat[id];if(!c)return true;if(isNX(id))return false;if(c.nl)return false;var p=c.parent&&C.cat[c.parent];if(p&&p.nl)return false;return true}
var PAL=['--s1','--s2','--s3','--s4','--s5','--s6','--s7','--s8','--s9','--s10','--s11','--s12','--s13','--s14'];
var PALHEX=['#2a78d6','#eb6834','#1baf7a','#eda100','#e87ba4','#008300','#6250d6','#e34948','#0f9fb0','#a8662b','#b148c8','#6f8f00','#3f51b5','#d4387a'];
/* colour index of a top-level category: chosen by hand (cat.color), else by slot; slots past 8 cycle through the extra colours */
function palIdx(id){var c=C.cat[id];if(c&&c.color!=null&&PAL[c.color])return +c.color;var s=C.slot[id];return s==null?null:s<8?s:8+(s-8)%(PAL.length-8)}
function colorOf(id){var i=palIdx(id);return i==null?'var(--other)':'var('+PAL[i]+')'}

/* ================= persistence ================= */
var idb=null,saveT=null;
function idbOpen(){return new Promise(function(res){try{var r=indexedDB.open('budget-app',1);r.onupgradeneeded=function(){r.result.createObjectStore('kv')};r.onsuccess=function(){res(r.result)};r.onerror=function(){res(null)};r.onblocked=function(){res(null)}}catch(e){res(null)}})}
function idbGet(k){return new Promise(function(res){try{var q=idb.transaction('kv','readonly').objectStore('kv').get(k);q.onsuccess=function(){res(q.result)};q.onerror=function(){res(undefined)}}catch(e){res(undefined)}})}
function idbPut(k,v){return new Promise(function(res,rej){try{var t=idb.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=function(){res()};t.onerror=function(){rej(t.error)};t.onabort=function(){rej(t.error)}}catch(e){rej(e)}})}
function lsSave(d){try{localStorage.setItem('budget-app-v2',JSON.stringify(d));return true}catch(e){toast('Не удалось сохранить!');return false}}
function persist(){MUTN++;clearTimeout(saveT);saveT=setTimeout(flush,120)}
function flush(){clearTimeout(saveT);saveT=null;if(!D)return;if(stamp()&&SY&&SY.ek){SY.dirty=true;sySave();sySoon()}var data=clone(D);if(idb)idbPut('state',data).catch(function(){lsSave(data)});else lsSave(data);wsSoon();notesSoon()}
document.addEventListener('visibilitychange',function(){
  if(document.hidden){UI.hiddenAt=Date.now();if(saveT)flush();return}
  if(SEC.pin&&UI.hiddenAt&&Date.now()-UI.hiddenAt>LOCK_MS&&!(UI.lock&&UI.lock.mode==='unlock'))lockNow();
  var away=UI.hiddenAt?Date.now()-UI.hiddenAt:0;UI.hiddenAt=0;if(away>2500)fabWant();tick();if(away>2500)syncNow();
});
/* плавающая кнопка «Вставить чек» на 10 с после запуска и возврата в приложение (iOS не даёт вставить без касания) */
var fabEl=null,fabT=null;
function fabWant(){if(!TOUCH||!navigator.clipboard||!navigator.clipboard.readText)return;UI.fabWant=true;fabTry()}
function fabTry(){if(!UI.fabWant||!UI.loaded||UI.lock||!D||!D.cats.length)return;UI.fabWant=false;
  if(!fabEl){fabEl=document.createElement('button');fabEl.className='pastefab';fabEl.setAttribute('data-act','paste-rc');fabEl.innerHTML=svgI('receipt')+'<span>Вставить чек</span>';document.body.appendChild(fabEl)}
  fabEl.classList.add('show');clearTimeout(fabT);fabT=setTimeout(fabHide,10000)}
function fabHide(){clearTimeout(fabT);if(fabEl)fabEl.classList.remove('show')}
window.addEventListener('pagehide',function(){if(saveT)flush()});

/* ================= Apple Pay ================= */
/* Shortcuts «Транзакция» -> Cloudflare Worker queue (worker/worker.js) -> here.
   Known merchant -> saved at once in its last category; new merchant -> D.inbox. */
function normM(s){return String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-яўқғҳ]+/g,'')}
function parseAmt(v){
  if(typeof v==='number')return Math.round(Math.abs(v));
  var s=String(v==null?'':v).replace(/[^\d.,]/g,'');
  s=s.replace(/[.,]\d{1,2}$/,'');
  return +s.replace(/\D/g,'')||0;
}
function merCat(key){var id=key&&D.mcat[key],c=id&&C.cat[id];return c&&!c.archived&&c.type==='exp'?id:null}
/* receipts shared from Payme / Paynet (Shortcut «В бюджет»: OCR text → server → here) */
var MONGEN={'января':1,'февраля':2,'марта':3,'апреля':4,'мая':5,'июня':6,'июля':7,'августа':8,'сентября':9,'октября':10,'ноября':11,'декабря':12};
var AGGR=/paynet|payme|click|uzum|apelsin|oson|humans|anorbank|xazna/i;
function isAnon(mk){return /^(term|stir):/.test(mk||'')}
function rNum(s){return +String(s).trim().replace(/[.,]\d{1,2}$/,'').replace(/\D/g,'')||0}
/* фискальный чек с ofd.soliq.uz (скриншот страницы) */
function parseFiscal(T,low){
  var r={src:'Налоговый чек'},j=T.match(/(?:jami to.?lov|итого к оплате|итого)\s*[:\n ]*\s*(\d[\d ,.]*\d)/i);
  if(j)r.amount=rNum(j[1]);
  var seller=T.match(/["“”«»„]\s*([^"“”«»„\n]{2,40}?)\s*["“”«»„]/),kom=T.match(/komitent[\s\S]{0,40}?(\d{9,14})/i),no=T.match(/chek raqami\s*:?\s*(\d{4,})/i);
  var sn=seller?seller[1].trim():'';
  if(kom&&(!sn||AGGR.test(sn))){r.mk='stir:'+kom[1];r.mer=(sn?cap(sn.toLowerCase()):'Чек')+' · продавец ИНН '+kom[1]}
  else if(sn){r.mer=sn;r.mk=normM(sn)||null}
  r.no=no?no[1]:'';return r;
}
function parseReceipt(text){
  var T=String(text||'').replace(/\r/g,'').replace(/[\u00a0\u202f]/g,' '),low=T.toLowerCase(),fiscal=/savdo cheki|chek raqami|jami to.?lov/.test(low);
  var r=fiscal?parseFiscal(T,low):{src:/paynet/.test(low)?'Paynet':/payme/.test(low)?'Payme':/click/.test(low)?'Click':'Чек'};
  var money=/(\d{1,3}(?:[ ,]\d{3})+|\d{4,})(?:[.,]\d{1,2})?\s*(?:сум|сўм|uzs|so'm|sum)(?![a-zа-яё])/gi,m,vals=[];
  /* amounts on promo / limit / commission lines don't count */
  var lineOf=function(i){var a=T.lastIndexOf('\n',i)+1,b=T.indexOf('\n',i);return T.slice(a,b<0?T.length:b).toLowerCase()};
  while((m=money.exec(T)))if(!/месяц|лимит|комисс|баланс|кэшб|кешб|бонус/.test(lineOf(m.index)))vals.push({v:+m[1].replace(/\D/g,''),i:m.index});
  var it=low.search(/итого|jami|к оплате|сумма оплаты/);
  var after=it>=0?vals.filter(function(x){return x.i>it&&x.v>0})[0]:null;
  var lab=T.match(/(?:цена|банковские карты|сумма платежа)\s*[:\n ]\s*(\d[\d ]*\d|\d)/i);
  if(!r.amount)r.amount=after?after.v:lab?rNum(lab[1]):vals.reduce(function(a,x){return Math.max(a,x.v)},0);
  var d=T.match(/(\d{2})[\/.](\d{2})[\/.](\d{4})(?:[,\s]+(\d{1,2}):(\d{2}))?/),dm=T.match(/(\d{1,2})\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)\s+(\d{4})(?:\s*г\.?)?(?:[,\s]+(\d{1,2}):(\d{2}))?/i),q=T.match(/[?&]c=(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})/);
  var Y,M,D0,h=12,mi=0;
  if(d){D0=+d[1];M=+d[2];Y=+d[3];if(d[4]){h=+d[4];mi=+d[5]}}
  else if(dm){D0=+dm[1];M=MONGEN[dm[2].toLowerCase()];Y=+dm[3];if(dm[4]){h=+dm[4];mi=+dm[5]}}
  else if(q){Y=+q[1];M=+q[2];D0=+q[3];h=+q[4];mi=+q[5]}
  if(Y&&M&&D0&&M<=12&&D0<=31){r.date=ds(Y,M,D0);r.t=new Date(Y,M-1,D0,h,mi).getTime()}
  var pay=fiscal?null:T.match(/(?:^|\n)\s*(оплата|перевод|пополнение)\s+([^\n]{2,60})/i);
  if(pay&&!/^(выполнен|прошл|успеш)/i.test(pay[2]))r.mer=(pay[1].toLowerCase()==='оплата'?'':cap(pay[1].toLowerCase())+' ')+pay[2].trim().replace(/\s+/g,' ');
  var term=T.match(/терминал\s*[:\n ]\s*([A-Z0-9]{5,16})/i);
  if(!r.mer&&term){r.mk='term:'+term[1].toUpperCase();r.mer=r.src+' · терминал '+term[1].toUpperCase()}
  if(!r.mer)r.mer=r.src;
  if(!r.mk)r.mk=normM(r.mer)||null;
  var tx=T.match(/номер (?:транзакции|чека)\s*[:\n ]\s*(\d{5,})/i);
  r.key=[r.src,r.date||'',r.t?hm(r.t):'',r.amount,tx?tx[1]:(r.no||'')].join('|');
  return r;
}
/* текст чека (из буфера обмена или с сервера) → операция или «Ждут категорию». Возвращает added | wait | dup | none */
function ingestReceipt(text,t0,id){
  var rc=parseReceipt(text);if(!(rc.amount>0)&&!rc.date)return 'none';
  if(D.rcSeen.indexOf(rc.key)>=0||rcNear(rc))return 'dup';
  D.rcSeen.push(rc.key);if(D.rcSeen.length>500)D.rcSeen=D.rcSeen.slice(-500);
  var t=rc.t||t0||Date.now(),date=rc.t?rc.date:localDay(t),c=rc.amount>0&&merCat(rc.mk),nm=(rc.mk&&D.mname[rc.mk])||rc.mer;id=id||('rc'+newId());
  if(rc.mer&&c){D.tx.push({id:'ap'+id,type:'exp',date:date,amount:rc.amount,cat:c,note:nm,memo:'',t:t,mer:rc.mer,mk:rc.mk,src:rc.src});return 'added'}
  D.inbox.push({id:id,amount:rc.amount||0,mer:rc.mer,mk:rc.mk,src:rc.src,date:date,t:t});return 'wait';
}
/* версия 17.10: уведомления банка / Google Wallet / СМС на Android (MacroDroid → POST /notif). Текст: строки «приложение, заголовок, текст» */
var NT_SRC='Уведомление';
function ntNum(s){s=String(s).replace(/\s+/g,'');if(/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s))s=s.replace(/,/g,'');s=s.replace(/[.,]\d{1,2}$/,'');return +s.replace(/\D/g,'')||0}
function parseNotif(text){
  /* невидимые знаки (направление текста, мягкий перенос, нулевой ширины) убираем, все виды пробелов — в обычный */
  var raw=String(text||'').replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g,'').replace(/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000\t]/g,' ').replace(/[\u2212\u2012-\u2015]/g,'-'),r0={src:NT_SRC,app:''};
  /* магический текст MacroDroid не подставился: запуск «Тест» в самом MacroDroid (данных уведомления нет) или переменные вписаны вручную */
  raw=raw.replace(/[{\[](?:not_[a-z_]+|notification)[}\]]/gi,function(){r0.tpl=1;return '\n'});if(r0.tpl)raw=raw.replace(/\n{2,}/g,'\n').replace(/^\n|\n$/g,'');
  if(r0.tpl&&!raw.trim()){r0.skip='тест MacroDroid без уведомления';return r0}
  var L=raw.replace(/\r/g,'').replace(/[   ]/g,' ').split('\n').map(function(x){return x.trim()}),app=L[0]||'',title=L[1]||'',body=L.slice(2).join(' ').trim();
  if(L.length<3){body=L.join(' ').trim();app=title='';  /* одна-две строки (строки тела склеились): ищем сумму и магазин во всём тексте */
    var ap0=body.match(/^(google\s*(?:кошел[её]к|wallet|pay)|humo\s*pay|uzum\s*(?:market|bank)?|alliance\s*pay|payme|click|paynet|tbc\s*(?:uz|bank)?|kapitalbank|anorbank|sqb\s*mobile|сообщения|messages)/i);
    if(ap0){app=ap0[1];body=body.slice(ap0[0].length).trim()}}
  var all=(title+' \n '+body),low=all.toLowerCase(),r={src:NT_SRC,app:app};
  /* приход денег, коды, отказы — не расход */
  if(/зачисл|поступ|пополн|получен|вам перев|возврат|popolnen|zachislen|postuplen|kirim|tushdi|to.?ldiril|qabul qil|credited|received|refund|top.?up/.test(low)&&!/оплат|покупк|списан|oplata|pokupka|spisan|xarid|to.?lov|purchase|payment|paid|spent/.test(low)){r.skip='приход';return r}
  if(/отклон|отказ|недостаточно|rad etil|declin|failed|не прошл/.test(low)){r.skip='отказ';return r}
  if(/(код|kod|code|parol|пароль)\b[^0-9]{0,25}\d{4,6}\b/.test(low)&&!/оплат|покупк|списан|xarid|purchase/.test(low)){r.skip='код';return r}
  var NUM='(\\d{1,3}(?:[ ,.]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)',CUR="(?:uzs|сум|сўм|so.?m|sum)(?![a-zа-яё])";
  var re=new RegExp(NUM+'\\s*'+CUR+'|'+CUR+'\\s*'+NUM,'gi'),m,vals=[];
  while((m=re.exec(all))){var pre=all.slice(Math.max(0,m.index-24),m.index).toLowerCase(),v=ntNum(m[1]||m[2]);
    if(v>0&&!/баланс|остат|доступ|qoldiq|balans|mavjud|limit|лимит|комисс|komissiya|cashback|кэшб|кешб|bonus|бонус/.test(pre))vals.push(v)}
  if(!vals.length){var lab=all.match(/(?:summa|сумма|amount|miqdor)\s*[:=]?\s*(\d[\d ,.]*\d|\d)/i);if(lab)vals.push(ntNum(lab[1]))}
  r.amount=vals[0]||0;
  if(!r.amount){r.skip='нет суммы';return r}
  /* магазин: подпись → «Оплата/Покупка …» → заголовок (Google Wallet пишет магазин в заголовке) → название приложения */
  function clean(x){return String(x||'').replace(/\*+\s*\d{2,4}|\b\d{4}\s*\*+\d*|\b\d{2}[.\/]\d{2}(?:[.\/]\d{2,4})?\b|\b\d{1,2}:\d{2}(?::\d{2})?\b/g,' ').replace(new RegExp(NUM+'\\s*'+CUR+'|'+CUR+'\\s*'+NUM,'gi'),' ').replace(/\b(?:uz|uzb)\b\.?\s*$/i,'').replace(/^[\s:;,.\-–—•|]+|[\s:;,.\-–—•|]+$/g,'').replace(/\s+/g,' ').trim()}
  var GEN=/^(оплата|покупка|платеж|платёж|списание|операция|транзакция|xarid|to.?lov|chiqim|purchase|payment|transaction|card|карта|karta|humo|uzcard|visa|mastercard|google ?(pay|wallet)|wallet|\d+)$/i;
  function ok(x){x=clean(x);return x.length>=2&&x.length<=60&&/[a-zа-яё]{2}/i.test(x)&&!GEN.test(x)&&!/карт|karta|card|баланс|balans|qoldiq|остат|успешн|соверш|выполн|одобр|amalga|muvaffaq|oshirildi|success|approved|код|kod/i.test(x)?x:''}
  function first(x){var v='';String(x||'').replace(new RegExp(NUM+'\\s*'+CUR+'|'+CUR+'\\s*'+NUM,'gi'),' ; ').split(/[;,|•>]|\.\s|\s[-–—]\s/).some(function(p){v=ok(p.replace(/^\s*(?:в|во|at|in|da|на)\s+/i,''));return !!v});return v}
  var mer='',lb=all.match(/(?:магазин|мерчант|продавец|место|получатель|merchant|mesto|magazin|sotuvchi|savdo nuqtasi|do.?kon|qabul qiluvchi)\s*[:\-]\s*([^\n;,|]{2,60})/i);
  if(lb)mer=first(lb[1]);
  if(!mer){var op=all.match(/(?:оплата|покупка|платеж|платёж|pokupka|oplata|списание|spisanie|xarid|to.?lov|purchase|payment)\s*(?:в|at|:|-|—)?\s*([^\n|]{2,140})/i);if(op)mer=first(op[1])}
  if(!mer&&title&&clean(title).toLowerCase()!==clean(app).toLowerCase())mer=ok(title);
  if(!mer)mer=first(body);
  r.mer=mer||app||NT_SRC;r.mk=mer?normM(mer)||null:null;
  return r;
}
/* одна покупка пришла и СМС, и уведомлением банка: та же сумма в пределах 3 минут */
function ntNear(a,t){return D.tx.concat(D.inbox).some(function(x){return x.amount===a&&x.src===NT_SRC&&Math.abs((x.t||0)-t)<=180000})}
function ingestNotif(n,t,id){
  var r=parseNotif(n);ntLog(n,r,t,id);
  if(r.skip)return 'none';
  if(ntNear(r.amount,t))return 'dup';
  var date=localDay(t),c=r.mk&&merCat(r.mk),nm=(r.mk&&D.mname[r.mk])||r.mer;
  if(c){D.tx.push({id:'ap'+id,type:'exp',date:date,amount:r.amount,cat:c,note:nm,memo:'',t:t,mer:r.mer,mk:r.mk,src:NT_SRC});return 'added'}
  D.inbox.push({id:id,amount:r.amount,mer:r.mer,mk:r.mk,src:NT_SRC,date:date,t:t});return 'wait';
}
/* последние уведомления (только на этом устройстве, localStorage budget-nt) — видно, что пришло и как разобралось */
function ntGet(){try{return JSON.parse(localStorage.getItem('budget-nt'))||[]}catch(e){return []}}
function ntLog(n,r,t0,id){try{var l=ntGet();l.push({t:Date.now(),t0:t0||Date.now(),id:id||'',x:String(n).slice(0,800),a:r.amount||0,m:r.skip?'':r.mer,s:r.skip||''});localStorage.setItem('budget-nt',JSON.stringify(l.slice(-8)))}catch(e){}}
/* та же покупка другим чеком (Paynet + налоговый): сумма та же, время ±3 мин */
function rcNear(rc){if(!rc.amount||!rc.t)return false;function n(x){return x.src&&x.src!=='Apple Pay'&&x.amount===rc.amount&&Math.abs((x.t||0)-rc.t)<=180000}return D.tx.some(n)||D.inbox.some(n)}
function apBase(){return String(D.ap.url||'').trim().replace(/\/+$/,'')}
/* версия 17.9: приложение и сервер — один Worker (wrangler.jsonc). Если адрес сервера не задан, проверяем, не отвечает ли сервер на этом же сайте */
var HERE=null;
function hereProbe(){if(HERE!==null||apBase()===location.origin||!/^https?:$/.test(location.protocol))return;HERE=false;
  fetch(location.origin+'/sync/ver',{cache:'no-store'}).then(function(r){return r.status===401?r.json():null}).then(function(j){if(j&&j.error==='key'){HERE=location.origin;if(!UI.editor)render()}}).catch(function(){})}
function hereCard(){hereProbe();if(!HERE||apBase()===HERE)return '';var other=apBase();if(other&&!D.ap.err&&!(SY&&SY.err))return '';return '<div class="card"><h3>Сервер уже есть на этом сайте</h3><p class="small">Приложение открыто с вашего сервера Cloudflare ('+esc(HERE.replace(/^https?:\/\//,''))+').'+(other?' Сейчас в настройках другой адрес — <b>'+esc(other.replace(/^https?:\/\//,''))+'</b>, и он не отвечает как сервер.':' Отдельный адрес вводить не нужно.')+'</p><button class="btn block mt" data-act="ap-here">'+(other?'Переключиться на этот сервер':'Подключить этот сервер')+'</button></div>'}
function netErr(e){return !!e&&e.name==='TypeError'&&/fetch|network|load failed|сет/i.test(e.message||'')}
function appErr(e){try{console.error(e)}catch(x){}return 'Ошибка приложения: '+String(e&&e.message||e).slice(0,90)}
function isJson(r){return /json/i.test(r.headers.get('content-type')||'')}
function apHere(){if(!HERE)return Promise.resolve();D.ap.url=HERE;D.ap.err=null;D.ap.last=null;delete UI.d['ap-url'];persist();return apSync(true)}
var apBusy=false,apT=0;
var DEV_ID=ANDROID?'android':/iPhone|iPad/.test(navigator.userAgent)||TOUCH&&/Macintosh/.test(navigator.userAgent)?'iphone':'pc';
function apSync(force){
  if(!D||!apBase()||!D.ap.key||apBusy||!navigator.onLine)return Promise.resolve();
  if(!force&&Date.now()-apT<30000)return Promise.resolve();
  apBusy=true;apT=Date.now();var base=apBase(),key=D.ap.key;
  return fetch(base+'/list?nv=2',{headers:{'X-Key':key},cache:'no-store'}).then(function(r){
    if(r.status===401)throw new Error('Неверный ключ');if(!r.ok)throw new Error('Ошибка сервера '+r.status);if(!isJson(r))throw new Error('По этому адресу сайт, а не сервер');return r.json();
  }).then(function(j){
    var items=(j&&j.items||[]).sort(function(a,b){return a.t-b.t}),seen={},rcSeen={},ids=[],added=0,wait=0,dup=0;
    D.apSeen.forEach(function(id){seen[id]=1});
    items.forEach(function(it){
      if(!it||!it.id)return;ids.push(it.id);if(seen[it.id])return;seen[it.id]=1;D.apSeen.push(it.id);
      var amt,mer,mk,t=+it.t||Date.now(),date=localDay(t),src='Apple Pay';
      if(it.n){var sn=ingestNotif(it.n,t,it.id);if(sn==='added')added++;else if(sn==='wait')wait++;else if(sn==='dup')dup++;return}
      if(it.text){var st=ingestReceipt(it.text,t,it.id);if(st==='added')added++;else if(st==='wait')wait++;else if(st==='dup')dup++;return}
      amt=parseAmt(it.amount);mer=String(it.merchant||'').trim().slice(0,80);mk=normM(mer);if(!(amt>0))return;
      var c=amt>0&&merCat(mk),nm=(mk&&D.mname[mk])||mer;
      if(mer&&c){D.tx.push({id:'ap'+it.id,type:'exp',date:date,amount:amt,cat:c,note:nm,memo:'',t:t,mer:mer,mk:mk,src:src});added++}
      else{D.inbox.push({id:it.id,amount:amt||0,mer:mer,mk:mk,src:src,date:date,t:t});wait++}
    });
    if(D.apSeen.length>500)D.apSeen=D.apSeen.slice(-500);
    D.ap.last=Date.now();D.ap.err=null;rebuild();flush();
    if(dup&&!added&&!wait&&!UI.lock)toast(dup>1?'Эти чеки уже записаны':'Этот чек уже записан');
    if((added||wait)&&!UI.lock)toast('Оплаты: '+(added?'добавлено '+added:'')+(added&&wait?', ':'')+(wait?'ждут категорию '+wait:''));
    if(!UI.editor)render();
    if(ids.length)return fetch(base+'/ack?d='+DEV_ID,{method:'POST',headers:{'X-Key':key,'Content-Type':'application/json'},body:JSON.stringify({ids:ids})}).catch(function(){});
  }).catch(function(e){var m=e&&e.message||'';D.ap.err=/ключ|сервер|сайт/.test(m)?m:!navigator.onLine?'Нет интернета':netErr(e)?'Нет связи с сервером':appErr(e);if(force&&!UI.editor)render()})
  .then(function(){apBusy=false});
}

/* ================= password & Face ID ================= */
var BIO=ANDROID?'Отпечаток':/Windows/.test(navigator.userAgent)?'Windows Hello':/Macintosh/.test(navigator.userAgent)&&!('ontouchend' in document)?'Touch ID':'Face ID';
/* stored apart from D (key 'sec'): not in backups, survives «Удалить все данные» */
var SEC={},LOCK_MS=4*60*1000;
function b64(buf){var u=new Uint8Array(buf),s='';for(var i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);return btoa(s)}
function unb64(s){var b=atob(s),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
function rnd(n){var u=new Uint8Array(n);crypto.getRandomValues(u);return u}
async function kdf(secret,salt){var k=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),'PBKDF2',false,['deriveBits']);return b64(await crypto.subtle.deriveBits({name:'PBKDF2',salt:unb64(salt),iterations:150000,hash:'SHA-256'},k,256))}
async function mkHash(secret){var salt=b64(rnd(16));return{salt:salt,hash:await kdf(secret,salt)}}
async function checkHash(secret,h){return !!h&&(await kdf(secret,h.salt))===h.hash}
function secSave(){try{localStorage.setItem('budget-sec',JSON.stringify(SEC))}catch(e){}if(idb)idbPut('sec',clone(SEC)).catch(function(){})}
function lockNow(){if(!SEC.pin)return;UI.lock={mode:'unlock',buf:''};render();if(SEC.fid)setTimeout(function(){fidUnlock(true)},350)}
function confirmPin(title,fn){if(!SEC.pin){fn();return}UI.lock={mode:'confirm',title:title,then:fn,buf:''}}
function waitLeft(r){return Math.max(0,Math.ceil((((r?SEC.runtil:SEC.until)||0)-Date.now())/1000))}
function failed(L,msg,r){var f=r?'rfails':'fails',u=r?'runtil':'until';SEC[f]=(SEC[f]||0)+1;if(SEC[f]%5===0){SEC[u]=Date.now()+30000;setTimeout(render,30100)}secSave();L.err=msg;L.buf='';L.shake=true}
function pinKey(k){
  var L=UI.lock;if(!L||L.busy)return;L.shake=false;
  if(k==='del'){L.buf=L.buf.slice(0,-1);return}
  if((L.mode==='unlock'||L.mode==='confirm')&&waitLeft())return;
  if(L.buf.length>=4)return;L.buf+=k;L.err=null;
  if(L.buf.length<4)return;
  var v=L.buf;
  if(L.mode==='new'){
    if(L.step===1){L.first=v;L.step=2;L.buf='';return}
    if(v!==L.first){L.step=1;L.buf='';L.first=null;L.err='Пароли не совпали, введи заново';L.shake=true;return}
    if(L.setup){UI.lock={mode:'recset',setup:true,pinTmp:v};return}
    L.busy=true;mkHash(v).then(function(h){SEC.pin=h;SEC.fails=0;SEC.until=0;secSave();var rec=L.afterRecover;UI.lock=null;toast(rec?'Новый пароль сохранён':'Пароль изменён');render()});
    return;
  }
  L.busy=true;
  checkHash(v,SEC.pin).then(function(ok){
    L.busy=false;
    if(ok){SEC.fails=0;SEC.until=0;secSave();var fn=L.mode==='confirm'?L.then:null;UI.lock=null;if(fn)fn();}
    else failed(L,'Неверный пароль');
    render();
  });
}
async function recCheck(){
  var L=UI.lock,v=String(UI.d['rec-in']||'');if(!L||L.busy)return;
  if(waitLeft(1)){render();return}
  if(!v){L.err='Введи пароль восстановления';render();return}
  L.busy=true;render();var ok=await checkHash(v,SEC.rec);L.busy=false;delete UI.d['rec-in'];
  if(ok){SEC.fails=0;SEC.until=0;SEC.rfails=0;SEC.runtil=0;secSave();UI.lock={mode:'new',step:1,buf:'',forced:true,afterRecover:true}}
  else failed(L,'Неверный пароль восстановления',1);
  render();
}
async function recSave(){
  var L=UI.lock,a=String(UI.d.rec1||''),b=String(UI.d.rec2||'');if(!L||L.busy)return;
  if(a.length<6){L.err='Не короче 6 символов';render();return}
  if(a!==b){L.err='Пароли не совпали';render();return}
  L.busy=true;render();
  var rec=await mkHash(a);
  if(L.setup){SEC={pin:await mkHash(L.pinTmp),rec:rec,fails:0,until:0}}else SEC.rec=rec;
  secSave();delete UI.d.rec1;delete UI.d.rec2;UI.lock=null;
  toast(L.setup?'Пароль включён':'Пароль восстановления изменён');render();
}
function fidAvail(){return !!(window.PublicKeyCredential&&navigator.credentials&&window.isSecureContext&&window.crypto&&crypto.subtle)}
async function fidEnable(){
  try{
    var c=await navigator.credentials.create({publicKey:{challenge:rnd(32),rp:{name:'Мой бюджет'},user:{id:rnd(16),name:'Мой бюджет',displayName:'Мой бюджет'},
      pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],authenticatorSelection:{authenticatorAttachment:'platform',userVerification:'required',residentKey:'preferred'},timeout:60000,attestation:'none'}});
    SEC.fid=b64(c.rawId);secSave();toast(BIO+' включён');
  }catch(e){toast(BIO+' не включён'+(e&&e.name==='NotAllowedError'?': отменено':''))}
  render();
}
async function fidUnlock(auto){
  var L=UI.lock;if(!SEC.fid||!L||L.mode!=='unlock'||L.fidBusy)return;
  L.fidBusy=true;
  try{
    var a=await navigator.credentials.get({publicKey:{challenge:rnd(32),allowCredentials:[{type:'public-key',id:unb64(SEC.fid),transports:['internal','hybrid']}],userVerification:'required',timeout:60000}});
    if(!(new Uint8Array(a.response.authenticatorData)[32]&4))throw new Error('uv');
    if(UI.lock===L){SEC.fails=0;SEC.until=0;secSave();UI.lock=null}
  }catch(e){if(!auto&&UI.lock===L)L.err=BIO+' не сработал — введи пароль'}
  L.fidBusy=false;render();
}
function viewLock(){
  var L=UI.lock,h='<div class="lockin">',w=waitLeft(L.mode==='recover');
  if(L.mode==='recover'||L.mode==='recset'){
    if(L.mode==='recover')h+='<h2>Пароль восстановления</h2><p class="small">Введи пароль восстановления, затем задашь новый пароль из 4 цифр.</p><input class="in wide mt2" type="password" data-k="rec-in" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go">';
    else h+='<h2>'+(L.setup?'Пароль восстановления':'Новый пароль восстановления')+'</h2><p class="small">Нужен, если забудешь пароль из 4 цифр. Других способов войти нет — запиши его в надёжном месте.</p>'+
      '<input class="in wide mt2" type="password" data-k="rec1" placeholder="Не короче 6 символов" autocomplete="off" autocapitalize="off" spellcheck="false"><input class="in wide mt" type="password" data-k="rec2" placeholder="Повтори" autocomplete="off" autocapitalize="off" spellcheck="false">';
    h+='<div class="lerr">'+(w?'Слишком много попыток. Подожди '+w+' с':esc(L.err||''))+'</div>';
    h+='<button class="btn block" data-act="'+(L.mode==='recover'?'rec-check':'rec-save')+'"'+(L.busy?' disabled':'')+'>'+(L.busy?'Проверяю…':L.mode==='recover'?'Войти':'Сохранить')+'</button>';
    h+='<button class="link" data-act="'+(L.mode==='recover'?'pin-back':'pin-cancel')+'">'+(L.mode==='recover'?'Назад':'Отмена')+'</button>';
    return h+'</div>';
  }
  var title=L.mode==='unlock'?'Введи пароль':L.mode==='confirm'?(L.title||'Подтверди паролем'):L.step===1?(L.afterRecover?'Придумай новый пароль':'Придумай пароль из 4 цифр'):'Повтори пароль';
  h+='<div class="lico">'+I.lock+'</div><h2>'+esc(title)+'</h2><div class="pindots'+(L.shake?' shake':'')+'">';
  for(var i=0;i<4;i++)h+='<i class="'+(i<L.buf.length?'on':'')+'"></i>';
  h+='</div><div class="lerr">'+(w&&(L.mode==='unlock'||L.mode==='confirm')?'Слишком много попыток. Подожди '+w+' с':esc(L.err||''))+'</div><div class="pinpad">';
  function k(v,l,c){return '<button class="'+(c||'')+'" data-act="pin-key" data-val="'+v+'">'+(l||v)+'</button>'}
  for(var d=1;d<=9;d++)h+=k(String(d));
  h+=(L.mode==='unlock'&&SEC.fid?'<button class="fn" data-act="fid-go" aria-label="'+BIO+'">'+I.face+'</button>':'<span></span>')+k('0')+k('del',I.del,'fn');
  h+='</div>';
  if(L.mode==='unlock'&&(SEC.fails||0)>=5)h+='<button class="link" data-act="pin-forgot">Забыли пароль?</button>';
  if(L.mode!=='unlock'&&!L.forced)h+='<button class="link" data-act="pin-cancel">Отмена</button>';
  return h+'</div>';
}
function renderLock(){
  var el=document.getElementById('lock');if(!el){el=document.createElement('div');el.id='lock';document.body.appendChild(el)}
  if(!UI.lock){if(el.innerHTML){el.innerHTML='';el.className=''}document.documentElement.classList.remove('locked');return}
  var ae=document.activeElement,k=ae&&el.contains(ae)&&ae.dataset?ae.dataset.k:null;
  el.className='on';el.innerHTML=viewLock();document.documentElement.classList.add('locked');
  if(k){var f=el.querySelector('[data-k="'+k+'"]');if(f)try{f.focus({preventScroll:true})}catch(e){}}
}

/* ================= limit engine ================= */
function mStart(y,m,sd){return ds(y,m,Math.min(sd,dim(y,m)))}
function nextStartAfter(date,sd){var p=P(date);var c=mStart(p.y,p.m,sd);if(c>date)return c;return p.m===12?mStart(p.y+1,1,sd):mStart(p.y,p.m+1,sd)}
function monthPeriodFor(date,sd){var p=P(date);var st=mStart(p.y,p.m,sd);if(st>date)st=p.m===1?mStart(p.y-1,12,sd):mStart(p.y,p.m-1,sd);return{start:st,end:addDays(nextStartAfter(st,sd),-1)}}
function weekPeriodFor(date){var s=weekStart(date);return{start:s,end:addDays(s,6)}}
function autoMode(st){return !!st&&(st.mode==='month'||st.mode==='week')}
function autoPeriodFor(date,st){return st.mode==='week'?weekPeriodFor(date):monthPeriodFor(date,st.startDay||12)}
function dayLim(L,N,i){return Math.round(L*(i+1)/N)-Math.round(L*i/N)}
function hasEntry(date){return !!(C.byDate[date]&&C.byDate[date].length)||!!D.zero[date]}
/* v17.13: days up to today without records count as 0 (unless limit.askEmpty) */
function entered(date){return hasEntry(date)||!!(D.limit&&!D.limit.askEmpty&&date<=today())}
/* v17.13: what carries over to the next day (limit.noPlus — no surplus, limit.noMinus — no deficit) */
function limCut(x){var st=D.limit||{};return x>0&&st.noPlus||x<0&&st.noMinus?0:x}
/* v17.17.5: to the next period — own switches of every period (p.np — no surplus, p.nm — no deficit) */
function perCut(p,x){return x>0&&p.np||x<0&&p.nm?0:x}
function carryAll(p){var st=D.limit||{};return !st.noPlus&&!st.noMinus&&!p.np&&!p.nm}
function limitSpent(date){var s=0;(C.byDate[date]||[]).forEach(function(t){if(t.type==='exp'&&counts(t.cat))s+=t.amount});return s}
function spentOf(date){return entered(date)?limitSpent(date):null}
function compute(){
  var st=D.limit,carry=limCut(+st.initialCarry||0),td=today();
  return st.periods.map(function(p,idx){
    var N=diff(p.start,p.end)+1,rows=[],c=carry,tot=0;
    for(var i=0;i<N;i++){var date=addDays(p.start,i),l=dayLim(p.limit,N,i),sp=hasEntry(date)?limitSpent(date):D.limit.askEmpty||date>td?null:0,before=i?limCut(c):c;c=before+l-(sp||0);tot+=sp||0;rows.push({date:date,i:i,lim:l,carry:before,spent:sp,rest:c})}
    /* bal — budget minus spent for the period; next — what goes to the next period */
    var bal=carry+p.limit-tot,r={start:p.start,end:p.end,limit:p.limit,idx:idx,N:N,rows:rows,carryIn:carry,spent:tot,final:c,bal:bal,np:!!p.np,nm:!!p.nm,next:perCut(p,p.cf?limCut(c):bal)};carry=r.next;return r;
  });
}
function locate(all,t){for(var i=0;i<all.length;i++)if(all[i].start<=t&&t<=all[i].end)return{cur:all[i]};if(!all.length)return{};if(t>all[all.length-1].end)return{ended:all[all.length-1]};return{upcoming:all[0]}}
function reconcile(){
  var st=D.limit;if(!autoMode(st))return false;
  var last=st.periods[st.periods.length-1],t=today(),ch=false,g=0;
  while(t>last.end&&g++<120){var s=addDays(last.end,1);last={start:s,end:st.mode==='week'?addDays(weekStart(s),6):addDays(nextStartAfter(s,st.startDay||1),-1),limit:last.limit};st.periods.push(last);ch=true}
  if(ch)persist();return ch;
}
/* month/week mode: fit the current period to startDay / Mon–Sun right away (neighbours are trimmed) */
function realign(){
  var st=D.limit;if(!autoMode(st))return null;
  var t=today(),per=autoPeriodFor(t,st),ps=st.periods,ci=ps.length-1;
  for(var i=0;i<ps.length;i++)if(ps[i].start<=t&&t<=ps[i].end){ci=i;break}
  var cur=ps[ci];ps.splice(ci+1);
  while(ci>0&&ps[ci-1].start>=per.start){ps.splice(ci-1,1);ci--}
  if(ci>0)ps[ci-1].end=addDays(per.start,-1);
  cur.start=per.start;cur.end=per.end;return cur;
}
function limitRowFor(date){if(!D.limit)return null;var all=compute();for(var i=0;i<all.length;i++){var p=all[i];if(p.start<=date&&date<=p.end)return p.rows[diff(p.start,date)]}return null}

/* ================= widget (Scriptable, worker/widget.js): short summary to the user's own Apple Pay server ================= */
function widgetSummary(){
  var t=today(),out={v:2,date:t,lim:null,exp:null};
  function slotC(id){var i=palIdx(id);return i==null?'#b5b4ad':PALHEX[i]}
  function catsOf(from,to){var m={},total=0;D.tx.forEach(function(x){if(!isExp(x)||x.date<from||x.date>to)return;var k=topId(x.cat);m[k]=(m[k]||0)+x.amount;total+=x.amount});
    var arr=Object.keys(m).map(function(k){return{id:k,s:m[k]}}).sort(function(a,b){return b.s-a.s}),top=arr.slice(0,5),rest=arr.slice(5).reduce(function(a,x){return a+x.s},0);
    var cats=top.map(function(x){var c=C.cat[x.id];return{n:c?splitName(c.name).label:'Без категории',s:x.s,p:total?Math.round(x.s/total*100):0,c:slotC(x.id)}});
    if(rest)cats.push({n:'Другое',s:rest,p:Math.round(rest/total*100),c:'#b5b4ad'});return{total:total,cats:cats}}
  if(D.limit){
    var all=compute(),loc=locate(all,t),p=loc.cur;
    if(p){var r=limitRowFor(t),nx=limitRowFor(addDays(t,1)),last7=[];
      for(var i=6;i>=0;i--){var rw=limitRowFor(addDays(t,-i));last7.push(!rw?'x':rw.spent===null?'n':rw.spent<=rw.lim?'g':'r')}
      out.lim={s:p.start,e:p.end,L:p.limit,N:p.N,spent:p.rows.filter(function(x){return x.date<=t}).reduce(function(a,x){return a+(x.spent||0)},0),
        dayLim:r.lim,daySpent:r.spent||0,carry:r.carry,tom:nx?{lim:nx.lim,carry:nx.carry}:null,last7:last7};
    }
  }
  var mk=mkOf(t),pm=addMonths(mk,-1),pa=pm.split('-').map(Number),d=P(t).d,pd=Math.min(d,dim(pa[0],pa[1])),cur=catsOf(mk+'-01',t);
  out.exp={m:MON[P(t).m-1].toLowerCase(),total:cur.total,cats:cur.cats,prev:sumExp(pm+'-01',ds(pa[0],pa[1],pd)),prevLabel:pd+' '+MONG[pa[1]-1]};
  return out;
}
var wsT=null,wsLast='',wsAt=0;
function wsSoon(){if(!D||!apBase())return;clearTimeout(wsT);wsT=setTimeout(wsSend,2500)}
function wsSend(){
  if(!D||!apBase()||!navigator.onLine)return;var sm=widgetSummary(),k=JSON.stringify(sm);
  if(k===wsLast&&Date.now()-wsAt<6*3600e3)return;
  sm.t=Date.now();
  fetch(apBase()+'/summary',{method:'POST',headers:{'X-Key':D.ap.key,'Content-Type':'application/json'},body:JSON.stringify(sm),keepalive:true})
    .then(function(r){if(r.ok){wsLast=k;wsAt=Date.now();D.ap.ws=wsAt}}).catch(function(){});
}
function viewWidget(){
  var h=subTop('Виджет');
  if(!apBase())return wrap(h+'<div class="card"><p class="small" style="margin-top:0">Виджет берёт цифры с вашего сервера Apple Pay. Сначала подключите Apple Pay — там же есть инструкция.</p><button class="btn block mt" data-act="open-ap">Открыть Apple Pay</button></div>');
  function st(t,b){return '<li><b>'+t+'</b>'+(b?'<div>'+b+'</div>':'')+'</li>'}
  h+='<div class="card"><p class="small" style="margin-top:0"><b>Лимит</b> — кольцо за сегодня (траты от лимита дня) и полоска всего периода с отметкой темпа. Зелёный до 80&nbsp;%, жёлтый до 100&nbsp;%, красный — больше, кольцо уходит на второй круг.</p><p class="small"><b>Расходы</b> — все траты за месяц по категориям, без учёта лимита, и сравнение с прошлым месяцем.</p><p class="small">Маленький виджет — краткий, средний — расширенный. Работает через бесплатное приложение Scriptable.</p>'+
    '<p class="small">Сводка на сервере: '+(D.ap.ws?'обновлена '+(localDay(D.ap.ws)===today()?'сегодня':shortDate(localDay(D.ap.ws)))+' в '+hm(D.ap.ws):'ещё не отправлялась')+'.</p></div>';
  h+='<div class="card guide"><ol class="steps" style="margin-top:0">'+
    st('Установи Scriptable','<a href="https://apps.apple.com/app/scriptable/id1405459188" target="_blank" rel="noopener">App Store → Scriptable</a>, бесплатно.')+
    st('Скопируй скрипт','<button class="btn sm ghost mt" data-act="wg-copy">Скопировать скрипт виджета</button><div class="mt">Адрес сервера и ключ уже внутри — никому его не пересылай.</div>')+
    st('Создай скрипт в Scriptable','Открой Scriptable → «+» → вставь → вверху назови «Мой бюджет» → «Готово».')+
    st('Добавь виджет на экран «Домой»','Долгое нажатие на экран → «Изменить» → «Добавить виджет» → Scriptable. Маленький — краткий, средний — расширенный.')+
    st('Выбери скрипт и вид','Долгое нажатие на виджет → «Изменить виджет» → Script: «Мой бюджет». Parameter: <code>лимит</code> или <code>расходы</code> (пусто — лимит). Хочешь оба — добавь два виджета.')+
    '</ol><p class="small">iOS обновляет виджет примерно раз в 15–30 минут. Оплаты Apple Pay, пришедшие при закрытом приложении, виджет добавляет к лимиту сам; точная цифра — после открытия приложения.</p><p class="small">Обновил приложение — скопируй скрипт заново и замени его в Scriptable: старый скрипт новую сводку не понимает.</p></div>';
  return wrap(h);
}

/* ================= notifications: texts & weekly report (computed on the phone only) ================= */
function sumExp(from,to){var s=0;D.tx.forEach(function(t){if(isExp(t)&&t.date>=from&&t.date<=to)s+=t.amount});return s}
function limRows(from,to){var out=[];if(!D.limit)return out;compute().forEach(function(p){p.rows.forEach(function(r){if(r.date>=from&&r.date<=to)out.push(r)})});return out}
function streakTo(d){if(!D.limit)return 0;var flat=[];compute().forEach(function(p){p.rows.forEach(function(r){if(r.date<=d)flat.push(r)})});var n=0;for(var i=flat.length-1;i>=0;i--){var r=flat[i];if(r.date===d&&r.spent===null)continue;if(r.spent!==null&&r.spent<=r.lim)n++;else break}return n}
function forecastAt(d){
  if(!D.limit)return null;var all=compute(),loc=locate(all,d),p=loc.cur;if(!p)return null;
  var past=p.rows.filter(function(r){return r.date<=d}),fut=p.rows.filter(function(r){return r.date>d}),en=past.filter(function(r){return r.spent!==null});
  var avg=en.length?en.reduce(function(a,r){return a+r.spent},0)/en.length:0,last=past[past.length-1];
  return{end:p.end,value:Math.round((last.rest+fut.reduce(function(a,r){return a+r.lim},0)-avg*fut.length)/1000)*1000};
}
/* сколько с конца дня переходит дальше: внутри периода — на следующий день, в последний день — в следующий период */
function goesOn(r){var p=compute().filter(function(x){return x.end===r.date})[0];return p?p.next:limCut(r.rest)}
function dailyNote(d){
  d=d||today();var spent=sumExp(d,d),r=limitRowFor(d);
  if(!entered(d))return{title:'Сегодня ещё нет операций',body:'Внеси расходы за день'+(r?(r.carry+r.lim>=0?' · доступно сегодня '+fmt(r.carry+r.lim):' · недостаток '+fmt(-(r.carry+r.lim))):'')+'.'};
  if(!r)return{title:'Итог дня',body:'Сегодня потрачено '+fmt(spent)+'.'};
  var nx=limitRowFor(addDays(d,1)),tm=nx?nx.carry+nx.lim:0,tail=nx?(tm>=0?'Завтра доступно '+fmt(tm)+'.':'Завтра: недостаток '+fmt(-tm)+'.'):'Период закончился: '+(r.rest<0?'недостаток ':'остаток ')+fmtS(r.rest)+(r.rest&&!goesOn(r)?' (не переносится)':'')+'.';
  var d0=r.lim-r.spent;
  return{title:d0>=0?'В лимите · сэкономлено '+fmt(d0):'Перерасход '+fmt(-d0),body:'Потрачено '+fmt(r.spent)+' из '+fmt(r.lim)+'. '+tail};
}
function weekReport(d,asOf){
  d=d||today();asOf=asOf||today();var from=weekStart(d),to=addDays(from,6),upto=to<asOf?to:asOf,pf=addDays(from,-7),pt=addDays(upto,-7);
  var exp=sumExp(from,upto),prev=sumExp(pf,pt),inc=0,cats={},big=null;
  D.tx.forEach(function(t){if(t.date<from||t.date>upto||isNX(t.cat))return;if(t.type==='inc'){inc+=t.amount;return}var k=topId(t.cat);cats[k]=(cats[k]||0)+t.amount;if(!big||t.amount>big.amount)big=t});
  var top=Object.keys(cats).map(function(k){return{id:k,s:cats[k]}}).sort(function(a,b){return b.s-a.s}).slice(0,3);
  var rows=limRows(from,upto),ok=0,over=0,na=0,net=0;rows.forEach(function(r){if(r.spent===null)na++;else{net+=r.lim-r.spent;if(r.spent<=r.lim)ok++;else over++}});
  var nodays=0;for(var x=from;x<=upto;x=addDays(x,1))if(!hasEntry(x))nodays++;
  var last=rows.length?rows[rows.length-1]:null;
  return{from:from,to:to,upto:upto,exp:exp,prev:prev,pct:prev?Math.round((exp-prev)/prev*100):null,inc:inc,top:top,big:big,
    lim:D.limit?{days:rows.length,ok:ok,over:over,na:na,net:net,carry:last?goesOn(last):null,streak:streakTo(upto),fc:forecastAt(upto)}:null,nodays:nodays};
}
function weeklyNote(d,asOf){
  var w=weekReport(d,asOf),b='Расходы '+fmt(w.exp)+(w.pct!==null?' ('+(w.pct<=0?'на '+Math.abs(w.pct)+' % меньше':'на '+w.pct+' % больше')+')':'');
  if(w.lim)b+=' · в лимите '+w.lim.ok+' из '+w.lim.days+' дн.'+(w.lim.carry!==null?' · '+(w.lim.carry<0?'недостаток ':'переходит ')+fmtS(w.lim.carry):'');
  return{title:'Неделя '+P(w.from).d+(P(w.from).m!==P(w.to).m?' '+MONS[P(w.from).m-1]:'')+'–'+shortDate(w.to),body:b+'. Нажми — полный отчёт.'};
}
function viewReport(){
  var w=weekReport(UI.report),L=w.lim,h='<div class="topbar" style="justify-content:flex-start"><button class="icon solid" data-act="report-close" aria-label="Назад">'+I.back+'</button><h1 style="margin-top:4px;font-size:26px">Отчёт за неделю</h1></div>';
  h+='<p class="sub">'+shortDate(w.from)+' – '+shortDate(w.to)+(w.upto<w.to?' · по '+shortDate(w.upto):'')+'</p>';
  h+='<div class="card"><div class="label">Расходы</div><div class="rbig">'+fmt(w.exp)+' <small>сум</small></div>'+
    (w.pct!==null?'<div class="small" style="margin-top:4px"><b class="'+(w.pct<=0?'pos':'neg')+'">'+(w.pct<=0?'↓ на '+Math.abs(w.pct):'↑ на '+w.pct)+' %</b> к прошлой неделе ('+fmt(w.prev)+')</div>':'')+
    '<div class="mt">'+kv('Доходы',w.inc?'+'+fmt(w.inc):'0',w.inc?'pos':'')+'</div></div>';
  if(L){
    h+='<div class="card"><h3>Лимит</h3><div class="bigstat"><div><b class="pos">'+L.ok+'</b><span>в лимите</span></div><div><b class="neg">'+L.over+'</b><span>перерасход</span></div><div><b>'+L.streak+'</b><span>'+plural(L.streak,'день','дня','дней')+' подряд</span></div></div>'+
      '<div class="mt">'+kv('Итог недели',(L.net>=0?'сэкономлено ':'перерасход ')+fmt(Math.abs(L.net)),L.net>=0?'pos':'neg')+
      (L.carry!==null?kv(L.carry<0?'Недостаток на конец недели':'Остатки на конец недели',fmtS(L.carry),cls(L.carry)):'')+
      (L.fc?kv('Прогноз на '+shortDate(L.fc.end),(L.fc.value<0?'не хватит ':'останется ')+fmt(Math.abs(L.fc.value)),L.fc.value<0?'neg':'pos'):'')+'</div>'+
      (L.fc?'<p class="small">Прогноз — если тратить так же, как в среднем в этом периоде.</p>':'')+'</div>';
  }
  if(w.top.length){var mx=w.top[0].s;h+='<div class="card"><h3>Больше всего</h3>'+w.top.map(function(x){var c=C.cat[x.id];return '<div class="rtop">'+catBadge(c)+'<div class="rtm"><div class="between"><b>'+esc(c?splitName(c.name).label:'Без категории')+'</b><b>'+fmt(x.s)+'</b></div><div class="rbar"><i style="width:'+Math.max(4,Math.round(x.s/mx*100))+'%;background:'+colorOf(x.id)+'"></i></div></div></div>'}).join('')+'</div>'}
  if(w.big)h+='<div class="card"><h3>Самая крупная покупка</h3><div class="mt">'+txRow(w.big)+'</div></div>';
  h+='<div class="card">'+kv('Дней без операций',w.nodays?'<span class="neg">'+w.nodays+'</span>':'0')+'</div>';
  return wrap(h);
}
/* ================= уведомления (версия 17.5): Web Push через сервер Apple Pay =================
   Сервер по расписанию шлёт только сигнал {k:'d'|'w', d:дата}. Текст лежит на телефоне: приложение заранее
   собирает его на 15 дней вперёд (IndexedDB kv/notes) — service worker берёт запись за дату и показывает. */
var PU=(function(){try{return JSON.parse(localStorage.getItem('budget-push')||'null')}catch(e){return null}})()||{};
function puSave(){try{localStorage.setItem('budget-push',JSON.stringify(PU))}catch(e){}}
function puOK(){return 'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window}
function puDef(){if(PU.daily==null){PU.daily=true;PU.dh=21;PU.weekly=true;PU.wd=6;PU.wh=20}}
function hh(h){return pad(h)+':00'}
function puStatus(){
  if(!apBase())return 'Нужен подключённый сервер'+(ANDROID?'':' (Apple Pay)');
  if(!puOK())return TOUCH&&!isStandalone()?'Работают в приложении с экрана «Домой»':'Браузер не поддерживает';
  if(PU.lost)return '<span class="neg">Отключились — включите снова</span>';
  if(!PU.on)return 'Выключены';
  var a=[];if(PU.daily)a.push('итог дня в '+hh(PU.dh));if(PU.weekly)a.push('неделя — '+WD[PU.wd].toLowerCase()+' '+hh(PU.wh));
  return '<span class="pos">Включены</span>'+(a.length?' · '+a.join(', '):'');
}
/* недельный отчёт в день отправки: в воскресенье — эта неделя, в другие дни — прошлая полная неделя */
function puWeekOf(d){return PU.wd===6?d:addDays(weekStart(d),-1)}
function notesBuild(){
  if(!D||!PU.on||!idb)return Promise.resolve();var t=today(),days={};
  for(var i=-1;i<15;i++){var d=addDays(t,i),e={};
    e.d=dailyNote(d);
    if(wdi(d)===PU.wd||i===0){var wk=wdi(d)===PU.wd?puWeekOf(d):d,w=weeklyNote(wk,d);w.wk=wk;e.w=w}
    days[d]=e}
  return idbPut('notes',{t:Date.now(),days:days}).catch(function(){});
}
var ntT=null;function notesSoon(){if(!PU.on)return;clearTimeout(ntT);ntT=setTimeout(notesBuild,1500)}
function u8(s){s=String(s).replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';var b=atob(s),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a}
function puRes(r){if(r.status===404)throw new Error('old');if(r.status===401)throw new Error('Неверный ключ сервера');if(!r.ok)throw new Error('Ошибка сервера '+r.status);return r.json()}
function puPost(path,body){return fetch(apBase()+path,{method:'POST',headers:{'X-Key':D.ap.key,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'}).then(puRes)}
function puBody(sub){return{id:PU.id,sub:sub.toJSON(),tz:-new Date().getTimezoneOffset(),daily:!!PU.daily,dh:PU.dh,weekly:!!PU.weekly,wd:PU.wd,wh:PU.wh,site:location.origin+location.pathname.replace(/[^\/]*$/,'')}}
function puSub(){return navigator.serviceWorker.ready.then(function(reg){return reg.pushManager.getSubscription()})}
function puEnable(){
  if(!apBase()||!D.ap.key){toast('Сначала подключите сервер');return}
  if(!puOK()){toast(TOUCH&&!isStandalone()?'Сначала установите приложение на экран «Домой»':'Браузер не поддерживает уведомления');return}
  PU.busy=true;PU.err=null;
  var pr;try{pr=Notification.requestPermission()}catch(e){pr=null}   // сразу по нажатию — иначе iOS не спросит
  Promise.resolve(pr).then(function(p){
    if((p||Notification.permission)!=='granted')throw new Error('denied');
    return Promise.all([navigator.serviceWorker.ready,fetch(apBase()+'/push/key',{headers:{'X-Key':D.ap.key},cache:'no-store'}).then(puRes)]);
  }).then(function(a){var reg=a[0],key=a[1].key;
    return reg.pushManager.getSubscription().then(function(s){if(s&&PU.key!==key)return s.unsubscribe().then(function(){return null});return s})
      .then(function(s){return s||reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:u8(key)})})
      .then(function(s){PU.key=key;if(!PU.id)PU.id=newId();puDef();
        return puPost('/push/sub',puBody(s)).then(function(){PU.on=true;PU.lost=false;PU.ep=s.endpoint;PU.at=Date.now();PU.tz=-new Date().getTimezoneOffset();puSave();toast('Уведомления включены');return notesBuild()})});
  }).catch(function(e){PU.err=e&&e.message||'Не получилось';puSave()}).then(function(){PU.busy=false;render()});
}
function puDisable(){
  PU.on=false;PU.lost=false;PU.err=null;puSave();
  if(puOK())puSub().then(function(s){return s&&s.unsubscribe()}).catch(function(){});
  if(apBase()&&PU.id)puPost('/push/unsub',{id:PU.id}).catch(function(){});
  toast('Уведомления выключены');
}
var puT=null;
function puUpdSoon(){if(!PU.on)return;notesSoon();clearTimeout(puT);puT=setTimeout(function(){
  puSub().then(function(s){if(!s)throw new Error('lost');return puPost('/push/sub',puBody(s))}).then(function(){PU.at=Date.now();PU.err=null;puSave()})
    .catch(function(e){PU.err=e&&e.message;puSave();render()})},700)}
function puTest(k){
  if(!PU.on)return;toast('Отправляю…');
  notesBuild().then(function(){return puPost('/push/test',{id:PU.id,k:k})}).then(function(j){
    if(j.st>=200&&j.st<300)toast('Отправлено — придёт через несколько секунд');
    else if(j.st===404||j.st===410){PU.on=false;PU.lost=true;puSave();toast('Подписка устарела — включите уведомления заново');render()}
    else toast('Сервис уведомлений ответил: '+(j.st||'нет ответа'));
  }).catch(function(e){toast(e&&e.message==='old'?'На сервере старый код':'Нет связи с сервером')});
}
/* при запуске: подписка на месте? сервер знает актуальный адрес и часовой пояс? */
function puCheck(){
  if(!PU.on||!puOK()||!apBase())return;
  if(Notification.permission!=='granted'){PU.on=false;PU.lost=true;puSave();return}
  puSub().then(function(s){
    if(!s){PU.on=false;PU.lost=true;puSave();if(UI.loaded&&!UI.editor)render();return}
    notesSoon();
    var tz=-new Date().getTimezoneOffset();
    if(s.endpoint!==PU.ep||tz!==PU.tz||Date.now()-(PU.at||0)>3*864e5)
      return puPost('/push/sub',puBody(s)).then(function(){PU.ep=s.endpoint;PU.tz=tz;PU.at=Date.now();puSave()});
  }).catch(function(){});
}
/* открыли по нажатию на уведомление: ?n=w&d=дата — отчёт за неделю, ?n=d — лимит */
function puOpen(search){
  var m=/[?&]n=([dw])(?:&d=(\d{4}-\d\d-\d\d))?/.exec(search||'');if(!m)return;
  UI.editor=null;UI.sheet=null;
  if(m[1]==='w'){UI.report=m[2]&&isDate(m[2])?m[2]:today()}else{UI.report=null;UI.tab='limit';UI.setView=null}
  try{history.replaceState(null,'',location.pathname)}catch(e){}
}
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',function(e){if(e.data&&e.data.open&&D){try{puOpen(new URL(e.data.open).search)}catch(x){}render();window.scrollTo(0,0)}});
function viewNotif(){
  var h=subTop('Уведомления');
  if(!apBase())return wrap(h+'<div class="card"><p class="small" style="margin-top:0">Уведомления присылает ваш сервер Cloudflare'+AP_SAME+'. Сначала подключите его.</p><button class="btn block mt" data-act="open-ap">Открыть «'+AP_T+'»</button></div>');
  if(!puOK())return wrap(h+'<div class="card"><p class="small" style="margin-top:0">'+(ANDROID?'Этот браузер не поддерживает уведомления. Откройте приложение в Chrome.':TOUCH&&!isStandalone()?'На iPhone уведомления работают только у приложения на экране «Домой» (iOS 16.4 и новее): Safari → «Поделиться» → «На экран „Домой“», затем откройте приложение с иконки и включите уведомления здесь.':'Этот браузер не поддерживает уведомления. Откройте приложение в Chrome.')+'</p></div>');
  var err=PU.err==='denied'?'Уведомления запрещены. '+(ANDROID?'Android: долгое нажатие на иконку «Бюджет» → «О приложении» → «Уведомления» → включите. В браузере — значок слева в адресной строке → «Разрешения».':TOUCH?'iPhone: «Настройки» → «Уведомления» → «Мой бюджет» → «Допуск уведомлений».':'Разрешите их значком замка слева в адресной строке.'):
    PU.err==='old'?'На сервере старый код — обновите его ('+AP_T+' → «Скопировать код сервера»).':PU.err==='lost'?'Подписка пропала — выключите и включите уведомления.':PU.err;
  if(!PU.on){
    h+='<div class="card"><p class="small" style="margin-top:0"><b>Итог дня</b> — сколько потрачено, лимит, сколько можно завтра. Если день не внесён — напоминание.</p><p class="small"><b>Отчёт за неделю</b> — расходы и сравнение с прошлой неделей, дни в лимите, остатки. Нажатие открывает полный отчёт.</p>'+
      (PU.lost?'<p class="small neg">Уведомления отключились ('+(ANDROID?'телефон':'iPhone')+' сбросил подписку или их запретили). Включите снова.</p>':'')+
      (err?'<p class="small neg">'+esc(err)+'</p>':'')+
      '<button class="btn block mt" data-act="pu-on"'+(PU.busy?' disabled':'')+'>'+(PU.busy?'Подключаю…':'Включить уведомления')+'</button></div>';
  }else{
    var hs=function(k){var o='';for(var i=0;i<24;i++)o+='<option value="'+i+'"'+(PU[k]===i?' selected':'')+'>'+hh(i)+'</option>';return '<select class="in" data-pu="'+k+'" style="width:110px">'+o+'</select>'};
    var sw=function(k){return '<button class="sw'+(PU[k]?' on':'')+'" data-act="pu-tog" data-val="'+k+'" aria-label="Вкл/выкл"></button>'};
    h+='<div class="card"><div class="row" style="border:0;padding-top:0"><span><b>Итог дня</b><br><small>Сколько потрачено, лимит, сколько можно завтра. Если день не внесён — напоминание.</small></span>'+sw('daily')+'</div>'+
      (PU.daily?'<div class="row"><span>Время</span>'+hs('dh')+'</div>':'')+'</div>';
    h+='<div class="card"><div class="row" style="border:0;padding-top:0"><span><b>Отчёт за неделю</b><br><small>'+(PU.wd===6?'Эта неделя, с понедельника по воскресенье.':'Прошлая неделя, с понедельника по воскресенье.')+' Нажатие — полный отчёт.</small></span>'+sw('weekly')+'</div>'+
      (PU.weekly?'<div class="row"><span>День</span><div class="seg mini wd">'+WD.map(function(x,i){return '<button class="'+(PU.wd===i?'on':'')+'" data-act="pu-wd" data-val="'+i+'">'+x+'</button>'}).join('')+'</div></div>'+
      '<div class="row"><span>Время</span>'+hs('wh')+'</div>':'')+'</div>';
    if(err)h+='<p class="small neg" style="margin:0 4px 12px">'+esc(err)+'</p>';
    h+='<div class="card"><h3>Проверить</h3><p class="small">Пришлёт уведомление прямо сейчас.</p><div class="between mt" style="gap:8px"><button class="btn ghost" style="flex:1" data-act="pu-test" data-val="d">Итог дня</button><button class="btn ghost" style="flex:1" data-act="pu-test" data-val="w">Неделя</button></div></div>';
    h+='<button class="btn ghost block" data-act="report-open">Посмотреть отчёт за эту неделю</button>';
    h+='<button class="btn ghost block danger mt" data-act="pu-off">Выключить уведомления</button>';
  }
  h+='<p class="small" style="margin:12px 4px">Текст уведомления собирается на этом устройстве из его данных. Сервер знает только адрес для уведомлений и время отправки. Часовой пояс — как на устройстве.'+(TOUCH?' Работают, даже когда приложение закрыто.':' На компьютере приходят, пока запущен Chrome.')+'</p>';
  return wrap(h);
}

/* ================= aggregates ================= */
function txIn(from,to,type){return D.tx.filter(function(t){return t.date>=from&&t.date<=to&&(!type||t.type===type&&!isNX(t.cat))})}
function sumIn(from,to,type){var s=0;D.tx.forEach(function(t){if(t.type===type&&!isNX(t.cat)&&t.date>=from&&t.date<=to)s+=t.amount});return s}
function byTop(list){var m={};list.forEach(function(t){var k=topId(t.cat);m[k]=(m[k]||0)+t.amount});return m}

/* ================= icons ================= */
var I={
  rep:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 17v-3M12 17v-6M15 17v-2"/></svg>',
  ops:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1" fill="currentColor"/><circle cx="4" cy="12" r="1" fill="currentColor"/><circle cx="4" cy="18" r="1" fill="currentColor"/></svg>',
  stats:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/></svg>',
  limit:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="12" cy="15" r="1.6" fill="currentColor" stroke="none"/></svg>',
  per:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3.5" width="16" height="17" rx="3"/><path d="M8 8.5h8M8 12.5h8M8 16.5h4"/></svg>',
  set:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2.2"/><circle cx="10" cy="17" r="2.2"/></svg>',
  x:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  l:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  r:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
  filter:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6.5h16M7 12h10M10 17.5h4"/></svg>',
  search:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/></svg>',
  trash:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  lock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>',
  face:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M9 9v1.5M15 9v1.5M12 9v4h-1M9.5 16a3.5 3.5 0 0 0 5 0"/></svg>',
  del:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7z"/><path d="M12 9.5l5 5M17 9.5l-5 5"/></svg>',
  down:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9l7 7 7-7"/></svg>',
  repeat:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></svg>',
  back:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 6l-6 6 6 6"/></svg>'
};

/* ================= common bits ================= */
function wrap(h){return '<div class="wrap">'+h+'</div>'}
function seg(act,val,label,cur,extra){return '<button data-act="'+act+'" data-val="'+val+'"'+(extra||'')+' class="'+(cur===val?'on':'')+'">'+label+'</button>'}
function sb(txt,c){return '<b class="'+(c||'')+(String(txt).length>9?' long':'')+'">'+txt+'</b>'}
function kv(label,value,c,extra){return '<div class="kv'+(extra?' '+extra:'')+'"><span>'+label+'</span><b class="'+(c||'')+'">'+value+'</b></div>'}
function tabbar(){
  function b(t,icon,label){return '<button data-act="tab" data-val="'+t+'" class="'+(UI.tab===t||!DESK&&(t==='stats'&&UI.tab==='reports'||UI.tab==='debts'&&t===(UI.dbFrom||'settings'))?'on':'')+'">'+icon+label+'</button>'}
  if(DESK)return '<nav class="tabbar"><div class="brand"><img src="icon-192.png" alt="">Мой бюджет</div><button class="sidebtn" data-act="add" title="Новая операция (N)">+ Новая операция</button><button class="sidebtn ghost" data-act="paste-rc" title="Вставить чек из буфера (Ctrl+V)">'+svgI('receipt')+'<span>Вставить чек</span></button><div class="sidesep"></div>'+
    b('ops',I.ops,'Операции'+(D&&D.inbox&&D.inbox.length?'<i class="dot"></i>':''))+b('per',I.per,'Расходы')+b('stats',I.stats,'График')+b('reports',I.rep,'Отчёты')+b('limit',I.limit,'Лимит')+b('debts',svgI('hand-coins'),'Долги')+b('settings',I.set,'Настройки'+(UI.upd?'<i class="dot"></i>':''))+
    '<div class="sidehelp">N — новая операция<br>/ — поиск<br>← → — месяц<br>Ctrl+V — вставить чек<br>Esc — закрыть</div></nav>';
  return '<nav class="tabbar">'+b('ops',I.ops,'Операции'+(D&&D.inbox&&D.inbox.length?'<i class="dot"></i>':''))+b('per',I.per,'Расходы')+b('stats',I.stats,'График')+b('limit',I.limit,'Лимит')+b('settings',I.set,'Настройки'+(UI.upd?'<i class="dot"></i>':''))+'</nav>';
}
function txRow(t,opts){
  var title=t.note||catLabel(t.cat),sub=t.note?catLabel(t.cat):(t.memo||''),tm=txTime(t);if(tm)sub=sub?tm+' · '+sub:tm;
  var x=isNX(t.cat),nl=!x&&t.type==='exp'&&!counts(t.cat)&&opts&&opts.markNl,tag=x?(t.type==='exp'?'вложение':'возврат вложений'):nl?'не в лимите':'';
  return '<div class="tx'+(nl||x?' nl':'')+'" data-act="edit-tx" data-id="'+t.id+'">'+catIcon(t.cat)+
    '<div class="tmid"><b>'+esc(title)+'</b>'+(sub||tag?'<span>'+esc(sub)+(tag?(sub?' · ':'')+tag:'')+'</span>':'')+'</div>'+
    '<div class="tamt '+(t.type==='inc'?'pos':x?'mut':'')+'">'+(t.type==='inc'?'+':x?'→ ':'')+fmt(t.amount)+'</div></div>';
}
/* шапка дня: нажатие на число — новая операция с этой датой */
function dayBtn(date){
  var p=P(date);
  return '<button class="dadd" data-act="add" data-date="'+date+'" aria-label="Новая операция, '+shortDate(date)+'"'+(DESK?' title="Новая операция с этой датой"':'')+'><span class="dnum">'+p.d+'</span><span class="dwd"><span class="wdb">'+WD[wdi(date)]+'</span><br>'+MON[p.m-1].toLowerCase()+' '+p.y+'</span></button>';
}
function dayGroup(date,list){
  var inc=0,exp=0;list.forEach(function(t){if(isInc(t))inc+=t.amount;else if(isExp(t))exp+=t.amount});
  return '<div class="dgroup"><div class="dhead">'+dayBtn(date)+'<div class="dsum">'+
    (inc?'<span class="pos">+'+fmt(inc)+'</span>':'')+(exp?'<span>−'+fmt(exp)+'</span>':'')+'</div></div>'+
    list.map(function(t){return txRow(t)}).join('')+'</div>';
}

/* ================= welcome ================= */
function viewWelcome(){
  var h='<h1>Мой бюджет</h1><p class="sub">Доходы, расходы и дневной лимит — в одном приложении. Данные хранятся только на '+DEV()+'.</p>';
  h+='<div class="card"><h3>Перенести из «Умного счёта»</h3><p class="small">В «Умном счёте» сделай резервную копию и сохрани файл (.mmbak) в '+(ANDROID?'память телефона':'«Файлы»')+'. Потом выбери его здесь — перенесутся все операции и категории.</p>'+
    '<label class="btn block mt2 filebtn">Выбрать файл .mmbak<input type="file" data-file="mm" hidden></label>'+pendingBox()+'</div>';
  h+='<div class="card"><label class="btn ghost block filebtn">Восстановить из резервной копии<input type="file" accept="application/json,.json,text/plain" data-file="backup" hidden></label>'+
    '<button class="btn ghost block mt" data-act="start-empty">Начать с нуля</button></div>';
  h+='<div class="card"><h3>Уже пользуетесь на другом устройстве?</h3><p class="small">Там: «Настройки → Синхронизация» → «Показать код» → «Скопировать». Здесь вставьте код — данные появятся и будут обновляться на обоих устройствах.</p>'+
    '<textarea class="in wide mt" data-k="sycode" rows="3" placeholder="BDG1:…" autocomplete="off" spellcheck="false">'+esc(draft('sycode',''))+'</textarea><button class="btn block mt" data-act="sy-join">Подключить</button></div>';
  return wrap(h);
}

/* ================= operations ================= */
function viewOps(){
  if(UI.search!==null)return viewSearch();
  var F=UI.ov==='days'?UI.flt:null;
  var h='<div class="topbar"><h1>Операции</h1><div class="tbtns"><button class="pill" data-act="paste-rc">'+svgI('receipt')+'<span>Чек</span></button><button class="icon solid'+(F?' on':'')+'" data-act="flt" aria-label="Фильтр" aria-pressed="'+!!F+'">'+I.filter+'</button><button class="icon solid" data-act="search" aria-label="Поиск">'+I.search+'</button></div></div>';
  h+='<div class="seg">'+seg('ov','days','По дням',UI.ov)+seg('ov','cal','Календарь',UI.ov)+seg('ov','months','По месяцам',UI.ov)+'</div>';
  if(D.inbox.length)h+=viewInbox();
  if(!F)h+=dbStrip();
  if(UI.ov==='months')return wrap(h+viewMonths());
  var r=mRange(UI.month),list=txIn(r.from,r.to),inc=0,exp=0;
  if(F){list=list.filter(fltFn(F));h+=fltCard(F)}
  list.forEach(function(t){if(isInc(t))inc+=t.amount;else if(isExp(t))exp+=t.amount});
  h+='<div class="navp"><button class="icon" data-act="month" data-val="-1" aria-label="Назад">'+I.l+'</button><div class="ttl"><b>'+mTitle(UI.month)+'</b></div><button class="icon" data-act="month" data-val="1" aria-label="Вперёд">'+I.r+'</button></div>';
  h+='<div class="sumrow"><div><span>Доход</span><b class="pos">'+fmt(inc)+'</b></div><div><span>Расход</span><b>'+fmt(exp)+'</b></div><div><span>Итого</span><b class="'+cls(inc-exp)+'">'+fmtS(inc-exp)+'</b></div></div>';
  if(UI.ov==='cal')return opsWrap(h+viewCal(r),r);
  var dates=Object.keys(C.byDate).filter(function(d){return d>=r.from&&d<=r.to}).sort().reverse();
  if(!dates.length)h+='<div class="empty">В этом месяце операций нет</div>';
  if(F){var ff=fltFn(F);dates.forEach(function(d){var l=C.byDate[d].filter(ff);if(l.length)h+=dayGroup(d,l)});
    if(dates.length&&!list.length)h+='<div class="empty">В этом месяце ничего не подошло под фильтр</div>'}
  else dates.forEach(function(d){h+=dayGroup(d,C.byDate[d])});
  return opsWrap(h,r);
}
/* фильтр списка «По дням»: UI.flt = {type:''|'exp'|'inc', cat:id верхней категории|'', q:текст} */
function nrm(s){return String(s||'').toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim()}
function fltFn(F){var q=nrm(F.q);return function(t){
  if(F.type&&t.type!==F.type)return false;if(F.cat&&topId(t.cat)!==F.cat)return false;
  /* без заметки в списке заголовком стоит категория — ищем и по ней */
  return !q||nrm([t.note||catLabel(t.cat),t.memo,t.mer].join(' ')).indexOf(q)>=0}}
function fltCard(F){
  function opts(type){return tops(type,true).map(function(c){return '<option value="'+c.id+'"'+(F.cat===c.id?' selected':'')+'>'+esc(splitName(c.name).label)+'</option>'}).join('')}
  return '<div class="card flt"><div class="seg">'+seg('flt-type','','Все',F.type)+seg('flt-type','exp','Расходы',F.type)+seg('flt-type','inc','Доходы',F.type)+'</div>'+
    '<select class="in wide" data-flt="cat" aria-label="Категория"><option value="">Все категории</option>'+(F.type?opts(F.type):'<optgroup label="Расходы">'+opts('exp')+'</optgroup><optgroup label="Доходы">'+opts('inc')+'</optgroup>')+'</select>'+
    '<input class="in wide" data-k="fltq" placeholder="Описание или заметка" value="'+esc(F.q)+'" autocomplete="off" enterkeyhint="done">'+
    '<button class="link" data-act="flt">Убрать фильтр</button></div>';
}
function opsWrap(h,r){
  if(!DESK)return wrap(h);
  return wrap('<div class="dcols"><div class="dmain">'+h+'</div><aside class="dside">'+opsSide(r)+'</aside></div>');
}
/* правая колонка «Операций» на компьютере: лимит сегодня и категории месяца */
function opsSide(r){
  var h='',t=today(),row=limitRowFor(t);
  if(row){var left=row.lim+row.carry-(row.spent||0);
    h+='<div class="card" data-act="tab" data-val="limit" style="cursor:pointer"><div class="label">'+(left<0?'Перерасход сегодня':'Можно потратить сегодня')+'</div><div class="big '+(left<0?'neg':'')+'" style="font-size:34px">'+fmt(left)+'<small>сум</small></div>'+
      kv('Лимит дня',fmt(row.lim))+kv(row.carry<0?'Недостаток':'Остатки',fmtS(row.carry),cls(row.carry))+kv('Потрачено сегодня',fmt(row.spent||0))+'</div>'}
  var m=byTop(txIn(r.from,r.to,'exp')),ids=Object.keys(m).sort(function(a,b){return m[b]-m[a]}),tot=ids.reduce(function(a,k){return a+m[k]},0);
  if(ids.length)h+='<div class="card"><h3>Расходы · '+esc(mTitle(UI.month).toLowerCase())+'</h3><div class="mt">'+ids.slice(0,10).map(function(id){var c=C.cat[id];
    return '<div class="trow" data-act="ops-scat" data-val="'+id+'" style="cursor:pointer"><div class="tn"><b>'+esc(c?splitName(c.name).label:'Без категории')+'</b><div class="hbar"><i style="width:'+(m[id]/m[ids[0]]*100).toFixed(1)+'%;background:'+colorOf(id)+'"></i></div></div><div class="tv">'+fmt(m[id])+'<span class="muted">'+Math.round(m[id]/tot*100)+'%</span></div></div>'}).join('')+'</div></div>';
  return h;
}
/* ================= расходы по периодам (вкладка «Расходы») ================= */
/* ежедневные / еженедельные / ежемесячные группы категорий; «Добавить» записывает обычную операцию-расход */
var PG={d:{t:'Ежедневные',cats:['Еда','Транспорт','Развлечения']},w:{t:'Еженедельные',cats:['Подарки']},m:{t:'Ежемесячные',cats:['Дом','Одежда']}};
function pgNorm(s){return splitName(s).label.toLowerCase().replace(/ё/g,'е').trim()}
function pgCat(name){var n=pgNorm(name),l=tops('exp',true).filter(function(c){return pgNorm(c.name)===n});return l[0]||null}
function pgRange(k,a){
  if(k==='d')return{from:a,to:a};
  if(k==='w'){var s=weekStart(a);return{from:s,to:addDays(s,6)}}
  return mRange(mkOf(a));
}
function pgShift(k,a,n){if(k==='d')return addDays(a,n);if(k==='w')return addDays(a,7*n);return addMonths(mkOf(a),n)+'-01'}
function pgTitle(k,r){
  var t=today();
  if(k==='d'){var p=P(r.from);return{b:(r.from===t?'Сегодня':r.from===addDays(t,-1)?'Вчера':WD[wdi(r.from)])+', '+p.d+' '+MONG[p.m-1],s:r.from===t?'':String(p.y)}}
  if(k==='w'){var a=P(r.from),b=P(r.to);return{b:a.d+(a.m!==b.m?' '+MONG[a.m-1]:'')+' – '+b.d+' '+MONG[b.m-1],s:r.from<=t&&r.to>=t?'Эта неделя':String(b.y)}}
  return{b:mTitle(mkOf(r.from)),s:mkOf(r.from)===mkOf(t)?'Этот месяц':''};
}
/* категории вкладки: из D.pg (настраиваются в «Настройках»), иначе — по умолчанию по названиям */
function pgList(k){
  var l=D.pg&&D.pg[k]?D.pg[k].map(function(id){return C.cat[id]}):PG[k].cats.map(pgCat);
  return l.filter(function(c){return c&&c.type==='exp'&&!c.parent&&!c.archived}).map(function(c){return{n:splitName(c.name).label,c:c}});
}
/* перед первой правкой: превратить список по умолчанию в D.pg (только существующие категории из «Категорий») */
function pgMat(){if(D.pg)return;var o={};['d','w','m'].forEach(function(k){o[k]=pgList(k).map(function(x){return x.c.id})});D.pg=o}
function pgWhere(id){var r=null;['d','w','m'].forEach(function(k){if(D.pg[k].indexOf(id)>=0)r=k});return r}
function viewPgSet(){
  var h='<div class="topbar" style="justify-content:flex-start"><button class="icon solid" data-act="pgs-back" aria-label="Назад">'+I.back+'</button><h1 style="margin-top:4px;font-size:26px">Вкладки расходов</h1></div>';
  h+='<p class="small" style="margin:0 4px 12px">Какие категории показываются во вкладках «Ежедневные», «Еженедельные» и «Ежемесячные» на странице «Расходы». Список берётся из «Настройки → Категории»: здесь можно выбрать только существующие категории расходов. Новые создаются, переименовываются и скрываются там. Нажмите на категорию, чтобы перенести, поднять или убрать её из вкладки.</p>';
  var used={};['d','w','m'].forEach(function(k){pgList(k).forEach(function(x){if(x.c)used[x.c.id]=1})});
  ['d','w','m'].forEach(function(k){var l=pgList(k);
    h+='<div class="label" style="margin:14px 4px 6px">'+PG[k].t+'</div><div class="card pgset" style="padding:6px 16px">';
    if(!l.length)h+='<div class="small" style="padding:12px 0">Пока пусто</div>';
    l.forEach(function(x,i){var id=x.c?x.c.id:'',open=id&&UI.pgOpen===id;
      h+='<div class="crow" data-act="pgs-open" data-id="'+id+'" style="cursor:pointer">'+catBadge(x.c||{name:x.n})+'<div class="cnm">'+esc(x.n)+'</div>'+I.down+'</div>';
      if(open)h+='<div class="gctl" style="padding:4px 0 12px"><div class="seg">'+['d','w','m'].map(function(t){return seg('pgs-mv',t,t==='d'?'Ежедневные':t==='w'?'Еженедельные':'Ежемесячные',k,' data-id="'+id+'"')}).join('')+'</div>'+
        '<div class="carry mt"><button class="btn sm ghost" data-act="pgs-up" data-id="'+id+'"'+(i===0?' disabled':'')+'>Выше</button><button class="btn sm ghost" data-act="pgs-down" data-id="'+id+'"'+(i===l.length-1?' disabled':'')+'>Ниже</button><button class="btn sm ghost" data-act="cat-edit" data-id="'+id+'">Открыть в категориях</button><button class="btn sm ghost danger" data-act="pgs-rm" data-id="'+id+'">Убрать</button></div></div>';
    });
    if(UI.pgAddT===k){
      var av=tops('exp').filter(function(c){return !used[c.id]&&!c.nx});
      h+='<div class="gctl" style="padding:10px 0 12px;border-top:1px solid var(--line)">'+(av.length?'<div class="small" style="margin-bottom:8px">Выберите категорию из «Категорий»:</div><div class="chips">'+av.map(function(c){return '<button class="chip" data-act="pgs-add" data-val="'+k+'" data-id="'+c.id+'">'+esc(splitName(c.name).label)+'</button>'}).join('')+'</div>':'<div class="small">Все категории расходов уже во вкладках.</div>')+
        '<div class="carry mt"><button class="btn sm ghost" data-act="pgs-cats">Создать категорию в «Категориях»</button><button class="btn sm ghost" data-act="pgs-addopen" data-val="">Отмена</button></div></div>';
    }else h+='<button class="btn ghost block" style="margin:8px 0 10px" data-act="pgs-addopen" data-val="'+k+'">+ Добавить категорию</button>';
    h+='</div>';
  });
  if(D.pg)h+='<button class="btn ghost block mt2" data-act="pgs-reset">Вернуть как было</button>';
  return wrap(h);
}
function pgSum(cat,r){if(!cat)return 0;var s=0;txIn(r.from,r.to,'exp').forEach(function(t){if(topId(t.cat)===cat.id)s+=t.amount});return s}
function viewPer(){
  var k=UI.pgT,g=PG[k],a=UI.pgA,r=pgRange(k,a),t=today(),cur=r.to>=t,ttl=pgTitle(k,r);
  var h='<div class="topbar"><h1>Расходы</h1></div>';
  h+='<div class="seg">'+seg('pg-t','d','Ежедневные',k)+seg('pg-t','w','Еженедельные',k)+seg('pg-t','m','Ежемесячные',k)+'</div>';
  h+='<div class="navp"><button class="icon" data-act="pg-nav" data-val="-1" aria-label="Назад">'+I.l+'</button><div class="ttl"><b>'+ttl.b+'</b>'+(ttl.s?'<span>'+ttl.s+'</span>':'')+'</div><button class="icon" data-act="pg-nav" data-val="1" aria-label="Вперёд"'+(cur?' disabled style="opacity:.35"':'')+'>'+I.r+'</button></div>';
  var cats=pgList(k),pr=pgRange(k,pgShift(k,a,-1)),tot=0,ptot=0;
  cats.forEach(function(x){tot+=pgSum(x.c,r);ptot+=pgSum(x.c,pr)});
  var per=k==='d'?'день':k==='w'?'неделю':'месяц',prev=k==='d'?'Прошлый день':k==='w'?'Прошлая неделя':'Прошлый месяц';
  h+='<div class="sumrow"><div><span>За '+per+'</span><b>'+fmt(tot)+'</b></div><div><span>'+prev+'</span><b>'+fmt(ptot)+'</b></div><div><span>Разница</span><b class="'+cls(ptot-tot)+'">'+fmtS(tot-ptot)+'</b></div></div>';
  cats.forEach(function(x){var c=x.c,id=c.id,key='pg-'+k+'-'+id;
    h+='<div class="card pgc"><div class="pgh">'+catBadge(c)+'<b class="pgn">'+esc(x.n)+'</b><b class="pgs">'+fmt(pgSum(c,r))+'</b></div>'+
      '<div class="carry"><input class="in" data-k="'+key+'" data-money data-pg="'+id+'" inputmode="numeric" placeholder="Сумма" value="'+money(key)+'" autocomplete="off"><button class="btn sm" data-act="pg-add" data-val="'+id+'" data-key="'+key+'">Добавить</button></div></div>';
  });
  if(!cats.length)h+='<div class="empty">Во вкладке нет категорий. Добавьте их: «Настройки → Вкладки расходов».</div>';
  var ids={};cats.forEach(function(x){if(x.c)ids[x.c.id]=1});
  var by={};txIn(r.from,r.to,'exp').forEach(function(t){if(ids[topId(t.cat)])(by[t.date]||(by[t.date]=[])).push(t)});
  var ds=Object.keys(by).sort().reverse();
  if(ds.length){h+='<div class="label" style="margin:18px 4px 6px">Записи · нажмите, чтобы исправить или удалить</div>';ds.forEach(function(d){h+=dayGroup(d,by[d].sort(function(p,q){return q.t-p.t}))})}
  return wrap(h);
}
function pgAdd(id,key){
  var a=+digits(UI.d[key]);if(!(a>0)){toast('Введи сумму');return false}
  var c=C.cat[id];
  if(!c||c.archived){toast('Нет такой категории в «Категориях»');return false}
  var r=pgRange(UI.pgT,UI.pgA),t=today(),d=UI.pgT==='d'?r.from:(t>=r.from&&t<=r.to?t:r.to);
  D.tx.push({id:newId(),type:'exp',date:d,amount:a,cat:c.id,note:'',memo:'',t:d===t?Date.now():U(d)+12*36e5});
  delete UI.d[key];rebuild();persist();toast('Добавлено '+fmt(a)+' · '+splitName(c.name).label);
  return true;
}
function viewInbox(){
  var l=D.inbox.slice().sort(function(a,b){return b.t-a.t});
  return '<div class="card inbox"><div class="label">Ждут категорию: '+l.length+'</div>'+l.map(function(x){
    return '<div class="tx" data-act="inbox-open" data-id="'+esc(x.id)+'"><div class="cic">'+svgI(x.src&&x.src!=='Apple Pay'&&x.src!==NT_SRC?'receipt':'store')+'</div><div class="tmid"><b>'+esc((x.mk&&D.mname[x.mk])||x.mer||'Без названия')+'</b><span>'+esc(x.src||'Apple Pay')+' · '+shortDate(x.date)+', '+hm(x.t)+'</span></div><div class="tamt">'+(x.amount?fmt(x.amount):'<span class="neg">сумма?</span>')+'</div></div>'}).join('')+'</div>';
}
function viewCal(r){
  var t=today(),first=r.from,last=r.to,off=wdi(first),n=diff(first,last)+1,cells='';
  for(var i=0;i<off;i++)cells+='<div class="cc out"></div>';
  var sel=UI.calSel&&UI.calSel>=first&&UI.calSel<=last?UI.calSel:(t>=first&&t<=last?t:null);
  for(var j=0;j<n;j++){
    var d=addDays(first,j),inc=0,exp=0;(C.byDate[d]||[]).forEach(function(x){if(isInc(x))inc+=x.amount;else if(isExp(x))exp+=x.amount});
    cells+='<button class="cc'+(d===t?' today':'')+(d===sel?' sel':'')+(wdi(d)===6?' wk7':'')+'" data-act="cal-day" data-date="'+d+'"><b>'+(j+1)+'</b>'+(inc?'<i class="pos">+'+fmtK(inc)+'</i>':'')+(exp?'<i class="e">'+fmtK(exp)+'</i>':'')+'</button>';
  }
  var h='<div class="cal"><div class="cwd">'+WD.map(function(w){return '<span>'+w+'</span>'}).join('')+'</div><div class="cgrid">'+cells+'</div></div>';
  if(sel){var list=C.byDate[sel]||[];h+=list.length?dayGroup(sel,list):'<div class="dgroup"><div class="dhead">'+dayBtn(sel)+'</div><div class="empty" style="padding:18px">Операций нет</div></div>'}
  return h;
}
function viewMonths(){
  var y=UI.year,t=today(),h='<div class="navp"><button class="icon" data-act="year" data-val="-1" aria-label="Назад">'+I.l+'</button><div class="ttl"><b>'+y+'</b></div><button class="icon" data-act="year" data-val="1" aria-label="Вперёд">'+I.r+'</button></div>';
  var ti=sumIn(y+'-01-01',y+'-12-31','inc'),te=sumIn(y+'-01-01',y+'-12-31','exp');
  h+='<div class="sumrow"><div><span>Доход</span><b class="pos">'+fmt(ti)+'</b></div><div><span>Расход</span><b>'+fmt(te)+'</b></div><div><span>Итого</span><b class="'+cls(ti-te)+'">'+fmtS(ti-te)+'</b></div></div>';
  var rows='';
  for(var m=12;m>=1;m--){var mk=y+'-'+pad(m);if(mk>mkOf(t))continue;var r=mRange(mk),inc=sumIn(r.from,r.to,'inc'),exp=sumIn(r.from,r.to,'exp');
    rows+='<div class="mrow" data-act="open-month" data-val="'+mk+'"><div class="mn">'+MON[m-1]+'</div><div class="mv"><span class="pos">'+(inc?'+'+fmt(inc):'—')+'</span><span>'+(exp?'−'+fmt(exp):'—')+'</span></div><div class="mv" style="min-width:96px"><span class="'+cls(inc-exp)+'">'+(inc||exp?fmtS(inc-exp):'')+'</span></div></div>'}
  return h+'<div class="card" style="padding:4px 16px">'+(rows||'<div class="empty">Нет данных</div>')+'</div>';
}
function viewSearch(){
  var q=(UI.search||'').trim().toLowerCase(),h='<div class="searchbar"><input data-k="search" placeholder="Поиск по заметкам и категориям" value="'+esc(UI.search)+'" autocomplete="off"><button class="btn sm ghost" data-act="search-close">Отмена</button></div>';
  if(!q)return wrap(h+'<div class="empty">Например: такси, суши, подарки</div>');
  var res=D.tx.filter(function(t){return (t.note||'').toLowerCase().indexOf(q)>=0||(t.memo||'').toLowerCase().indexOf(q)>=0||catLabel(t.cat).toLowerCase().indexOf(q)>=0});
  var se=0,si=0;res.forEach(function(t){if(isExp(t))se+=t.amount;else if(isInc(t))si+=t.amount});
  h+='<div class="sumrow"><div><span>Найдено</span><b>'+res.length+'</b></div><div><span>Расход</span><b>'+fmt(se)+'</b></div><div><span>Доход</span><b class="pos">'+fmt(si)+'</b></div></div>';
  var by={};res.slice(0,400).forEach(function(t){(by[t.date]||(by[t.date]=[])).push(t)});
  Object.keys(by).sort().reverse().forEach(function(d){h+=dayGroup(d,by[d])});
  if(!res.length)h+='<div class="empty">Ничего не найдено</div>';
  return wrap(h);
}

/* ================= editor ================= */
function openEditor(opts){
  var t=opts.id?D.tx.filter(function(x){return x.id===opts.id})[0]:null;
  var ib=opts.inbox?D.inbox.filter(function(x){return x.id===opts.inbox})[0]:null;
  if(t)UI.editor={id:t.id,type:t.type,date:t.date,expr:String(t.amount),cat:t.cat,note:t.note||'',memo:t.memo||'',panel:null,catParent:null,del:false,t:t.t,time:txTime(t),time0:txTime(t),date0:t.date,mer:t.mer,mk:t.mk||(t.mer?normM(t.mer):null),src:t.src};
  else if(ib)UI.editor={id:null,inbox:ib.id,mer:ib.mer,mk:ib.mk||normM(ib.mer),src:ib.src||'Apple Pay',type:'exp',date:ib.date,time:ib.t>1e11&&localDay(ib.t)===ib.date?hm(ib.t):'',expr:ib.amount?String(ib.amount):'',cat:merCat(ib.mk||normM(ib.mer)),note:(ib.mk&&D.mname[ib.mk])||(isAnon(ib.mk)?'':ib.mer)||'',memo:'',panel:'cat',catParent:null,del:false,t:ib.t};
  else UI.editor={id:null,type:opts.type||'exp',date:opts.date||today(),time:hm(Date.now()),expr:'',cat:null,note:'',memo:'',panel:'calc',catParent:null,del:false};
}
function calcEval(expr){
  var toks=String(expr).match(/\d+|[+\-×÷]/g)||[];
  while(toks.length&&/[+\-×÷]/.test(toks[toks.length-1]))toks.pop();
  if(!toks.length)return 0;
  var st=[+toks[0]||0],ops=[];
  for(var i=1;i<toks.length;i+=2){var op=toks[i],n=+toks[i+1];if(op==='×')st[st.length-1]*=n;else if(op==='÷')st[st.length-1]=n?st[st.length-1]/n:st[st.length-1];else{ops.push(op);st.push(n)}}
  var r=st[0];ops.forEach(function(op,i){r=op==='+'?r+st[i+1]:r-st[i+1]});
  return Math.round(r);
}
function exprView(expr){return String(expr).replace(/\d+/g,function(n){return nf.format(+n)}).replace(/([+\-×÷])/g,' $1 ')}
function viewEditor(){
  var E=UI.editor,hasOp=/[+\-×÷]/.test(E.expr),val=calcEval(E.expr);
  var catTxt=E.cat&&C.cat[E.cat]?catLabel(E.cat):null;
  var h='<div class="ed" id="ed"><div class="edin"><div class="edhead"><button class="icon" data-act="ed-close" aria-label="Закрыть">'+I.x+'</button>'+
    '<div class="seg">'+seg('ed-type','exp','Расход',E.type)+seg('ed-type','inc','Доход',E.type)+'</div>'+
    (E.id||E.inbox?'<button class="icon" data-act="ed-del" aria-label="Удалить">'+I.trash+'</button>':'<span style="width:40px"></span>')+'</div>';
  h+='<div class="edbody">';
  h+='<button class="amt'+(E.panel==='calc'?' on':'')+'" data-act="ed-panel" data-val="calc"><span class="expr">'+(hasOp?esc(exprView(E.expr)):'')+'</span>'+
    (E.expr?'<b>'+(hasOp?'= ':'')+fmt(val)+'</b>':'<b class="ph">0</b>')+'<em>сум</em></button>';
  h+='<div class="fbox"><div class="frow'+(E.panel==='cat'?' on':'')+'" data-act="ed-panel" data-val="cat"><span>Категория</span><b class="'+(catTxt?'':'ph')+'">'+(catTxt?esc(catTxt):'Выбрать')+'</b></div>'+
    '<label class="frow"><span>Дата</span><input type="date" data-e="date" value="'+E.date+'"></label>'+
    '<label class="frow"><span>Время</span><input type="time" data-e="time" value="'+esc(E.time||'')+'"></label>'+
    '<label class="frow"><span>Заметка</span><input data-e="note" value="'+esc(E.note)+'" placeholder="Например, Суши" autocomplete="off" enterkeyhint="done"></label><div class="sug" data-sug="note"></div>'+
    '<label class="frow"><span>Описание</span><input data-e="memo" value="'+esc(E.memo)+'" placeholder="Необязательно" autocomplete="off" enterkeyhint="done"></label><div class="sug" data-sug="memo"></div></div>';
  if(E.inbox)h+='<p class="small" style="margin:10px 4px 0">'+(isAnon(E.mk)?esc(E.src)+' без названия магазина ('+esc(E.mer.replace(/^.*· /,''))+'). Впиши название в «Заметку» — запомнится для этого '+(E.mk.indexOf('stir:')===0?'продавца':'терминала')+'.':(E.src===NT_SRC?'Уведомление банка':E.src&&E.src!=='Apple Pay'?'Чек '+esc(E.src):'Оплата Apple Pay')+(E.mer?' · «'+esc(E.mer)+'».':'.'))+' Выбранная категория запомнится — следующие оплаты здесь запишутся в неё сами.</p>';
  if(E.del)h+='<div class="confirm"><b>Удалить операцию?</b><div class="btnrow mt"><button class="btn ghost" data-act="ed-del-no">Отмена</button><button class="btn" data-act="ed-del-yes" style="background:var(--neg);color:#fff">Удалить</button></div></div>';
  h+='<div class="edbtns">'+(E.id||E.inbox?'':'<button class="btn ghost" data-act="ed-save" data-val="more">Продолжить</button>')+'<button class="btn" data-act="ed-save">Сохранить</button></div>';
  if(E.id)h+='<button class="btn ghost block edrep" data-act="ed-repeat">'+I.repeat+'Повторить сегодня</button>';
  h+='</div>';
  if(E.panel==='calc'){
    var k=function(v,c,l){return '<button class="'+(c||'')+'" data-act="key" data-val="'+v+'">'+(l||v)+'</button>'};
    h+='<div class="panel"><div class="keys">'+k('7')+k('8')+k('9')+k('÷','op')+k('4')+k('5')+k('6')+k('×','op')+k('1')+k('2')+k('3')+k('−','op')+k('000','fn')+k('0')+k('⌫','fn')+k('+','op')+k('C','fn')+k('=','op')+k('next','go',catTxt?'Готово':'Далее')+'</div></div>';
  }else if(E.panel==='cat'){
    var tiles='',head='';
    if(E.catParent){var pc=C.cat[E.catParent];head='<div class="phead"><button class="icon" data-act="cat-back" aria-label="Назад">'+I.back+'</button>'+esc(pc?pc.name:'')+'</div>';
      tiles+=tile(E.catParent,'Вся категория',E.cat===E.catParent);
      subs(E.catParent).forEach(function(s){tiles+=tile(s.id,s.name,E.cat===s.id)});
    }else tops(E.type).forEach(function(c){tiles+=tile(c.id,c.name,E.cat===c.id||topId(E.cat)===c.id)});
    h+='<div class="panel">'+head+'<div class="cgrid2">'+tiles+'</div></div>';
  }
  return h+'</div></div>';
  function tile(id,name,on){var c=C.cat[id];return '<button class="ctile'+(on?' on':'')+'" data-act="pick-cat" data-id="'+id+'" style="--cc:'+colorOf(topId(id))+'"><span class="ci">'+svgI(iconKey(c))+'</span><span class="cn">'+esc(splitName(name).label)+'</span></button>'}
}
/* подсказки для «Заметки» и «Описания»: похожие тексты из прошлых операций той же категории (с подкатегориями).
   Порядок: насколько похоже → это же поле → эта же подкатегория → как часто → как недавно */
function near1(a,b){ /* отличаются не больше чем на одну букву */
  if(a===b)return true;var i=0,la=a.length,lb=b.length;if(Math.abs(la-lb)>1)return false;while(i<la&&i<lb&&a[i]===b[i])i++;
  return a.slice(i+1)===b.slice(i+1)||a.slice(i)===b.slice(i+1)||a.slice(i+1)===b.slice(i);
}
function sugScore(v,q){
  if(!q)return 0;if(v.indexOf(q)===0)return 0;var w=v.split(/[^a-zа-я0-9ўқғҳ']+/);
  if(w.some(function(x){return x.indexOf(q)===0}))return 1;if(v.indexOf(q)>=0)return 2;
  if(q.length>3&&w.concat(v).some(function(x){return near1(x.slice(0,q.length),q)||near1(x.slice(0,q.length+1),q)||near1(x.slice(0,q.length-1),q)}))return 3;
  return -1;
}
function sugList(f){
  var E=UI.editor,q=nrm(E[f]),top=topId(E.cat),of=f==='note'?'memo':'note',m={};
  D.tx.forEach(function(t){if(t.type!==E.type||t.id===E.id||topId(t.cat)!==top)return;
    [f,of].forEach(function(k){if(k===of&&!q)return;var v=String(t[k]||'').trim(),n=nrm(v);if(!n||n===q)return;
      var o=m[n]||(m[n]={v:v,s:sugScore(n,q),own:0,sub:0,n:0,t:0});if(k===f)o.own=1;if(t.cat===E.cat)o.sub=1;o.n++;var at=U(t.date);if(at>=o.t){o.t=at;o.v=v}})});
  return Object.keys(m).map(function(k){return m[k]}).filter(function(o){return o.s>=0})
    .sort(function(a,b){return a.s-b.s||b.own-a.own||b.sub-a.sub||b.n-a.n||b.t-a.t}).slice(0,6).map(function(o){return o.v});
}
function sugShow(f){
  document.querySelectorAll('#ed .sug').forEach(function(el){
    var h='';if(UI.editor&&el.dataset.sug===f)h=UI.editor.cat?sugList(f).map(function(v){return '<button type="button" class="chip" data-act="sug" data-f="'+f+'" data-val="'+esc(v)+'">'+esc(v)+'</button>'}).join(''):'<span class="small">Выбери категорию — появятся подсказки из прошлых записей</span>';
    el.innerHTML=h});
}
function edSave(more){
  var E=UI.editor,a=calcEval(E.expr);
  if(!(a>0)){E.panel='calc';toast('Введи сумму');return false}
  if(!E.cat||!C.cat[E.cat]||C.cat[E.cat].type!==E.type){E.panel='cat';E.catParent=null;toast('Выбери категорию');return false}
  if(!isDate(E.date)){toast('Проверь дату');return false}
  var rec={id:E.id||(E.inbox?'ap'+E.inbox:newId()),type:E.type,date:E.date,amount:a,cat:E.cat,note:E.note.trim(),memo:E.memo.trim(),t:E.t||Date.now()};
  if(!E.id&&!E.inbox&&E.date!==today()){rec.t=U(E.date)+12*36e5}
  if(isTime(E.time)&&(!E.id||E.time!==E.time0||E.date!==E.date0))rec.t=atTime(E.date,E.time);
  if(E.mer){rec.mer=E.mer;var mk=E.mk||normM(E.mer);if(mk){rec.mk=mk;if(E.type==='exp')D.mcat[mk]=E.cat;if(isAnon(mk)&&rec.note&&rec.note!==E.mer)D.mname[mk]=rec.note}if(E.src)rec.src=E.src}
  var was=E.id&&D.tx.filter(function(x){return x.id===E.id})[0];if(was&&was.debt&&was.type===rec.type){rec.debt=was.debt;rec.dk=was.dk}
  if(E.inbox){var ibid=E.inbox;D.inbox=D.inbox.filter(function(x){return x.id!==ibid})}
  if(E.id){D.tx=D.tx.map(function(x){return x.id===E.id?rec:x})}else D.tx.push(rec);
  rebuild();persist();
  if(more){UI.editor={id:null,type:E.type,date:E.date,time:E.time,expr:'',cat:null,note:'',memo:'',panel:'calc',catParent:null,del:false};toast('Сохранено, вводи следующую')}
  else{UI.editor=null;toast(E.id?'Изменено':'Сохранено')}
  return true;
}

function edRepeat(){
  var E=UI.editor,a=calcEval(E.expr);
  if(!(a>0)){E.panel='calc';toast('Введи сумму');return false}
  if(!E.cat||!C.cat[E.cat]||C.cat[E.cat].type!==E.type){E.panel='cat';E.catParent=null;toast('Выбери категорию');return false}
  var d=today();
  D.tx.push({id:newId(),type:E.type,date:d,amount:a,cat:E.cat,note:E.note.trim(),memo:E.memo.trim(),t:Date.now()});
  UI.editor=null;rebuild();persist();toast('Повторено на сегодня');
  return true;
}

/* ================= limit tab ================= */
function viewLimit(){
  if(!D.limit)return wrap('<h1>Лимит</h1><p class="sub">Задай сумму на период — приложение посчитает лимит на каждый день. Траты берутся из операций.</p>'+viewLimitSetup());
  var all=compute();
  var h='<div class="topbar"><h1>Лимит</h1></div><div class="seg">'+seg('lv','today','Сегодня',UI.lv)+seg('lv','history','История',UI.lv)+'</div><div class="mt2"></div>';
  return wrap(h+(UI.lv==='today'?'<div class="cols">'+viewLimitToday(all)+'</div>':viewLimitHistory(all)));
}
function viewLimitSetup(){
  var mode=draft('ob-mode','month'),sign=draft('ob-sign','+'),t=today();
  var wk=weekPeriodFor(t);
  var per=mode==='month'?'<div class="row"><span>Месяц начинается с числа</span><input class="in xs" data-k="ob-day" inputmode="numeric" value="'+esc(draft('ob-day','12'))+'"></div>'
    :mode==='week'?'<p class="small">Неделя — с понедельника по воскресенье. Эта неделя: '+range(wk)+'. Каждый понедельник начнётся новая — с той же суммой, остаток или недостаток перейдёт дальше.</p>'
    :'<div class="row"><span>Начало</span><input class="in" type="date" data-k="ob-start" value="'+draft('ob-start',t)+'"></div><div class="row"><span>Конец</span><input class="in" type="date" data-k="ob-end" value="'+draft('ob-end',addDays(t,29))+'"></div>';
  return '<div class="card"><div class="label">'+(mode==='week'?'Сумма на неделю':'Сумма на период')+'</div>'+
    '<div class="row" style="border:0"><input class="in wide" data-k="ob-limit" data-money inputmode="numeric" placeholder="2 500 000" value="'+money('ob-limit')+'"></div>'+
    '<div class="label mt">Период</div><div class="seg mt">'+seg('dseg','month','Месяц',mode,' data-key="ob-mode"')+seg('dseg','week','Неделя',mode,' data-key="ob-mode"')+seg('dseg','custom','Свои даты',mode,' data-key="ob-mode"')+'</div>'+per+
    '<button class="btn block mt2" data-act="limit-start">Начать</button></div>';
}
function backupNag(){
  if(!D.tx.length)return '';var lb=D.lastBackup;if(lb&&diff(lb,today())<14)return '';
  return '<div class="card warn"><div class="wt">'+(lb?'Копия не сохранялась '+diff(lb,today())+' '+plural(diff(lb,today()),'день','дня','дней'):'Резервная копия ещё не сохранялась')+'</div><p class="small">Данные хранятся только на '+(ANDROID?'телефоне. Сохрани копию в «Загрузки»':TOUCH?'телефоне. Сохрани копию в «Файлы»':'этом компьютере. Сохрани копию в файл')+' — это 10 секунд.</p><button class="btn sm mt" data-act="export">Сохранить копию</button></div>';
}
function viewLimitToday(all){
  var t=today(),loc=locate(all,t);
  if(loc.ended)return viewNewPeriod(loc.ended);
  if(loc.upcoming)return '<div class="card"><div class="label">Период начнётся '+shortDate(loc.upcoming.start)+'</div></div>';
  var p=loc.cur,i=diff(p.start,t),r=p.rows[i],spentT=r.spent||0,avail=r.lim+r.carry,left=avail-spentT;
  var pct=avail>0?Math.min(100,spentT/avail*100):100,daysLeft=p.N-i,R=r.carry;for(var j=i;j<p.N;j++)R+=p.rows[j].lim;
  var missing=p.rows.filter(function(x){return x.date<t&&x.spent===null});
  var list=(C.byDate[t]||[]).filter(function(x){return x.type==='exp'});
  var inL=list.filter(function(x){return counts(x.cat)}),outL=list.filter(function(x){return !counts(x.cat)});
  var h='<p class="sub" style="margin-top:-4px">'+longDate(t)+'</p>';
  if(p.idx>0&&i<=2&&!UI.dismiss[p.start]){var pr=all[p.idx-1];
    h+='<div class="card"><div class="between"><b>Итог: '+range(pr)+'</b><button class="icon" data-act="dismiss" data-val="'+p.start+'" aria-label="Скрыть">'+I.x+'</button></div>'+kv('Бюджет',fmt(pr.limit))+(pr.carryIn?kv('Перенос с прошлого',fmtS(pr.carryIn),cls(pr.carryIn)):'')+kv('Потрачено',fmt(pr.spent))+perEnd(pr,true)+'</div>'}
  h+='<div class="card"><div class="label">'+(left<0?'Перерасход сегодня':'Можно потратить сегодня')+'</div><div class="big '+(left<0?'neg':'')+'">'+fmt(left)+'<small>сум</small></div>'+
    '<div class="bar'+(left<0?' over':'')+'"><i style="width:'+pct.toFixed(1)+'%"></i></div>'+
    '<div class="stats"><div class="stat"><span>Лимит дня</span><b>'+fmt(r.lim)+'</b></div><div class="stat"><span>'+(r.carry<0?'Недостаток':'Остатки')+'</span>'+sb(fmtS(r.carry),cls(r.carry))+'</div><div class="stat"><span>Потрачено</span><b>'+fmt(spentT)+'</b></div></div>'+
    (daysLeft>1?'<div class="hint">Если делить поровну до '+shortDate(p.end)+': ≈ '+fmt(R/daysLeft)+' в день</div>':'')+'</div>';
  h+='<div class="card"><div class="between"><h3>Расходы сегодня</h3><button class="btn sm" data-act="add" data-date="'+t+'">+ Расход</button></div>';
  if(inL.length)h+='<div class="mt">'+inL.map(function(x){return txRow(x)}).join('')+'</div>';
  else if(!entered(t))h+='<button class="link" data-act="zero" data-date="'+t+'">Сегодня без расходов — внести 0</button>';
  else h+='<p class="small">Расходов в лимите нет.</p>';
  if(outL.length)h+='<p class="small">Не в лимите сегодня: '+fmt(outL.reduce(function(a,x){return a+x.amount},0))+' сум ('+outL.length+')</p>';
  h+='</div>';
  if(missing.length)h+='<div class="card warn"><div class="wt">Не внесено: '+missing.length+' '+plural(missing.length,'день','дня','дней')+'</div><div class="chips">'+missing.slice(-8).reverse().map(function(x){return '<button class="chip" data-act="open-day" data-date="'+x.date+'">'+shortDate(x.date)+'</button>'}).join('')+'</div><p class="small">Пока в дне нет ни одной операции, его лимит считается неиспользованным. Если трат не было — внеси 0. Или включи «Дни без записей = 0» в настройках лимита.</p></div>';
  h+=backupNag();
  h+='<div class="card"><div class="between"><span class="label">Период · '+range(p)+'</span><span class="label">день '+(i+1)+' из '+p.N+'</span></div><div class="mt">'+kv('Бюджет',fmt(p.limit))+(p.carryIn?kv('Перенос с прошлого',fmtS(p.carryIn),cls(p.carryIn)):'')+kv('Потрачено (в лимите)',fmt(p.spent))+kv('Осталось на период',fmt(p.bal),cls(p.bal),'total')+'</div></div>';
  h+=carryCard(p);
  return h;
}
/* end-of-period lines: with full carry — as before; otherwise the period result and what goes on */
function perEnd(p){
  if(carryAll(p))return kv(p.final<0?'Недостаток перешёл':'Остаток перешёл',fmtS(p.final),cls(p.final),'total');
  return kv(p.bal<0?'Перерасход за период':'Сэкономлено за период',fmtS(p.bal),cls(p.bal))+kv('Переходит дальше',p.next||!p.bal?fmtS(p.next):'0 · перенос выключен',cls(p.next),'total');
}
/* перенос в следующий период: переключатели только этого периода */
function carryCard(p){
  var st=D.limit,wk=st.mode==='week',nx=st.periods[p.idx+1],past=p.end<today();
  function sw(k,title,sub){var on=!p[k];return '<div class="row"><span>'+title+'<br><small>'+sub+'</small></span><button class="sw'+(on?' on':'')+'" data-act="per-carry" data-val="'+k+'" data-idx="'+p.idx+'" role="switch" aria-checked="'+on+'" aria-label="'+title+'"></button></div>'}
  return '<div class="card"><h3>Перенос на '+(wk?'следующую неделю':'следующий период')+'</h3><p class="small">Только для '+(wk?'недели ':'периода ')+range(p)+(nx?' → '+range(nx):'')+'.</p>'+
    sw('np','Переносить остаток',p.np?'Неистраченное не перейдёт дальше':'Неистраченное прибавится к '+(wk?'следующей неделе':'следующему периоду'))+
    sw('nm','Переносить недостаток',p.nm?'Перерасход не перейдёт дальше':'Перерасход вычтется из '+(wk?'следующей недели':'следующего периода'))+
    (past?'':'<p class="small">'+(wk?'Следующая неделя начнётся с включённым переносом, для неё':'В следующем периоде перенос снова включён, для него')+' можно выбрать отдельно.</p>')+'</div>';
}
function viewNewPeriod(last){
  var t=today(),start=addDays(last.end,1),defEnd=addDays(start,last.N-1);if(defEnd<t)defEnd=t;
  return '<div class="card"><div class="label">Период '+range(last)+' завершён</div><div class="mt">'+kv('Бюджет',fmt(last.limit))+(last.carryIn?kv('Перенос с прошлого',fmtS(last.carryIn),cls(last.carryIn)):'')+kv('Потрачено',fmt(last.spent))+perEnd(last,true)+'</div></div>'+carryCard(last)+
    '<div class="card"><div class="label">Новый период</div><div class="row"><span>Начало</span><b>'+shortDate(start)+'</b></div><div class="row"><span>Конец</span><input class="in" type="date" data-k="np-end" value="'+draft('np-end',defEnd)+'"></div><div class="row"><span>Сумма</span><input class="in" data-k="np-limit" data-money inputmode="numeric" value="'+money('np-limit',last.limit)+'"></div><button class="btn block mt" data-act="np-start">Начать период</button></div>';
}
function viewLimitHistory(all){
  var t=today(),loc=locate(all,t),curIdx=loc.cur?loc.cur.idx:all.length-1;
  if(UI.hist===null||UI.hist>=all.length)UI.hist=curIdx;
  var p=all[UI.hist],isCur=p.start<=t&&t<=p.end,past=p.end<t,rows=p.rows.filter(function(r){return r.date<=t}).reverse();
  var h='<div class="navp" style="margin-top:0"><button class="icon" data-act="hist" data-val="-1" '+(UI.hist===0?'disabled':'')+' aria-label="Назад">'+I.l+'</button><div class="ttl"><b>'+range(p)+'</b><span>'+(isCur?'текущий период':past?'завершён':'ещё не начался')+'</span></div><button class="icon" data-act="hist" data-val="1" '+(UI.hist>=all.length-1?'disabled':'')+' aria-label="Вперёд">'+I.r+'</button></div>';
  h+='<div class="card">'+kv('Бюджет',fmt(p.limit)+' · '+fmt(p.rows[0].lim)+'/день')+(p.carryIn?kv('Перенос с прошлого',fmtS(p.carryIn),cls(p.carryIn)):'')+kv('Потрачено (в лимите)',fmt(p.spent))+(past?perEnd(p,true):kv('Осталось на период',fmt(p.bal),cls(p.bal),'total'))+'</div>';
  h+=carryCard(p);
  if(!rows.length)return h+'<div class="card"><p class="small" style="margin:0">Дней пока нет.</p></div>';
  h+='<div class="card" style="padding:12px 10px"><div class="lhint" style="justify-content:space-between;padding:0 8px 8px"><span>День</span><span>Потрачено · остатки</span></div>'+rows.map(function(r){
    var it=(C.byDate[r.date]||[]).filter(function(x){return x.type==='exp'&&counts(x.cat)}),mid;
    if(r.spent===null)mid='<span class="tag">не внесено</span>';else if(!it.length)mid='без расходов';else mid=it.length+' '+plural(it.length,'трата','траты','трат');
    if(r.date===t)mid='<span class="today-dot"></span>'+mid;
    return '<div class="day'+(r.spent===null?' miss':'')+'" data-act="open-day" data-date="'+r.date+'"><div class="d"><b>'+P(r.date).d+'</b><span>'+WD[wdi(r.date)]+'</span></div><div class="mid">'+mid+'</div><div class="r"><b>'+(r.spent===null?'—':fmt(r.spent))+'</b><span class="'+cls(r.rest)+'">'+fmtS(r.rest)+'</span></div></div>';
  }).join('')+'</div>';
  return h;
}
function viewDaySheet(){
  var date=UI.sheet,row=limitRowFor(date);if(!row)return '';
  var list=(C.byDate[date]||[]).filter(function(x){return x.type==='exp'}),inL=list.filter(function(x){return counts(x.cat)}),outL=list.filter(function(x){return !counts(x.cat)}),avail=row.lim+row.carry;
  var h='<div class="sheet-bg" data-act="close-sheet"></div><div class="sheet" role="dialog"><div class="grab"></div><div class="between"><h2>'+longDate(date)+'</h2><button class="icon" data-act="close-sheet" aria-label="Закрыть">'+I.x+'</button></div>'+
    '<div class="stats mt2"><div class="stat"><span>Лимит дня</span><b>'+fmt(row.lim)+'</b></div><div class="stat"><span>'+(row.carry<0?'Недостаток':'Остатки')+'</span>'+sb(fmtS(row.carry),cls(row.carry))+'</div><div class="stat"><span>Доступно</span>'+sb(fmt(avail),avail<0?'neg':'')+'</div></div>';
  h+='<div class="mt">'+inL.map(function(x){return txRow(x)}).join('')+outL.map(function(x){return txRow(x,{markNl:true})}).join('')+'</div>';
  if(!entered(date))h+='<div class="missnote">День не внесён</div>';
  h+='<div class="btnrow mt2"><button class="btn" data-act="add" data-date="'+date+'">+ Расход</button>'+(!entered(date)?'<button class="btn ghost" data-act="zero" data-date="'+date+'">Расходов не было</button>':'')+'</div>';
  h+='<div class="sumline"><span>Потрачено <b>'+fmt(row.spent||0)+'</b></span><span>На конец дня <b class="'+cls(row.rest)+'">'+fmtS(row.rest)+'</b></span></div></div>';
  return h;
}

/* ================= charts (SVG) ================= */
function niceMax(v){if(v<=0)return 1;var e=Math.pow(10,Math.floor(Math.log10(v))),f=v/e,n=f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10;return n*e}
function donut(segs,center,sub){
  var R=78,w=24,Cc=2*Math.PI*R,tot=segs.reduce(function(a,s){return a+s.v},0),acc=0,g='';
  if(!tot)return '';
  var gap=segs.length>1?2.5:0;
  segs.forEach(function(s){var len=s.v/tot*Cc,dash=Math.max(.01,len-gap);
    g+='<circle r="'+R+'" cx="100" cy="100" fill="none" stroke="'+s.color+'" stroke-width="'+w+'" stroke-dasharray="'+dash+' '+(Cc-dash)+'" stroke-dashoffset="'+(-acc)+'" transform="rotate(-90 100 100)" data-tip="'+esc(s.tip)+'" style="cursor:pointer"/>';acc+=len});
  return '<div class="donutw"><svg viewBox="0 0 200 200" role="img" aria-label="Круговая диаграмма">'+g+
    '<text x="100" y="96" text-anchor="middle" style="font-size:20px;font-weight:700;fill:var(--text)">'+esc(center)+'</text><text x="100" y="118" text-anchor="middle" style="font-size:11px;fill:var(--muted)">'+esc(sub)+'</text></svg></div>';
}
function lineChart(o){
  /* o: {labels[], series:[{vals[],color,dash,name}], tips[], hiIdx} */
  var W=o.W||340,H=o.H||170,L=38,Rp=8,T=10,B=22,n=o.labels.length,max=0;
  o.series.forEach(function(s){s.vals.forEach(function(v){if(v!=null&&v>max)max=v})});
  max=niceMax(max);var x=function(i){return L+(n<=1?0:(W-L-Rp)*i/(n-1))},y=function(v){return T+(H-T-B)*(1-v/max)};
  var g='';for(var k=0;k<=3;k++){var v=max*k/3,yy=y(v);g+='<line x1="'+L+'" x2="'+(W-Rp)+'" y1="'+yy+'" y2="'+yy+'" stroke="var(--'+(k?'grid':'axis')+')" stroke-width="1"/><text x="'+(L-6)+'" y="'+(yy+3)+'" text-anchor="end">'+fmtK(v)+'</text>'}
  var step=Math.ceil(n/7);o.labels.forEach(function(l,i){if((i%step===0&&(n-1-i>=step*0.7||i===n-1))||i===n-1)g+='<text x="'+x(i)+'" y="'+(H-6)+'" text-anchor="middle">'+esc(l)+'</text>'});
  o.series.forEach(function(s){var d='',started=false;s.vals.forEach(function(v,i){if(v==null){started=false;return}d+=(started?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1);started=true});
    g+='<path d="'+d+'" fill="none" stroke="'+s.color+'" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"'+(s.dash?' stroke-dasharray="4 4"':'')+'/>';
    if(s.marker){var li=-1;s.vals.forEach(function(v,i){if(v!=null)li=i});if(li>=0)g+='<circle cx="'+x(li)+'" cy="'+y(s.vals[li])+'" r="4.5" fill="'+s.color+'" stroke="var(--card)" stroke-width="2"/>'}
    if(s.dots)s.vals.forEach(function(v,i){if(v!=null)g+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="3" fill="'+s.color+'"/>'});
  });
  var bw=n>1?(W-L-Rp)/(n-1):W-L-Rp;
  o.labels.forEach(function(l,i){g+='<rect x="'+(x(i)-bw/2)+'" y="'+T+'" width="'+bw+'" height="'+(H-T-B)+'" fill="transparent" data-tip="'+esc(o.tips[i])+'"/>'});
  return '<svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img">'+g+'</svg>';
}
function barChart(o){
  /* o: {labels[], series:[{vals[],color,name}], tips[]} grouped bars */
  var W=340,H=170,L=38,Rp=4,T=10,B=22,n=o.labels.length,ns=o.series.length,max=0;
  o.series.forEach(function(s){s.vals.forEach(function(v){if(v>max)max=v})});max=niceMax(max);
  var y=function(v){return T+(H-T-B)*(1-v/max)},gw=(W-L-Rp)/n,bw=Math.min(18,(gw-6)/ns-2);
  var g='';for(var k=0;k<=3;k++){var v=max*k/3,yy=y(v);g+='<line x1="'+L+'" x2="'+(W-Rp)+'" y1="'+yy+'" y2="'+yy+'" stroke="var(--'+(k?'grid':'axis')+')" stroke-width="1"/><text x="'+(L-6)+'" y="'+(yy+3)+'" text-anchor="end">'+fmtK(v)+'</text>'}
  o.labels.forEach(function(l,i){var gx=L+gw*i+gw/2,start=gx-(ns*bw+(ns-1)*2)/2;
    o.series.forEach(function(s,j){var v=s.vals[i]||0;if(v<=0)return;var bx=start+j*(bw+2),by=y(v),bh=y(0)-by,r=Math.min(4,bw/2,bh);
      g+='<path d="M'+bx+' '+y(0)+'V'+(by+r)+'Q'+bx+' '+by+' '+(bx+r)+' '+by+'H'+(bx+bw-r)+'Q'+(bx+bw)+' '+by+' '+(bx+bw)+' '+(by+r)+'V'+y(0)+'Z" fill="'+s.color+'"/>'});
    if(n<=12||i%2===0)g+='<text x="'+gx+'" y="'+(H-6)+'" text-anchor="middle"'+(o.hi===i?' style="fill:var(--text);font-weight:700"':'')+'>'+esc(l)+'</text>';
    g+='<rect x="'+(L+gw*i)+'" y="'+T+'" width="'+gw+'" height="'+(H-T-B)+'" fill="transparent" data-tip="'+esc(o.tips[i])+'"/>';
  });
  return '<svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img">'+g+'</svg>';
}
function legend(items){return '<div class="legend">'+items.map(function(it){return '<span><i class="'+(it.cls||'')+'" style="'+(it.cls==='line'?'border-color:':'background:')+it.color+'"></i>'+esc(it.name)+'</span>'}).join('')+'</div>'}

/* ================= stats tab ================= */
function sRange(){
  var a=UI.sAnchor,p=UI.sp;
  if(p==='week'){var f=weekStart(a);return{from:f,to:addDays(f,6),title:shortDate(f)+' – '+shortDate(addDays(f,6)),prev:{from:addDays(f,-7),to:addDays(f,-1)},prevName:'прошлой неделе'}}
  if(p==='year'){var y=+a.slice(0,4);return{from:y+'-01-01',to:y+'-12-31',title:String(y),prev:{from:(y-1)+'-01-01',to:(y-1)+'-12-31'},prevName:(y-1)+' году'}}
  var mk=mkOf(a),r=mRange(mk),pm=mRange(addMonths(mk,-1));return{from:r.from,to:r.to,title:mTitle(mk),prev:pm,prevName:MONN[+addMonths(mk,-1).slice(5)-1],mk:mk};
}
function viewStats(){
  if(UI.sShop)return viewShop();
  if(UI.sCat)return viewStatCat();
  var rg=sRange(),type=UI.sType,t=today();
  var h='<div class="topbar"><h1>График</h1><div class="tbtns"><button class="pill" data-act="tab" data-val="reports">'+I.rep+'<span>Отчёты</span></button></div></div><div class="seg">'+seg('sp','week','Неделя',UI.sp)+seg('sp','month','Месяц',UI.sp)+seg('sp','year','Год',UI.sp)+'</div>';
  h+='<div class="navp"><button class="icon" data-act="snav" data-val="-1" aria-label="Назад">'+I.l+'</button><div class="ttl"><b>'+rg.title+'</b></div><button class="icon" data-act="snav" data-val="1" aria-label="Вперёд">'+I.r+'</button></div>';
  h+='<div class="seg" style="margin-bottom:12px">'+seg('stype','exp','Расходы',type)+seg('stype','inc','Доходы',type)+'</div>';
  var list=txIn(rg.from,rg.to,type),total=list.reduce(function(a,x){return a+x.amount},0),prevT=sumIn(rg.prev.from,rg.prev.to,type);
  /* 1. total + donut + legend */
  var dl='';if(prevT>0){var pc=Math.round((total-prevT)/prevT*100);var bad=type==='exp'?pc>0:pc<0;dl='<span class="delta '+(pc===0?'muted':bad?'neg':'pos')+'">'+(pc>0?'▲ +':pc<0?'▼ ':'')+pc+'% к '+rg.prevName+'</span>'}
  h+='<div class="card headcard"><div class="label">'+(type==='exp'?'Расходы':'Доходы')+' · '+rg.title.toLowerCase()+'</div><div class="headline"><b>'+fmt(total)+'</b>'+dl+'</div>';
  if(!list.length)h+='<div class="empty" style="padding:24px 0 8px">Нет операций за этот период</div>';
  else{
    var m=byTop(list),cn={};list.forEach(function(x){var k=topId(x.cat);cn[k]=(cn[k]||0)+1});var ent=Object.keys(m).map(function(k){return{id:k,v:m[k]}}).sort(function(a,b){return b.v-a.v});
    var segs=[],other=0;ent.forEach(function(e){var c=C.cat[e.id],nm=c?splitName(c.name).label:'Без категории';if(C.slot[e.id]!=null&&C.slot[e.id]<8)segs.push({v:e.v,color:colorOf(e.id),tip:nm+'\n'+fmt(e.v)+' сум · '+Math.round(e.v/total*100)+'%'});else other+=e.v});
    if(other)segs.push({v:other,color:'var(--other)',tip:'Другое\n'+fmt(other)+' сум · '+Math.round(other/total*100)+'%'});
    h+=donut(segs,fmtK(total),list.length+' '+plural(list.length,'операция','операции','операций'));
    h+='<div class="mt">'+ent.map(function(e){var c=C.cat[e.id],s=c?splitName(c.name):{label:'Без категории'};var p=e.v/total*100;
      return '<div class="lrow" data-act="scat" data-val="'+e.id+'"><span class="dot" style="background:'+colorOf(e.id)+'"></span><span class="ln">'+esc(s.label)+'<small>'+cn[e.id]+' '+plural(cn[e.id],type==='exp'?'покупка':'поступление',type==='exp'?'покупки':'поступления',type==='exp'?'покупок':'поступлений')+' · ср. '+fmtK(e.v/cn[e.id])+'</small></span><span class="lp">'+(p<1?'<1':Math.round(p))+'%</span><span class="lv">'+fmt(e.v)+'</span></div>'}).join('')+'</div>';
  }
  h+='</div><div class="cols">';
  var M=UI.sp==='month',Y=UI.sp==='year',Wk=UI.sp==='week',cur=rg.from<=t&&t<=rg.to;
  if(type==='inc'){if(!Wk){h+=cardIncExp(rg);h+=cardFlow(rg)}return wrap(h+'</div>')}
  var endMk=rg.to.slice(0,7)>mkOf(t)?mkOf(t):rg.to.slice(0,7);
  if(Y)h+=cardYearReview(rg)+cardHeatYear(rg);
  if(M)h+=cardPace(rg)+cardDeviation(rg);
  if(!Wk)h+=cardIncExp(rg)+cardTrend(endMk);
  if(Y)h+=cardSeason();
  if(!Wk)h+=cardRule(rg)+cardFlow(rg);
  if(list.length)h+=cardShops(list);
  if(!Wk)h+=cardPareto(list)+cardFreq(rg);
  if(!Wk&&(cur||Y&&rg.to>=t))h+=cardInflation();
  if(!Wk)h+=cardSmall(list,rg)+cardSizes(list)+cardSources(list);
  if(M&&cur)h+=cardRecurring();
  if(M)h+=cardYoYMonth(rg);
  if(Y)h+=cardYoYYear(rg);
  if(!Wk)h+=cardShares(M?rg.mk:(rg.to.slice(0,7)>mkOf(t)?mkOf(t):rg.to.slice(0,7)),M?6:12);
  if(M)h+=cardHeat(rg);
  if(!Wk)h+=cardWeekday(rg);
  if(!Y&&D.limit)h+=cardDiscipline(rg);
  if(M&&cur&&D.limit)h+=cardLimitPeriods()+cardSalary();
  if(list.length)h+=cardBig(list);
  if(M&&cur)h+=cardRecords();
  if(!Wk)h+=cardReserve();
  return wrap(h+'</div>');
}
function cardPace(rg){
  var t=today(),mk=rg.mk,r=mRange(mk);if(r.from>t)return '';
  var N=diff(r.from,r.to)+1,lastIdx=t<=r.to?diff(r.from,t):N-1,pm=mRange(addMonths(mk,-1)),Np=diff(pm.from,pm.to)+1;
  var cur=[],prev=[],a=0,b=0,labels=[],tips=[];
  for(var i=0;i<N;i++){var d=addDays(r.from,i);if(i<=lastIdx){a+=dayExp(d);cur.push(a)}else cur.push(null);
    if(i<Np){b+=dayExp(addDays(pm.from,i))}prev.push(b);labels.push(String(i+1));
    tips.push((i+1)+' '+MONG[+mk.slice(5)-1]+(i<=lastIdx?'\nСейчас: '+fmt(cur[i]):'')+'\nПрошлый месяц: '+fmt(prev[i]))}
  var hist=histMonths(mk,6),avgC=null;if(hist.length>=2){avgC=[];var acc=0;for(var j=0;j<N;j++){var sd=0;hist.forEach(function(h){var hn=diff(h.from,h.to)+1;if(j<hn)sd+=dayExp(addDays(h.from,j))});acc+=sd/hist.length;avgC.push(acc);tips[j]+='\nСредний месяц: '+fmt(acc)}}
  var nowV=cur[lastIdx]||0,prevV=prev[lastIdx]||0,dlt=nowV-prevV,noPrev=!prev[prev.length-1];
  var txt=noPrev?'Потрачено <b>'+fmt(nowV)+'</b>. В прошлом месяце операций не было — сравнивать не с чем.':t<=r.to?'К '+(lastIdx+1)+'-му числу потрачено <b>'+fmt(nowV)+'</b> — на '+fmt(Math.abs(dlt))+' '+(dlt>0?'больше':'меньше')+', чем к этому дню прошлого месяца.':'Итог месяца: '+fmt(nowV)+', прошлый месяц: '+fmt(prev[N-1]);
  var fc='';if(t<=r.to&&lastIdx>=4){var proj=nowV/(lastIdx+1)*N;fc='<p class="small">Прогноз на весь месяц при таком темпе: <b style="color:var(--text)">≈ '+fmt(proj)+'</b></p>'}
  return '<div class="card"><h3>Темп трат</h3><p class="small" style="margin-top:4px">'+txt+'</p><div class="mt">'+lineChart({labels:labels,series:(avgC?[{vals:avgC,color:'var(--s1)',dash:true}]:[]).concat(noPrev?[]:[{vals:prev,color:'var(--other)',dash:true}]).concat([{vals:cur,color:'var(--exp)',marker:true}]),tips:tips})+'</div>'+
    legend([{name:'Этот месяц',color:'var(--exp)',cls:'line'}].concat(noPrev?[]:[{name:'Прошлый месяц',color:'var(--other)',cls:'dash'}]).concat(avgC?[{name:'Средний месяц',color:'var(--s1)',cls:'dash'}]:[]))+
    (avgC&&t<=r.to?'<p class="small">Средний месяц к '+(lastIdx+1)+'-му числу: '+fmt(avgC[lastIdx])+' — сейчас '+(nowV>avgC[lastIdx]?'<b class="neg">больше на '+fmt(nowV-avgC[lastIdx])+'</b>':'<b class="pos">меньше на '+fmt(avgC[lastIdx]-nowV)+'</b>')+'. По '+hist.length+' '+plural(hist.length,'месяцу','месяцам','месяцам')+' с 10+ расходами.</p>':'')+fc+'</div>';
}
function dayExp(d){var s=0;(C.byDate[d]||[]).forEach(function(t){if(isExp(t))s+=t.amount});return s}
function cardIncExp(rg){
  var mks=[],hi=-1;
  if(UI.sp==='year'){var y=rg.from.slice(0,4);for(var m=1;m<=12;m++)mks.push(y+'-'+pad(m))}
  else{for(var k=11;k>=0;k--)mks.push(addMonths(rg.mk,-k));hi=11}
  var inc=[],exp=[],tips=[],labels=[];
  mks.forEach(function(mk){var r=mRange(mk),a=sumIn(r.from,r.to,'inc'),b=sumIn(r.from,r.to,'exp');inc.push(a);exp.push(b);labels.push(MONS[+mk.slice(5)-1]);tips.push(mTitle(mk)+'\nДоход: '+fmt(a)+'\nРасход: '+fmt(b)+'\nИтого: '+fmtS(a-b))});
  var ti,te;if(UI.sp==='year'){ti=inc.reduce(function(a,b){return a+b},0);te=exp.reduce(function(a,b){return a+b},0)}else{ti=inc[11];te=exp[11]}
  var net=ti-te,rate=ti>0?Math.round(net/ti*100):null;
  return '<div class="card"><h3>Доходы и расходы</h3><div class="bigstat"><div><b class="'+cls(net)+'">'+fmtS(net)+'</b><span>итого за '+(UI.sp==='year'?'год':'месяц')+'</span></div>'+(rate!=null?'<div><b>'+rate+'%</b><span>дохода сохранено</span></div>':'')+'</div>'+
    '<div class="mt">'+barChart({labels:labels,series:[{vals:inc,color:'var(--inc)'},{vals:exp,color:'var(--exp)'}],tips:tips,hi:hi})+'</div>'+legend([{name:'Доход',color:'var(--inc)'},{name:'Расход',color:'var(--exp)'}])+
    (inc.filter(function(v){return v>0}).length>=2?'<div class="label mt2">Норма сбережений по месяцам</div><p class="small" style="margin-top:2px">Какая доля дохода осталась. Ниже нуля — расходы больше дохода.</p><div class="mt">'+pnBars({vals:inc.map(function(a,i){return a>0?Math.max(-100,Math.round((a-exp[i])/a*100)):0}),labels:labels,lab:function(v){return v+'%'},tips:mks.map(function(mk,i){return mTitle(mk)+'\n'+(inc[i]>0?'сохранено '+Math.round((inc[i]-exp[i])/inc[i]*100)+'% дохода':'доходов не было')})})+'</div>':'')+'</div>';
}
function cardHeat(rg){
  var t=today(),n=diff(rg.from,rg.to)+1,vals=[],max=0;
  for(var i=0;i<n;i++){var d=addDays(rg.from,i),v=d<=t?dayExp(d):null;vals.push(v);if(v>max)max=v}
  if(!max)return '';
  var steps=[max*.15,max*.35,max*.55,max*.78],lvl=function(v){if(!v)return 0;for(var k=0;k<4;k++)if(v<=steps[k])return k+1;return 5};
  var g=WD.map(function(w){return '<span>'+w+'</span>'}).join(''),off=wdi(rg.from);for(var j=0;j<off;j++)g+='<i class="out"></i>';
  vals.forEach(function(v,i){var d=addDays(rg.from,i),L=v==null?-1:lvl(v);g+='<i style="background:var(--h'+(L<0?0:L)+')'+(L<0?';opacity:.4':'')+'" class="'+(L>=4?'dk':'')+'" data-tip="'+esc(longDate(d)+'\n'+(v==null?'ещё не наступил':v?fmt(v)+' сум':'без расходов'))+'">'+(i+1)+'</i>'});
  return '<div class="card"><h3>Карта трат по дням</h3><p class="small" style="margin-top:4px">Чем темнее день, тем больше потрачено. Нажми на день, чтобы увидеть сумму.</p><div class="hm">'+g+'</div><div class="hscale">меньше <i style="background:var(--h1)"></i><i style="background:var(--h2)"></i><i style="background:var(--h3)"></i><i style="background:var(--h4)"></i><i style="background:var(--h5)"></i> больше</div></div>';
}
function cardWeekday(rg){
  var t=today(),to=rg.to<t?rg.to:t,first=D.tx.reduce(function(a,x){return !a||x.date<a?x.date:a},null),from=first&&first>rg.from?first:rg.from;if(to<from)return '';
  var sum=[0,0,0,0,0,0,0],cnt=[0,0,0,0,0,0,0],n=diff(from,to)+1;
  for(var i=0;i<n;i++){var d=addDays(from,i),w=wdi(d);cnt[w]++;sum[w]+=dayExp(d)}
  var avg=sum.map(function(s,i){return cnt[i]?s/cnt[i]:0});if(!avg.some(function(v){return v>0}))return '';
  var mx=0,mi=0;avg.forEach(function(v,i){if(v>mx){mx=v;mi=i}});
  var names=['понедельник','вторник','среду','четверг','пятницу','субботу','воскресенье'];
  return '<div class="card"><h3>По дням недели</h3><p class="small" style="margin-top:4px">Больше всего в среднем тратишь в <b style="color:var(--text)">'+names[mi]+'</b>: ≈ '+fmt(mx)+' за день.</p><div class="mt">'+
    barChart({labels:WD,series:[{vals:avg,color:'var(--exp)'}],tips:avg.map(function(v,i){return WD[i]+': в среднем '+fmt(v)+' за день ('+cnt[i]+' '+plural(cnt[i],'день','дня','дней')+')'}),hi:mi})+'</div></div>';
}
function cardDiscipline(rg){
  var all=compute(),t=today(),days=[];
  all.forEach(function(p){p.rows.forEach(function(r){if(r.date>=rg.from&&r.date<=rg.to&&r.date<=t)days.push(r)})});
  if(!days.length)return '';
  var ok=0,over=0,na=0;days.forEach(function(r){if(r.spent===null)na++;else if(r.spent<=r.lim)ok++;else over++});
  var flat=[];all.forEach(function(p){p.rows.forEach(function(r){if(r.date<=t)flat.push(r)})});
  var streak=0;for(var i=flat.length-1;i>=0;i--){var r=flat[i];if(r.date===t&&r.spent===null)continue;if(r.spent!==null&&r.spent<=r.lim)streak++;else break}
  var best=0,run=0;flat.forEach(function(r){if(r.spent!==null&&r.spent<=r.lim){run++;if(run>best)best=run}else if(r.spent!==null)run=0});
  return '<div class="card"><h3>Дисциплина лимита</h3><div class="bigstat"><div><b class="pos">'+ok+'</b><span>в лимите</span></div><div><b class="neg">'+over+'</b><span>перерасход</span></div><div><b>'+streak+'</b><span>'+plural(streak,'день','дня','дней')+' подряд</span></div></div>'+
    '<div class="dots">'+days.map(function(r){var c=r.spent===null?'na':r.spent<=r.lim?'ok':'ov';return '<i class="'+c+'" data-tip="'+esc(shortDate(r.date)+'\n'+(r.spent===null?'не внесено':'потрачено '+fmt(r.spent)+' из '+fmt(r.lim)))+'">'+(c==='ok'?'✓':c==='ov'?'!':'')+'</i>'}).join('')+'</div>'+
    '<p class="small">Сравнение с лимитом дня без учёта остатков'+(na?' · серым — не внесённые дни':'')+'. Рекорд — '+best+' '+plural(best,'день','дня','дней')+' подряд'+(streak&&streak>=best?' — это сейчас!':'')+'.</p></div>';
}
function cardBig(list){
  var rows=list.slice().sort(function(a,b){return b.amount-a.amount}).slice(0,5);
  return '<div class="card"><h3>Крупные траты</h3><div class="mt">'+rows.map(function(t){return '<div class="trow" data-act="edit-tx" data-id="'+t.id+'" style="cursor:pointer"><div class="tn"><b>'+esc(t.note||catLabel(t.cat))+'</b><span>'+shortDate(t.date)+' · '+esc(catLabel(t.cat))+'</span></div><div class="tv">'+fmt(t.amount)+'</div></div>'}).join('')+'</div></div>';
}
function viewStatCat(){
  var id=UI.sCat,c=C.cat[id],type=c?c.type:UI.sType,rg=sRange(),s=c?splitName(c.name):{label:'Без категории'};
  var endMk=UI.sp==='year'?(rg.to.slice(0,4)+'-12'):mkOf(rg.to);if(endMk>mkOf(today()))endMk=mkOf(today());
  var mks=[];for(var k=11;k>=0;k--)mks.push(addMonths(endMk,-k));
  var vals=mks.map(function(mk){var r=mRange(mk);return txIn(r.from,r.to,type).filter(function(t){return topId(t.cat)===id}).reduce(function(a,t){return a+t.amount},0)});
  var withData=vals.filter(function(v){return v>0}),avg=withData.length?withData.reduce(function(a,b){return a+b},0)/withData.length:0;
  var h='<div class="topbar" style="justify-content:flex-start"><button class="icon solid" data-act="scat-back" aria-label="Назад">'+I.back+'</button><h1 style="margin-top:4px;font-size:26px">'+esc(s.label)+'</h1></div>';
  h+='<div class="card"><h3>По месяцам</h3><p class="small" style="margin-top:4px">В среднем '+fmt(avg)+' в месяц (по месяцам, где были операции)</p><div class="mt">'+
    lineChart({labels:mks.map(function(mk){return MONS[+mk.slice(5)-1]}),series:[{vals:vals,color:colorOf(id),dots:true,marker:true},{vals:movAvg(vals,3),color:'var(--other)',dash:true}],tips:mks.map(function(mk,i){var ma=movAvg(vals,3)[i];return mTitle(mk)+'\n'+fmt(vals[i])+' сум'+(ma!=null?'\nСреднее за 3 мес.: '+fmt(ma):'')})})+'</div>'+legend([{name:'За месяц',color:colorOf(id),cls:'line'},{name:'Среднее за 3 месяца',color:'var(--other)',cls:'dash'}])+'</div>';
  var list=txIn(rg.from,rg.to,type).filter(function(t){return topId(t.cat)===id}),tot=list.reduce(function(a,t){return a+t.amount},0);
  h+='<div class="navp"><button class="icon" data-act="snav" data-val="-1" aria-label="Назад">'+I.l+'</button><div class="ttl"><b>'+rg.title+'</b><span>'+fmt(tot)+' сум</span></div><button class="icon" data-act="snav" data-val="1" aria-label="Вперёд">'+I.r+'</button></div>';
  var bySub={};list.forEach(function(t){var k=t.cat;bySub[k]=(bySub[k]||0)+t.amount});
  var sk=Object.keys(bySub).sort(function(a,b){return bySub[b]-bySub[a]});
  if(sk.length>1||(sk.length===1&&sk[0]!==id)){
    h+='<div class="card"><h3>Подкатегории</h3><div class="mt">'+sk.map(function(k){var nm=k===id?'Без подкатегории':(C.cat[k]?C.cat[k].name:'—');return '<div class="trow"><div class="tn"><b>'+esc(nm)+'</b><div class="hbar"><i style="width:'+(bySub[k]/tot*100).toFixed(1)+'%;background:'+colorOf(id)+'"></i></div></div><div class="tv">'+fmt(bySub[k])+'<span class="muted">'+Math.round(bySub[k]/tot*100)+'%</span></div></div>'}).join('')+'</div></div>';
  }
  if(!list.length)h+='<div class="empty">Нет операций за этот период</div>';
  var by={};list.forEach(function(t){(by[t.date]||(by[t.date]=[])).push(t)});
  Object.keys(by).sort().reverse().forEach(function(d){h+=dayGroup(d,by[d])});
  return wrap(h);
}

/* ================= stats v15: новые и улучшенные карточки ================= */
/* прошлые полные месяцы, где внесено 10+ расходов (в истории есть большие пропуски) */
function histMonths(mk,n){var out=[],k=1;while(out.length<n&&k<=24){var r=mRange(addMonths(mk,-k));if(txIn(r.from,r.to,'exp').length>=10)out.push(r);k++}return out}
/* ключ «магазина или заметки»: терминал/ИНН, иначе заметка, иначе название из Apple Pay */
function placeKey(t){if(isAnon(t.mk))return t.mk;var n=(t.note||'').trim().toLowerCase().replace(/\s+/g,' ');if(n)return 'n:'+n;return t.mer?'m:'+normM(t.mer):null}
function placeName(t){return (t.mk&&D.mname[t.mk])||(t.note||'').trim()||t.mer||'—'}
function median(a){if(!a.length)return 0;var s=a.slice().sort(function(x,y){return x-y}),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2}
/* группа для 50/30/20: need | want | null (подкатегория наследует родителя) */
function grpOf(id){var c=C.cat[id];if(!c)return null;if(c.grp)return c.grp;var p=c.parent&&C.cat[c.parent];return p&&p.grp||null}
function pct(a,b){return b?Math.round(a/b*100):0}
function card(title,sub,body,act){return '<div class="card"'+(act?' data-act="'+act+'" style="cursor:pointer"':'')+'><h3>'+title+'</h3>'+(sub?'<p class="small" style="margin-top:4px">'+sub+'</p>':'')+body+'</div>'}
/* вертикальные столбики с отрицательными значениями (сэкономил / перерасход, норма сбережений) */
function pnBars(o){
  var W=340,H=150,L=8,Rp=8,n=o.vals.length,mx=Math.max.apply(null,o.vals.map(function(v){return Math.abs(v)}).concat([1])),pos=Math.max.apply(null,o.vals.concat([0])),neg=-Math.min.apply(null,o.vals.concat([0]));
  var T=pos>0?16:6,B=neg>0?34:22,area=H-T-B,z=T+area*(pos/((pos+neg)||1)),sc=area/((pos+neg)||1),gw=(W-L-Rp)/n,bw=Math.min(22,gw*0.62),g='<line x1="0" x2="'+W+'" y1="'+z+'" y2="'+z+'" stroke="var(--axis)"/>';
  o.vals.forEach(function(v,i){var h=Math.max(v?2:0,Math.abs(v)*sc),x=L+gw*i+(gw-bw)/2,y=v>=0?z-h:z,r=Math.min(4,bw/2,h/2);
    g+='<rect x="'+x+'" y="'+y+'" width="'+bw+'" height="'+h+'" rx="'+r+'" fill="'+(o.color?o.color(v,i):v<0?'var(--neg)':'var(--pos)')+'"/>';
    if(o.lab&&(i===n-1||Math.abs(v)===mx))g+='<text x="'+(x+bw/2)+'" y="'+(v>=0?y-4:y+h+11)+'" text-anchor="middle" style="fill:var(--text);font-weight:600">'+esc(o.lab(v))+'</text>';
    if(n<=12||i%2===0)g+='<text x="'+(x+bw/2)+'" y="'+(H-6)+'" text-anchor="middle">'+esc(o.labels[i])+'</text>';
    g+='<rect x="'+(L+gw*i)+'" y="0" width="'+gw+'" height="'+H+'" fill="transparent" data-tip="'+esc(o.tips[i])+'"/>'});
  return '<svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img">'+g+'</svg>';
}
/* столбики по дням с подсветкой */
function colBars(o){
  var W=340,H=120,L=2,Rp=2,T=8,B=18,n=o.vals.length,mx=Math.max.apply(null,o.vals.concat([1])),gw=(W-L-Rp)/n,bw=Math.max(2,gw-2),g='<line x1="0" x2="'+W+'" y1="'+(H-B)+'" y2="'+(H-B)+'" stroke="var(--axis)"/>';
  o.vals.forEach(function(v,i){var h=v/mx*(H-T-B),x=L+gw*i+(gw-bw)/2;if(h>0)g+='<rect x="'+x+'" y="'+(H-B-h)+'" width="'+bw+'" height="'+h+'" rx="'+Math.min(2,bw/2)+'" fill="'+o.color(i)+'"/>';
    g+='<rect x="'+(L+gw*i)+'" y="0" width="'+gw+'" height="'+H+'" fill="transparent" data-tip="'+esc(o.tips[i])+'"/>'});
  g+='<text x="2" y="'+(H-4)+'">'+esc(o.first)+'</text><text x="'+(W-2)+'" y="'+(H-4)+'" text-anchor="end">'+esc(o.last)+'</text>';
  return '<svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img">'+g+'</svg>';
}

/* 1 + 6. магазины и заметки, с переходом к истории цены */
function cardShops(list){
  var m={};list.forEach(function(t){var k=placeKey(t);if(!k)return;if(!m[k])m[k]={k:k,name:placeName(t),s:0,n:0};m[k].s+=t.amount;m[k].n++});
  var rows=Object.keys(m).map(function(k){return m[k]}).sort(function(a,b){return b.s-a.s}).slice(0,8);if(!rows.length)return '';
  var mx=rows[0].s;
  return card('Магазины и заметки','Из Apple Pay, чеков и заметок к расходам. Нажмите — история цены.','<div class="mt">'+rows.map(function(r){
    return '<div class="trow" data-act="sshop" data-val="'+esc(r.k)+'" style="cursor:pointer"><div class="tn"><b>'+esc(r.name)+'</b><span>'+r.n+' '+plural(r.n,'покупка','покупки','покупок')+' · средний чек '+fmt(r.s/r.n)+'</span><div class="hbar"><i style="width:'+(r.s/mx*100).toFixed(1)+'%;background:var(--exp)"></i></div></div><div class="tv">'+fmt(r.s)+'</div></div>'}).join('')+'</div>');
}
function viewShop(){
  var k=UI.sShop,t=today(),from=addDays(t,-364),all=D.tx.filter(function(x){return isExp(x)&&placeKey(x)===k}).sort(function(a,b){return a.date<b.date?-1:a.date>b.date?1:(a.t||0)-(b.t||0)});
  var name=all.length?placeName(all[all.length-1]):'—',year=all.filter(function(x){return x.date>=from}),ys=year.reduce(function(a,x){return a+x.amount},0);
  var h='<div class="topbar" style="justify-content:flex-start"><button class="icon solid" data-act="sshop-back" aria-label="Назад">'+I.back+'</button><h1 style="margin-top:4px;font-size:26px">'+esc(name)+'</h1></div>';
  if(!all.length)return wrap(h+'<div class="empty">Нет покупок</div>');
  var pr=all.map(function(x){return x.amount}),a3=pr.slice(0,3),z3=pr.slice(-3),f=a3.reduce(function(a,b){return a+b},0)/a3.length,l=z3.reduce(function(a,b){return a+b},0)/z3.length,ch=pr.length>=4&&f?Math.round((l-f)/f*100):null;
  var months=Math.max(1,Math.min(12,diff(all[0].date,t)/30.4)),perYear=year.length?ys/Math.min(12,Math.max(1,diff(year[0].date,t)/30.4))*12:0;
  h+='<div class="card"><div class="bigstat"><div><b>'+fmt(median(pr))+'</b><span>обычная цена</span></div><div><b>'+all.length+'</b><span>'+plural(all.length,'покупка','покупки','покупок')+' всего</span></div>'+(ch!=null?'<div><b class="'+(ch>0?'neg':ch<0?'pos':'')+'">'+(ch>0?'+':'')+ch+'%</b><span>цена: первые 3 → последние 3</span></div>':'')+'</div>'+
    '<p class="small">За последние 12 месяцев: <b style="color:var(--text)">'+fmt(ys)+'</b>, '+year.length+' '+plural(year.length,'раз','раза','раз')+'. При нынешней частоте это ≈ <b style="color:var(--text)">'+fmt(perYear)+'</b> в год.</p></div>';
  var pts=all.slice(-40);
  h+=card('Цена каждой покупки',pts.length<all.length?'Последние '+pts.length+' покупок':'',' <div class="mt">'+lineChart({labels:pts.map(function(x){return shortDate(x.date)}),series:[{vals:pts.map(function(x){return x.amount}),color:'var(--s2)',dots:true,marker:true}],tips:pts.map(function(x){return longDate(x.date)+'\n'+fmt(x.amount)+' сум'})})+'</div>');
  var last=all.slice(-20).reverse();
  h+=card('Последние покупки',all.length>20?'20 из '+all.length:'','<div class="mt">'+last.map(function(x){return '<div class="trow" data-act="edit-tx" data-id="'+x.id+'" style="cursor:pointer"><div class="tn"><b>'+esc(longDate(x.date))+' '+x.date.slice(0,4)+'</b><span>'+esc(catLabel(x.cat))+'</span></div><div class="tv">'+fmt(x.amount)+'</div></div>'}).join('')+'</div>');
  return wrap(h);
}

/* 7. отклонение от вашей нормы (заменяет «что растёт / падает») */
function cardDeviation(rg){
  var hist=histMonths(rg.mk,6);if(!hist.length)return '';
  var t=today(),cur=rg.to>=t,day=cur?P(t).d:31,cutTo=function(r){var d=ds(+r.from.slice(0,4),+r.from.slice(5,7),Math.min(day,dim(+r.from.slice(0,4),+r.from.slice(5,7))));return d<r.to?d:r.to};
  var now=byTop(txIn(rg.from,cur?t:rg.to,'exp')),avg={};
  hist.forEach(function(r){var m=byTop(txIn(r.from,cutTo(r),'exp'));Object.keys(m).forEach(function(id){avg[id]=(avg[id]||0)+m[id]/hist.length})});
  var ids={};Object.keys(now).concat(Object.keys(avg)).forEach(function(i){ids[i]=1});
  var rows=Object.keys(ids).map(function(id){var c=now[id]||0,a=avg[id]||0;return{id:id,c:c,a:a,p:a>0?Math.round((c-a)/a*100):null}}).filter(function(x){return x.a>=20000||x.c>=20000}).sort(function(a,b){return Math.abs(b.c-b.a)-Math.abs(a.c-a.a)}).slice(0,7);
  if(!rows.length)return '';
  var mx=Math.max.apply(null,rows.map(function(x){return x.p==null?100:Math.min(150,Math.abs(x.p))}).concat([20]));
  return card('Отклонение от нормы',(cur?'По '+day+'-е число — против того же отрезка ':'Против ')+'вашего среднего месяца ('+hist.length+' '+plural(hist.length,'месяц','месяца','месяцев')+' с 10+ расходами). Красное — больше обычного, зелёное — меньше.','<div class="mt">'+rows.map(function(x){
    var c=C.cat[x.id],nm=c?splitName(c.name).label:'Без категории',p=x.p==null?150:Math.max(-150,Math.min(150,x.p)),w=Math.abs(p)/mx*100;
    return '<div class="dvrow" data-act="scat" data-val="'+x.id+'" data-tip="'+esc(nm+'\nСейчас: '+fmt(x.c)+'\nОбычно: '+fmt(x.a))+'"><span class="dvn">'+esc(nm)+'</span><span class="dvl">'+(p<0?'<i style="width:'+w+'%;background:var(--pos)"></i>':'')+'</span><span class="dvr">'+(p>0?'<i style="width:'+w+'%;background:var(--neg)"></i>':'')+'</span><span class="dvp '+(p>0?'neg':p<0?'pos':'')+'">'+(x.p==null?'новое':(x.p>0?'+':x.p<0?'−':'')+Math.abs(x.p)+'%')+'</span></div>'}).join('')+'</div>');
}

/* 3. мелкие траты */
function cardSmall(list,rg){
  var LIM=30000,sm=list.filter(function(t){return t.amount<LIM}),s=sm.reduce(function(a,t){return a+t.amount},0),tot=list.reduce(function(a,t){return a+t.amount},0);if(sm.length<3)return '';
  var p=pct(s,tot);
  return card('Мелкие траты','Покупки до '+fmt(LIM)+' сум','<div class="rbig" style="font-size:28px">'+fmt(s)+' <small>сум</small></div><p class="small" style="margin-top:2px">'+sm.length+' '+plural(sm.length,'покупка','покупки','покупок')+' · '+p+'% всех расходов · в среднем '+fmt(s/sm.length)+'</p><div class="mbar" style="height:10px"><i style="width:'+Math.max(2,p)+'%;background:var(--s4)"></i></div>');
}

/* 16. найденные регулярные платежи */
function recurring(){
  var mk=mkOf(today()),months=[];for(var k=1;k<=4;k++)months.push(addMonths(mk,-k));
  var from=months[3]+'-01',g={};
  D.tx.forEach(function(t){if(!isExp(t)||t.date<from)return;var key=placeKey(t);if(!key)return;(g[key]||(g[key]=[])).push(t)});
  var out=[];Object.keys(g).forEach(function(key){var l=g[key],ms={};l.forEach(function(t){ms[mkOf(t.date)]=1});var hit=months.filter(function(m){return ms[m]}).length;if(hit<3)return;
    var per={};l.forEach(function(t){var m=mkOf(t.date);per[m]=(per[m]||0)+t.amount});var vals=months.filter(function(m){return per[m]}).map(function(m){return per[m]}),md=median(vals);
    if(!md||vals.filter(function(v){return Math.abs(v-md)/md<=0.25}).length<Math.max(2,vals.length-1))return;
    if(l.length/hit>1.5)return; /* частые покупки (кофе, кино) — не регулярный платёж */
    var one=median(l.map(function(t){return t.amount}));if(l.filter(function(t){return Math.abs(t.amount-one)/one<=0.2}).length<l.length*0.75)return;
    out.push({name:placeName(l[l.length-1]),amt:md,day:Math.round(median(l.map(function(t){return P(t.date).d}))),paid:!!l.filter(function(t){return mkOf(t.date)===mk}).length})});
  return out.sort(function(a,b){return b.amt-a.amt});
}
function cardRecurring(){
  var r=recurring();if(!r.length)return '';var tot=r.reduce(function(a,x){return a+x.amt},0);
  return card('Регулярные платежи','Найдены сами: повторяются каждый месяц на похожую сумму','<div class="mt">'+r.slice(0,8).map(function(x){return '<div class="trow"><div class="tn"><b>'+esc(x.name)+'</b><span>≈ '+x.day+'-го числа · '+(x.paid?'<span class="pos">в этом месяце уже был</span>':'ещё не было в этом месяце')+'</span></div><div class="tv">'+fmt(x.amt)+'</div></div>'}).join('')+
    '<div class="trow"><div class="tn"><b>Итого обязательных в месяц</b></div><div class="tv">'+fmt(tot)+'</div></div></div>');
}

/* 9. год к году */
function cardYoYMonth(rg){
  var t=today(),cur=rg.to>=t,y=+rg.mk.slice(0,4),m=+rg.mk.slice(5,7),pmk=(y-1)+'-'+pad(m),pr=mRange(pmk),pt=cur?ds(y-1,m,Math.min(P(t).d,dim(y-1,m))):pr.to;
  var a=sumIn(rg.from,cur?t:rg.to,'exp'),b=sumIn(pr.from,pt,'exp');if(!b)return '';
  var d=pct(a-b,b),mx=Math.max(a,b);
  return card('Год к году',MON[m-1]+' '+y+' против '+MON[m-1].toLowerCase()+' '+(y-1)+(cur?', по '+P(t).d+'-е число':''),
    '<div class="mt"><div class="trow"><div class="tn"><b>'+(y-1)+'</b><div class="hbar"><i style="width:'+(b/mx*100)+'%;background:var(--other)"></i></div></div><div class="tv">'+fmt(b)+'</div></div><div class="trow"><div class="tn"><b>'+y+'</b><div class="hbar"><i style="width:'+(a/mx*100)+'%;background:var(--exp)"></i></div></div><div class="tv">'+fmt(a)+'<span class="'+(d>0?'neg':d<0?'pos':'muted')+'">'+(d>0?'▲ +':d<0?'▼ ':'')+d+'%</span></div></div></div>');
}
function cardYoYYear(rg){
  var y=+rg.from.slice(0,4),a=[],b=[],tips=[],has=false;
  for(var m=1;m<=12;m++){var r=mRange(y+'-'+pad(m)),q=mRange((y-1)+'-'+pad(m)),va=sumIn(r.from,r.to,'exp'),vb=sumIn(q.from,q.to,'exp');if(vb)has=true;a.push(va);b.push(vb);tips.push(MON[m-1]+'\n'+(y-1)+': '+fmt(vb)+'\n'+y+': '+fmt(va))}
  if(!has)return '';var ta=a.reduce(function(s,v){return s+v},0),tb=b.reduce(function(s,v){return s+v},0);
  return card('Год к году',y+': '+fmt(ta)+' · '+(y-1)+': '+fmt(tb),'<div class="mt">'+barChart({labels:MONS,series:[{vals:b,color:'var(--other)'},{vals:a,color:'var(--exp)'}],tips:tips})+'</div>'+legend([{name:String(y-1),color:'var(--other)'},{name:String(y),color:'var(--exp)'}]));
}

/* 10. доли категорий по месяцам */
function cardShares(endMk,n){
  var mks=[];for(var k=n-1;k>=0;k--)mks.push(addMonths(endMk,-k));
  var per=mks.map(function(mk){var r=mRange(mk);return byTop(txIn(r.from,r.to,'exp'))}),tot={};per.forEach(function(m){Object.keys(m).forEach(function(id){tot[id]=(tot[id]||0)+m[id]})});
  var top=Object.keys(tot).sort(function(a,b){return tot[b]-tot[a]}).slice(0,5);if(!top.length)return '';
  var W=340,H=160,B=20,gw=W/n,bw=Math.min(34,gw*0.68),g='';
  per.forEach(function(m,i){var s=0;Object.keys(m).forEach(function(id){s+=m[id]});var x=gw*i+(gw-bw)/2,y=H-B;if(!s){g+='<text x="'+(x+bw/2)+'" y="'+(H-5)+'" text-anchor="middle">'+MONS[+mks[i].slice(5)-1]+'</text>';return}
    var parts=top.map(function(id){return{id:id,v:m[id]||0}}),rest=s-parts.reduce(function(a,p){return a+p.v},0);parts.push({id:null,v:rest});
    var tip=mTitle(mks[i]);parts.forEach(function(p){if(p.v<=0)return;var h=p.v/s*(H-B-6);y-=h;var c=p.id?C.cat[p.id]:null;tip+='\n'+(c?splitName(c.name).label:'Другое')+': '+pct(p.v,s)+'%';g+='<rect x="'+x+'" y="'+(y+1)+'" width="'+bw+'" height="'+Math.max(0,h-2)+'" rx="3" fill="'+(p.id?colorOf(p.id):'var(--other)')+'"/>'});
    g+='<text x="'+(x+bw/2)+'" y="'+(H-5)+'" text-anchor="middle">'+MONS[+mks[i].slice(5)-1]+'</text><rect x="'+gw*i+'" y="0" width="'+gw+'" height="'+H+'" fill="transparent" data-tip="'+esc(tip)+'"/>'});
  return card('Доли категорий по месяцам','Как меняется структура трат','<div class="mt"><svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img">'+g+'</svg></div>'+legend(top.map(function(id){var c=C.cat[id];return{name:c?splitName(c.name).label:'—',color:colorOf(id)}}).concat([{name:'Другое',color:'var(--other)'}])));
}

/* 12. лимит по периодам */
function cardLimitPeriods(){
  if(!D.limit)return '';var t=today(),ps=compute().filter(function(p){return p.start<=t}).slice(-8);if(ps.length<2)return '';
  var vals=ps.map(function(p){var r=p.rows.filter(function(x){return x.date<=t});return r.reduce(function(a,x){return a+x.lim-(x.spent||0)},0)});
  return card('Лимит по периодам','Сэкономлено (+) или перерасход (−) в каждом периоде; последний — по сегодня','<div class="mt">'+pnBars({vals:vals,labels:ps.map(function(p){return P(p.start).d+' '+MONS[P(p.start).m-1]}),lab:function(v){return (v>0?'+':v<0?'−':'')+fmtK(Math.abs(v))},tips:ps.map(function(p,i){return range(p)+'\n'+(vals[i]>=0?'сэкономлено ':'перерасход ')+fmt(Math.abs(vals[i]))})})+'</div>');
}
/* 13. эффект зарплаты: траты по дням периода */
function cardSalary(){
  if(!D.limit)return '';var t=today(),all=compute(),loc=locate(all,t),p=loc.cur&&diff(loc.cur.start,t)>=9?loc.cur:all.filter(function(x){return x.end<t}).slice(-1)[0];if(!p)return '';
  var rows=p.rows.filter(function(r){return r.date<=t}),vals=rows.map(function(r){return r.spent||0});if(vals.length<10)return '';
  var f=vals.slice(0,5),l=vals.slice(-5),fa=f.reduce(function(a,b){return a+b},0)/5,la=l.reduce(function(a,b){return a+b},0)/5,n=vals.length;
  return card('Эффект зарплаты','Траты по дням периода '+range(p)+(p.end>=t?' (по сегодня)':''),'<div class="mt">'+colBars({vals:vals,color:function(i){return i<5||i>=n-5?'var(--exp)':'var(--other)'},tips:rows.map(function(r){return shortDate(r.date)+'\n'+fmt(r.spent||0)}),first:shortDate(p.start),last:shortDate(rows[n-1].date)})+'</div>'+
    '<div class="tiles mt"><div class="tile"><b>'+fmtK(fa)+'/день</b><span>первые 5 дней</span></div><div class="tile"><b>'+fmtK(la)+'/день</b><span>последние 5 дней</span></div></div>');
}

/* 15. правило 50/30/20 */
function cardRule(rg){
  var inc=sumIn(rg.from,rg.to,'inc');if(!inc)return '';
  var need=0,want=0,none=0;txIn(rg.from,rg.to,'exp').forEach(function(t){var g=grpOf(t.cat);if(g==='need')need+=t.amount;else if(g==='want')want+=t.amount;else none+=t.amount});
  var save=inc-need-want-none,pn=pct(need,inc),pw=pct(want,inc),pu=pct(none,inc),ps=pct(save,inc);
  var bar=function(parts){var tot=parts.reduce(function(a,p){return a+Math.max(0,p[0])},0),k=tot>100?100/tot:1;return '<div class="split" style="height:22px;border-radius:7px">'+parts.filter(function(p){return p[0]>0}).map(function(p){var w=p[0]*k;return '<i style="width:'+w+'%;background:'+p[1]+';color:#fff;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;overflow:hidden">'+(w>=9?p[0]+'%':'')+'</i>'}).join('')+'</div>'};
  return card('50 / 30 / 20','Ориентир: 50% дохода — необходимое, 30% — желания, 20% — сбережения. Доход: '+fmt(inc),
    '<div class="label mt2">У вас</div><div class="mt">'+bar([[pn,'var(--s1)'],[pw,'var(--s2)'],[pu,'var(--other)'],[Math.max(0,ps),'var(--s3)']])+'</div>'+
    '<div class="label mt">Ориентир</div><div class="mt">'+bar([[50,'var(--s1)'],[30,'var(--s2)'],[20,'var(--s3)']])+'</div>'+
    legend([{name:'Необходимое '+pn+'%',color:'var(--s1)'},{name:'Желания '+pw+'%',color:'var(--s2)'}].concat(pu?[{name:'Не отмечено '+pu+'%',color:'var(--other)'}]:[]).concat([{name:(save>=0?'Сбережения ':'Расходы больше дохода на ')+Math.abs(ps)+'%',color:save>=0?'var(--s3)':'var(--neg)'}]))+
    (pu?'<p class="small">Отметьте, что необходимое, а что желания: «Настройки → Категории» → категория → «Группа».</p>':''));
}

/* 17. поток денег (Sankey): доходы → группы → категории */
function cardFlow(rg){
  var incs=byTop(txIn(rg.from,rg.to,'inc')),inc=0;Object.keys(incs).forEach(function(k){inc+=incs[k]});
  var ex=txIn(rg.from,rg.to,'exp'),nxOut=0;D.tx.forEach(function(t){if(t.type==='exp'&&isNX(t.cat)&&t.date>=rg.from&&t.date<=rg.to)nxOut+=t.amount});
  if(!inc||(!ex.length&&!nxOut))return '';
  var G={need:{n:'Необходимое',c:'var(--s1)',v:0,cats:{}},want:{n:'Желания',c:'var(--s2)',v:0,cats:{}},none:{n:'Без группы',c:'var(--other)',v:0,cats:{}}};
  ex.forEach(function(t){var g=G[grpOf(t.cat)||'none'],k=topId(t.cat);g.v+=t.amount;g.cats[k]=(g.cats[k]||0)+t.amount});
  var out=G.need.v+G.want.v+G.none.v+nxOut,rest=inc-out;
  var left=Object.keys(incs).sort(function(a,b){return incs[b]-incs[a]}).map(function(k){var c=C.cat[k];return{n:c?splitName(c.name).label:'Доход',v:incs[k],c:'var(--inc)'}});
  if(left.length>3){var o=left.slice(3).reduce(function(a,x){return a+x.v},0);left=left.slice(0,3).concat([{n:'Другие доходы',v:o,c:'var(--inc)'}])}
  if(rest<0)left.push({n:'Из запаса',v:-rest,c:'var(--neg)'});
  var mid=[G.need,G.want,G.none].filter(function(g){return g.v>0}).map(function(g){return{n:g.n,v:g.v,c:g.c,cats:g.cats}});
  if(nxOut)mid.push({n:'Инвестиции',v:nxOut,c:'var(--s7)',cats:{}});if(rest>0)mid.push({n:'Остаток',v:rest,c:'var(--s3)',cats:{}});
  var right=[];mid.forEach(function(m){var ks=Object.keys(m.cats).sort(function(a,b){return m.cats[b]-m.cats[a]}),top=ks.slice(0,3),o=ks.slice(3).reduce(function(a,k){return a+m.cats[k]},0);
    top.forEach(function(k){var c=C.cat[k];right.push({n:c?splitName(c.name).label:'—',v:m.cats[k],c:m.c,m:m})});if(o>0)right.push({n:'другое',v:o,c:m.c,m:m})});
  var S=Math.max(inc,out),W=340,gap=5,H=Math.max(190,right.length*17+20),k=Math.min.apply(null,[left,mid,right].map(function(col){return (H-gap*Math.max(0,col.length-1))/S}));
  function lay(nodes){var y=0;nodes.forEach(function(d){d.h=d.v*k;d.y=y;y+=d.h+gap})}
  lay(left);lay(mid);lay(right);
  var g='',lo=left.map(function(){return 0}),mi=mid.map(function(){return 0}),mo=mid.map(function(){return 0}),X1=8,X2=150,X3=262;
  function band(xa,ya,xb,yb,w,c){var cx=(xa+xb)/2;return '<path d="M'+xa+' '+(ya+w/2)+'C'+cx+' '+(ya+w/2)+','+cx+' '+(yb+w/2)+','+xb+' '+(yb+w/2)+'" stroke="'+c+'" stroke-opacity=".3" stroke-width="'+Math.max(.5,w)+'" fill="none"/>'}
  left.forEach(function(l,i){mid.forEach(function(m,j){var w=l.v*m.v/S*k;if(w<=0)return;g+=band(X1,l.y+lo[i],X2,m.y+mi[j],w,m.c);lo[i]+=w;mi[j]+=w})});
  right.forEach(function(r){var j=mid.indexOf(r.m),m=mid[j];g+=band(X2+8,m.y+mo[j],X3,r.y,r.h,r.c);mo[j]+=r.h});
  left.forEach(function(d){g+='<rect x="0" y="'+d.y+'" width="8" height="'+Math.max(1,d.h)+'" rx="2" fill="'+d.c+'" data-tip="'+esc(d.n+'\n'+fmt(d.v))+'"/>'+(d.h>=12?'<text x="13" y="'+(d.y+11)+'" style="fill:var(--text);font-weight:600">'+esc(d.n.length>16?d.n.slice(0,15)+'…':d.n)+'</text>':'')});
  mid.forEach(function(d){g+='<rect x="'+X2+'" y="'+d.y+'" width="8" height="'+Math.max(1,d.h)+'" rx="2" fill="'+d.c+'" data-tip="'+esc(d.n+'\n'+fmt(d.v))+'"/>'});
  right.forEach(function(d){g+='<rect x="'+X3+'" y="'+d.y+'" width="6" height="'+Math.max(1,d.h)+'" rx="2" fill="'+d.c+'" data-tip="'+esc(d.n+'\n'+fmt(d.v))+'"/>'+(d.h+gap>=12?'<text x="'+(X3+10)+'" y="'+(d.y+d.h/2+3.5)+'" style="fill:var(--text)">'+esc(d.n.length>11?d.n.slice(0,10)+'…':d.n)+'</text>':'')});
  return card('Поток денег','Доходы → на что ушли → главные категории. Нажмите на полосу — сумма.','<div class="mt"><svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img">'+g+'</svg></div>'+legend(mid.map(function(m){return{name:m.n+' '+fmtK(m.v),color:m.c}})));
}

/* 14. рекорды за всё время */
function cardRecords(){
  var ex=D.tx.filter(isExp);if(ex.length<20)return '';
  var big=ex.reduce(function(a,x){return !a||x.amount>a.amount?x:a},null),dd={};ex.forEach(function(x){dd[x.date]=(dd[x.date]||0)+x.amount});
  var bd=Object.keys(dd).sort(function(a,b){return dd[b]-dd[a]})[0],cur=mkOf(today()),ms={},cnt={};
  ex.forEach(function(x){var m=mkOf(x.date);if(m===cur)return;ms[m]=(ms[m]||0)+x.amount;cnt[m]=(cnt[m]||0)+1});
  var full=Object.keys(ms).filter(function(m){return cnt[m]>=10}),cheap=full.sort(function(a,b){return ms[a]-ms[b]})[0];
  var sv=null;Object.keys(ms).forEach(function(m){var r=mRange(m),i=sumIn(r.from,r.to,'inc');if(i>0&&cnt[m]>=10){var v=i-ms[m];if(!sv||v>sv.v)sv={m:m,v:v}}});
  var best=0,run=0;if(D.limit)compute().forEach(function(p){p.rows.forEach(function(r){if(r.date>today())return;if(r.spent!==null&&r.spent<=r.lim){run++;if(run>best)best=run}else if(r.spent!==null)run=0})});
  var rows=[['Самая крупная покупка',fmt(big.amount),shortDate(big.date)+' '+big.date.slice(0,4)+' · '+(big.note||catLabel(big.cat))],['Самый дорогой день',fmt(dd[bd]),longDate(bd)+' '+bd.slice(0,4)]];
  if(cheap)rows.push(['Самый экономный месяц',fmt(ms[cheap]),mTitle(cheap)]);
  if(sv&&sv.v>0)rows.push(['Больше всего отложено',fmt(sv.v),mTitle(sv.m)]);
  if(best)rows.push(['Лучшая серия в лимите',best+' '+plural(best,'день','дня','дней'),'подряд без перерасхода']);
  return card('Рекорды','За всё время в приложении','<div class="mt">'+rows.map(function(r){return '<div class="trow"><div class="tn"><b>'+esc(r[0])+'</b><span>'+esc(r[2])+'</span></div><div class="tv">'+esc(r[1])+'</div></div>'}).join('')+'</div>');
}

/* 18. итоги года */
function cardYearReview(rg){
  var y=rg.from.slice(0,4),t=today(),to=rg.to<t?rg.to:t,ex=txIn(rg.from,to,'exp');if(ex.length<10)return '';
  var tot=ex.reduce(function(a,x){return a+x.amount},0),inc=sumIn(rg.from,to,'inc'),bt=byTop(ex),topC=Object.keys(bt).sort(function(a,b){return bt[b]-bt[a]})[0],tc=C.cat[topC];
  var pl={};ex.forEach(function(x){var k=placeKey(x);if(!k)return;if(!pl[k])pl[k]={n:placeName(x),c:0};pl[k].c++});var fav=Object.keys(pl).sort(function(a,b){return pl[b].c-pl[a].c})[0];
  var dd={};ex.forEach(function(x){dd[x.date]=(dd[x.date]||0)+x.amount});var bd=Object.keys(dd).sort(function(a,b){return dd[b]-dd[a]})[0];
  var best=0,cur=0;if(D.limit)compute().forEach(function(p){p.rows.forEach(function(r){if(r.date<rg.from||r.date>to)return;if(r.spent!==null&&r.spent<=r.lim){cur++;if(cur>best)best=cur}else if(r.spent!==null)cur=0})});
  var tiles=[[fmtK(tot),'потрачено за год'],[tc?splitName(tc.name).label:'—','главная категория'+(tc?' · '+pct(bt[topC],tot)+'%':'')],[fav?pl[fav].n:'—','любимое место'+(fav?' · '+pl[fav].c+' '+plural(pl[fav].c,'раз','раза','раз'):'')],[bd?fmtK(dd[bd]):'—','самый дорогой день'+(bd?' · '+shortDate(bd):'')]];
  if(D.limit)tiles.push([best+' '+plural(best,'день','дня','дней'),'лучшая серия в лимите']);if(inc)tiles.push([fmtS(inc-tot),'доходы − расходы']);
  return '<div class="card wrapped"><h3>Ваш '+y+'</h3><p class="small" style="margin-top:4px">Итоги года'+(rg.to>t?' — по сегодня':'')+'</p><div class="tiles mt">'+tiles.map(function(x){return '<div class="tile"><b>'+esc(x[0])+'</b><span>'+esc(x[1])+'</span></div>'}).join('')+'</div></div>';
}

/* запас и цели в «Графике» */
function cardReserve(){
  var R=reserve();if(!D.tx.length)return '';
  return card('Запас',(R.months!=null?'≈ '+String(Math.round(R.months*10)/10).replace('.',',')+' мес. ваших средних трат · ':'')+'нажмите — цели','<div class="rbig" style="font-size:28px">'+fmt(R.total)+' <small>сум</small></div>'+resSplit(R)+
    '<div class="mt">'+kv('<i class="lg-dot" style="background:var(--s3)"></i>На руках',fmt(R.hand))+(R.inv>0?kv('<i class="lg-dot" style="background:var(--s7)"></i>В инвестициях',fmt(R.inv)):'')+resDebts(R)+
    D.goals.map(function(g){var p=g.target?Math.min(100,Math.round((g.saved||0)/g.target*100)):0;return '<div class="goal" style="cursor:inherit"><div class="between"><b>'+esc(g.name)+'</b><b>'+p+'%</b></div><div class="mbar"><i style="width:'+p+'%;background:var(--s1)"></i></div></div>'}).join('')+'</div>','go-res');
}

/* ================= отчёты (версия 16) ================= */
/* Таблицы как в финансовой отчётности: период, сравнение, итоги; CSV для Excel и печать в PDF.
   Модель таблицы: {title,note,cols:[{h,a}],rows:[{c:[cell],k:'grp'|'sub'|'tot'|'',act,val}],sort}; cell = {t:html,v:значение для CSV,c:класс,bg:фон} */
var RP=[['pl','Доходы и расходы'],['dyn','Динамика по месяцам'],['cash','Движение средств'],['lim','Исполнение лимита'],['shops','Места покупок'],['ledger','Журнал операций']];
function shiftY(d,k){var p=P(d);return ds(p.y+k,p.m,Math.min(p.d,dim(p.y+k,p.m)))}
function fmtD(d){var p=P(d);return pad(p.d)+'.'+pad(p.m)+'.'+p.y}
function qStart(mk){var m=+mk.slice(5);return mk.slice(0,5)+pad(m-(m-1)%3)}
/* настройки каждого отчёта — localStorage budget-rp {отчёт:{cmp,subs,cats,hide,months,show,heat,type,q,min,minN,days}} */
var RPC=null;
function rpc(){if(!RPC){try{RPC=JSON.parse(localStorage.getItem('budget-rp')||'{}')||{}}catch(e){RPC={}}}return RPC[UI.rp]||(RPC[UI.rp]={})}
function rpcSave(){try{localStorage.setItem('budget-rp',JSON.stringify(RPC))}catch(e){}}
function rpCmp(){return rpc().cmp||'prev'}
function rpSubs(){return rpc().subs!==false}
function rpCats(){var s=rpc().cats;return s&&s.length?s:null}
function rpOK(t){var s=rpCats();return !s||s.indexOf(topId(t.cat))>=0}
function rpPeriod(){
  var a=UI.rAnchor,p=UI.rPer,from,to,title;
  if(p==='custom'){from=UI.rFrom||mkOf(today())+'-01';to=UI.rTo||today();if(to<from){var x=from;from=to;to=x}title=fmtD(from)+' – '+fmtD(to)}
  else if(p==='year'){var y=a.slice(0,4);from=y+'-01-01';to=y+'-12-31';title=y+' год'}
  else if(p==='quarter'){var qs=qStart(mkOf(a));from=qs+'-01';to=mRange(addMonths(qs,2)).to;title=(Math.floor((+qs.slice(5)-1)/3)+1)+'-й квартал '+qs.slice(0,4)}
  else{var r=mRange(mkOf(a));from=r.from;to=r.to;title=mTitle(mkOf(a))}
  var n=diff(from,to)+1,cf,ct,cn;
  if(rpCmp()==='yoy'){cf=shiftY(from,-1);ct=shiftY(to,-1);cn='год назад'}
  else if(p==='month'){var pm=mRange(addMonths(mkOf(from),-1));cf=pm.from;ct=pm.to;cn='прошлый месяц'}
  else if(p==='quarter'){cf=addMonths(mkOf(from),-3)+'-01';ct=addDays(from,-1);cn='прошлый квартал'}
  else if(p==='year'){cf=shiftY(from,-1);ct=shiftY(to,-1);cn='прошлый год'}
  else{ct=addDays(from,-1);cf=addDays(ct,-(n-1));cn='предыдущие '+n+' дн.'}
  var t=today(),upto=to<t?to:t,open=to>=t&&from<=t;
  /* текущий период сравниваем с тем же числом дней: 1–21 ноября против 1–21 октября */
  if(open&&p!=='custom'){var ce=addDays(cf,diff(from,t));if(ce<ct)ct=ce}
  if(open&&p==='custom'&&rpCmp()!=='yoy'){ct=addDays(from,-1);cf=addDays(from,-(diff(from,t)+1));cn='столько же дней до начала'}
  if(open&&p==='custom'&&rpCmp()==='yoy')ct=shiftY(t,-1);
  return{from:from,to:to,title:title,n:n,cf:cf,ct:ct,cn:cn,ctitle:fmtD(cf)+' – '+fmtD(ct),upto:upto,days:Math.max(1,diff(from,upto)+1),open:to>=t&&from<=t};
}
/* месяцы для помесячных отчётов: год → его 12 месяцев; свой период → его месяцы (до 24); иначе 12 месяцев по конец периода */
function rpMonths(R){
  var out=[],a,b;
  if(UI.rPer==='year'){for(var m=1;m<=12;m++)out.push(R.from.slice(0,4)+'-'+pad(m));return out}
  if(UI.rPer==='custom'){a=mkOf(R.from);b=mkOf(R.to)}else{b=mkOf(R.to);a=addMonths(b,-((+rpc().months||12)-1))}
  for(var k=a;k<=b;k=addMonths(k,1))out.push(k);return out.slice(-24);
}
function rpAgg(from,to,f){
  var r={own:{},top:{},cnt:{},inc:0,exp:0,nxo:0,nxi:0,nI:0,nE:0};
  D.tx.forEach(function(t){if(t.date<from||t.date>to||f&&!rpOK(t))return;var a=t.amount;
    if(isNX(t.cat)){if(t.type==='exp')r.nxo+=a;else r.nxi+=a;return}
    var tp=topId(t.cat);r.own[t.cat]=(r.own[t.cat]||0)+a;r.top[tp]=(r.top[tp]||0)+a;r.cnt[tp]=(r.cnt[tp]||0)+1;
    if(t.type==='inc'){r.inc+=a;r.nI++}else{r.exp+=a;r.nE++}});
  return r;
}
/* ячейки */
function cM(v,o){o=o||{};v=Math.round(v||0);return{t:v?(o.sign?fmtS(v):fmt(v)):'—',v:v,c:o.c||(o.sign?cls(v):'')}}
function cP(v,o){o=o||{};if(v==null||!isFinite(v))return{t:o.empty||'',v:''};v=Math.round(v*10)/10;return{t:(o.sign&&v>0?'+':'')+String(v).replace('.',',').replace('-','−')+'%',v:v,c:o.c||''}}
function cT(t,o){o=o||{};return{t:esc(t),v:t,c:o.c||''}}
function cD(cur,prev,bad){var d=cur-prev;if(!cur&&!prev)return[{t:'',v:''},{t:'',v:''}];var p=prev?d/Math.abs(prev)*100:null,c=!d?'':(d>0)===bad?'neg':'pos';
  return[{t:d?fmtS(d):'0',v:Math.round(d),c:c},p==null?{t:'новое',v:'',c:'muted'}:cP(p,{sign:true,c:c})]}
function catNm(id){var c=C.cat[id];return c?splitName(c.name).label:'Без категории'}
function spark(vals,color){var mx=Math.max.apply(null,vals.concat([1])),n=vals.length,pts=vals.map(function(v,i){return (n<2?0:i/(n-1)*68+1).toFixed(1)+','+(17-(v||0)/mx*15).toFixed(1)}).join(' ');
  return '<svg class="spk" viewBox="0 0 70 18"><polyline points="'+pts+'" fill="none" stroke="'+color+'" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>'}

/* 1. Доходы и расходы (отчёт о результатах) */
function rpPL(R){
  var cur=rpAgg(R.from,R.to,1),cmp=rpAgg(R.cf,R.ct,1),em=mkOf(R.upto),am=addMonths(em,-11)+'-01',avg=rpAgg(am,R.upto,1),mn={};
  D.tx.forEach(function(t){if(t.date>=am&&t.date<=R.upto)mn[mkOf(t.date)]=1});var nm=Math.max(1,Object.keys(mn).length);
  var cols=[{h:'Статья'},{h:R.title,a:'r'},{h:'Сравнение',a:'r'},{h:'Изменение',a:'r'},{h:'Изм., %',a:'r'},{h:'Доля',a:'r'},{h:'Операций',a:'r'},{h:'Ср. за месяц (12 мес.)',a:'r'}],rows=[];
  function sec(type,label,total,ctotal,atotal){
    var bad=type==='exp';rows.push({k:'grp',c:[cT(label)].concat([cM(total),cM(ctotal)]).concat(cD(total,ctotal,bad)).concat([cP(100),cM(type==='inc'?cur.nI:cur.nE).t==='—'?{t:'',v:''}:{t:String(type==='inc'?cur.nI:cur.nE),v:type==='inc'?cur.nI:cur.nE},cM(atotal/nm)])});
    var ids={};[cur.top,cmp.top,avg.top].forEach(function(m){Object.keys(m).forEach(function(id){var c=C.cat[id];if((c?c.type:'exp')===type)ids[id]=1})});
    Object.keys(ids).sort(function(a,b){return (cur.top[b]||0)-(cur.top[a]||0)||(avg.top[b]||0)-(avg.top[a]||0)}).forEach(function(id){
      var v=cur.top[id]||0,pv=cmp.top[id]||0;
      rows.push({k:'',act:'rp-cat',val:id,c:[{t:'<i class="rdot" style="background:'+colorOf(id)+'"></i>'+esc(catNm(id)),v:catNm(id)},cM(v),cM(pv)].concat(cD(v,pv,bad)).concat([cP(total&&v?v/total*100:null),{t:cur.cnt[id]?String(cur.cnt[id]):'',v:cur.cnt[id]||0},cM((avg.top[id]||0)/nm)])});
      if(!rpSubs())return;var ss=subs(id,true).map(function(s){return s.id}).filter(function(s){return cur.own[s]||cmp.own[s]||avg.own[s]});if(!ss.length)return;
      if(cur.own[id]||cmp.own[id]||avg.own[id])ss.push(id);
      ss.sort(function(a,b){return (cur.own[b]||0)-(cur.own[a]||0)}).forEach(function(s){var sv=cur.own[s]||0,sp=cmp.own[s]||0;
        rows.push({k:'sub',c:[cT(s===id?'без подкатегории':catNm(s)),cM(sv),cM(sp)].concat(cD(sv,sp,bad)).concat([cP(total&&sv?sv/total*100:null),{t:'',v:''},cM((avg.own[s]||0)/nm)])})});
    });
  }
  sec('inc','ДОХОДЫ',cur.inc,cmp.inc,avg.inc);
  sec('exp','РАСХОДЫ',cur.exp,cmp.exp,avg.exp);
  var net=cur.inc-cur.exp,pnet=cmp.inc-cmp.exp;
  rows.push({k:'tot',c:[cT('ЧИСТЫЙ РЕЗУЛЬТАТ'),cM(net,{sign:true}),cM(pnet,{sign:true})].concat(cD(net,pnet,false)).concat([{t:'',v:''},{t:'',v:''},cM((avg.inc-avg.exp)/nm,{sign:true})])});
  var sr=cur.inc?net/cur.inc*100:null,psr=cmp.inc?pnet/cmp.inc*100:null,asr=avg.inc?(avg.inc-avg.exp)/avg.inc*100:null;
  rows.push({k:'',c:[cT('Норма сбережений'),cP(sr,{c:cls(sr||0)}),cP(psr),sr!=null&&psr!=null?{t:fmtPP(sr-psr),v:Math.round((sr-psr)*10)/10,c:cls(sr-psr)}:{t:'',v:''},{t:'',v:''},{t:'',v:''},{t:'',v:''},cP(asr)]});
  rows.push({k:'',c:[cT('Расход в день (среднее)'),cM(cur.exp/R.days),cM(cmp.exp/Math.max(1,diff(R.cf,R.ct)+1))].concat(cD(cur.exp/R.days,cmp.exp/Math.max(1,diff(R.cf,R.ct)+1),true)).concat([{t:'',v:''},{t:'',v:''},cM(avg.exp/nm/30.4)])});
  if(cur.nxo||cur.nxi||cmp.nxo||cmp.nxi){rows.push({k:'grp',c:[cT('ВЛОЖЕНИЯ (не расходы)'),{t:'',v:''},{t:'',v:''},{t:'',v:''},{t:'',v:''},{t:'',v:''},{t:'',v:''},{t:'',v:''}]});
    rows.push({k:'sub',c:[cT('Вложено'),cM(cur.nxo),cM(cmp.nxo)].concat(cD(cur.nxo,cmp.nxo,false)).concat([{t:'',v:''},{t:'',v:''},cM(avg.nxo/nm)])});
    rows.push({k:'sub',c:[cT('Возвращено'),cM(cur.nxi),cM(cmp.nxi)].concat(cD(cur.nxi,cmp.nxi,false)).concat([{t:'',v:''},{t:'',v:''},cM(avg.nxi/nm)])})}
  cols[2].h='Сравнение: '+R.cn;if(rpCmp()==='none')cols[2].off=cols[3].off=cols[4].off=true;
  var k=[['Доходы',fmt(cur.inc),'pos',dl(cur.inc,cmp.inc,false)],['Расходы',fmt(cur.exp),'',dl(cur.exp,cmp.exp,true)],['Чистый результат',fmtS(net),cls(net),dl(net,pnet,false)],['Норма сбережений',sr==null?'—':Math.round(sr)+'%','',psr!=null&&sr!=null?fmtPP(sr-psr)+' к сравнению':''],['Расход в день',fmt(cur.exp/R.days),'',R.days+' '+plural(R.days,'день','дня','дней')+(R.open?' по сегодня':'')],['Операций',String(cur.nI+cur.nE),'',cur.nE+' расх. · '+cur.nI+' дох.']];
  return{kpi:k,tables:[{title:'Отчёт о доходах и расходах',note:'Сравнение — '+R.ctitle+'. «Ср. за месяц» — за 12 месяцев по '+mTitle(em).toLowerCase()+' (месяцы с операциями: '+nm+'). Вложения не входят ни в доходы, ни в расходы.',cols:cols,rows:rows}]};
  function dl(a,b,bad){if(!b||rpCmp()==='none')return '';var p=Math.round((a-b)/Math.abs(b)*100);return '<span class="'+(!p?'':(p>0)===bad?'neg':'pos')+'">'+(p>0?'▲ +':p<0?'▼ ':'')+p+'%</span> к сравнению'}
}
function fmtPP(v){v=Math.round(v*10)/10;return (v>0?'+':v<0?'−':'')+String(Math.abs(v)).replace('.',',')+' п.п.'}

/* 2. Динамика по месяцам (сводная таблица) */
function rpDyn(R){
  var ms=rpMonths(R),t=today(),SH=rpc().show||'all',HT=rpc().heat!==false,A=ms.map(function(mk){var r=mRange(mk);return mk+'-01'>t?null:rpAgg(r.from,r.to,1)}),live=A.filter(function(a){return a}).length||1;
  var cols=[{h:'Статья'}].concat(ms.map(function(mk){return{h:MONS[+mk.slice(5)-1]+(ms.length>12||mk.slice(0,4)!==ms[ms.length-1].slice(0,4)?' '+mk.slice(2,4):''),a:'r'}})).concat([{h:'Итого',a:'r'},{h:'Среднее',a:'r'},{h:'Доля',a:'r'},{h:'Тренд',a:'r'}]),rows=[];
  function line(label,get,o){o=o||{};var vals=A.map(function(a){return a?get(a):null}),tot=vals.reduce(function(s,v){return s+(v||0)},0),mx=Math.max.apply(null,vals.map(function(v){return Math.abs(v||0)}).concat([1]));
    var cells=vals.map(function(v){if(v==null)return{t:'',v:''};var c=cM(v,{sign:o.sign});if(o.heat&&v)c.bg='color-mix(in srgb,'+o.heat+' '+Math.round(6+34*Math.abs(v)/mx)+'%,transparent)';return c});
    rows.push({k:o.k||'',act:o.act,val:o.val,c:[o.label||cT(label)].concat(cells).concat([cM(tot,{sign:o.sign}),cM(tot/live,{sign:o.sign}),o.share!=null?cP(o.share):{t:'',v:''},{t:spark(vals.map(function(v){return Math.max(0,v||0)}),o.color||'var(--muted)'),v:''}])});return tot}
  ['inc','exp'].filter(function(x){return SH==='all'||SH===x}).forEach(function(type){
    var T=A.reduce(function(s,a){return s+(a?a[type]:0)},0);
    line(type==='inc'?'ДОХОДЫ':'РАСХОДЫ',function(a){return a[type]},{k:'grp',color:type==='inc'?'var(--inc)':'var(--exp)',share:100});
    var ids={};A.forEach(function(a){if(a)Object.keys(a.top).forEach(function(id){var c=C.cat[id];if((c?c.type:'exp')===type)ids[id]=1})});
    var tt={};Object.keys(ids).forEach(function(id){tt[id]=A.reduce(function(s,a){return s+(a&&a.top[id]||0)},0)});
    Object.keys(ids).sort(function(a,b){return tt[b]-tt[a]}).forEach(function(id){
      line(catNm(id),function(a){return a.top[id]||0},{label:{t:'<i class="rdot" style="background:'+colorOf(id)+'"></i>'+esc(catNm(id)),v:catNm(id)},heat:HT?(type==='exp'?colorOf(id):'var(--inc)'):null,color:colorOf(id),share:T?tt[id]/T*100:null,act:'rp-cat',val:id});
      if(!rpSubs())return;var ss=subs(id,true).map(function(s){return s.id}).filter(function(s){return A.some(function(a){return a&&a.own[s]})});if(!ss.length)return;
      if(A.some(function(a){return a&&a.own[id]}))ss.push(id);
      ss.forEach(function(s){line(s===id?'без подкатегории':catNm(s),function(a){return a.own[s]||0},{k:'sub',share:T?A.reduce(function(x,a){return x+(a&&a.own[s]||0)},0)/T*100:null})})});
  });
  if(SH==='all'){line('САЛЬДО',function(a){return a.inc-a.exp},{k:'tot',sign:true});
  var run=0;rows.push({k:'',c:[cT('Сальдо нарастающим итогом')].concat(A.map(function(a){if(!a)return{t:'',v:''};run+=a.inc-a.exp;return cM(run,{sign:true})})).concat([{t:'',v:''},{t:'',v:''},{t:'',v:''},{t:'',v:''}])});
  rows.push({k:'',c:[cT('Норма сбережений')].concat(A.map(function(a){return a&&a.inc?cP((a.inc-a.exp)/a.inc*100,{c:cls(a.inc-a.exp)}):{t:a?'—':'',v:''}})).concat([{t:'',v:''},{t:'',v:''},{t:'',v:''},{t:'',v:''}])});
  rows.push({k:'',c:[cT('Операций')].concat(A.map(function(a){return a?{t:String(a.nI+a.nE),v:a.nI+a.nE}:{t:'',v:''}})).concat([{t:'',v:''},{t:'',v:''},{t:'',v:''},{t:'',v:''}])})}
  return{kpi:null,tables:[{title:'Динамика по месяцам',note:mTitle(ms[0])+' – '+mTitle(ms[ms.length-1]).toLowerCase()+'. Цвет ячейки — доля от максимума строки. «Среднее» — по прошедшим месяцам ('+live+').',cols:cols,rows:rows,wide:true}]};
}

/* 3. Движение средств (запас) */
function rpCash(R){
  var ms=rpMonths(R),t=today(),start=ms[0]+'-01',bal=0,inv=0;
  D.tx.forEach(function(t){if(t.date>=start)return;if(isNX(t.cat))inv+=t.type==='exp'?t.amount:-t.amount;else bal+=t.type==='inc'?t.amount:-t.amount});
  var A=ms.map(function(mk){var r=mRange(mk);return mk+'-01'>t?null:rpAgg(r.from,r.to)});
  var cols=[{h:'Показатель'}].concat(ms.map(function(mk){return{h:MONS[+mk.slice(5)-1]+(mk.slice(0,4)!==ms[ms.length-1].slice(0,4)?' '+mk.slice(2,4):''),a:'r'}})).concat([{h:'Итого',a:'r'}]);
  var rS=[],rI=[],rE=[],rN=[],rEnd=[],rO=[],rB=[],rInv=[],rH=[],rL=[],rD=[],hasDb=D.debts.length>0,tI=0,tE=0,tO=0,tB=0,ends=[];
  A.forEach(function(a,i){if(!a){[rS,rI,rE,rN,rEnd,rO,rB,rInv,rH,rL,rD].forEach(function(r){r.push({t:'',v:''})});ends.push(null);return}
    rS.push(cM(bal,{sign:true}));rI.push(cM(a.inc));rE.push(cM(-a.exp,{sign:true}));rN.push(cM(a.inc-a.exp,{sign:true}));bal+=a.inc-a.exp;inv+=a.nxo-a.nxi;
    rEnd.push(cM(bal,{sign:true}));rO.push(cM(a.nxo));rB.push(cM(a.nxi));var iv=Math.max(0,inv);rInv.push(cM(iv));var db=dbTotals(mRange(ms[i]).to);rL.push(cM(db.lent));rD.push(cM(-db.owed,{sign:true}));rH.push(cM(bal-iv-db.lent+db.owed,{sign:true}));ends.push(bal);
    tI+=a.inc;tE+=a.exp;tO+=a.nxo;tB+=a.nxi});
  var e='';function row(k,l,cells,tot){return{k:k,c:[cT(l)].concat(cells).concat([tot==null?{t:'',v:''}:cM(tot,{sign:true})])}}
  var rows=[row('','Запас на начало',rS,null),row('sub','+ Доходы',rI,tI),row('sub','− Расходы',rE,-tE),row('grp','Чистый поток',rN,tI-tE),row('tot','Запас на конец',rEnd,null),
    row('','в т. ч. на руках',rH,null),row('','в т. ч. в инвестициях',rInv,null)].concat(hasDb?[row('','в т. ч. мне должны',rL,null),row('','в т. ч. я должен',rD,null)]:[]).concat([row('sub','Вложено за месяц',rO,tO),row('sub','Возвращено из вложений',rB,tB)]);
  var labels=ms.map(function(mk){return MONS[+mk.slice(5)-1]});
  var chart=lineChart({W:DESK?900:340,H:DESK?220:170,labels:labels,series:[{vals:ends,color:'var(--s3)',dots:true,marker:true}],tips:ms.map(function(mk,i){return mTitle(mk)+(ends[i]==null?'':'\nЗапас на конец: '+fmt(ends[i]))})});
  var RS=reserve();
  return{kpi:[['Запас сейчас',fmt(RS.total),cls(RS.total),''],['На руках',fmt(RS.hand),'',''],['В инвестициях',fmt(RS.inv),'','']].concat(hasDb?[['Мне должны',fmt(RS.lent),'',''],['Я должен',fmt(RS.owed),'','']]:[]).concat([['Отложено в цели',fmt(RS.saved),'','свободно '+fmt(RS.free)],['Хватит на',RS.months!=null?String(Math.round(RS.months*10)/10).replace('.',',')+' мес.':'—','','при средних тратах '+fmt(RS.avg)+'/мес.']]),
    chartTitle:'Запас на конец месяца',chart:chart,tables:[{title:'Движение средств',note:'Запас = доходы − расходы за всё время в приложении. Вложения переводят деньги из «на руках» в «в инвестициях» и не меняют общий запас.'+(hasDb?' Долги — тоже: «мне должны» входит в запас, «я должен» вычитается.':''),cols:cols,rows:rows,wide:true}]};
}

/* 4. Исполнение лимита */
function rpLim(R){
  if(!D.limit)return{kpi:null,tables:[],empty:'Лимит не настроен — «Настройки → Лимит».'};
  var all=compute(),t=today(),cols=[{h:'Период'},{h:'Дней',a:'r'},{h:'Бюджет',a:'r'},{h:'В день',a:'r'},{h:'Перенос',a:'r'},{h:'Потрачено',a:'r'},{h:'Итог',a:'r'},{h:'Исполнение',a:'r'},{h:'В лимите',a:'r'},{h:'Перерасход',a:'r'},{h:'Не внесено',a:'r'},{h:'Ср. в день',a:'r'},{h:'Макс. день',a:'r'}],rows=[];
  var S={b:0,s:0,ok:0,ov:0,na:0,d:0};
  all.slice().reverse().forEach(function(p){if(p.start>t)return;var rs=p.rows.filter(function(r){return r.date<=t}),ok=0,ov=0,na=0,mx=0,sp=0;
    rs.forEach(function(r){if(r.spent===null)na++;else{if(r.spent<=r.lim)ok++;else ov++;if(r.spent>mx)mx=r.spent;sp+=r.spent}});
    var bud=rs.reduce(function(a,r){return a+r.lim},0),fin=rs.length?rs[rs.length-1].rest:p.carryIn,cur=p.start<=t&&t<=p.end;
    S.b+=bud;S.s+=sp;S.ok+=ok;S.ov+=ov;S.na+=na;S.d+=rs.length;
    rows.push({k:cur?'grp':'',c:[cT(range(p)+(cur?' · сейчас':'')),{t:rs.length+(rs.length<p.N?' из '+p.N:''),v:rs.length},cM(p.limit),cM(p.rows[0].lim),cM(p.carryIn,{sign:true}),cM(sp),cM(fin,{sign:true}),cP(bud?sp/bud*100:null,{c:sp>bud?'neg':'pos'}),{t:String(ok),v:ok,c:'pos'},{t:String(ov),v:ov,c:ov?'neg':''},{t:String(na),v:na,c:na?'muted':''},cM(sp/Math.max(1,rs.length-na)),cM(mx)]})});
  rows.push({k:'tot',c:[cT('ВСЕГО'),{t:String(S.d),v:S.d},{t:'',v:''},{t:'',v:''},{t:'',v:''},cM(S.s),{t:'',v:''},cP(S.b?S.s/S.b*100:null),{t:String(S.ok),v:S.ok},{t:String(S.ov),v:S.ov},{t:String(S.na),v:S.na},cM(S.s/Math.max(1,S.d-S.na)),{t:'',v:''}]});
  var dcols=[{h:'Дата'},{h:'День'},{h:'Лимит дня',a:'r'},{h:'Остатки на начало',a:'r'},{h:'Доступно',a:'r'},{h:'Потрачено',a:'r'},{h:'Остаток на конец',a:'r'},{h:'Трат',a:'r'},{h:'Статус'}],drows=[];
  all.forEach(function(p){p.rows.forEach(function(r){if(r.date<R.from||r.date>R.to||r.date>t)return;var n=(C.byDate[r.date]||[]).filter(function(x){return x.type==='exp'&&counts(x.cat)}).length,st=r.spent===null?['не внесено','muted']:r.spent<=r.lim?['в лимите','pos']:['перерасход','neg'];
    var DF=rpc().days||'all';if(DF==='ov'&&!(r.spent!==null&&r.spent>r.lim)||DF==='na'&&r.spent!==null)return;
    drows.push({act:'open-day',val:r.date,c:[cT(fmtD(r.date)),cT(WD[wdi(r.date)]),cM(r.lim),cM(r.carry,{sign:true}),cM(r.lim+r.carry,{c:r.lim+r.carry<0?'neg':''}),r.spent===null?{t:'—',v:''}:cM(r.spent),cM(r.rest,{sign:true}),{t:n?String(n):'',v:n},cT(st[0],{c:st[1]})]})})});
  var cp=locate(all,t).cur;
  return{kpi:cp?[['Период',range(cp),'',''],['Бюджет',fmt(cp.limit),'',fmt(cp.rows[0].lim)+' в день'],['Потрачено',fmt(cp.spent),'',''],['Осталось на период',fmt(cp.final),cls(cp.final),''],['Дней в лимите',S.ok+' из '+(S.ok+S.ov),'','за всё время']]:null,
    tables:[{title:'Периоды',note:'Исполнение = потрачено / бюджет прошедших дней. Перенос — остаток или недостаток с прошлого периода.',cols:cols,rows:rows},{title:'Дни: '+R.title.toLowerCase(),note:drows.length?'Нажмите на день — операции дня.':'В выбранном периоде нет дней лимита.',cols:dcols,rows:drows.reverse()}]};
}

/* 5. Места покупок */
function rpShops(R){
  var m={},cm={},noKey=0,noKeyS=0,tot=0;
  var MN=+rpc().minN||1;D.tx.forEach(function(t){if(!isExp(t)||!rpOK(t))return;var k=placeKey(t);
    if(t.date>=R.cf&&t.date<=R.ct&&k)cm[k]=(cm[k]||0)+t.amount;
    if(t.date<R.from||t.date>R.to)return;tot+=t.amount;if(!k){noKey++;noKeyS+=t.amount;return}
    var x=m[k]||(m[k]={name:placeName(t),n:0,s:0,mn:Infinity,mx:0,f:t.date,l:t.date,cats:{}});x.n++;x.s+=t.amount;x.mn=Math.min(x.mn,t.amount);x.mx=Math.max(x.mx,t.amount);if(t.date<x.f)x.f=t.date;if(t.date>=x.l){x.l=t.date;x.name=placeName(t)}var tp=topId(t.cat);x.cats[tp]=(x.cats[tp]||0)+1});
  var cols=[{h:'Место'},{h:'Категория'},{h:'Покупок',a:'r'},{h:'Сумма',a:'r'},{h:'Доля',a:'r'},{h:'Средний чек',a:'r'},{h:'Мин.',a:'r'},{h:'Макс.',a:'r'},{h:'Первая',a:'r'},{h:'Последняя',a:'r'},{h:'Сравнение',a:'r'},{h:'Изм., %',a:'r'}];
  var rows=Object.keys(m).map(function(k){var x=m[k],tc=Object.keys(x.cats).sort(function(a,b){return x.cats[b]-x.cats[a]})[0],pv=cm[k]||0,d=cD(x.s,pv,true);
    return{act:'sshop-r',val:k,c:[cT(x.name),{t:'<i class="rdot" style="background:'+colorOf(tc)+'"></i>'+esc(catNm(tc)),v:catNm(tc)},{t:String(x.n),v:x.n},cM(x.s),cP(tot?x.s/tot*100:null),cM(x.s/x.n),cM(x.mn),cM(x.mx),{t:fmtD(x.f),v:x.f},{t:fmtD(x.l),v:x.l},cM(pv),d[1]]}});
  rows=rows.filter(function(r){return r.c[2].v>=MN});rows.sort(function(a,b){return b.c[3].v-a.c[3].v});if(rpCmp()==='none')cols[10].off=cols[11].off=true;
  var keyS=tot-noKeyS;
  return{kpi:[['Мест',String(rows.length),'',''],['Сумма по местам',fmt(keyS),'',tot?Math.round(keyS/tot*100)+'% всех расходов':''],['Без места',fmt(noKeyS),'',noKey+' '+plural(noKey,'операция','операции','операций')+' без заметки и магазина'],['Топ-5 мест',tot?Math.round(rows.slice(0,5).reduce(function(a,r){return a+r.c[3].v},0)/tot*100)+'%':'—','','доля в расходах']],
    tables:[{title:'Места покупок',note:'Место — магазин из Apple Pay или чека, иначе заметка к расходу. Сравнение — '+R.ctitle+'. Нажмите на строку — история цены. Нажмите на заголовок — сортировка.',cols:cols,rows:rows,sort:true}]};
}

/* 6. Журнал операций */
function rpLedger(R){
  var c0=rpc(),tf=c0.type||'all',q=String(c0.q||'').trim().toLowerCase(),mn=+c0.min||0;
  var list=D.tx.filter(function(t){if(t.date<R.from||t.date>R.to||!rpOK(t)||t.amount<mn)return false;if(tf!=='all'&&(tf==='nx'?!isNX(t.cat):t.type!==tf||isNX(t.cat)))return false;
    return !q||[t.note,t.memo,t.mer,catLabel(t.cat)].join(' ').toLowerCase().indexOf(q)>=0});
  var inc=0,exp=0;list.forEach(function(t){if(isInc(t))inc+=t.amount;else if(isExp(t))exp+=t.amount});
  var cols=[{h:'Дата'},{h:'Время'},{h:'Тип'},{h:'Категория'},{h:'Подкатегория'},{h:'Заметка'},{h:'Описание'},{h:'Источник'},{h:'В лимите'},{h:'Сумма',a:'r'}];
  var rows=list.slice().sort(function(a,b){return a.date<b.date?1:a.date>b.date?-1:(b.t||0)-(a.t||0)}).map(function(t){var c=C.cat[t.cat],tp=topId(t.cat),x=isNX(t.cat),sub=c&&c.parent?splitName(c.name).label:'';
    var src=t.src||(t.mer?'Apple Pay':String(t.id).indexOf('mm:')===0?'Умный счёт':'Вручную'),tm=(t.mer||t.src)&&t.t>1e11?hm(t.t):'';
    return{act:'edit-tx',id:t.id,c:[{t:fmtD(t.date),v:t.date},cT(tm),cT(x?(t.type==='exp'?'Вложение':'Возврат'):t.type==='inc'?'Доход':'Расход',{c:x?'muted':''}),{t:'<i class="rdot" style="background:'+colorOf(tp)+'"></i>'+esc(catNm(tp)),v:catNm(tp)},cT(sub),cT(t.note||''),cT(t.memo||''),cT(src,{c:'muted'}),cT(t.type==='exp'&&!x?(counts(t.cat)?'да':'нет'):'',{c:'muted'}),{t:(t.type==='inc'?'+':x?'':'−')+fmt(t.amount),v:t.type==='inc'?t.amount:-t.amount,c:t.type==='inc'&&!x?'pos':x?'muted':''}]}});
  var more=rows.length>1500;
  return{kpi:[['Операций',String(list.length),'',''],['Доходы',fmt(inc),'pos',''],['Расходы',fmt(exp),'',''],['Итого',fmtS(inc-exp),cls(inc-exp),'']],
    tables:[{title:'Журнал операций',note:(more?'Показаны первые 1500 из '+rows.length+'; в CSV — все. ':'')+'Нажмите на строку — изменить операцию. Нажмите на заголовок — сортировка.',cols:cols,rows:rows,sort:true,limit:1500}]};
}

/* рендер */
function rpSorted(tb,ti){var s=UI.rSort;if(!tb.sort||!s||s.t!==ti)return tb.rows;var i=s.i,d=s.d;
  return tb.rows.slice().sort(function(a,b){var x=a.c[i].v,y=b.c[i].v;if(x===''||x==null)return 1;if(y===''||y==null)return -1;return (typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'ru'))*d})}
function rpVis(tb,ti){var hd=rpc().hide||{};return tb.cols.map(function(c,i){return i}).filter(function(i){return !tb.cols[i].off&&!hd[ti+':'+i]})}
function rpTable(tb,ti){
  var rows=rpSorted(tb,ti),lim=tb.limit||rows.length,s=UI.rSort,vis=rpVis(tb,ti);
  var h='<div class="card rcard"><div class="rhead"><h3>'+esc(tb.title)+'</h3></div>'+(tb.note?'<p class="small rnote">'+esc(tb.note)+'</p>':'')+
    '<div class="rtw"><table class="rt'+(tb.wide?' wide':'')+'"><thead><tr>'+vis.map(function(i){var c=tb.cols[i],on=s&&s.t===ti&&s.i===i;return '<th class="'+(c.a==='r'?'r':'')+(tb.sort?' srt':'')+'"'+(tb.sort?' data-act="rp-sort" data-val="'+ti+':'+i+'"':'')+'>'+esc(c.h)+(on?(s.d>0?' ▲':' ▼'):'')+'</th>'}).join('')+'</tr></thead><tbody>';
  rows.slice(0,lim).forEach(function(r){h+='<tr class="'+(r.k||'')+(r.act?' ra':'')+'"'+(r.act?' data-act="'+r.act+'"'+(r.val!=null?' data-val="'+esc(r.val)+'" data-date="'+esc(r.val)+'"':'')+(r.id?' data-id="'+esc(r.id)+'"':''):'')+'>'+
    vis.map(function(i){var c=r.c[i]||{t:'',v:''},a=tb.cols[i]&&tb.cols[i].a==='r';return '<td class="'+(a?'r ':'')+(c.c||'')+'"'+(c.bg?' style="background:'+c.bg+'"':'')+'>'+c.t+'</td>'}).join('')+'</tr>'});
  if(!rows.length)h+='<tr><td colspan="'+vis.length+'" class="muted">Нет данных</td></tr>';
  return h+'</tbody></table></div></div>';
}
function rpBuild(){var R=rpPeriod(),f={pl:rpPL,dyn:rpDyn,cash:rpCash,lim:rpLim,shops:rpShops,ledger:rpLedger}[UI.rp]||rpPL;var o=f(R);o.R=R;return o}
function viewReports(){
  var o=rpBuild(),R=o.R,name=(RP.filter(function(x){return x[0]===UI.rp})[0]||RP[0])[1],per=UI.rPer;
  var h='<div class="topbar">'+(DESK?'':'<button class="icon solid" data-act="rp-back" aria-label="Назад">'+I.back+'</button>')+'<h1>Отчёты</h1><div class="tbtns"><button class="pill" data-act="rp-csv" title="Скачать таблицу для Excel">'+svgI('receipt')+'<span>CSV</span></button>'+(DESK?'<button class="pill" data-act="rp-print" title="Печать или сохранение в PDF"><span>Печать / PDF</span></button>':'')+'</div></div>';
  h+=rpSettings(o,R);
  h+='<div class="rptitle"><h2>'+esc(name)+'</h2><p class="small">Период: '+fmtD(R.from)+' – '+fmtD(R.to)+(R.open?' (данные по '+fmtD(R.upto)+')':'')+(rpCats()&&UI.rp!=='cash'&&UI.rp!=='lim'?' · категории: '+esc(rpCats().map(catNm).join(', ')):'')+' · сформирован '+fmtD(today())+' '+hm(Date.now())+' · суммы в сумах</p></div>';
  if(o.empty)return wrap(h+'<div class="card"><p class="small" style="margin:0">'+esc(o.empty)+'</p></div>');
  if(o.kpi)h+='<div class="kpis">'+o.kpi.map(function(k){return '<div class="kpi"><span>'+esc(k[0])+'</span><b class="'+k[2]+'">'+esc(k[1])+'</b>'+(k[3]?'<em>'+k[3]+'</em>':'')+'</div>'}).join('')+'</div>';
  if(o.chart)h+='<div class="card"><h3>'+esc(o.chartTitle)+'</h3><div class="mt">'+o.chart+'</div></div>';
  o.tables.forEach(function(tb,i){h+=rpTable(tb,i)});
  return wrap(h);
}
/* панель «Настройки отчёта»: всё, что можно поменять, — подписанными строками прямо над отчётом */
function rpSettings(o,R){
  var c=rpc(),per=UI.rPer,r=UI.rp,fold=UI.rsFold==null?!DESK&&TOUCH:UI.rsFold;
  function row(label,ctl){return '<div class="rsrow"><span class="rsl">'+label+'</span><div class="rsc">'+ctl+'</div></div>'}
  function opt(key,val,label){var cur=c[key]==null?'':String(c[key]);return '<button class="'+(cur===String(val)?'on':'')+'" data-act="rp-set" data-key="'+key+'" data-val="'+val+'">'+label+'</button>'}
  function segc(key,def,items){if(c[key]==null)c[key]=def;return '<div class="seg rseg">'+items.map(function(x){return opt(key,x[0],x[1])}).join('')+'</div>'}
  var h='<div class="card rset"><div class="rsrow rshead"><b>Настройки отчёта</b><button class="link" data-act="rp-fold">'+(fold?'Все настройки':'Свернуть')+'</button></div>';
  h+=row('Отчёт','<div class="chips">'+RP.map(function(x){return '<button class="chip'+(r===x[0]?' on':'')+'" data-act="rp" data-val="'+x[0]+'">'+x[1]+'</button>'}).join('')+'</div>');
  var pc='<div class="seg rseg">'+seg('rp-per','month','Месяц',per)+seg('rp-per','quarter','Квартал',per)+seg('rp-per','year','Год',per)+seg('rp-per','custom','Свои даты',per)+'</div>';
  pc+=per==='custom'?'<div class="rdates"><input type="date" class="in" data-rp="from" value="'+R.from+'"><span>—</span><input type="date" class="in" data-rp="to" value="'+R.to+'"></div>':
    '<div class="navp rnav"><button class="icon" data-act="rp-nav" data-val="-1" aria-label="Назад">'+I.l+'</button><div class="ttl"><b>'+esc(R.title)+'</b></div><button class="icon" data-act="rp-nav" data-val="1" aria-label="Вперёд">'+I.r+'</button></div>';
  h+=row('Период',pc);
  if(fold)return h+'</div>';
  if(r==='pl'||r==='shops')h+=row('Сравнить с',segc('cmp','prev',[['prev','прошлым периодом'],['yoy','прошлым годом'],['none','не сравнивать']])+(c.cmp!=='none'?'<p class="small rshint">'+fmtD(R.cf)+' – '+fmtD(R.ct)+(R.open?' — столько же дней, сколько прошло сейчас':'')+'</p>':''));
  if(r==='pl'||r==='dyn')h+=row('Подробность',segc('subs',true,[[false,'только категории'],[true,'с подкатегориями']]));
  if((r==='dyn'||r==='cash')&&per!=='year'&&per!=='custom')h+=row('Месяцев',segc('months',12,[[6,'6'],[12,'12'],[24,'24']]));
  if(r==='dyn'){h+=row('Показывать',segc('show','all',[['all','доходы и расходы'],['exp','только расходы'],['inc','только доходы']]));h+=row('Подсветка',segc('heat',true,[[true,'по величине'],[false,'без цвета']]))}
  if(r==='shops')h+=row('Покупок',segc('minN',1,[[1,'от 1'],[2,'от 2'],[3,'от 3'],[5,'от 5']]));
  if(r==='lim')h+=row('Дни',segc('days','all',[['all','все'],['ov','с перерасходом'],['na','не внесённые']]));
  if(r==='ledger'){h+=row('Тип',segc('type','all',[['all','все'],['exp','расходы'],['inc','доходы'],['nx','вложения']]));
    h+=row('Найти','<input class="in wide" data-k="rpq" value="'+esc(c.q||'')+'" placeholder="заметка, описание, магазин или категория" autocomplete="off">');
    h+=row('Сумма от','<input class="in wide" data-k="rpmin" data-money inputmode="numeric" value="'+(c.min?fmt(c.min):'')+'" placeholder="любая" autocomplete="off">')}
  if(r!=='cash'&&r!=='lim'){var sel=rpCats()||[],types=r==='shops'?['exp']:['exp','inc'];
    var cc='<div class="chips"><button class="chip'+(sel.length?'':' on')+'" data-act="rp-cats-all">Все</button>'+types.map(function(tp){return tops(tp).map(function(x){return '<button class="chip'+(sel.indexOf(x.id)>=0?' on':'')+'" data-act="rp-cat-t" data-val="'+x.id+'"><i class="rdot" style="background:'+colorOf(x.id)+'"></i>'+esc(splitName(x.name).label)+'</button>'}).join('')}).join('<span class="chipsep"></span>')+'</div>';
    h+=row('Категории',cc+'<p class="small rshint">'+(sel.length?'Выбрано '+sel.length+' — итоги только по ним':'Нажмите на категории, чтобы оставить в отчёте только их')+'</p>')}
  var hd=c.hide||{},cols='';
  o.tables&&o.tables.forEach(function(tb,ti){var items=tb.cols.map(function(col,i){return{col:col,i:i}}).filter(function(x){return x.i>0&&!x.col.off&&!/^(дек|янв|фев|мар|апр|май|июн|июл|авг|сен|окт|ноя)/.test(x.col.h)});
    if(!items.length)return;cols+=(o.tables.length>1?'<p class="small rshint" style="margin:6px 0 4px">'+esc(tb.title)+'</p>':'')+'<div class="chips">'+items.map(function(x){var k=ti+':'+x.i,on=!hd[k];return '<button class="chip ck'+(on?' on':'')+'" data-act="rp-col" data-val="'+k+'">'+(on?'✓ ':'')+esc(x.col.h)+'</button>'}).join('')+'</div>'});
  if(cols)h+=row('Столбцы',cols);
  h+='<div class="rsrow"><span class="rsl"></span><div class="rsc"><button class="link" data-act="rp-reset">Сбросить настройки этого отчёта</button></div></div>';
  return h+'</div>';
}
/* CSV для Excel: ; как разделитель, BOM для кириллицы */
function rpCSV(){
  var o=rpBuild(),R=o.R,name=(RP.filter(function(x){return x[0]===UI.rp})[0]||RP[0])[1],q=function(v){v=v==null?'':String(v);return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v},L=[];
  L.push(q(name)+';'+q('Период: '+fmtD(R.from)+' – '+fmtD(R.to)));
  if(rpCats())L.push(q('Категории: '+rpCats().map(catNm).join(', ')));
  o.tables.forEach(function(tb,i){var vis=rpVis(tb,i);L.push('');L.push(q(tb.title));L.push(vis.map(function(j){return q(tb.cols[j].h)}).join(';'));
    rpSorted(tb,i).forEach(function(r){L.push(vis.map(function(j){return r.c[j]||{v:''}}).map(function(c){var v=c.v;if(typeof v==='number')v=String(v).replace('.',',');return q(v)}).join(';'))})});
  var blob=new Blob(['﻿'+L.join('\r\n')],{type:'text/csv;charset=utf-8'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='budget-report-'+UI.rp+'-'+R.from+'_'+R.to+'.csv';document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},1500);toast('Таблица сохранена');
}

/* ================= синхронизация (версия 17) ================= */
/* Телефон ⇄ компьютер через сервер Cloudflare пользователя (тот же, что для Apple Pay).
   Данные шифруются на устройстве (AES-256-GCM, ключ из «кода подключения»), сервер хранит только шифр.
   Слияние по записям: у операций, категорий, целей и «ждут категорию» — время изменения u (ставит stamp() при сохранении),
   удалённые — в D.del (надгробия); лимит, zero, mcat, mname, адрес и ключ сервера — по времени D.mt. */
var SY=null,SYB=false,syT=null,HS=null,MUTN=0,syTick=0;
try{SY=JSON.parse(localStorage.getItem('budget-sync')||'null')}catch(e){}
function sySave(){try{if(SY)localStorage.setItem('budget-sync',JSON.stringify(SY));else localStorage.removeItem('budget-sync')}catch(e){}}
function syOn(){return !!(SY&&SY.ek&&D&&apBase()&&D.ap.key)}
var SYM=['limit','zero','mcat','mname','pg'];
function recH(r){return JSON.stringify(r,function(k,v){return k==='u'?undefined:v})}
function syColl(d){return [['t:',d.tx],['c:',d.cats],['g:',d.goals],['i:',d.inbox],['d:',d.debts],['o:',d.dops]]}
function apcH(d){return JSON.stringify([d.ap.url||'',d.ap.key||''])}
function hsBuild(d){var h={};syColl(d).forEach(function(p){p[1].forEach(function(r){h[p[0]+r.id]=recH(r)})});SYM.forEach(function(k){h['m:'+k]=JSON.stringify(d[k]||null)});h['m:apc']=apcH(d);return h}
/* отметить изменения с прошлого сохранения: u у изменённых записей, надгробия у удалённых, mt у настроек */
function stamp(){
  if(!HS){HS=hsBuild(D);return false}
  var now=Date.now(),ch=false,seen={};D.del=D.del||{};D.mt=D.mt||{};
  syColl(D).forEach(function(p){p[1].forEach(function(r){var k=p[0]+r.id,h=recH(r);seen[k]=1;if(HS[k]!==h){r.u=now;HS[k]=h;ch=true;delete D.del[k]}})});
  Object.keys(HS).forEach(function(k){if(k.slice(0,2)==='m:'||seen[k])return;D.del[k]=now;delete HS[k];ch=true});
  SYM.concat(['apc']).forEach(function(k){var h=k==='apc'?apcH(D):JSON.stringify(D[k]||null);if(HS['m:'+k]!==h){D.mt[k]=now;HS['m:'+k]=h;ch=true}});
  var old=now-400*864e5;Object.keys(D.del).forEach(function(k){if(D.del[k]<old)delete D.del[k]});
  return ch;
}
function syPayload(d){return{v:1,tx:d.tx,cats:d.cats,goals:d.goals,debts:d.debts,dops:d.dops,inbox:d.inbox,del:d.del||{},mt:d.mt||{},zero:d.zero,mcat:d.mcat,mname:d.mname,limit:d.limit,apc:{url:d.ap.url||'',key:d.ap.key||''},apSeen:d.apSeen,rcSeen:d.rcSeen,pg:d.pg||null,lastBackup:d.lastBackup||null,importedAt:d.importedAt||null}}
/* сравнение без учёта порядка ключей и записей */
function stable(v){if(Array.isArray(v))return '['+v.map(stable).join(',')+']';if(v&&typeof v==='object')return '{'+Object.keys(v).sort().filter(function(k){return v[k]!==undefined}).map(function(k){return JSON.stringify(k)+':'+stable(v[k])}).join(',')+'}';return JSON.stringify(v===undefined?null:v)}
function canon(p){var q={};Object.keys(p).forEach(function(k){q[k]=p[k]});['tx','cats','goals','inbox','debts','dops'].forEach(function(k){q[k]=(p[k]||[]).slice().sort(function(a,b){return a.id<b.id?-1:a.id>b.id?1:0})});['apSeen','rcSeen'].forEach(function(k){q[k]=(p[k]||[]).slice().sort()});return stable(q)}
function syMerge(L,R){
  var M={},del={},mt={},lm=L.mt||{},rm=R.mt||{};Object.keys(L).forEach(function(k){M[k]=L[k]});
  [L.del||{},R.del||{}].forEach(function(o){Object.keys(o).forEach(function(k){if(!del[k]||o[k]>del[k])del[k]=o[k]})});M.del=del;
  [['t:','tx'],['c:','cats'],['g:','goals'],['i:','inbox'],['d:','debts'],['o:','dops']].forEach(function(p){
    var m={},order=[];(L[p[1]]||[]).forEach(function(r){m[r.id]=r;order.push(r.id)});
    (R[p[1]]||[]).forEach(function(r){var o=m[r.id];if(!o){m[r.id]=r;order.push(r.id);return}var a=o.u||0,b=r.u||0;if(b>a||(b===a&&recH(r)>recH(o)))m[r.id]=r});
    M[p[1]]=order.map(function(id){return m[id]}).filter(function(r){var d=del[p[0]+r.id];return !d||(r.u||0)>d});
  });
  Object.keys(lm).concat(Object.keys(rm)).forEach(function(k){mt[k]=Math.max(lm[k]||0,rm[k]||0)});M.mt=mt;
  var rNew=function(k){return (rm[k]||0)>(lm[k]||0)};
  if(rNew('limit')){M.limit=clone(R.limit);if(migCarry(M.limit))mt.limit++}
  if(rNew('pg'))M.pg=R.pg;
  ['zero','mcat','mname'].forEach(function(k){var a=L[k]||{},b=R[k]||{},o={};if(rNew(k)){Object.keys(a).forEach(function(x){o[x]=a[x]});Object.keys(b).forEach(function(x){o[x]=b[x]})}else{Object.keys(b).forEach(function(x){o[x]=b[x]});Object.keys(a).forEach(function(x){o[x]=a[x]})}M[k]=o});
  if(rNew('apc')&&R.apc&&R.apc.url){M.ap={};Object.keys(L.ap||{}).forEach(function(x){M.ap[x]=L.ap[x]});M.ap.url=R.apc.url;M.ap.key=R.apc.key}
  ['apSeen','rcSeen'].forEach(function(k){var s={},o=[];(L[k]||[]).concat(R[k]||[]).forEach(function(x){if(!s[x]){s[x]=1;o.push(x)}});M[k]=o.slice(-500)});
  ['lastBackup','importedAt'].forEach(function(k){var a=L[k]||'',b=R[k]||'';M[k]=(a>b?a:b)||null});
  return M;
}
/* шифрование: gzip (если есть) + AES-256-GCM */
function u8b64(u){var s='';for(var i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s)}
function b64u8(s){var b=atob(s),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a}
function syKey(){return crypto.subtle.importKey('raw',b64u8(SY.ek),'AES-GCM',false,['encrypt','decrypt'])}
async function syEnc(obj){
  var raw=new TextEncoder().encode(JSON.stringify(obj)),z=0;
  if(window.CompressionStream){raw=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());z=1}
  var iv=crypto.getRandomValues(new Uint8Array(12)),ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:iv},await syKey(),raw));
  return JSON.stringify({a:'aes-gcm',z:z,iv:u8b64(iv),ct:u8b64(ct)});
}
async function syDec(blob){
  if(!blob)return null;var o=JSON.parse(blob),pt;
  try{pt=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:b64u8(o.iv)},await syKey(),b64u8(o.ct)))}catch(e){throw new Error('wrongkey')}
  if(o.z)pt=new Uint8Array(await new Response(new Blob([pt]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return JSON.parse(new TextDecoder().decode(pt));
}
function syFetch(path,opt){opt=opt||{};opt.headers=opt.headers||{};opt.headers['X-Key']=D.ap.key;opt.cache='no-store';
  return fetch(apBase()+path,opt).then(function(r){if(r.status===401)throw new Error('key');if(r.status===404)throw new Error('old');if(!r.ok&&r.status!==409)throw new Error('http '+r.status);if(!isJson(r))throw new Error('notserver');return r.json().then(function(j){j._s=r.status;return j})})}
function sySoon(ms){clearTimeout(syT);syT=setTimeout(function(){syncNow()},ms==null?3000:ms)}
function syErrText(e){var m=e&&e.message;return m==='notserver'?'По адресу сервера открывается сайт, а не сервер':/^http \d+$/.test(m||'')?'Ошибка сервера '+m.slice(5):m==='key'?'Сервер не принял ключ':m==='old'?'old':m==='wrongkey'?'wrongkey':!navigator.onLine?'Нет интернета':netErr(e)?'Нет связи с сервером':appErr(e)}
/* одна синхронизация: забрать версию, при изменении — скачать, объединить, отправить объединённое */
async function syncNow(opt){
  opt=opt||{};if(!syOn()||SYB||!navigator.onLine)return;SYB=true;var changed=false;
  try{
    if(saveT)flush();
    var m0=MUTN,ver=await syFetch('/sync/ver');
    if(ver.v===SY.v&&!SY.dirty&&!opt.force){SY.last=Date.now();SY.err=null;return}
    var g=ver.v&&!opt.overwrite?await syFetch('/sync'):{v:ver.v||0,blob:null},rv=g.v||0,R=await syDec(g.blob);
    for(var tries=0;tries<4;tries++){
      var M=R?syMerge(D,R):D,P=syPayload(M);
      if(!R||canon(P)!==canon(R)){
        var res=await syFetch('/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({base:rv,blob:await syEnc(P),force:!!opt.overwrite})});
        if(res._s===409){g=await syFetch('/sync');rv=g.v||0;R=await syDec(g.blob);continue}
        rv=res.v;
      }
      if(MUTN!==m0){SY.dirty=true;sySoon(1500);break}
      if(M!==D){changed=canon(syPayload(D))!==canon(P);D=M;HS=hsBuild(D);rebuild();flush();if(dedupNow())changed=true}
      SY.v=rv;SY.dirty=false;SY.last=Date.now();SY.err=null;break;
    }
  }catch(e){SY.err=syErrText(e)}
  finally{SYB=false;sySave();if(changed&&!UI.editor&&!UI.catEdit)render();else if(UI.tab==='settings'&&UI.setView==='sync')render()}
}
/* код подключения: адрес сервера, ключ и ключ шифрования в одной строке */
function syCode(){return 'BDG1:'+btoa(unescape(encodeURIComponent(JSON.stringify({u:apBase(),k:D.ap.key,e:SY.ek})))).replace(/=+$/,'')}
function syParse(s){s=String(s||'').trim().replace(/\s+/g,'');var m=s.match(/BDG1:([A-Za-z0-9+/]+)/);if(!m)return null;try{var o=JSON.parse(decodeURIComponent(escape(atob(m[1]+'==='.slice((m[1].length+3)%4)))));return o&&o.u&&o.k&&o.e&&/^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)[:/])/.test(o.u)?o:null}catch(e){return null}}
function syStatus(){if(!SY||!SY.ek)return 'Выключена — телефон и компьютер не связаны';if(SY.err)return '<span class="neg">'+(SY.err==='old'?'Нужно обновить сервер':SY.err==='wrongkey'?'Другой код шифрования':esc(SY.err))+'</span>';return '<span class="pos">Включена</span>'+(SY.last?' · '+(localDay(SY.last)===today()?'сегодня':shortDate(localDay(SY.last)))+' в '+hm(SY.last):'')}
function viewSync(){
  var h=subTop('Синхронизация'),on=SY&&SY.ek;
  hereProbe();if(on)h+=hereCard();
  h+='<div class="card"><p class="small" style="margin-top:0">Одни и те же данные на телефоне и компьютере. Изменения с обоих устройств объединяются: добавленное на одном появляется на другом, удалённое — удаляется. Если одну операцию изменили на двух устройствах, остаётся последняя правка.</p>'+
    '<p class="small">Данные хранятся на вашем сервере Cloudflare ('+(ANDROID?'вашем':'том же, что для Apple Pay')+') <b>в зашифрованном виде</b>: ключ шифрования есть только на ваших устройствах, сервер и Cloudflare прочитать данные не могут. Пароль приложения у каждого устройства свой.</p></div>';
  if(on){
    if(SY.err==='old')h+='<div class="card warn"><div class="wt">Сервер нужно обновить</div><p class="small">На сервере старая версия кода — в ней нет синхронизации. Один раз: «Скопировать код сервера» → dash.cloudflare.com → Workers → ваш сервер → «Edit code» → выделить всё и вставить → «Deploy».</p><button class="btn sm mt" data-act="ap-code">Скопировать код сервера</button></div>';
    if(SY.err==='wrongkey')h+='<div class="card warn"><div class="wt">На сервере данные с другим кодом</div><p class="small">Их зашифровали другим кодом подключения. Подключите это устройство кодом с того устройства, где синхронизация включена первой, или начните заново — тогда данные на сервере заменятся данными этого устройства.</p><button class="btn sm mt" data-act="sy-over">'+(UI.syOverArm?'Точно заменить?':'Начать заново с этого устройства')+'</button></div>';
    h+='<div class="card">'+kv('Состояние',syStatus())+kv('Версия на сервере',String(SY.v||0))+'<button class="btn block mt2" data-act="sy-now"'+(SYB?' disabled':'')+'>'+(SYB?'Синхронизирую…':'Синхронизировать сейчас')+'</button></div>';
    h+='<div class="card"><h3>Подключить другое устройство</h3><p class="small">Откройте приложение на другом устройстве → «Настройки» → «Синхронизация» → «Подключить по коду» и вставьте этот код. Удобно переслать себе в «Избранное» Telegram и потом удалить сообщение.</p>'+
      (UI.syShow?'<div class="codebox mt">'+esc(syCode())+'</div><button class="btn block mt" data-act="sy-copy">Скопировать код</button>':'<button class="btn ghost block mt" data-act="sy-show">Показать код</button>')+
      '<p class="small">Код — это ключ к вашим данным. Никому его не показывайте.</p></div>';
    h+='<button class="btn ghost block danger" data-act="sy-off">'+(UI.syOffArm?'Точно выключить? Нажмите ещё раз':'Выключить на этом устройстве')+'</button><p class="small" style="margin:6px 4px">Данные на этом устройстве останутся, просто перестанут обмениваться.</p>';
    return wrap(h);
  }
  h+='<div class="card"><h3>Первое устройство</h3>'+(apBase()||HERE?'<p class="small">Включите здесь, если это устройство — главное (обычно телефон с подключённым Apple Pay). Его данные станут основой.</p><button class="btn block mt" data-act="sy-start">Включить синхронизацию</button>':'<p class="small">Нужен ваш сервер Cloudflare'+AP_SAME+'. Сначала подключите его: «Настройки → '+AP_T+'».</p><button class="btn ghost block mt" data-act="open-ap">Открыть «'+AP_T+'»</button>')+'</div>';
  h+='<div class="card"><h3>Подключить по коду</h3><p class="small">Если синхронизация уже включена на другом устройстве: там «Показать код» → «Скопировать», здесь вставьте. Данные этого устройства объединятся с данными того.</p>'+
    '<textarea class="in wide mt" data-k="sycode" rows="3" placeholder="BDG1:…" autocomplete="off" spellcheck="false">'+esc(draft('sycode',''))+'</textarea><button class="btn block mt" data-act="sy-join">Подключить</button></div>';
  return wrap(h);
}

/* ================= графики версии 17.1 ================= */
/* 4. личная инфляция: медиана чека в постоянных местах, последние 6 месяцев против 6 месяцев до них */
function cardInflation(){
  var t=today(),mid=addMonths(mkOf(t),-5)+'-01',from=addMonths(mkOf(t),-11)+'-01',g={};
  D.tx.forEach(function(x){if(!isExp(x)||x.date<from||x.date>t)return;var k=placeKey(x);if(!k)return;var o=g[k]||(g[k]={a:[],b:[],name:placeName(x),s:0});(x.date<mid?o.a:o.b).push(x.amount);o.s+=x.amount;if(x.date>=mid)o.name=placeName(x)});
  var rows=Object.keys(g).map(function(k){return g[k]}).filter(function(o){return o.a.length>=2&&o.b.length>=2}).map(function(o){var a=median(o.a),b=median(o.b);return{name:o.name,a:a,b:b,p:a?(b-a)/a*100:0,s:o.s}});
  if(rows.length<2)return '';
  var ws=rows.reduce(function(s,r){return s+r.s},0),idx=rows.reduce(function(s,r){return s+r.p*r.s},0)/ws,ri=Math.round(idx*10)/10;
  rows.sort(function(x,y){return Math.abs(y.p)*y.s-Math.abs(x.p)*x.s});
  return card('Личная инфляция','Обычный чек в местах, где вы покупали хотя бы 2 раза в каждом полугодии: последние 6 месяцев против 6 месяцев до них.',
    '<div class="bigstat"><div><b class="'+(ri>0?'neg':ri<0?'pos':'')+'">'+(ri>0?'+':ri<0?'−':'')+String(Math.abs(ri)).replace('.',',')+'%</b><span>в среднем по '+rows.length+' '+plural(rows.length,'месту','местам','местам')+' (с весом трат)</span></div></div>'+
    '<div class="mt">'+rows.slice(0,8).map(function(r){var p=Math.round(r.p);return '<div class="trow"><div class="tn"><b>'+esc(r.name)+'</b><span>'+fmt(r.a)+' → '+fmt(r.b)+'</span></div><div class="tv"><span class="'+(p>0?'neg':p<0?'pos':'muted')+'" style="font-size:15px">'+(p>0?'▲ +':p<0?'▼ −':'')+Math.abs(p)+'%</span></div></div>'}).join('')+'</div>'+
    '<p class="small">Это не цены за штуку, а обычная сумма покупки: в магазине она зависит и от того, сколько вы берёте.</p>');
}

/* 5а. тренд: расходы по месяцам и скользящее среднее за 3 месяца */
function movAvg(vals,n){return vals.map(function(v,i){if(i<n-1)return null;var s=0,c=0;for(var j=i-n+1;j<=i;j++)if(vals[j]!=null){s+=vals[j];c++}return c?s/c:null})}
function cardTrend(endMk){
  var n=24,mks=[];for(var k=n-1;k>=0;k--)mks.push(addMonths(endMk,-k));
  var vals=mks.map(function(mk){var r=mRange(mk);return r.from>today()?null:sumExp(r.from,r.to)}),first=-1;for(var fi=0;fi<vals.length;fi++)if(vals[fi]>0){first=fi;break}if(first<0||vals.filter(function(v){return v>0}).length<4)return '';
  mks=mks.slice(first);vals=vals.slice(first);var ma=movAvg(vals,3),last=ma.filter(function(v){return v!=null}),dir=last.length>=4?(last[last.length-1]-last[last.length-4])/last[last.length-4]*100:null;
  return card('Тренд расходов','Расходы по месяцам и среднее за 3 месяца — сглаживает случайные всплески'+(dir!=null?'. За 3 месяца тренд <b style="color:var(--text)">'+(dir>3?'растёт на '+Math.round(dir)+'%':dir<-3?'снижается на '+Math.round(-dir)+'%':'ровный')+'</b>':'')+'.',
    '<div class="mt">'+lineChart({labels:mks.map(function(mk){return MONS[+mk.slice(5)-1]}),series:[{vals:vals,color:'var(--other)',dots:true},{vals:ma,color:'var(--exp)',marker:true}],tips:mks.map(function(mk,i){return mTitle(mk)+'\nРасходы: '+fmt(vals[i]||0)+(ma[i]!=null?'\nСреднее за 3 мес.: '+fmt(ma[i]):'')})})+'</div>'+
    legend([{name:'Расходы за месяц',color:'var(--other)',cls:'line'},{name:'Среднее за 3 месяца',color:'var(--exp)',cls:'line'}]));
}
/* 5б. сезонность: какой месяц года обычно дороже среднего */
function cardSeason(){
  var byM={},cnt={};D.tx.forEach(function(x){if(!isExp(x))return;var mk=mkOf(x.date);byM[mk]=(byM[mk]||0)+x.amount;cnt[mk]=(cnt[mk]||0)+1});
  var cur=mkOf(today()),full=Object.keys(byM).filter(function(mk){return mk<cur&&cnt[mk]>=10});if(full.length<12)return '';
  var avg=full.reduce(function(s,mk){return s+byM[mk]},0)/full.length,sum=[0,0,0,0,0,0,0,0,0,0,0,0],n=[0,0,0,0,0,0,0,0,0,0,0,0];
  full.forEach(function(mk){var m=+mk.slice(5)-1;sum[m]+=byM[mk];n[m]++});
  var idx=sum.map(function(s,i){return n[i]?Math.round((s/n[i]/avg-1)*100):0}),order=idx.map(function(v,i){return i}).filter(function(i){return n[i]}).sort(function(a,b){return idx[b]-idx[a]});
  var hi=order.slice(0,2).filter(function(i){return idx[i]>5}),lo=order.slice(-2).filter(function(i){return idx[i]<-5});
  return card('Сезонность','Насколько каждый месяц года обычно дороже или дешевле вашего среднего месяца ('+fmt(avg)+'). По '+full.length+' '+plural(full.length,'месяцу','месяцам','месяцам')+' с 10+ расходами.'+(hi.length?' Обычно дорогие: <b style="color:var(--text)">'+hi.map(function(i){return MON[i].toLowerCase()}).join(', ')+'</b>.':'')+(lo.length?' Обычно экономные: <b style="color:var(--text)">'+lo.map(function(i){return MON[i].toLowerCase()}).join(', ')+'</b>.':''),
    '<div class="mt">'+pnBars({vals:idx,labels:MONS,color:function(v){return v>0?'var(--neg)':'var(--pos)'},lab:function(v){return (v>0?'+':v<0?'−':'')+Math.abs(v)+'%'},tips:idx.map(function(v,i){return MON[i]+(n[i]?'\n'+(v>0?'+':v<0?'−':'')+Math.abs(v)+'% к среднему\nв среднем '+fmt(sum[i]/n[i])+' ('+n[i]+' '+plural(n[i],'год','года','лет')+')':'\nнет данных')})})+'</div>');
}

/* 6. покупки по размеру: доля покупок и доля денег */
function cardSizes(list){
  if(list.length<5)return '';
  var B=[[0,30000,'до 30 тыс.'],[30000,100000,'30–100 тыс.'],[100000,300000,'100–300 тыс.'],[300000,1000000,'300 тыс. – 1 млн'],[1000000,Infinity,'больше 1 млн']],tot=0,n=list.length;
  var st=B.map(function(b){return{l:b[2],n:0,s:0}});list.forEach(function(x){tot+=x.amount;for(var i=0;i<B.length;i++)if(x.amount>=B[i][0]&&x.amount<B[i][1]){st[i].n++;st[i].s+=x.amount;break}});
  var big=st[3].s+st[4].s,bigN=st[3].n+st[4].n;
  return card('Покупки по размеру',(bigN?'Покупки от 300 тыс. — <b style="color:var(--text)">'+pct(bigN,n)+'%</b> по числу, но <b style="color:var(--text)">'+pct(big,tot)+'%</b> денег.':'Сколько покупок каждого размера и какую долю денег они забирают.'),
    '<div class="mt">'+st.filter(function(x){return x.n}).map(function(x){var pn=x.n/n*100,ps=x.s/tot*100;
      return '<div class="szrow" data-tip="'+esc(x.l+'\n'+x.n+' '+plural(x.n,'покупка','покупки','покупок')+' · '+fmt(x.s)+' сум')+'"><div class="szl"><b>'+x.l+'</b><span>'+x.n+' · '+fmtK(x.s)+'</span></div><div class="szb"><div class="hbar"><i style="width:'+pn.toFixed(1)+'%;background:var(--other)"></i></div><div class="hbar"><i style="width:'+ps.toFixed(1)+'%;background:var(--exp)"></i></div></div><div class="szp"><span>'+Math.round(pn)+'%</span><b>'+Math.round(ps)+'%</b></div></div>'}).join('')+'</div>'+
    legend([{name:'доля покупок',color:'var(--other)'},{name:'доля денег',color:'var(--exp)'}]));
}

/* 10. Парето: сколько мест и категорий дают 80 % расходов */
function cardPareto(list){
  var pl={},ct={},tot=0,all=0;list.forEach(function(x){all+=x.amount;var c=topId(x.cat);ct[c]=(ct[c]||0)+x.amount;var k=placeKey(x);if(!k)return;tot+=x.amount;if(!pl[k])pl[k]={n:placeName(x),s:0};pl[k].s+=x.amount});
  var ps=Object.keys(pl).map(function(k){return pl[k]}).sort(function(a,b){return b.s-a.s});if(ps.length<5||!tot)return '';
  function k80(arr,T){var a=0;for(var i=0;i<arr.length;i++){a+=arr[i];if(a>=T*0.8)return i+1}return arr.length}
  var kp=k80(ps.map(function(x){return x.s}),tot),cs=Object.keys(ct).map(function(k){return ct[k]}).sort(function(a,b){return b-a}),kc=k80(cs,all);
  var acc=0,cum=ps.map(function(x){acc+=x.s;return acc/tot*100}),N=ps.length;
  var W=340,H=150,L=30,T=10,B=22,xs=function(i){return L+(N<2?0:(W-L-8)*i/(N-1))},ys=function(v){return T+(H-T-B)*(1-v/100)},d='',g='';
  [0,50,80,100].forEach(function(v){g+='<line x1="'+L+'" x2="'+(W-8)+'" y1="'+ys(v)+'" y2="'+ys(v)+'" stroke="var(--'+(v===80?'axis':'grid')+')"'+(v===80?' stroke-dasharray="4 4"':'')+'/><text x="'+(L-5)+'" y="'+(ys(v)+3)+'" text-anchor="end">'+v+'%</text>'});
  cum.forEach(function(v,i){d+=(i?'L':'M')+xs(i).toFixed(1)+' '+ys(v).toFixed(1)});
  g+='<path d="'+d+'" fill="none" stroke="var(--exp)" stroke-width="2"/><circle cx="'+xs(kp-1)+'" cy="'+ys(cum[kp-1])+'" r="4.5" fill="var(--exp)" stroke="var(--card)" stroke-width="2"/>';
  g+='<text x="'+L+'" y="'+(H-6)+'">1</text><text x="'+(W-8)+'" y="'+(H-6)+'" text-anchor="end">'+N+' '+plural(N,'место','места','мест')+'</text>';
  cum.forEach(function(v,i){var w=(W-L-8)/Math.max(1,N-1);g+='<rect x="'+(xs(i)-w/2)+'" y="'+T+'" width="'+w+'" height="'+(H-T-B)+'" fill="transparent" data-tip="'+esc((i+1)+'. '+ps[i].n+'\n'+fmt(ps[i].s)+' · вместе с предыдущими '+Math.round(v)+'%')+'"/>'});
  return card('Где уходят 80% денег','<b style="color:var(--text)">'+kp+' '+plural(kp,'место','места','мест')+' из '+N+'</b> ('+pct(kp,N)+'%) дают 80% трат по местам, <b style="color:var(--text)">'+kc+' '+plural(kc,'категория','категории','категорий')+' из '+cs.length+'</b> — 80% всех расходов. Линия — накопленная доля, места от самого затратного.'+(all>tot?' Траты без заметки и магазина ('+pct(all-tot,all)+'%) в места не входят.':''),
    '<div class="mt"><svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img">'+g+'</svg></div><div class="mt">'+ps.slice(0,kp>6?6:kp).map(function(x,i){return '<div class="trow"><div class="tn"><b>'+(i+1)+'. '+esc(x.n)+'</b></div><div class="tv">'+fmt(x.s)+'<span class="muted">'+Math.round(cum[i])+'% накоплено</span></div></div>'}).join('')+'</div>');
}

/* 11. частота: как часто вы ходите в одни и те же места (90 дней до конца периода) */
function cardFreq(rg){
  var t=today(),to=rg.to<t?rg.to:t,from=addDays(to,-89),g={},days={};
  D.tx.forEach(function(x){if(!isExp(x)||x.date<from||x.date>to)return;days[x.date]=1;var k=placeKey(x);if(!k)return;var o=g[k]||(g[k]={n:placeName(x),d:{},s:0});o.d[x.date]=1;o.s+=x.amount});
  var rows=Object.keys(g).map(function(k){var o=g[k],ds=Object.keys(o.d).sort(),iv=[];for(var i=1;i<ds.length;i++)iv.push(diff(ds[i-1],ds[i]));return{n:o.n,c:ds.length,iv:median(iv),last:ds[ds.length-1],s:o.s}}).filter(function(r){return r.c>=3}).sort(function(a,b){return b.c-a.c}).slice(0,8);
  var dn=Object.keys(days).length;if(!rows.length&&!dn)return '';
  return card('Как часто','За 90 дней по '+shortDate(to)+': траты были в <b style="color:var(--text)">'+dn+' '+plural(dn,'день','дня','дней')+'</b> — в среднем '+String(Math.round(dn/90*7*10)/10).replace('.',',')+' '+plural(Math.round(dn/90*7),'день','дня','дней')+' в неделю.',
    rows.length?'<div class="mt">'+rows.map(function(r){var ago=diff(r.last,to),w=Math.round(r.c/90*7*10)/10;return '<div class="trow"><div class="tn"><b>'+esc(r.n)+'</b><span>'+(r.iv<=1?'почти каждый день':'обычно раз в '+Math.round(r.iv)+' '+plural(Math.round(r.iv),'день','дня','дней'))+' · последний раз '+(ago===0?'сегодня':ago===1?'вчера':ago+' '+plural(ago,'день','дня','дней')+' назад')+'</span></div><div class="tv">'+r.c+' '+plural(r.c,'раз','раза','раз')+'<span class="muted">'+String(w).replace('.',',')+' в неделю</span></div></div>'}).join('')+'</div>':'');
}

/* 12. как вносятся траты */
function txSrc(x){if(x.src===NT_SRC)return 'nt';if(x.src&&x.src!=='Apple Pay')return 'rc';if(x.mer||x.src==='Apple Pay')return 'ap';if(String(x.id).indexOf('mm:')===0)return 'mm';return 'hand'}
function cardSources(list){
  if(list.length<3)return '';
  var S={ap:['Apple Pay','var(--s1)'],nt:['Уведомления банка','var(--s2)'],rc:['Чеки','var(--s4)'],hand:['Вручную','var(--s3)'],mm:['Из «Умного счёта»','var(--other)']},st={},tot=0;
  list.forEach(function(x){var k=txSrc(x);if(!st[k])st[k]={n:0,s:0};st[k].n++;st[k].s+=x.amount;tot+=x.amount});
  var keys=['ap','nt','rc','hand','mm'].filter(function(k){return st[k]}),auto=(st.ap?st.ap.n:0)+(st.nt?st.nt.n:0)+(st.rc?st.rc.n:0);
  return card('Как вносятся траты','Автоматически ('+(ANDROID?'уведомления банка':'Apple Pay')+' и чеки) — <b style="color:var(--text)">'+pct(auto,list.length)+'%</b> покупок.',
    '<div class="split mt" style="height:14px">'+keys.map(function(k){return '<i style="width:'+(st[k].n/list.length*100).toFixed(1)+'%;background:'+S[k][1]+'"></i>'}).join('')+'</div>'+
    '<div class="mt">'+keys.map(function(k){return '<div class="trow"><div class="tn"><b><i class="rdot" style="background:'+S[k][1]+'"></i>'+S[k][0]+'</b><span>'+st[k].n+' '+plural(st[k].n,'покупка','покупки','покупок')+' · '+pct(st[k].n,list.length)+'%</span></div><div class="tv">'+fmt(st[k].s)+'<span class="muted">'+pct(st[k].s,tot)+'% денег</span></div></div>'}).join('')+'</div>');
}

/* 13. тепловая карта года: каждый день — клетка, недели — столбцы */
function cardHeatYear(rg){
  var y=+rg.from.slice(0,4),from=y+'-01-01',to=y+'-12-31',t=today(),vals={},mx=0,all=[];
  for(var d=from;d<=to;d=addDays(d,1)){if(d>t)break;var v=dayExp(d);vals[d]=v;if(v)all.push(v)}
  if(all.length<10)return '';
  all.sort(function(a,b){return a-b});var q=[.2,.4,.6,.8].map(function(p){return all[Math.floor(p*(all.length-1))]}),lvl=function(v){if(!v)return 0;for(var k=0;k<4;k++)if(v<=q[k])return k+1;return 5};
  var cs=10,gp=2,bw=7*(cs+gp),bh=6*(cs+gp)+14,cg=16,rg2=10,g='',act=0;
  for(var m=0;m<12;m++){var bx=(m%3)*(bw+cg),by=Math.floor(m/3)*(bh+rg2),f=y+'-'+pad(m+1)+'-01',n=dim(y,m+1),o=wdi(f);
    g+='<text x="'+bx+'" y="'+(by+9)+'" style="font-size:9px;font-weight:600;fill:var(--text)">'+MON[m]+'</text>';
    for(var dd=0;dd<n;dd++){var d2=addDays(f,dd),v=vals[d2],fut=v==null,pos=dd+o,x=bx+(pos%7)*(cs+gp),yy=by+14+Math.floor(pos/7)*(cs+gp);if(!fut&&v)act++;
      g+='<rect x="'+x+'" y="'+yy+'" width="'+cs+'" height="'+cs+'" rx="2" fill="var(--h'+(fut?0:lvl(v))+')"'+(fut?' opacity=".35"':'')+' data-tip="'+esc(longDate(d2)+'\n'+(fut?'ещё не наступил':v?fmt(v)+' сум':'без расходов'))+'"/>'}}
  var W=3*bw+2*cg,H=4*bh+3*rg2;
  return card('Год по дням','Каждая клетка — день, чем темнее, тем больше потрачено (по пятым долям ваших дней с тратами). Дней с тратами: '+act+'.',
    '<div class="mt"><svg class="chart" viewBox="0 0 '+W.toFixed(0)+' '+H.toFixed(0)+'" role="img">'+g+'</svg></div><div class="hscale">меньше <i style="background:var(--h1)"></i><i style="background:var(--h2)"></i><i style="background:var(--h3)"></i><i style="background:var(--h4)"></i><i style="background:var(--h5)"></i> больше</div>');
}

/* ================= settings ================= */
function navRow(act,title,sub){return '<button class="card navrow" data-act="'+act+'"><span><b>'+title+'</b><span class="small">'+sub+'</span></span>'+I.r+'</button>'}
function subTop(title){return '<div class="topbar" style="justify-content:flex-start"><button class="icon solid" data-act="set-back" aria-label="Назад">'+I.back+'</button><h1 style="margin-top:4px;font-size:26px">'+title+'</h1></div>'}
function apStatus(){var ap=D.ap;return !apBase()?'Не подключено':ap.err?'<span class="neg">Ошибка: '+esc(ap.err)+'</span>':ap.last?'<span class="pos">Подключено</span> · проверено '+(localDay(ap.last)===today()?'сегодня':shortDate(localDay(ap.last)))+' в '+hm(ap.last):'Ещё не проверено'}
function limitCard(){
  var st=D.limit,all=compute(),loc=locate(all,today()),p=loc.cur||loc.ended||all[all.length-1],mode=draft('lim-mode',st.mode);
  var tail=autoMode(st)?'следующий начнётся '+shortDate(addDays(p.end,1)):'после '+shortDate(p.end)+' новый период задашь на вкладке «Лимит»';
  function opt(m,inner){return '<div class="opt'+(mode===m?' on':'')+'" data-opt="'+m+'"><button class="radio" data-act="lim-mode" data-val="'+m+'" aria-label="Выбрать"><i></i></button><div class="optb">'+inner+'</div></div>'}
  return '<div class="card"><h3>Лимит</h3>'+
    '<div class="limhead"><b>'+range(p)+'</b> · '+p.N+' '+plural(p.N,'день','дня','дней')+'<span class="small">≈ '+fmt(p.limit/p.N)+' сум в день · '+tail+'</span></div>'+
    '<div class="row"><span>Сумма на период</span><input class="in" data-k="lim-sum" data-money inputmode="numeric" value="'+money('lim-sum',p.limit)+'"></div>'+
    '<div class="label mt2">Период</div>'+
    opt('month','<span data-act="lim-mode" data-val="month">Каждый месяц с</span><input class="in xs" data-mode="month" data-k="lim-day" inputmode="numeric" maxlength="2" value="'+esc(draft('lim-day',String(st.startDay||12)))+'"><span data-act="lim-mode" data-val="month">числа</span>')+
    opt('week','<span data-act="lim-mode" data-val="week">Каждую неделю, с понедельника по воскресенье</span>')+
    opt('custom','<span data-act="lim-mode" data-val="custom">Свои даты</span><span class="dates"><label>с <input class="in dt" type="date" data-mode="custom" data-k="lim-start" value="'+draft('lim-start',p.start)+'"></label><label>по <input class="in dt" type="date" data-mode="custom" data-k="lim-end" value="'+draft('lim-end',p.end)+'"></label></span>')+
    '<button class="btn block mt2" data-act="lim-save">Сохранить</button><p class="small">Лимит на день и остатки пересчитаются за весь текущий период.</p></div>'+
    '<div class="card" id="carry-card"><h3>Перенос и пустые дни</h3>'+limSw('noPlus','Переносить остатки между днями','Неистраченное прибавляется к следующим дням')+
    limSw('noMinus','Переносить недостаток между днями','Перерасход вычитается из следующих дней')+
    limSw('askEmpty','Дни без записей = 0','День без операций считается днём без расходов, «внести 0» не нужно')+
    '<p class="small">Применяется сразу. Перенос на следующую неделю или период включается на вкладке «Лимит» — отдельно для каждой недели. Если перенос остатков между днями выключен, остаток прошлой недели доступен только в первый день.</p></div>';
}
function limSw(k,title,sub){var on=!D.limit[k];return '<div class="row"><span>'+title+'<br><small>'+sub+'</small></span><button class="sw'+(on?' on':'')+'" data-act="lim-tog" data-val="'+k+'" aria-label="Вкл/выкл"></button></div>';
}
function viewAp(){
  var ap=D.ap,h=subTop(AP_T);
  h+=hereCard();
  h+='<div class="card"><p class="small" style="margin-top:0">'+(ANDROID?'Ваш сервер Cloudflare нужен для синхронизации с компьютером и уведомлений. Оплаты картой и Google Wallet записываются сами через приложение MacroDroid (ниже), чеки — кнопкой «Чек» или через «Поделиться» → «Бюджет». Знакомый магазин записывается в свою последнюю категорию, новый — ждёт выбора вверху вкладки «Операции».':'Оплаты телефоном сами попадают в расходы: команда iPhone отправляет их на твой сервер Cloudflare, приложение забирает при открытии. Знакомый магазин записывается в свою последнюю категорию, новый — ждёт выбора вверху вкладки «Операции».')+'</p>'+
    '<p class="small">Статус: '+apStatus()+'</p>'+
    '<div class="label mt">Адрес сервера</div><input class="in wide mt" data-k="ap-url" value="'+esc(draft('ap-url',ap.url||''))+'" placeholder="https://budget-pay.имя.workers.dev" autocomplete="off" autocapitalize="off" spellcheck="false">'+
    '<div class="btnrow mt"><button class="btn sm" data-act="ap-save">Сохранить</button>'+(apBase()?'<button class="btn sm ghost" data-act="ap-sync">Проверить</button>':'')+'</div>'+
    '<div class="label mt2">Ключ доступа</div><div class="row" style="border:0"><code class="key">'+esc(ap.key)+'</code></div>'+
    '<div class="btnrow"><button class="btn sm ghost" data-act="ap-copy">Скопировать</button><button class="btn sm ghost'+(UI.apKeyArm?' danger':'')+'" data-act="ap-newkey">'+(UI.apKeyArm?'Точно заменить?':'Новый ключ')+'</button></div>'+
    '<p class="small">'+(ANDROID?'Ключ защищает ваш сервер (заголовок X-Key).':'Ключ вставляется в команду iPhone (заголовок X-Key).')+' Никому его не показывай.</p></div>';
  if(ANDROID||!TOUCH)h+=ntGuide();
  h+=rcGuide();
  h+=apGuide();
  return wrap(h);
}
function rcGuide(){
  var open=UI.rcHelp!=null?UI.rcHelp:!D.rcSeen.length;
  if(ANDROID)return rcGuideAndroid(open);
  var h='<div class="card guide"><button class="navrow gtoggle" data-act="rc-help"><span><b>Чеки Payme, Paynet и налоговые</b><span class="small">Команда «В бюджет» + кнопка «Чек» · ~2 минуты</span></span>'+(open?I.down:I.r)+'</button>';
  if(!open)return h+'</div>';
  function st(t,b){return '<li><b>'+t+'</b>'+(b?'<div>'+b+'</div>':'')+'</li>'}
  h+='<p class="small">Скриншот чека → «Поделиться» → «В бюджет»: iPhone распознаёт текст и копирует его. Потом в «Операциях» нажмите кнопку <b>«Чек»</b> рядом с поиском — чек вставится из буфера. Сумма, дата и магазин берутся из чека; знакомый магазин записывается сам, новый ждёт категорию. Интернет и сервер для этого не нужны.</p>';
  h+='<ol class="steps">'+
    st('«Команды» → «+»','Назовите команду «В бюджет».')+
    st('«ⓘ» → включите «На странице экспорта»','Это показ в меню «Поделиться».')+
    st('Действие «Извлечь текст из изображения»','Поиск «текст из изображения». На входе — «Входные данные команды».')+
    st('Действие «Скопировать в буфер обмена»','Поиск «буфер». На входе — «Текст с изображения» (подставится сам).')+
    st('По желанию — «Показать уведомление»','Текст «Чек скопирован — откройте Бюджет → кнопка Чек».')+
    st('Как пользоваться','Скриншот чека → нажмите на миниатюру → «Поделиться» → «В бюджет» → откройте «Мой бюджет» → «Операции» → кнопка «Чек» → «Вставить».')+
    '</ol><p class="small">У Paynet и оплат через агрегаторы в чеке нет названия магазина — он запоминается по терминалу или ИНН, название можно вписать в «Заметку». Один и тот же чек дважды не запишется.</p>';
  return h+'</div>';
}
/* версия 17.10: автоввод оплат на Android — MacroDroid ловит уведомление банка / Google Wallet / СМС и шлёт его на сервер (POST /notif) */
function ntUrl(){return apBase()+'/notif?key='+encodeURIComponent(D.ap.key)}
function ntGuide(){
  var on=!!(apBase()&&D.ap.key),log=ntGet(),open=UI.ntHelp!=null?UI.ntHelp:!log.length;
  var h='<div class="card guide"><button class="navrow gtoggle" data-act="nt-help"><span><b>Оплаты картой и Google Wallet</b><span class="small">Приложение MacroDroid · ~5 минут'+(log.length?' · получено: '+log.length:'')+'</span></span>'+(open?I.down:I.r)+'</button>';
  if(!open)return h+'</div>';
  function st(t,b){return '<li><b>'+t+'</b>'+(b?'<div>'+b+'</div>':'')+'</li>'}
  h+='<p class="small">Банк (Uzum, TBC, Payme, Click, Humo, Uzcard…), Google Wallet или СМС присылают уведомление об оплате — MacroDroid пересылает его на ваш сервер, «Бюджет» достаёт сумму и магазин. Знакомый магазин записывается сам, новый ждёт категорию вверху «Операций». Приход денег, коды и отказы пропускаются.</p>';
  if(!on)return h+'<p class="small"><b>Сначала подключите сервер</b> (карточка выше), потом вернитесь сюда.</p></div>';
  h+='<div class="label mt">Адрес для MacroDroid (в нём ваш ключ — никому не показывайте)</div><div class="copyrow"><code style="word-break:break-all">'+esc(ntUrl())+'</code></div>'+
    '<div class="btnrow"><button class="btn sm" data-act="nt-copy">Скопировать адрес</button><button class="btn sm ghost" data-act="nt-test">Отправить тест</button></div>';
  h+='<ol class="steps">'+
    st('Установите MacroDroid','Google Play → «MacroDroid» → «Установить». Бесплатной версии хватает (нужен 1 макрос).')+
    st('«Добавить макрос»','Название — «Бюджет».')+
    st('Триггер: «Уведомление»','Красный «+» → поиск «Уведомление» (Notification) → «Уведомление получено». Выберите «Выбрать приложения» и отметьте приложение банка, Google Wallet и «Сообщения» (если банк шлёт СМС). Содержимое — «Любое». Включите «Игнорировать постоянные» и «Предотвращать повторные срабатывания». MacroDroid попросит доступ к уведомлениям — разрешите.<div class="mt">Не знаете, какое приложение присылает оплату? Выберите «Любое приложение», а в содержимом — «Содержит» и впишите <code>UZS</code> (или <code>сум</code>, как пишет ваш банк).</div>')+
    st('Действие: «HTTP-запрос»','Синий «+» → поиск «HTTP» → «HTTP-запрос» (HTTP Request). Метод — <b>POST</b>. URL — вставьте скопированный адрес.')+
    st('Тело запроса','Включите «Тело» (Content body), тип — <code>text/plain</code>. В тексте три строки, каждую вставьте кнопкой «…» (магический текст): «Название приложения», «Заголовок уведомления», «Текст уведомления». Должно получиться три строки (после каждой — Enter):<div class="copyrow"><code>{not_app_name}<br>{not_title}<br>{notification}</code></div><div class="mt">Кнопка «Тест» в самом MacroDroid отправляет пустой шаблон без данных уведомления — в списке ниже он будет «пропущен», это нормально.</div>')+
    st('Сохраните макрос','Галочка внизу. Ограничения не нужны.')+
    st('Разрешите работу в фоне','Настройки телефона → Приложения → MacroDroid → Батарея → «Без ограничений». Иначе телефон может «усыпить» MacroDroid.')+
    st('Проверка','Нажмите «Отправить тест» выше — через несколько секунд в «Операциях» появится тестовая оплата 1 000 сум (удалите её). Потом оплатите что-нибудь картой и откройте «Бюджет».<div class="mt">Не пришло? MacroDroid → ☰ → «Системный журнал»: после оплаты там должен быть запуск макроса <b>без</b> слов «TESTING MACRO». Если его нет — MacroDroid не видит уведомление: проверьте доступ к уведомлениям и выбранное приложение в триггере.</div>')+
    '</ol>';
  if(log.length)h+='<div class="label mt2">Последние уведомления на этом устройстве</div>'+log.slice().reverse().map(function(x){
    return '<div class="row" style="align-items:flex-start"><span style="min-width:0"><small>'+shortDate(localDay(x.t))+', '+hm(x.t)+' · '+(x.s?'<span class="neg">пропущено: '+esc(x.s)+'</span>':esc(x.m))+'</small><br><small class="muted" style="word-break:break-word">'+esc(x.x.replace(/\n/g,' · '))+'</small>'+(x.s&&x.x&&x.s.indexOf('тест')<0?'<br><button class="btn sm ghost mt" data-act="nt-retry" data-t="'+x.t+'">Разобрать снова</button>':'')+'</span><b>'+(x.a?fmt(x.a):'—')+'</b></div>'}).join('')+
    '<p class="small">Сумма или магазин разобрались неправильно? Исправьте операцию вручную — магазин и категория запомнятся.</p>';
  h+='<div class="btnrow mt"><button class="btn sm ghost" data-act="nt-slog">'+(UI.ntSlog?'Обновить журнал сервера':'Журнал сервера')+'</button></div>';
  if(UI.ntSlog)h+=ntSlogHtml(UI.ntSlog,log);
  return h+'</div>';
}
/* журнал сервера (последние 40 событий): пришло ли уведомление и какое устройство его забрало */
var DEV_NAME={android:'телефон Android',iphone:'iPhone',pc:'компьютер'};
function ntSlogHtml(j,log){
  if(j.err)return '<p class="small neg">'+esc(j.err)+'</p>';
  var mine={},by={},rows=[];log.forEach(function(x){if(x.id)mine[x.id]=1});
  j.items.forEach(function(e){if(e.ev==='ack'&&e.nids)e.nids.forEach(function(id){by[id]=e.d})});
  j.items.slice().reverse().forEach(function(e){
    var w=shortDate(localDay(e.t))+', '+hm(e.t),s;
    if(e.ev==='notif')s='Пришло уведомление'+(e.sum?' · ≈ '+fmt(e.sum)+' сум':'')+' · '+(mine[e.id]?'разобрано на этом устройстве':by[e.id]?'забрал '+esc(DEV_NAME[by[e.id]]||'другое устройство'):e.queued?'<span class="neg">ждёт на сервере</span>':'забрано');
    else if(e.ev==='notif-empty')s='<span class="neg">Пустой запрос от MacroDroid</span>';
    else if(e.ev==='ack'&&e.nids)s='Забрал уведомлений: '+e.nids.length+' · '+esc(DEV_NAME[e.d]||'старая версия приложения');
    else if(e.ev==='denied')s='<span class="neg">Отказ: '+esc(e.note||'')+'</span>';
    else return;
    rows.push('<div class="row"><small style="white-space:nowrap">'+w+'</small><small style="text-align:right">'+s+'</small></div>')});
  return '<div class="label mt2">Журнал сервера</div>'+(rows.length?rows.join(''):'<p class="small">Уведомлений в журнале нет — значит, MacroDroid до сервера не дошёл.</p>')+
    '<p class="small">Если уведомление забрало другое устройство, ищите оплату там: «Операции» и «Ждут категорию», или «Последние уведомления» на нём. Обновите приложение на всех устройствах.</p>';
}
/* Android: команды «В бюджет» нет — текст чека приходит через «Поделиться» (share_target в манифесте) или из буфера */
function rcGuideAndroid(open){
  var h='<div class="card guide"><button class="navrow gtoggle" data-act="rc-help"><span><b>Чеки Payme, Paynet и налоговые</b><span class="small">«Поделиться» → «Бюджет» или кнопка «Чек»</span></span>'+(open?I.down:I.r)+'</button>';
  if(!open)return h+'</div>';
  function st(t,b){return '<li><b>'+t+'</b>'+(b?'<div>'+b+'</div>':'')+'</li>'}
  h+='<p class="small">Сумма, дата и магазин берутся из текста чека; знакомый магазин записывается сам, новый ждёт категорию. Интернет и сервер для этого не нужны.</p>';
  h+='<ol class="steps">'+
    st('Установите приложение',isStandalone()?'Уже установлено.':'«Настройки» → «Установка на телефон». Без установки «Бюджета» нет в меню «Поделиться».')+
    st('Чек текстом','В Payme, Click, СМС банка или в браузере выделите текст чека → «Поделиться» → «Бюджет». Чек запишется сразу.')+
    st('Чек скриншотом','Откройте скриншот → Google Объектив (Lens) → «Текст» → «Выбрать всё» → «Копировать». Потом в «Бюджете» → «Операции» → кнопка <b>«Чек»</b>.')+
    '</ol><p class="small">Первый раз Chrome спросит разрешение на доступ к буферу обмена — разрешите. У Paynet и оплат через агрегаторы в чеке нет названия магазина — он запоминается по терминалу или ИНН, название можно вписать в «Заметку». Один и тот же чек дважды не запишется.</p>';
  return h+'</div>';
}
function apGuide(){
  var open=UI.apHelp!=null?UI.apHelp:!apBase()||!D.ap.last,url=apBase(),add=url?url+'/add':'адрес сервера + /add';
  var h='<div class="card guide"><button class="navrow gtoggle" data-act="ap-help"><span><b>Как подключить</b><span class="small">'+(ANDROID?'Сервер Cloudflare · ~10 минут':'Сервер Cloudflare и команда iPhone (iOS 26) · ~15 минут')+'</span></span>'+(open?I.down:I.r)+'</button>';
  if(!open)return h+'</div>';
  function st(t,body){return '<li><b>'+t+'</b>'+(body?'<div>'+body+'</div>':'')+'</li>'}
  h+='<p class="small">'+(ANDROID?'Нужно один раз. Сервер бесплатный: через него работают синхронизация с компьютером и уведомления.':'Нужно один раз. Сервер бесплатный: он принимает оплаты от iPhone и хранит их, пока приложение их не заберёт.')+'</p>';
  h+='<div class="label mt2">Шаг 1. Сервер Cloudflare</div><ol class="steps">'+
    st('Зарегистрируйся','<a href="https://dash.cloudflare.com/sign-up" target="_blank" rel="noopener">dash.cloudflare.com</a> — бесплатный тариф, нужна только почта. Удобнее делать с компьютера, но в '+(ANDROID?'Chrome':'Safari')+' тоже работает.')+
    st('Создай хранилище','Слева «Storage &amp; Databases» → «Workers KV» → «Create». Имя: <code>budget-queue</code>.')+
    st('Создай сервер','«Workers &amp; Pages» → «Create» → «Start with Hello World» → имя, например <code>budget-pay</code> → «Deploy».')+
    st('Вставь код сервера','<button class="btn sm ghost mt" data-act="ap-code">Скопировать код сервера</button><div class="mt">Затем «Edit code» → удали всё, что там есть → вставь → «Deploy».</div>')+
    st('Подключи хранилище к серверу','Открой сервер → «Settings» → «Bindings» → «Add» → «KV namespace». Variable name: <code>QUEUE</code>, namespace: <code>budget-queue</code> → «Add binding» / «Deploy».')+
    st('Скопируй адрес сервера','Он на странице сервера, вида <code>https://budget-pay.имя.workers.dev</code>.')+
    st('Вставь адрес выше и нажми «Сохранить»','Сделай это сразу: сервер запоминает ключ первого подключившегося приложения и дальше принимает только его. Статус станет «Подключено».')+
    '</ol>';
  if(ANDROID)return h+'</div>';
  h+='<div class="label mt2">Шаг 2. Команда на iPhone (iOS 26)</div><ol class="steps">'+
    st('Открой «Команды» → «Автоматизация» → «+»','Выбери «Транзакция».')+
    st('Настрой триггер','«Когда я касаюсь» — отметь свою карту. «Категории» и «Продавец» оставь «Любой». Включи «Запускать сразу», «Уведомлять при запуске» — выключи. → «Далее» → «Новая пустая автоматизация».')+
    st('Добавь действие «Получить содержимое URL»','«Добавить действие» → в поиске «URL». Нажми на синее «URL» и вставь:<div class="copyrow"><code>'+esc(add)+'</code>'+(url?'<button class="btn sm ghost" data-act="ap-copyurl">Скопировать</button>':'')+'</div>')+
    st('Раскрой параметры стрелкой «›»','«Метод» → <b>POST</b>.')+
    st('Заголовки','«Добавить новый заголовок»: ключ <code>X-Key</code>, текст — ключ доступа выше (кнопка «Скопировать»).')+
    st('Тело запроса → JSON','«Добавить новое поле» → «Текст»: ключ <code>amount</code>, значение — переменная «Ввод команды» → свойство «Сумма».<br>Ещё одно поле «Текст»: ключ <code>merchant</code>, значение — «Ввод команды» → «Продавец».')+
    st('«Готово»','Проверь: <code>amount</code>, <code>merchant</code>, <code>X-Key</code> — латиницей; в полях цветные плашки-переменные, а не обычный текст.')+
    '</ol>';
  h+='<div class="label mt2">Шаг 3. Проверка</div><p class="small">Оплати что-нибудь телефоном и открой приложение: платёж появится вверху вкладки «Операции». Выбери категорию — следующие оплаты в этом магазине запишутся сами.</p>'+
    '<p class="small">Не пришло? «Команды» → «Автоматизация» → твоя автоматизация: там видно, запускалась ли она. Статус «Нет связи с сервером» — проверь интернет или VPN: некоторые сети блокируют адреса workers.dev.</p>';
  return h+'</div>';
}
function viewPinSet(){
  var h=subTop('Пароль');
  if(!SEC.pin){
    h+='<div class="card"><p class="small" style="margin-top:0">Пароль из 4 цифр закрывает приложение при запуске и после того, как оно было свёрнуто дольше 4 минут. Им же подтверждается удаление всех данных, восстановление из копии и импорт.</p>'+
      '<p class="small">Понадобится и пароль восстановления: он нужен, если забудешь основной. Других способов войти нет.</p><button class="btn block mt2" data-act="pin-on">Включить пароль</button></div>';
    return wrap(h);
  }
  h+='<div class="card"><div class="row" style="border:0;padding-top:0"><span>Пароль</span><b class="pos">Включён</b></div>'+
    '<button class="btn ghost block mt" data-act="pin-change">Изменить пароль</button>'+
    '<button class="btn ghost block mt" data-act="rec-change">Изменить пароль восстановления</button></div>';
  if(fidAvail())h+='<div class="card"><div class="row" style="border:0;padding:0"><span>Вход по '+(ANDROID?'отпечатку':BIO)+'<br><small>Пароль из 4 цифр останется запасным</small></span><button class="sw'+(SEC.fid?' on':'')+'" data-act="fid-toggle" aria-label="'+BIO+'"></button></div></div>';
  h+='<button class="btn ghost block danger" data-act="pin-off">Выключить пароль</button>';
  return wrap(h);
}
function viewImp(){var h=subTop('Импорт');
  h+='<div class="card"><p class="small">Выбери свежий файл резервной копии (.mmbak). Операции и категории заменятся данными из файла, настройки лимита останутся.'+(D.importedAt?' Последний импорт: '+shortDate(D.importedAt)+'.':'')+'</p><label class="btn ghost block mt filebtn">Выбрать файл .mmbak<input type="file" data-file="mm" hidden></label>'+(UI.pendingKind==='mm'?pendingBox():'')+'</div>';
  return wrap(h);
}
function viewBak(){var h=subTop('Резервная копия');
  h+='<div class="card"><p class="small">'+(ANDROID?'Данные хранятся только на этом телефоне. Если удалить приложение или очистить данные Chrome, они пропадут — сохраняй копию: файл попадёт в «Загрузки», его можно переложить на Google Диск.':TOUCH?'Данные хранятся только на этом телефоне. Если удалить иконку приложения, они пропадут — сохраняй копию в «Файлы» или iCloud Drive.':'Данные хранятся только в этом браузере на этом компьютере — отдельно от телефона. Если очистить данные сайта, они пропадут — сохраняй копию в файл. Перенести данные с телефона: сохраните копию там и восстановите её здесь.')+'</p><p class="small">'+(D.lastBackup?'Последняя копия: '+longDate(D.lastBackup):'Копию ещё не сохраняли.')+'</p>'+
    '<button class="btn block mt" data-act="export">Сохранить копию</button><label class="btn ghost block mt filebtn">Восстановить из файла<input type="file" accept="application/json,.json,text/plain" data-file="backup" hidden></label>'+(UI.pendingKind==='backup'?pendingBox():'')+'</div>';
  return wrap(h);
}
function viewLim(){var h=subTop('Лимит');
  h+=D.limit?limitCard():'<p class="sub">Задай сумму на период — приложение посчитает лимит на каждый день.</p>'+viewLimitSetup();
  return wrap(h);
}
function viewSettings(){
  if(UI.setView==='cats')return viewCats();
  if(UI.setView==='pgs')return viewPgSet();
  if(UI.setView==='lim')return viewLim();
  if(UI.setView==='nx')return viewNX();
  if(UI.setView==='res')return viewReserve();
  if(UI.setView==='notif')return viewNotif();
  if(UI.setView==='widget')return viewWidget();
  if(UI.setView==='stats')return viewStatsAdmin();
  if(UI.setView==='imp')return viewImp();
  if(UI.setView==='bak')return viewBak();
  if(UI.setView==='trim')return viewTrim();
  if(UI.setView==='ap')return viewAp();
  if(UI.setView==='sync')return viewSync();
  if(UI.setView==='pin')return viewPinSet();
  var h='<h1>Настройки</h1><p class="sub">&nbsp;</p><div class="navgrid">';
  if(UI.upd){var rel=(UI.upd.releases||[]).filter(function(r){return vcmp(r.v,APP_VERSION)>0});
    h+='<div class="card upd"><h3>Доступно обновление · версия '+UI.upd.version+'</h3><p class="small">Сейчас установлена версия '+APP_VERSION+'.</p>'+
      rel.map(function(r){return '<div class="label mt">Версия '+r.v+(r.date?' · '+shortDate(r.date):'')+'</div><ul class="notes">'+(r.notes||[]).map(function(n){return '<li>'+esc(n)+'</li>'}).join('')+'</ul>'}).join('')+
      '<button class="btn block mt" data-act="do-update"'+(UI.updating?' disabled':'')+'>'+(UI.updating?'Обновляю…':'Обновить')+'</button><p class="small">Данные не пропадут.</p></div>';
  }
  var ex=tops('exp'),inL=ex.filter(function(c){return !c.nl}).length,lp=null;
  if(D.limit){var la=compute(),ll=locate(la,today());lp=ll.cur||ll.ended||la[la.length-1]}
  h+=navRow('open-lim','Лимит',lp?range(lp)+' · '+fmt(lp.limit)+' сум':'Не настроен');
  var RS=reserve();
  h+=navRow('open-cats','Категории','В лимите '+inL+' из '+ex.length+' категорий расходов');
  h+=navRow('open-pgs','Вкладки расходов','Ежедневные '+pgList('d').length+' · еженедельные '+pgList('w').length+' · ежемесячные '+pgList('m').length);
  h+=navRow('open-res','Запас и цели',fmt(RS.total)+' сум'+(RS.inv>0?' · в инвестициях '+fmt(RS.inv):'')+(D.goals.length?' · целей: '+D.goals.length:''));
  h+=navRow('open-debts','Долги',dbStatus());
  h+=navRow('open-ap',AP_T,apStatus());
  h+=navRow('open-sync','Синхронизация',syStatus());
  h+=navRow('open-notif','Уведомления',puStatus());
  if(!ANDROID)h+=navRow('open-widget','Виджет',!apBase()?'Нужен подключённый Apple Pay':D.ap.ws?'Сводка обновлена '+hm(D.ap.ws):'Кольцо лимита и категории');
  h+=navRow('open-pin','Пароль',SEC.pin?'<span class="pos">Включён</span>'+(SEC.fid?' · '+BIO:''):'Выключен');
  if(!isStandalone()){if(UI.pwa)h+='<div class="card"><h3>Установка на '+(TOUCH?'телефон':'компьютер')+'</h3><p class="small">'+(TOUCH?'Иконка появится на главном экране, приложение откроется без адресной строки и будет в меню «Поделиться» для чеков.':'Приложение откроется в своём окне, с иконкой в меню «Пуск» и на панели задач.')+' Работает без интернета.</p><button class="btn mt" data-act="pwa-install">Установить</button></div>';
    else if(!TOUCH)h+='<div class="card"><h3>Установка на компьютер</h3><p class="small">В Chrome: значок установки справа в адресной строке или меню ⋮ → «Трансляция, сохранение и отправка» → «Установить страницу как приложение». Работает без интернета.</p></div>';
    else if(ANDROID)h+='<div class="card"><h3>Установка на телефон</h3><p class="small">В Chrome: меню ⋮ → «Добавить на главный экран» → «Установить». Дальше запускай с иконки — работает без интернета, а «Бюджет» появится в меню «Поделиться» для чеков.</p></div>';
    else h+='<div class="card"><h3>Установка на iPhone</h3><p class="small">Открой страницу в Safari → «Поделиться» → «На экран „Домой“». Дальше запускай с иконки — работает без интернета.</p></div>'}
  h+=navRow('open-imp','Импорт из «Умного счёта»',D.importedAt?'Последний импорт: '+shortDate(D.importedAt):'Перенести операции из файла .mmbak');
  h+=navRow('open-trim','Удалить старые операции','Оставить данные только с нужной даты');
  h+=navRow('open-bak','Резервная копия',D.lastBackup?'Последняя копия: '+shortDate(D.lastBackup):'<span class="neg">Копию ещё не сохраняли</span>');
  h+='</div><button class="btn ghost block danger" data-act="reset">'+(UI.resetArm?'Точно удалить всё? Нажми ещё раз':'Удалить все данные')+'</button>';
  h+='<p class="small vline" data-act="ver-tap">Версия '+APP_VERSION+'</p>'+(statsOn()?'<p class="small vline" style="margin-top:2px">Приложение анонимно считает число установок — без ваших данных.</p>':'');
  return wrap(h);
}
/* ================= удалить старые операции (версия 17.1) ================= */
/* Всё до даты cut: операции и отметки «0». Лимит по желанию начинается заново с cut: периоды до неё удаляются,
   период через дату обрезается (сумма — пропорционально дням), перенос с прошлых периодов обнуляется. */
function trimLimit(L,cut){if(!L)return L;var x=clone(L);x.periods=x.periods.filter(function(p){return p.end>=cut});if(!x.periods.length)return L;
  var f=x.periods[0];if(f.start<cut){var N=diff(f.start,f.end)+1,n=diff(cut,f.end)+1;f.limit=Math.round(f.limit*n/N);f.start=cut}x.initialCarry=0;return x}
function trimApply(cut,lim){dbFreeze(function(t){return t.date<cut});D.tx=D.tx.filter(function(t){return t.date>=cut});Object.keys(D.zero).forEach(function(d){if(d<cut)delete D.zero[d]});if(lim&&D.limit)D.limit=trimLimit(D.limit,cut);rebuild();persist()}
/* что изменится — считаем на копии данных и возвращаем всё как было */
function trimPlan(cut,lim){
  var old=D.tx.filter(function(t){return t.date<cut}),r={tx:old.length,ne:0,se:0,ni:0,si:0,first:null,last:null,left:D.tx.length-old.length,z:Object.keys(D.zero).filter(function(d){return d<cut}).length};
  old.forEach(function(t){if(isExp(t)){r.ne++;r.se+=t.amount}else if(isInc(t)){r.ni++;r.si+=t.amount}if(!r.first||t.date<r.first)r.first=t.date;if(!r.last||t.date>r.last)r.last=t.date});
  var t=today(),carry=function(){if(!D.limit)return null;var l=locate(compute(),t).cur;return l?{c:l.rows[diff(l.start,t)].carry,p:l}:null};
  r.res0=reserve().total;r.c0=carry();
  var sv=D,sl=D.limit;D=Object.assign({},D,{tx:D.tx.filter(function(x){return x.date>=cut}),zero:{},limit:lim&&D.limit?trimLimit(D.limit,cut):D.limit});
  Object.keys(sv.zero).forEach(function(d){if(d>=cut)D.zero[d]=1});
  try{rebuild();r.res1=reserve().total;r.c1=carry();r.per=D.limit&&D.limit.periods[0]}finally{D=sv;rebuild()}
  if(lim&&sl){r.drop=sl.periods.filter(function(p){return p.end<cut}).length;var f=sl.periods.filter(function(p){return p.end>=cut})[0];r.cutP=f&&f.start<cut?f:null}
  return r;
}
function viewTrim(){
  var h=subTop('Удалить старые операции'),cut=UI.d.trimDate||mkOf(today())+'-01',lim=UI.trimLim!==false,pl=isDate(cut)?trimPlan(cut,lim):null;
  h+='<div class="card"><div class="label">Удалить всё до</div><input type="date" class="in wide mt" data-k="trimDate" value="'+esc(cut)+'" max="'+today()+'"><p class="small">Останутся операции с '+(isDate(cut)?P(cut).d+' '+MONG[P(cut).m-1]+' '+P(cut).y:'—')+' и позже. Категории, цели, долги, память магазинов и настройки не трогаются.</p></div>';
  if(!pl)return wrap(h);
  if(!pl.tx)return wrap(h+'<div class="card"><p class="small" style="margin:0">До этой даты операций нет — удалять нечего.</p></div>');
  h+='<div class="card"><h3>Что удалится</h3><div class="mt">'+kv('Операций',String(pl.tx))+kv('Даты',fmtD(pl.first)+' – '+fmtD(pl.last))+kv('Расходов',pl.ne+' на '+fmt(pl.se))+kv('Доходов',pl.ni+' на '+fmt(pl.si))+(pl.z?kv('Отметок «расходов не было»',String(pl.z)):'')+kv('Останется операций',String(pl.left),'','total')+'</div></div>';
  if(D.limit){h+='<div class="card"><div class="row" style="border:0;padding:0"><span>Лимит начать заново с этой даты<br><small>'+(lim?'Периоды до '+shortDate(cut)+' удалятся'+(pl.cutP?', период '+range(pl.cutP)+' станет '+shortDate(cut)+' – '+shortDate(pl.cutP.end)+' (лимит '+fmt(pl.per.limit)+')':'')+', остатки и недостаток прошлых периодов обнулятся.':'Периоды останутся, но дни до '+shortDate(cut)+' станут «не внесены» — их лимит уйдёт в остатки.')+'</small></span><button class="sw'+(lim?' on':'')+'" data-act="trim-lim"></button></div>'+
      (pl.c0&&pl.c1?'<div class="mt">'+kv(pl.c0.c<0?'Сегодня недостаток':'Сегодня остатки',fmtS(pl.c0.c),cls(pl.c0.c))+kv('Станет',fmtS(pl.c1.c),cls(pl.c1.c),'total')+'</div>':'')+'</div>'}
  h+='<div class="card">'+kv('Запас сейчас',fmt(pl.res0))+kv('Станет',fmt(pl.res1),'','total')+'<p class="small">Запас считается по операциям, которые есть в приложении.</p></div>';
  if(SY&&SY.ek)h+='<div class="card warn"><p class="small" style="margin:0">Синхронизация включена — операции удалятся и на другом устройстве.</p></div>';
  h+='<div class="card"><p class="small" style="margin-top:0">Вернуть удалённое можно только из резервной копии. Сохраните её перед удалением.</p><button class="btn ghost block mt" data-act="export">Сохранить копию</button>'+
    '<button class="btn block mt" data-act="trim-go" style="background:var(--neg);color:#fff">'+(UI.trimArm?'Точно удалить '+pl.tx+'? Нажмите ещё раз':'Удалить '+pl.tx+' '+plural(pl.tx,'операцию','операции','операций'))+'</button></div>';
  return wrap(h);
}
/* ================= запас и цели ================= */
function reserve(){
  var incN=0,expN=0,out=0,back=0;
  D.tx.forEach(function(t){var x=isNX(t.cat),a=t.amount;if(t.type==='inc'){if(x)back+=a;else incN+=a}else{if(x)out+=a;else expN+=a}});
  var DB=dbTotals(),inv=Math.max(0,out-back),hand=incN-expN-(out-back)-DB.lent+DB.owed,total=hand+inv+DB.lent-DB.owed,saved=D.goals.reduce(function(a,g){return a+(g.saved||0)},0),mk=mkOf(today()),ms=[];
  for(var k=1;k<=6;k++){var r=mRange(addMonths(mk,-k)),v=sumExp(r.from,r.to);if(v>0)ms.push(v)}
  var avg=ms.length?ms.reduce(function(a,v){return a+v},0)/ms.length:0;
  return{hand:hand,inv:inv,lent:DB.lent,owed:DB.owed,total:total,saved:saved,free:hand-saved,avg:avg,months:avg?total/avg:null};
}
/* полоса и строки долгов в «Запасе» */
function resSplit(R){var H=Math.max(0,R.hand),tot=Math.max(1,H+R.inv+R.lent);if(!(R.inv>0||R.lent>0))return '';
  function seg(v,c){return v>0?'<i style="width:'+v/tot*100+'%;background:var('+c+')"></i>':''}
  return '<div class="split mt">'+seg(H,'--s3')+seg(R.inv,'--s7')+seg(R.lent,'--s4')+'</div>'}
function resDebts(R){return (R.lent?kv('<i class="lg-dot" style="background:var(--s4)"></i>Мне должны',fmt(R.lent)):'')+(R.owed?kv('<i class="lg-dot" style="background:var(--neg)"></i>Я должен <small class="muted">· вычитается</small>',fmt(-R.owed),'neg'):'')}
/* ================= долги (версия 17.17.9) ================= */
/* D.debts: [{id, dir:'out' (мне должны)|'in' (я должен), name, due, note, t}], движения — отдельными записями D.dops:
   [{id, debt, k:'give'|'back'|'off', date, amount, t}], чтобы возвраты с двух устройств не затирали друг друга при синхронизации.
   Движения — не операции: не доход, не расход, не в лимите; меняют только «на руках» / «мне должны» / «я должен».
   Списание и переплата — обычные операции (tx.debt = id, tx.dk = 'off'|'pct'): списание уменьшает долг, пока операция существует. */
function dbGet(id){return D.debts.filter(function(x){return x.id===id})[0]||null}
function dbEvents(to){
  var m={};D.debts.forEach(function(d){m[d.id]=[]});
  D.dops.forEach(function(o){if(m[o.debt]&&(!to||o.date<=to))m[o.debt].push({k:o.k,date:o.date,amount:o.amount,t:o.t,op:o.id})});
  D.tx.forEach(function(x){if(x.debt&&m[x.debt]&&(!to||x.date<=to))m[x.debt].push({k:x.dk,date:x.date,amount:x.amount,t:x.t,tx:x.id})});
  return m;
}
function dbSum(ev){var r={given:0,back:0,off:0,pct:0,last:null};ev.forEach(function(e){if(e.k==='give')r.given+=e.amount;else if(e.k==='back')r.back+=e.amount;else if(e.k==='off')r.off+=e.amount;else if(e.k==='pct')r.pct+=e.amount;if(!r.last||e.date>r.last)r.last=e.date});
  r.rest=r.given-r.back-r.off;return r}
/* остатки всех долгов на дату (без даты — сейчас) */
function dbTotals(to){var m=dbEvents(to),r={lent:0,owed:0};D.debts.forEach(function(d){r[d.dir==='in'?'owed':'lent']+=dbSum(m[d.id]).rest});return r}
function dbList(){var m=dbEvents();return D.debts.map(function(d){return{d:d,ev:m[d.id],s:dbSum(m[d.id])}})}
function dbOpen(x){return x.s.rest>0}
function dbDue(d){
  if(!d.due)return null;var n=diff(today(),d.due),txt='срок '+P(d.due).d+' '+MONG[P(d.due).m-1]+(d.due.slice(0,4)!==today().slice(0,4)?' '+d.due.slice(0,4):'');
  if(n<0)return{n:n,c:'neg',t:'просрочен на '+(-n)+' '+plural(-n,'день','дня','дней')};
  return{n:n,c:n<=3?'due':'',t:n===0?'срок сегодня':n===1?'срок завтра':txt};
}
function dbStatus(){var T=dbTotals(),a=[];if(T.lent)a.push('Мне должны '+fmt(T.lent));if(T.owed)a.push('я должен '+fmt(T.owed));if(!a.length)return 'Кто кому должен, сроки и возвраты';var s=a.join(' · ');return s.charAt(0).toUpperCase()+s.slice(1)}
/* строка на «Операциях»: пока есть открытые долги */
function dbStrip(){
  var l=dbList().filter(dbOpen);if(!l.length)return '';
  var w=l.map(function(x){return{x:x,u:dbDue(x.d)}}).filter(function(o){return o.u&&o.u.n<=3}).sort(function(a,b){return a.u.n-b.u.n});
  return '<button class="card navrow dbstrip" data-act="open-debts" data-from="ops"><span><b>Долги</b><span class="small">'+dbStatus()+'</span>'+
    (w.length?'<span class="small '+w[0].u.c+'">'+esc(w[0].x.d.name)+': '+w[0].u.t+(w.length>1?' · и ещё '+(w.length-1):'')+'</span>':'')+'</span>'+I.r+'</button>';
}
function dbReset(){UI.dbId=null;UI.dbPay=null;UI.dbForm=false;UI.dbEdit=false;UI.dbOp=null;UI.dbArm=null;UI.dbShut=false;Object.keys(UI.d).forEach(function(k){if(k.indexOf('db-')===0)delete UI.d[k]})}
function dbBack(){if(UI.dbId){var s=UI.dbShut;dbReset();UI.dbShut=s}else{dbReset();UI.tab=UI.dbFrom||(DESK?'ops':'settings');UI.dbFrom=null}}
function dbClear(){Object.keys(UI.d).forEach(function(k){if(k.indexOf('db-')===0)delete UI.d[k]});UI.dbArm=null}
/* категория для списаний и процентов: создаётся при первой надобности, id постоянный, расход — не в лимите */
function dbCat(type){
  var id=type==='exp'?'def-debt-e':'def-debt-i',name=type==='exp'?'Проценты и списания':'Доход по долгам',c=C.cat[id]||tops(type,true).filter(function(x){return catKeyName(x)===name.toLowerCase()})[0];
  if(!c){c={id:id,name:name,type:type,parent:null,order:tops(type,true).reduce(function(a,x){return Math.max(a,x.order||0)},0)+1,archived:false,nl:type==='exp',icon:'hand-coins'};D.cats.push(c);C.cat[id]=c}
  return c.id;
}
function dbTx(d,dk,a,date){
  /* мне не вернули или я переплатил — расход; мне простили или вернули больше — доход */
  var exp=(d.dir==='in')===(dk==='pct'),memo=dk==='pct'?(exp?'Переплата по долгу':'Вернули больше долга'):exp?'Долг списан':'Долг простили';
  D.tx.push({id:newId(),type:exp?'exp':'inc',date:date,amount:a,cat:dbCat(exp?'exp':'inc'),note:d.name,memo:memo,t:date===today()?Date.now():U(date)+12*36e5,debt:d.id,dk:dk});
}
/* операции сейчас удалят (старые операции, импорт) — списания остаются в долге записью, иначе долг открылся бы снова */
function dbFreeze(f){D.tx.forEach(function(t){if(t.debt&&t.dk==='off'&&f(t)&&dbGet(t.debt))D.dops.push({id:'f'+t.id,debt:t.debt,k:'off',date:t.date,amount:t.amount,t:t.t})})}
function dbIn(k,ph,def,money_){return '<input class="in wide mt" data-k="'+k+'"'+(money_?' data-money inputmode="numeric"':'')+' placeholder="'+ph+'" value="'+(money_?money(k,def):esc(draft(k,def||'')))+'" autocomplete="off">'}
function dbRow(l,sub,inner){return '<div class="row"><span>'+l+(sub?'<br><small>'+sub+'</small>':'')+'</span>'+inner+'</div>'}
function dbSumIn(k,def){return '<input class="in" data-k="'+k+'" data-money inputmode="numeric" placeholder="0" value="'+money(k,def)+'" autocomplete="off">'}
function dbDateIn(k,def,mx){return '<input class="in" type="date" data-k="'+k+'" value="'+esc(draft(k,def||''))+'"'+(mx?' max="'+today()+'"':'')+'>'}
function dbPayForm(x){
  var d=x.d,out=d.dir==='out',more=UI.dbPay==='more',ar=UI.dbArm;
  return '<div class="gform">'+dbRow(more?(out?'Дал ещё':'Взял ещё'):out?'Вернули':'Возвращаю',more?'':'можно частями',dbSumIn('db-pa',more?'':x.s.rest))+dbRow('Дата','',dbDateIn('db-pd',today(),true))+
    (ar&&ar.k==='over'?'<p class="small due">На '+fmt(ar.v)+' больше остатка. Разница запишется как '+(out?'доход «Доход по долгам»':'расход «Проценты и списания», не в лимите')+'.</p>':'')+
    '<div class="carry mt"><button class="btn sm" data-act="db-pay" data-id="'+d.id+'">'+(ar&&ar.k==='over'?'Всё верно, записать':'Записать')+'</button><button class="btn sm ghost" data-act="db-pay-x">Отмена</button></div></div>';
}
function dbLine(x){
  var d=x.d,out=d.dir==='out',s=x.s,u=dbOpen(x)?dbDue(d):null,a=[(out?'Дал ':'Взял ')+fmt(s.given)];
  if(s.back)a.push((out?'вернули ':'вернул ')+fmt(s.back));if(s.off)a.push((out?'списано ':'простили ')+fmt(s.off));
  return a.join(' · ')+(u?' · <span class="'+u.c+'">'+u.t+'</span>':'');
}
function dbBar(x){var s=x.s,p=s.given?Math.min(100,(s.back+s.off)/s.given*100):0;return p>0?'<div class="mbar"><i style="width:'+p+'%;background:var(--pos)"></i></div>':''}
function dbCard(x){
  var d=x.d,out=d.dir==='out';
  return '<div class="card dbc"><div data-act="db-open" data-id="'+d.id+'" style="cursor:pointer"><div class="between"><b class="dbn">'+esc(d.name)+'</b><b class="dbs '+(out?'pos':'neg')+'">'+fmt(x.s.rest)+'</b></div><p class="small" style="margin-top:3px">'+dbLine(x)+'</p>'+dbBar(x)+'</div>'+
    (UI.dbPay==='pay'&&UI.dbPayId===d.id?dbPayForm(x):'<button class="link" data-act="db-pay-open" data-id="'+d.id+'">'+(out?'Записать возврат':'Записать погашение')+'</button>')+'</div>';
}
function dbNewForm(){
  var dir=UI.dbDir||'out';
  return '<div class="card" id="dbform"><h3>Новый долг</h3><div class="seg mt">'+seg('db-dir','out','Я дал в долг',dir)+seg('db-dir','in','Я взял в долг',dir)+'</div>'+
    dbIn('db-n',dir==='out'?'Кому, например «Алишер»':'У кого, например «Алишер»')+dbRow('Сумма','',dbSumIn('db-a'))+dbRow('Дата','',dbDateIn('db-d',today(),true))+dbRow('Вернуть до','необязательно',dbDateIn('db-u'))+dbIn('db-c','Комментарий, необязательно')+
    '<p class="small">'+(dir==='out'?'Это не расход: сумма уйдёт из «на руках» в «мне должны».':'Это не доход: «на руках» прибавится, и столько же будет в «я должен».')+' На лимит не влияет. Если этот долг уже записан обычной операцией, удалите её, иначе деньги посчитаются дважды.</p>'+
    '<div class="carry mt"><button class="btn sm" data-act="db-create">Сохранить</button><button class="btn sm ghost" data-act="db-new">Отмена</button></div></div>';
}
function viewDebts(){
  var l=dbList(),x=UI.dbId&&l.filter(function(y){return y.d.id===UI.dbId})[0];if(x)return viewDebt(x);
  var T=dbTotals(),op=l.filter(dbOpen),shut=l.filter(function(y){return !dbOpen(y)}).sort(function(a,b){return a.s.last<b.s.last?1:-1});
  var h='<div class="topbar" style="justify-content:flex-start">'+(DESK?'':'<button class="icon solid" data-act="db-back" aria-label="Назад">'+I.back+'</button>')+'<h1 style="margin-top:4px;font-size:26px">Долги</h1></div>';
  h+='<div class="dbt"><div class="card"><div class="label">Мне должны</div><b class="pos">'+fmt(T.lent)+'</b></div><div class="card"><div class="label">Я должен</div><b class="neg">'+fmt(T.owed)+'</b></div></div>';
  if(!l.length&&!UI.dbForm)h+='<div class="card"><p class="small" style="margin:0">Запишите, кому вы дали в долг или у кого взяли. Долги не считаются доходом или расходом и не влияют на лимит, меняется только «на руках» в «Запасе».</p></div>';
  ['out','in'].forEach(function(k){var g=op.filter(function(y){return y.d.dir===k}).sort(function(a,b){return (a.d.due||'9')<(b.d.due||'9')?-1:(a.d.due||'9')>(b.d.due||'9')?1:(b.d.t||0)-(a.d.t||0)});
    if(g.length)h+='<div class="label" style="margin:14px 4px 6px">'+(k==='out'?'Мне должны':'Я должен')+'</div>'+g.map(dbCard).join('')});
  h+=UI.dbForm?dbNewForm():'<button class="btn block" data-act="db-new">+ Новый долг</button>';
  if(shut.length){h+='<button class="link" data-act="db-shut">'+(UI.dbShut?'Скрыть закрытые':'Закрытые: '+shut.length)+'</button>';
    if(UI.dbShut)h+='<div class="card mt" style="padding:6px 16px">'+shut.map(function(y){return '<div class="crow dbl" data-act="db-open" data-id="'+y.d.id+'" style="cursor:pointer"><div class="cnm">'+esc(y.d.name)+'<div class="small" style="margin:2px 0 0;white-space:normal">'+dbLine(y)+(y.s.last?' · закрыт '+shortDate(y.s.last):'')+'</div></div>'+I.r+'</div>'}).join('')+'</div>'}
  return wrap(h);
}
function viewDebt(x){
  var d=x.d,out=d.dir==='out',s=x.s,o=dbOpen(x),ar=UI.dbArm,linked=x.ev.some(function(e){return e.tx});
  var h='<div class="topbar" style="justify-content:flex-start"><button class="icon solid" data-act="db-back" aria-label="Назад">'+I.back+'</button><h1 class="dbn" style="margin-top:4px;font-size:26px">'+esc(d.name)+'</h1></div>';
  h+='<div class="card"><div class="label">'+(o?(out?'Мне должны':'Я должен'):'Долг закрыт')+'</div><div class="rbig '+(o?(out?'pos':'neg'):'')+'">'+fmt(Math.max(0,s.rest))+' <small>сум</small></div><p class="small" style="margin-top:4px">'+dbLine(x)+'</p>'+dbBar(x)+(d.note?'<p class="small" style="color:var(--text)">'+esc(d.note)+'</p>':'')+
    (s.rest<0?'<p class="small due">Возвратов и списаний записано на '+fmt(-s.rest)+' больше, чем сам долг. Проверьте записи ниже.</p>':'')+
    (UI.dbPay?dbPayForm(x):'<div class="carry mt">'+(o?'<button class="btn sm" data-act="db-pay-open" data-id="'+d.id+'">'+(out?'Записать возврат':'Записать погашение')+'</button>':'')+'<button class="btn sm ghost" data-act="db-pay-open" data-val="more" data-id="'+d.id+'">'+(out?'Дал ещё':'Взял ещё')+'</button></div>')+'</div>';
  var nG=x.ev.filter(function(e){return e.k==='give'}).length,L={give:out?'Дал в долг':'Взял в долг',back:out?'Вернули':'Вернул',off:out?'Списано в расход':'Простили, записано в доход',pct:out?'Вернули больше, записано в доход':'Переплата, записано в расход'};
  h+='<div class="card"><h3>История</h3>'+x.ev.slice().sort(function(a,b){return a.date<b.date?1:a.date>b.date?-1:(b.t||0)-(a.t||0)}).map(function(e){
    var r='<div class="dbe" data-act="'+(e.tx?'edit-tx':'db-op')+'" data-id="'+(e.tx||e.op)+'"><span>'+(e.k==='off'&&!e.tx?(out?'Списано':'Простили'):L[e.k])+'<small>'+shortDate(e.date)+' '+e.date.slice(0,4)+'</small></span><b>'+fmt(e.amount)+'</b></div>';
    if(e.op&&UI.dbOp===e.op)r+='<div class="gform">'+dbRow('Сумма','',dbSumIn('db-oa',e.amount))+dbRow('Дата','',dbDateIn('db-od',e.date,true))+'<div class="carry mt"><button class="btn sm" data-act="db-op-save">Сохранить</button>'+(e.k==='give'&&nG<2?'':'<button class="btn sm ghost danger" data-act="db-op-del">'+(ar&&ar.k==='op'?'Точно удалить?':'Удалить запись')+'</button>')+'</div></div>';
    return r}).join('')+'<p class="small">Нажмите на запись, чтобы исправить сумму или дату.</p></div>';
  if(UI.dbEdit)h+='<div class="card"><h3>Изменить</h3>'+(linked?'':'<div class="seg mt">'+seg('db-edir','out','Мне должны',d.dir)+seg('db-edir','in','Я должен',d.dir)+'</div>')+dbIn('db-en','Имя',d.name)+dbRow('Вернуть до','необязательно',dbDateIn('db-eu',d.due))+dbIn('db-ec','Комментарий, необязательно',d.note)+
    '<div class="carry mt"><button class="btn sm" data-act="db-esave">Сохранить</button><button class="btn sm ghost" data-act="db-edit">Отмена</button></div></div>';
  else h+='<button class="btn ghost block" data-act="db-edit">Изменить имя, срок, комментарий</button>';
  if(o)h+='<button class="btn ghost block mt" data-act="db-off">'+(ar&&ar.k==='off'?'Записать '+fmt(s.rest)+(out?' в расход?':' в доход?')+' Нажмите ещё раз':out?'Не вернут — списать':'Долг простили')+'</button>';
  h+='<button class="btn ghost block danger mt" data-act="db-del">'+(ar&&ar.k==='del'?'Точно удалить? Нажмите ещё раз':'Удалить долг')+'</button>';
  if(ar&&ar.k==='del')h+='<p class="small" style="margin:8px 4px 0">'+(o?'Долг исчезнет, будто его не было, и «на руках» пересчитается.':'Удалится только история долга.')+(linked?' Записанные расходы и доходы по нему останутся в «Операциях».':'')+'</p>';
  return wrap(h);
}
function monthsTo(due){if(!due)return null;var a=today().slice(0,7).split('-').map(Number),b=due.split('-').map(Number);return (b[0]-a[0])*12+(b[1]-a[1])+1}
var MONN=['январю','февралю','марту','апрелю','маю','июню','июлю','августу','сентябрю','октябрю','ноябрю','декабрю'];
function viewReserve(){
  var R=reserve(),h=subTop('Запас и цели');
  h+='<div class="card"><div class="label">Запас — доходы минус расходы за всё время в приложении</div><div class="rbig">'+fmt(R.total)+' <small>сум</small></div>'+
    (R.months!=null?'<p class="small" style="margin-top:2px">≈ '+String(Math.round(R.months*10)/10).replace('.',',')+' мес. ваших средних трат ('+fmt(R.avg)+' в месяц)</p>':'')+
    resSplit(R)+
    '<div class="mt">'+kv('<i class="lg-dot" style="background:var(--s3)"></i>На руках',fmt(R.hand),R.hand<0?'neg':'')+
    kv('<i class="lg-dot" style="background:var(--s7)"></i>В инвестициях <small class="muted">· не в ваших руках</small>',fmt(R.inv))+resDebts(R)+
    (D.goals.length?kv('Отложено в цели',fmt(R.saved))+kv('Свободно',fmt(R.free),R.free<0?'neg':'pos','total'):'')+'</div>'+
    '<p class="small">Вложения и возвраты — категории, отмеченные в «Категории → Не расходы»'+(D.cats.some(function(c){return c.nx})?'':' (пока ни одна не отмечена)')+'.</p></div>';
  h+='<div class="card"><div class="between"><h3>Цели</h3><button class="btn sm ghost" data-act="g-new">'+(UI.gForm?'Отмена':'+ Цель')+'</button></div>'+
    '<p class="small" style="margin-top:4px">Цели — «конверты» внутри запаса «на руках». Деньги никуда не переводятся: вы отмечаете, сколько отложили.</p>';
  if(UI.gForm)h+='<div class="gform"><input class="in wide mt" data-k="gn" placeholder="Название, например «Отпуск»" value="'+esc(draft('gn',''))+'" autocomplete="off">'+
    '<div class="row"><span>Сумма</span><input class="in" data-k="gt" data-money inputmode="numeric" placeholder="5 000 000" value="'+money('gt')+'"></div>'+
    '<div class="row"><span>К какому месяцу<br><small>необязательно</small></span><input class="in" type="month" data-k="gd" value="'+esc(draft('gd',''))+'" style="width:150px"></div>'+
    '<button class="btn block mt" data-act="g-create">Создать цель</button></div>';
  if(!D.goals.length&&!UI.gForm)h+='<div class="empty" style="padding:18px 0 8px">Целей пока нет</div>';
  D.goals.forEach(function(g){
    var pc=g.target?Math.min(100,Math.round((g.saved||0)/g.target*100)):0,ml=monthsTo(g.due),need=Math.max(0,g.target-(g.saved||0)),done=need<=0,open=UI.gOpen===g.id;
    var dueTxt=g.due?' · к '+MONN[+g.due.slice(5,7)-1]+' '+g.due.slice(0,4):'',per=!done&&ml?(ml>0?' · нужно '+fmt(need/ml)+' в месяц':' · срок прошёл'):'';
    h+='<div class="goal" data-act="g-open" data-id="'+g.id+'"><div class="between"><b>'+esc(g.name)+'</b><b>'+pc+'%</b></div><div class="small" style="margin:2px 0 0">'+fmt(g.saved||0)+' из '+fmt(g.target)+dueTxt+per+'</div><div class="mbar"><i style="width:'+pc+'%;background:'+(done?'var(--pos)':'var(--s1)')+'"></i></div></div>';
    if(open){
      h+='<div class="gctl">'+(done?'<p class="small pos" style="margin:0 0 8px">Цель достигнута. Купили — запишите покупку обычным расходом и уберите цель.</p>':'')+
        '<div class="carry"><input class="in" style="flex:1;width:auto" data-k="ga-'+g.id+'" data-money inputmode="numeric" placeholder="Сумма" value="'+money('ga-'+g.id)+'"><button class="btn sm" data-act="g-add" data-id="'+g.id+'">Отложить</button><button class="btn sm ghost" data-act="g-take" data-id="'+g.id+'">Вернуть</button></div>'+
        '<button class="btn ghost block mt'+(UI.gDel===g.id?' danger':'')+'" data-act="g-del" data-id="'+g.id+'">'+(UI.gDel===g.id?'Точно убрать цель?':done?'Потратил — убрать цель':'Убрать цель')+'</button></div>';
    }
  });
  return wrap(h+'</div>');
}
function viewNX(){
  var h='<div class="topbar" style="justify-content:flex-start"><button class="icon solid" data-act="nx-back" aria-label="Назад">'+I.back+'</button><h1 style="margin-top:4px;font-size:26px">Не расходы</h1></div>';
  h+='<p class="small" style="margin:0 4px 12px">Отмеченные категории — это вложения, а не траты: инвестиции, вклады, переводы себе. Такие операции остаются в списке, но не входят в расходы и доходы, графики, лимит и виджет. Они идут в «Запас → В инвестициях». Можно отметить несколько.</p>';
  function list(type,title,hint){var cs=tops(type);if(!cs.length)return '';
    return '<div class="label" style="margin:14px 4px 6px">'+title+'</div><div class="card" style="padding:6px 16px">'+cs.map(function(c){return '<div class="crow">'+catBadge(c)+'<div class="cnm">'+esc(splitName(c.name).label)+'</div><button class="sw'+(c.nx?' on':'')+'" data-act="nx-tog" data-id="'+c.id+'" aria-label="Не расход"></button></div>'}).join('')+'</div><p class="small" style="margin:6px 4px 0">'+hint+'</p>'}
  h+=list('exp','Расходы, которые на самом деле вложения','Например, «Инвестиции»: покупка акций, пополнение брокерского счёта или вклада.');
  h+=list('inc','Доходы, которые на самом деле возврат вложений','Например, «Доход с инвестиций»: продажа — деньги возвращаются из «в инвестициях» в «на руках».');
  return wrap(h);
}
function viewCats(){
  var type=UI.catType,h='<div class="topbar" style="justify-content:flex-start"><button class="icon solid" data-act="cats-back" aria-label="Назад">'+I.back+'</button><h1 style="margin-top:4px;font-size:26px">Категории</h1></div>';
  var nxN=D.cats.filter(function(c){return c.nx&&!c.parent}).length;
  h+=navRow('open-nx','Не расходы',nxN?'Отмечено: '+D.cats.filter(function(c){return c.nx&&!c.parent}).map(function(c){return esc(splitName(c.name).label)}).join(', '):'Инвестиции, вклады, переводы себе — не считать расходом');
  h+='<div class="seg">'+seg('ctype','exp','Расходы',type)+seg('ctype','inc','Доходы',type)+'</div>';
  if(type==='exp')h+='<p class="small" style="margin:12px 4px">Переключатель справа — учитывать ли категорию в дневном лимите. Например, аренду или крупные покупки можно выключить: они останутся в учёте, но не съедят лимит.</p>';
  else h+='<div class="mt"></div>';
  function row(c,isSub){var s=splitName(c.name),par=isSub&&C.cat[c.parent];var parentOff=par&&par.nl;
    return '<div class="crow'+(isSub?' sub':'')+'" data-act="cat-edit" data-id="'+c.id+'">'+catBadge(c)+'<div class="cnm">'+esc(s.label)+'</div>'+
      (type==='exp'?'<button class="sw'+(!c.nl&&!parentOff?' on':'')+(parentOff?' dis':'')+'" data-act="cat-limit" data-id="'+c.id+'" aria-label="Учитывать в лимите"></button>':'')+'</div>'}
  h+='<div class="card" style="padding:6px 16px">'+(type==='exp'?'<div class="lhint" style="padding-top:8px">в лимите</div>':'')+tops(type).map(function(c){return row(c)+subs(c.id).map(function(s){return row(s,true)}).join('')}).join('')+'</div>';
  h+='<button class="btn block" data-act="cat-new">+ Новая категория</button>';
  return wrap(h);
}
function viewCatEdit(){
  var e=UI.catEdit,c=e.id?C.cat[e.id]:null,isNew=!c,type=c?c.type:e.type,parent=c?c.parent:e.parent;
  var n=c?D.tx.filter(function(t){return t.cat===c.id}).length:0,kids=c?subs(c.id,true).length:0;
  var h='<div class="sheet-bg" data-act="cat-close"></div><div class="sheet"><div class="grab"></div><div class="between"><h2>'+(isNew?(parent?'Новая подкатегория':'Новая категория'):'Категория')+'</h2><button class="icon" data-act="cat-close" aria-label="Закрыть">'+I.x+'</button></div>';
  if(parent&&isNew)h+='<p class="small">В разделе «'+esc(C.cat[parent]?C.cat[parent].name:'')+'»</p>';
  h+='<div class="label mt2">Название</div><input class="in wide mt" data-k="cname" value="'+esc(draft('cname',c?splitName(c.name).label:''))+'" placeholder="'+(parent?'Например, Кафе':'Например, Продукты')+'" autocomplete="off">';
  if(!isNew)h+='<button class="btn block mt" data-act="cat-save">Сохранить название</button>';
  var ck=c?iconKey(c):(e.icon||autoIcon({name:String(draft('cname',''))})||(parent&&C.cat[parent]?iconKey(C.cat[parent]):'tag'));
  var autoI=isNew?(function(n){return n<8?n:8+(n-8)%(PAL.length-8)})(tops(type,true).length):null;
  var cc=parent?colorOf(topId(parent)):c?colorOf(c.id):'var('+PAL[e.color!=null?e.color:autoI]+')';
  if(!parent){var cur=c?(c.color!=null&&PAL[c.color]?+c.color:null):(e.color!=null?e.color:null),shown=cur!=null?cur:c?palIdx(c.id):autoI;
    h+='<div class="label mt2">Цвет'+(cur==null?' <span class="muted">· выбран сам, можно поменять</span>':'')+'</div><div class="cpick">'+PAL.map(function(v,i){return '<button class="'+(i===shown?'on':'')+'" style="--cc:var('+v+')" data-act="cat-color" data-val="'+i+'" aria-label="Цвет '+(i+1)+'"></button>'}).join('')+(cur!=null?'<button class="auto" data-act="cat-color" data-val="">Авто</button>':'')+'</div>'}
  h+='<div class="label mt2">Иконка'+(isNew&&!e.icon?' <span class="muted">· подобрана по названию, можно выбрать другую</span>':'')+'</div><div class="igrid" style="--cc:'+cc+'">'+Object.keys(ICONS).map(function(k){return '<button class="ig'+(k===ck?' on':'')+'" data-act="cat-icon" data-val="'+k+'" aria-label="'+k+'">'+svgI(k)+'</button>'}).join('')+'</div>';
  if(isNew)h+='<button class="btn block mt2" data-act="cat-save">Создать</button>';
  if(c){
    if(type==='exp'&&!isNX(c.id)){var pg=c.parent&&C.cat[c.parent]&&C.cat[c.parent].grp;h+='<div class="label mt2">Группа для «50/30/20»'+(c.parent&&!c.grp&&pg?' <span class="muted">· как у родителя: '+(pg==='need'?'необходимое':'желания')+'</span>':'')+'</div><div class="seg mt">'+seg('cat-grp','need','Необходимое',c.grp||'')+seg('cat-grp','want','Желания',c.grp||'')+seg('cat-grp','','Не выбрано',c.grp||'')+'</div>'}
    if(type==='exp')h+='<div class="row mt2"><span>Учитывать в дневном лимите</span><button class="sw'+(c.nl?'':' on')+'" data-act="cat-limit" data-id="'+c.id+'"></button></div>';
    h+='<div class="row"><span>Порядок</span><div class="btnrow"><button class="btn sm ghost" data-act="cat-move" data-val="-1">↑ Выше</button><button class="btn sm ghost" data-act="cat-move" data-val="1">↓ Ниже</button></div></div>';
    if(!c.parent&&!c.archived)h+='<button class="btn ghost block mt" data-act="cat-sub">+ Добавить подкатегорию</button>';
    h+='<button class="btn ghost block mt" data-act="cat-arch">'+(c.archived?'Показать снова':'Скрыть из выбора')+'</button>';
    var cand=D.cats.filter(function(x){return x.id!==c.id&&x.type===c.type&&!x.archived&&(c.parent?!!x.parent:!x.parent)}).sort(function(a,b){return catLabel(a.id)<catLabel(b.id)?-1:1});
    if(cand.length){h+='<button class="btn ghost block mt" data-act="cat-mopen">Объединить с другой категорией</button>';
      if(e.mOpen){var to=e.mTo&&C.cat[e.mTo];h+='<p class="small">'+(to?'Все операции «'+esc(splitName(c.name).label)+'»'+(c.parent?'':' и её подкатегории')+' перейдут в «'+esc(catLabel(to.id))+'», а «'+esc(splitName(c.name).label)+'» удалится. Нажмите ещё раз, чтобы подтвердить.':'Выберите, куда перенести операции «'+esc(splitName(c.name).label)+'». Сама категория удалится.')+'</p><div class="chips">'+
        cand.map(function(x){return '<button class="chip'+(e.mTo===x.id?' on':'')+'" data-act="cat-merge" data-id="'+x.id+'"><i class="rdot" style="background:'+colorOf(topId(x.id))+'"></i>'+esc(catLabel(x.id))+'</button>'}).join('')+'</div>'}}
    if(!n&&!kids)h+='<button class="btn ghost block mt danger" data-act="cat-del">'+(e.delArm?'Точно удалить?':'Удалить')+'</button>';
    else h+='<p class="small">'+(n?n+' '+plural(n,'операция','операции','операций')+' в этой категории':'Есть подкатегории')+' — удалить нельзя, можно только скрыть.</p>';
  }
  return h+'</div>';
}

/* ================= import / backup ================= */
function pendingBox(){
  var pd=UI.pending;if(!pd)return '';
  var h='<div class="confirm"><b>'+(UI.pendingKind==='mm'?'Найдено в файле':'Резервная копия')+'</b><p class="small">'+pd.summary+'</p>';
  if(D.tx.length||D.cats.length)h+='<p class="small"><b style="color:var(--warn)">Текущие операции и категории будут заменены.</b>'+(pd.keepsLimit?' Настройки лимита сохранятся.':'')+'</p>';
  return h+'<div class="btnrow mt"><button class="btn ghost" data-act="imp-cancel">Отмена</button><button class="btn" data-act="imp-ok">'+(UI.pendingKind==='mm'?'Импортировать':'Восстановить')+'</button></div></div>';
}
var sqlP=null;
function loadSql(){
  if(sqlP)return sqlP;
  sqlP=new Promise(function(res,rej){var s=document.createElement('script');s.src='sql-wasm.js';s.onload=function(){window.initSqlJs({locateFile:function(f){return f}}).then(res,rej)};s.onerror=function(){sqlP=null;rej(new Error('load'))};document.head.appendChild(s)});
  return sqlP;
}
function parseMM(SQL,buf){
  var db=new SQL.Database(new Uint8Array(buf));
  function q(s){var r=db.exec(s);if(!r.length)return[];var cols=r[0].columns;return r[0].values.map(function(v){var o={};cols.forEach(function(c,i){o[c]=v[i]});return o})}
  var cr=q('select ZUID,ZNAME,ZDOTYPE,ZPUID,ZISDEL,ZORDER from ZCATEGORY');
  var tr=q("select ZUID,ZDO_TYPE,ZTXDATESTR,ZDATE,ZAMOUNT,ZCATEGORYUID,ZCONTENT,ZMEMO from ZINOUTCOME where ZISDEL=0 and ZDO_TYPE in (0,1,'0','1')");
  db.close();
  var cats=[],ids={};
  cr.forEach(function(r){var tp=String(r.ZDOTYPE);if(tp!=='0'&&tp!=='1')return;var id='mm:'+r.ZUID;ids[r.ZUID]=1;cats.push({id:id,name:String(r.ZNAME||'').trim()||'Без названия',type:tp==='1'?'exp':'inc',parent:(r.ZPUID&&r.ZPUID!=='0')?'mm:'+r.ZPUID:null,order:+r.ZORDER||0,archived:+r.ZISDEL===1,nl:false})});
  var byId={};cats.forEach(function(c){byId[c.id]=c});
  cats.forEach(function(c){var p=c.parent&&byId[c.parent];if(!p||p.type!==c.type||p.parent)c.parent=null});
  var tx=[],fallback={};
  tr.forEach(function(r){var tp=String(r.ZDO_TYPE)==='1'?'exp':'inc',ts=r.ZDATE!=null?(+r.ZDATE+978307200)*1000:Date.now();
    var date=isDate(r.ZTXDATESTR)?r.ZTXDATESTR:localDay(ts),amt=Math.round(+r.ZAMOUNT||0);if(!(amt>0))return;
    var cat='mm:'+r.ZCATEGORYUID;if(!byId[cat]||byId[cat].type!==tp){cat='nocat-'+tp;fallback[tp]=1}
    tx.push({id:'mm:'+r.ZUID,type:tp,date:date,amount:amt,cat:cat,note:String(r.ZCONTENT||'').trim(),memo:String(r.ZMEMO||'').trim(),t:ts})});
  Object.keys(fallback).forEach(function(tp){cats.push({id:'nocat-'+tp,name:'Без категории',type:tp,parent:null,order:999,archived:true,nl:false})});
  return{cats:cats,tx:tx};
}
function summarize(cats,tx){
  var e=tx.filter(function(t){return t.type==='exp'}).length,i=tx.length-e,dates=tx.map(function(t){return t.date}).sort();
  return tx.length+' '+plural(tx.length,'операция','операции','операций')+' ('+e+' расх., '+i+' дох.), '+cats.length+' '+plural(cats.length,'категория','категории','категорий')+(dates.length?', с '+shortDate(dates[0])+' '+dates[0].slice(0,4)+' по '+shortDate(dates[dates.length-1])+' '+dates[dates.length-1].slice(0,4):'')+'.';
}
function handleFile(kind,file){
  if(kind==='mm'){
    toast('Читаю файл…');
    Promise.all([loadSql(),file.arrayBuffer()]).then(function(r){
      var res;try{res=parseMM(r[0],r[1])}catch(e){toast('Не похоже на файл «Умного счёта»');return}
      if(!res.tx.length&&!res.cats.length){toast('В файле нет операций');return}
      UI.pending={cats:res.cats,tx:res.tx,summary:summarize(res.cats,res.tx),keepsLimit:true};UI.pendingKind='mm';render();
    }).catch(function(){toast('Не удалось прочитать файл. Нужен интернет при первом импорте.')});
  }else{
    var fr=new FileReader();fr.onload=function(){var v=parseBackup(fr.result);if(!v){toast('Файл не похож на копию бюджета');return}UI.pending=v;UI.pendingKind='backup';render()};fr.onerror=function(){toast('Не удалось прочитать файл')};fr.readAsText(file);
  }
}
function parseBackup(txt){
  var v;try{v=JSON.parse(String(txt).trim())}catch(e){return null}
  if(v&&v.app==='budget'&&v.v===2&&v.data){var d=normalize(v.data);return{data:d,summary:summarize(d.cats,d.tx)+(d.limit?' Есть настройки лимита.':''),full:true}}
  if(v&&v.settings&&Array.isArray(v.settings.periods)&&v.settings.periods.length){ /* old Budget backup: limit settings only */
    return{limitOnly:clone(v.settings),summary:'Копия старой версии: перенесутся настройки лимита (суммы и периоды). Траты берутся из операций.'};
  }
  return null;
}
function applyPending(){
  var pd=UI.pending,k=UI.pendingKind;if(!pd)return;
  if(k==='mm'){
    var oldNl={};D.cats.forEach(function(c){if(c.nl)oldNl[c.id]=1});
    pd.cats.forEach(function(c){if(oldNl[c.id])c.nl=true});
    dbFreeze(function(){return true});D.cats=pd.cats;D.tx=pd.tx;D.importedAt=today();
    toast('Импортировано: '+pd.tx.length+' '+plural(pd.tx.length,'операция','операции','операций'));
  }else if(pd.full){D=pd.data;toast('Данные восстановлены')}
  else if(pd.limitOnly){D.limit=pd.limitOnly;toast('Настройки лимита перенесены')}
  UI.pending=null;UI.pendingKind=null;UI.hist=null;rebuild();reconcile();persist();dedupNow();
}
function exportBackup(){
  var t=today(),txt=JSON.stringify({app:'budget',v:2,exported:new Date().toISOString(),data:D}),name='budget-'+t+'.json';
  var mark=function(){D.lastBackup=t;persist();render()};
  var file=null;try{file=new File([txt],name,{type:'application/json'})}catch(e){}
  if(file&&TOUCH&&!ANDROID&&navigator.canShare&&navigator.canShare({files:[file]})){navigator.share({files:[file],title:'Мой бюджет — копия'}).then(function(){mark();toast('Копия сохранена')},function(e){if(e&&e.name!=='AbortError')dl()})}
  else dl();
  function dl(){var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'application/json'}));a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},1500);mark();if(ANDROID)toast('Копия сохранена в «Загрузки»')}
}
/* ================= одинаковые категории (версия 17.4) ================= */
/* Дубли появлялись, когда на одном устройстве были стандартные категории («Начать с нуля», случайные id), а на другом — свои,
   и синхронизация объединяла оба набора. Категории с одинаковым названием, типом и родителем сливаются в одну:
   остаётся та, где больше операций (иначе не скрытая, из «Умного счёта», с меньшим id — одинаково на обоих устройствах). */
function catKeyName(c){return splitName(c.name).label.trim().toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ')}
function mergeCatInto(c,keep){if(!c||!keep||c.id===keep.id)return;
  D.tx.forEach(function(t){if(t.cat===c.id)t.cat=keep.id});
  D.cats.forEach(function(x){if(x.parent===c.id)x.parent=keep.parent?keep.parent:keep.id});
  Object.keys(D.mcat).forEach(function(k){if(D.mcat[k]===c.id)D.mcat[k]=keep.id});
  if(!keep.icon&&c.icon)keep.icon=c.icon;if(!keep.grp&&c.grp)keep.grp=c.grp;if(keep.archived&&!c.archived)keep.archived=false;
  D.cats=D.cats.filter(function(x){return x!==c})}
function dedupCats(){
  var merged=0;
  for(var g=0;g<5;g++){var cnt={},groups={},any=false;D.tx.forEach(function(t){cnt[t.cat]=(cnt[t.cat]||0)+1});
    var tot=function(c){var n=cnt[c.id]||0;D.cats.forEach(function(x){if(x.parent===c.id)n+=cnt[x.id]||0});return n};
    D.cats.forEach(function(c){var k=c.type+'|'+(c.parent||'')+'|'+catKeyName(c);(groups[k]||(groups[k]=[])).push(c)});
    Object.keys(groups).forEach(function(k){var l=groups[k];if(l.length<2)return;any=true;
      l.sort(function(a,b){return tot(b)-tot(a)||((a.archived?1:0)-(b.archived?1:0))||((String(b.id).indexOf('mm:')===0)-(String(a.id).indexOf('mm:')===0))||(a.id<b.id?-1:1)});
      l.slice(1).forEach(function(c){mergeCatInto(c,l[0]);merged++})});
    if(!any)break}
  return merged;
}
function dedupNow(){var n=dedupCats();if(n){rebuild();persist();toast('Объединены одинаковые категории: '+n)}return n}
function defaultCats(){
  var e=['🍜 Еда','🚖 Транспорт','🏠 Дом','🧥 Одежда','🧘🏼 Здоровье','💆‍♂️ Развлечения','🎁 Подарки','📦 Другое'],i=['💰 Зарплата','🏅 Бонус','🎁 Подарок','📦 Другое'];
  /* постоянные id: на двух устройствах «Начать с нуля» даёт одни и те же категории, синхронизация их не задваивает */
  return e.map(function(n,k){return{id:'def-e'+(k+1),name:n,type:'exp',parent:null,order:k+1,archived:false,nl:false}}).concat(i.map(function(n,k){return{id:'def-i'+(k+1),name:n,type:'inc',parent:null,order:k+1,archived:false,nl:false}}));
}
function isStandalone(){return window.navigator.standalone===true||(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)}

/* ================= render ================= */
function render(){
  var ae=document.activeElement,k=UI.focusK||(ae&&app.contains(ae)&&ae.dataset?ae.dataset.k:null);UI.focusK=null;UI.lastDay=today();
  var html;
  if(!UI.loaded)html=wrap('<div class="loading"><div class="spin"></div></div>');
  else if(!D.cats.length)html=viewWelcome();
  else{
    html=UI.report?viewReport():UI.tab==='ops'?viewOps():UI.tab==='stats'?viewStats():UI.tab==='reports'?viewReports():UI.tab==='per'?viewPer():UI.tab==='limit'?viewLimit():UI.tab==='debts'?viewDebts():viewSettings();
    if(UI.tab==='ops'&&UI.search===null&&!DESK)html+='<button class="fab" data-act="add" aria-label="Добавить операцию">+</button>';
    html+=tabbar();
  }
  app.setAttribute('data-view',UI.loaded&&D&&!D.cats.length?'welcome':UI.tab+((UI.tab==='settings'&&UI.setView)||(UI.tab==='stats'&&(UI.sCat||UI.sShop))||UI.tab==='debts'||UI.report?'-sub':''));
  app.innerHTML=html;renderOv();renderLock();if(UI.fabWant)fabTry();hgArm();
  if(k){var el=app.querySelector('[data-k="'+k+'"]');if(el){try{el.focus({preventScroll:true});var n=el.value.length;el.setSelectionRange(n,n)}catch(e){}}}
}
function renderOv(){
  var ae=document.activeElement,k=ae&&ov.contains(ae)&&ae.dataset?(ae.dataset.k||ae.dataset.e):null;
  var key=UI.editor?'ed':UI.catEdit?'cat':UI.sheet?'sheet':'';
  ov.className=key&&key!==UI.ovKey?'anim':'';UI.ovKey=key;
  ov.innerHTML=UI.editor?viewEditor():UI.catEdit?viewCatEdit():UI.sheet?viewDaySheet():'';
  document.body.style.overflow=UI.editor||UI.catEdit||UI.sheet?'hidden':'';hgArm();
  if(k){var el=ov.querySelector('[data-k="'+k+'"],[data-e="'+k+'"]');if(el&&el.type!=='date'&&el.type!=='time'){try{el.focus({preventScroll:true})}catch(e){}}}
}
var tt;function toast(m){toastEl.textContent=m;toastEl.classList.add('show');clearTimeout(tt);tt=setTimeout(function(){toastEl.classList.remove('show')},2200)}
/* updates: version.json is never cached; the button appears only when a newer version is published */
var updT=0;
function checkUpdate(){
  if(location.protocol==='file:'||Date.now()-updT<120000)return;updT=Date.now();
  fetch('version.json?'+Date.now(),{cache:'no-store'}).then(function(r){return r.ok?r.json():null}).then(function(v){
    var nu=v&&vcmp(v.version,APP_VERSION)>0?v:null;if(!!nu!==!!UI.upd||(nu&&UI.upd&&nu.version!==UI.upd.version)){UI.upd=nu;if(!UI.editor)render()}
  }).catch(function(){});
}
function wait(ms){return new Promise(function(r){setTimeout(r,ms)})}
async function doUpdate(){
  try{
    if(saveT)flush();
    var reg=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration();
    if(reg){await reg.update();var w=reg.installing||reg.waiting;
      if(w)await Promise.race([new Promise(function(r){w.addEventListener('statechange',function(){if(w.state==='activated'||w.state==='redundant')r()})}),wait(5000)])}
    if(window.caches){var ks=await caches.keys();await Promise.all(ks.map(function(k){return caches.delete(k)}))}
  }catch(e){}
  await wait(300);location.reload();
}
/* anonymous install counter (worker/stats.js): once a day — random install id + app version, nothing else */
var STATS_URL='https://budget-stats.ob-0849d5d2.workers.dev';
/* счётчик установок — только у оригинала; копии (fork) на других адресах ничего не отправляют */
var STATS_HOST='orifjonsultonov11-a11y.github.io';
function statsOn(){return location.hostname===STATS_HOST||(/^(localhost|127\.0\.0\.1)$/.test(location.hostname)&&!!window.__statsTest)}
function lsGet(k){try{return localStorage.getItem(k)}catch(e){return null}}
function lsSet(k,v){try{localStorage.setItem(k,v)}catch(e){}}
function statsPing(){
  if(!navigator.onLine||location.protocol==='file:'||!statsOn())return;
  var id=lsGet('budget-iid');if(!id){id=randKey();lsSet('budget-iid',id)}
  var mark=today()+'|'+APP_VERSION;if(lsGet('budget-ping')===mark)return;
  fetch(STATS_URL+'/ping',{method:'POST',body:JSON.stringify({id:id,v:APP_VERSION}),keepalive:true}).then(function(r){if(r.ok)lsSet('budget-ping',mark)}).catch(function(){});
}
/* the screen opens only for the owner: other devices get no reaction (401 → silence) */
function statsLoad(open){
  var k=lsGet('budget-admin');if(!k){k=randKey()+randKey();lsSet('budget-admin',k)}
  if(UI.statsBusy)return;UI.statsBusy=true;if(!open){UI.stats={busy:true};render()}
  fetch(STATS_URL+'/stats',{headers:{'X-Key':k},cache:'no-store'}).then(function(r){if(r.status===401)throw new Error('key');if(!r.ok)throw new Error('http');return r.json()})
    .then(function(j){UI.stats={data:j};if(open){UI.setView='stats';window.scrollTo(0,0)}})
    .catch(function(e){if(open||(e&&e.message==='key')){if(UI.setView==='stats')UI.setView=null;return}UI.stats={err:'Нет связи с сервером статистики.'}})
    .then(function(){UI.statsBusy=false;if(UI.tab==='settings'&&!UI.editor)render()});
}
function viewStatsAdmin(){
  var h=subTop('Статистика'),st=UI.stats||{};
  if(st.busy)return wrap(h+'<div class="loading"><div class="spin"></div></div>');
  if(st.err)return wrap(h+'<div class="card"><p class="small" style="margin-top:0">'+esc(st.err)+'</p><button class="btn ghost block mt" data-act="stats-reload">Повторить</button></div>');
  var d=st.data;if(!d)return wrap(h);
  var vs=Object.keys(d.versions||{}).sort(function(a,b){return vcmp(b,a)});
  h+='<div class="card"><div class="limhead" style="margin-top:0"><b>'+d.total+'</b> '+plural(d.total,'установка','установки','установок')+' всего</div>'+
    kv('Пользовались сегодня',String(d.active1))+kv('За 7 дней',String(d.active7))+kv('За 30 дней',String(d.active30))+kv('Новых за 7 дней',String(d.new7))+'</div>';
  if(vs.length)h+='<div class="card"><h3>Версии</h3><p class="small">У кого какая версия — среди пользовавшихся за 30 дней.</p><div class="mt">'+vs.map(function(v){return kv('Версия '+v+(String(v)===APP_VERSION?' (текущая)':''),String(d.versions[v]))}).join('')+'</div></div>';
  h+='<p class="small" style="margin:0 4px">Считаются установки, которые открывались с интернетом; ваша тоже в счёте. Номер установки случайный, данных пользователей сервер не получает.</p>'+
    '<button class="btn ghost block mt2" data-act="stats-reload">Обновить</button>';
  return wrap(h);
}
function tick(){checkUpdate();apSync();statsPing();wsSoon();if(++syTick%2===0)syncNow();if(UI.lastDay&&today()!==UI.lastDay){if(D&&reconcile()){}if(!UI.editor)render()}}

/* ================= actions ================= */
var A={
  tab:function(el){UI.tab=el.dataset.val;if(UI.tab==='per')UI.pgA=today();UI.sheet=null;UI.resetArm=false;UI.setView=null;UI.search=null;UI.flt=null;dbReset();UI.dbFrom=null;window.scrollTo(0,0)},
  ov:function(el){UI.ov=el.dataset.val},
  month:function(el){UI.month=addMonths(UI.month,+el.dataset.val);UI.calSel=null},
  year:function(el){UI.year+=+el.dataset.val},
  'open-month':function(el){UI.month=el.dataset.val;UI.ov='days';window.scrollTo(0,0)},
  'cal-day':function(el){UI.calSel=el.dataset.date},
  search:function(){UI.search='';UI.focusK='search'},
  flt:function(){if(UI.flt&&UI.ov==='days')UI.flt=null;else{UI.ov='days';UI.flt=UI.flt||{type:'',cat:'',q:''}}window.scrollTo(0,0)},
  'flt-type':function(el){var F=UI.flt;if(!F)return;F.type=el.dataset.val;if(F.type&&F.cat&&C.cat[F.cat]&&C.cat[F.cat].type!==F.type)F.cat=''},
  sug:function(el){var E=UI.editor;if(!E)return 'ov';E[el.dataset.f]=el.dataset.val;if(document.activeElement)document.activeElement.blur();return 'ov'},
  'search-close':function(){UI.search=null},
  add:function(el){var d=el.dataset.date||(UI.tab==='ops'&&UI.ov==='cal'&&UI.calSel?UI.calSel:today());openEditor({date:d});UI.sheet=null;return 'ov'},
  'edit-tx':function(el){openEditor({id:el.dataset.id});return 'ov'},
  'paste-rc':function(){fabHide();
    if(!navigator.clipboard||!navigator.clipboard.readText){toast('Буфер недоступен в этом браузере');return}
    navigator.clipboard.readText().then(function(txt){
      txt=String(txt||'');if(txt.trim().length<10){toast(ANDROID?'В буфере нет чека — сначала скопируйте его текст':'В буфере нет чека — сначала «Поделиться» → «В бюджет»');return}
      var st=ingestReceipt(txt.slice(0,6000),Date.now());
      if(st==='none'){toast('В буфере не похоже на чек');return}
      if(st==='dup'){toast('Этот чек уже записан');return}
      rebuild();persist();toast(st==='added'?'Чек записан':'Чек ждёт категорию');if(!UI.editor)render();
    },function(){toast('Нужно разрешить вставку из буфера')});
  },
  'inbox-open':function(el){openEditor({inbox:el.dataset.id});return 'ov'},
  'ap-save':function(){var u=String(draft('ap-url',D.ap.url||'')).trim();if(u&&!/^https:\/\/[^\s/]+/.test(u)){toast('Адрес должен начинаться с https://');return}D.ap.url=u;D.ap.err=null;D.ap.last=null;delete UI.d['ap-url'];persist();if(u){toast('Проверяю…');apSync(true)}else toast('Отключено')},
  'ap-sync':function(){toast('Проверяю…');apSync(true)},
  'rc-help':function(){UI.rcHelp=!(UI.rcHelp!=null?UI.rcHelp:!!apBase()&&!D.rcSeen.length)},
  'nt-help':function(){UI.ntHelp=!(UI.ntHelp!=null?UI.ntHelp:!ntGet().length)},
  'nt-slog':function(){var base=apBase(),key=D.ap.key;if(!base||!key)return;toast('Загружаю…');
    Promise.all([fetch(base+'/log',{headers:{'X-Key':key},cache:'no-store'}).then(function(r){if(!r.ok||!isJson(r))throw new Error('Ошибка сервера '+r.status);return r.json()}),
      fetch(base+'/list?nv=2',{headers:{'X-Key':key},cache:'no-store'}).then(function(r){return r.ok&&isJson(r)?r.json():{items:[]}}).catch(function(){return{items:[]}})])
    .then(function(a){var q={};(a[1].items||[]).forEach(function(it){if(it&&it.id)q[it.id]=1});
      var it=(Array.isArray(a[0])?a[0]:[]).map(function(e){if(e.ev==='notif'&&q[e.id])e.queued=1;return e});UI.ntSlog={items:it}})
    .catch(function(e){UI.ntSlog={err:netErr(e)?'Нет связи с сервером':(e&&e.message)||'Ошибка'}}).then(function(){if(!UI.editor)render()})},
  'nt-retry':function(el){var l=ntGet(),x=l.filter(function(e){return String(e.t)===el.dataset.t})[0];if(!x)return;
    var r=parseNotif(x.x);if(r.skip){toast('Снова пропущено: '+r.skip);return}
    l.splice(l.indexOf(x),1);try{localStorage.setItem('budget-nt',JSON.stringify(l))}catch(e){}
    var st=ingestNotif(x.x,x.t0||x.t,'nr'+newId());rebuild();persist();toast(st==='added'?'Записано: '+fmt(r.amount)+' сум':st==='wait'?'Ждёт категорию: '+fmt(r.amount)+' сум':st==='dup'?'Такая оплата уже есть':'Не получилось')},
  'nt-copy':function(){var u=ntUrl();try{navigator.clipboard.writeText(u).then(function(){toast('Адрес скопирован')},function(){toast(u)})}catch(e){toast(u)}},
  'nt-test':function(){UI.ntHelp=true;if(!navigator.onLine){toast('Нет интернета');return}toast('Отправляю…');
    fetch(ntUrl(),{method:'POST',headers:{'Content-Type':'text/plain'},body:'Проверка\nТест Бюджета\nПокупка 1 000 UZS. Магазин: Тест Бюджета'}).then(function(r){
      if(r.status===404)throw new Error('На сервере старый код — обновите его');if(r.status===401)throw new Error('Неверный ключ');if(!r.ok)throw new Error('Ошибка сервера '+r.status);
      toast('Отправлено, забираю…');setTimeout(function(){apSync(true).then(function(){if(!UI.editor)render()})},800)}).catch(function(e){toast(e.message||'Нет связи с сервером')})},
  'ap-help':function(){UI.apHelp=!(UI.apHelp!=null?UI.apHelp:!apBase()||!D.ap.last)},
  'ap-copyurl':function(){var u=apBase()+'/add';try{navigator.clipboard.writeText(u).then(function(){toast('Адрес скопирован')},function(){toast(u)})}catch(e){toast(u)}},
  'ap-code':function(){
    var src=new URL('worker/worker.js',location.href).href,p=fetch(src,{cache:'no-store'}).then(function(r){if(!r.ok)throw 0;return r.text()});
    function fail(){toast('Не скопировалось — открываю код');setTimeout(function(){window.open('https://github.com/orifjonsultonov11-a11y/budget/blob/main/worker/worker.js','_blank')},800)}
    try{
      if(window.ClipboardItem&&navigator.clipboard.write){navigator.clipboard.write([new ClipboardItem({'text/plain':p.then(function(t){return new Blob([t],{type:'text/plain'})})})]).then(function(){toast('Код сервера скопирован')},fail);return}
      p.then(function(t){return navigator.clipboard.writeText(t)}).then(function(){toast('Код сервера скопирован')},fail);
    }catch(e){fail()}
  },
  'ap-copy':function(){var k=D.ap.key;try{navigator.clipboard.writeText(k).then(function(){toast('Ключ скопирован')},function(){toast(k)})}catch(e){toast(k)}},
  'ap-newkey':function(){if(!UI.apKeyArm){UI.apKeyArm=true;setTimeout(function(){UI.apKeyArm=false;render()},5000);return}UI.apKeyArm=false;
    var nk=randKey();if(!apBase()){D.ap.key=nk;persist();toast('Новый ключ создан');return}
    fetch(apBase()+'/rekey',{method:'POST',headers:{'X-Key':D.ap.key,'Content-Type':'application/json'},body:JSON.stringify({key:nk})}).then(function(r){
      if(!r.ok)throw 0;D.ap.key=nk;D.ap.err=null;flush();render();toast('Ключ заменён — обнови его в команде iPhone');
    }).catch(function(){toast('Не удалось сменить ключ: нет связи с сервером')})},
  'ed-close':function(){UI.editor=null},
  'ed-type':function(el){var E=UI.editor;if(E.type!==el.dataset.val){E.type=el.dataset.val;if(E.cat&&C.cat[E.cat]&&C.cat[E.cat].type!==E.type)E.cat=null;E.catParent=null;if(E.panel==='cat')E.panel='cat'}return 'ov'},
  'ed-panel':function(el){var E=UI.editor,p=el.dataset.val;E.panel=E.panel===p?null:p;if(p==='cat')E.catParent=null;return 'ov'},
  key:function(el){
    var E=UI.editor,k=el.dataset.val,x=E.expr,isOp=/[+\-×÷]$/.test(x);
    if(/^\d$/.test(k)){var last=(x.match(/\d+$/)||[''])[0];if(last.length>=12)return 'ov';if(last==='0')x=x.slice(0,-1);x+=k}
    else if(k==='000'){if(x&&!isOp&&(x.match(/\d+$/)||[''])[0].length<=9&&!/(^|[+\-×÷])0$/.test(x))x+='000'}
    else if(k==='⌫')x=x.slice(0,-1);
    else if(k==='C')x='';
    else if(k==='='){x=x?String(Math.max(0,calcEval(x))):''}
    else if(k==='next'){x=x?String(Math.max(0,calcEval(x))):'';E.expr=x==='0'?'':x;E.panel=E.cat?null:'cat';E.catParent=null;return 'ov'}
    else{var op=k==='−'?'-':k;if(!x)return 'ov';if(isOp)x=x.slice(0,-1);x+=op}
    E.expr=x;return 'ov';
  },
  'pick-cat':function(el){var E=UI.editor,id=el.dataset.id;
    if(!E.catParent&&subs(id).length){E.catParent=id;return 'ov'}
    E.cat=id;E.catParent=null;E.panel=calcEval(E.expr)>0?null:'calc';return 'ov'},
  'cat-back':function(){UI.editor.catParent=null;return 'ov'},
  'ed-save':function(el){var ok=edSave(el.dataset.val==='more');return ok&&el.dataset.val!=='more'?undefined:(ok?undefined:'ov')},
  'ed-repeat':function(){return edRepeat()?undefined:'ov'},
  'ed-del':function(){UI.editor.del=true;return 'ov'},
  'ed-del-no':function(){UI.editor.del=false;return 'ov'},
  'ed-del-yes':function(){var id=UI.editor.id,ib=UI.editor.inbox;if(ib){D.inbox=D.inbox.filter(function(x){return x.id!==ib});UI.editor=null;persist();toast('Удалено');return}D.tx=D.tx.filter(function(t){return t.id!==id});UI.editor=null;rebuild();persist();toast('Удалено')},
  zero:function(el){var d=el.dataset.date;if(!entered(d)){D.zero[d]=1;rebuild();persist()}},
  lv:function(el){UI.lv=el.dataset.val},
  hist:function(el){UI.hist=Math.max(0,(UI.hist||0)+(+el.dataset.val))},
  'open-day':function(el){UI.sheet=el.dataset.date;return 'ov'},
  'close-sheet':function(){UI.sheet=null;return 'ov'},
  dismiss:function(el){UI.dismiss[el.dataset.val]=1},
  dseg:function(el){UI.d[el.dataset.key]=el.dataset.val},
  'limit-start':function(){
    var L=+digits(UI.d['ob-limit']);if(!L){toast('Введи сумму на период');return}
    var mode=draft('ob-mode','month'),t=today(),sd=12,per;
    if(mode==='month'){sd=Math.min(31,Math.max(1,parseInt(digits(draft('ob-day','12')),10)||12));per=monthPeriodFor(t,sd)}
    else if(mode==='week')per=weekPeriodFor(t);
    else{var s=draft('ob-start',t),e=draft('ob-end',addDays(t,29));if(!isDate(s)||!isDate(e)||e<s){toast('Проверь даты');return}per={start:s,end:e}}
    var carry=(+digits(UI.d['ob-carry'])||0)*(draft('ob-sign','+')==='-'?-1:1);
    D.limit={mode:mode,startDay:sd,initialCarry:carry,periods:[{start:per.start,end:per.end,limit:L}]};UI.d={};persist();
  },
  'np-start':function(){
    var st=D.limit,last=st.periods[st.periods.length-1],start=addDays(last.end,1),all=compute(),lp=all[all.length-1],defEnd=addDays(start,lp.N-1);if(defEnd<today())defEnd=today();
    var e=draft('np-end',defEnd),L=+digits(draft('np-limit',String(last.limit)));
    if(!isDate(e)||e<start){toast('Проверь дату окончания');return}if(!L){toast('Введи сумму');return}
    st.periods.push({start:start,end:e,limit:L});delete UI.d['np-end'];delete UI.d['np-limit'];persist();toast('Новый период начат');
  },
  'lim-mode':function(el){UI.d['lim-mode']=el.dataset.val},
  'lim-tog':function(el){var k=el.dataset.val;D.limit.cv=1;if(D.limit[k])delete D.limit[k];else D.limit[k]=true;rebuild();persist()},
  'per-carry':function(el){var p=D.limit.periods[+el.dataset.idx],k=el.dataset.val;if(!p||k!=='np'&&k!=='nm')return;if(p[k])delete p[k];else p[k]=1;delete p.cf;persist()},
  'lim-save':function(){
    var st=D.limit,all=compute(),loc=locate(all,today()),p=loc.cur||loc.ended||all[all.length-1],ps=st.periods,i=p.idx,sp=ps[i],mode=draft('lim-mode',st.mode);
    var L=+digits(draft('lim-sum',String(sp.limit)));if(!L){toast('Введи сумму на период');return}
    if(mode==='month'){
      var n=parseInt(digits(draft('lim-day',String(st.startDay||12))),10);if(!(n>=1&&n<=31)){toast('Число месяца — от 1 до 31');return}
      var cur=sp;if(st.mode!=='month'||st.startDay!==n){st.mode='month';st.startDay=n;cur=realign()}
      cur.limit=L;
    }else if(mode==='week'){
      var cw=sp;if(st.mode!=='week'){st.mode='week';cw=realign()}
      cw.limit=L;
    }else{
      var a=draft('lim-start',sp.start),b=draft('lim-end',sp.end),prev=ps[i-1],next=ps[i+1];
      if(!isDate(a)||!isDate(b)||b<a){toast('Проверь даты: конец не раньше начала');return}
      if(next&&b>=next.start){toast('Конец должен быть раньше '+shortDate(next.start));return}
      if(prev&&a<=prev.start){toast('Начало должно быть позже '+shortDate(prev.start));return}
      if(prev)prev.end=addDays(a,-1);
      st.mode='custom';sp.start=a;sp.end=b;sp.limit=L;
    }
    ['lim-mode','lim-sum','lim-day','lim-start','lim-end'].forEach(function(k){delete UI.d[k]});
    persist();var np=compute(),nl=locate(np,today()),q=nl.cur||nl.ended||np[np.length-1];toast('Сохранено: '+range(q));
  },
  'set-back':function(){UI.setView=null;window.scrollTo(0,0)},
  'ap-here':function(){toast('Подключаю…');apHere().then(function(){if(SY&&SY.ek){SY.err=null;SY.dirty=true;sySave();syncNow({force:true})}render();toast(D.ap.err?'Сервер: '+D.ap.err:'Сервер подключён')})},
  'open-ap':function(){UI.setView='ap';window.scrollTo(0,0)},
  'open-sync':function(){UI.setView='sync';UI.syShow=false;UI.syOffArm=false;window.scrollTo(0,0);syncNow()},
  'sy-start':function(){if(!apBase()&&HERE){toast('Подключаю сервер…');apHere().then(function(){if(D.ap.err){render();toast('Сервер: '+D.ap.err);return}A['sy-start']();render()});return}var a=new Uint8Array(32);crypto.getRandomValues(a);SY={ek:u8b64(a),v:0,dirty:true};sySave();syncNow({force:true});toast('Синхронизация включена')},
  'sy-join':function(){var o=syParse(UI.d.sycode);if(!o){toast('Это не код подключения');return}
    if(!D.tx.length){D.cats=[];D.goals=[];rebuild();HS=hsBuild(D)} /* пустое устройство не добавляет свои стандартные категории к данным другого */
    D.ap.url=o.u;D.ap.key=o.k;D.ap.err=null;SY={ek:o.e,v:0,dirty:true};sySave();delete UI.d.sycode;persist();flush();syncNow({force:true});apSync(true);toast('Подключаю…')},
  'sy-now':function(){syncNow({force:true});setTimeout(render,50)},
  'sy-show':function(){UI.syShow=true},
  'sy-copy':function(){var c=syCode();(navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(c):Promise.reject()).then(function(){toast('Код скопирован')},function(){toast('Выделите код и скопируйте вручную')});return 'ov'},
  'sy-off':function(){if(!UI.syOffArm){UI.syOffArm=true;return}UI.syOffArm=false;SY=null;sySave();toast('Синхронизация выключена на этом устройстве')},
  'sy-over':function(){if(!UI.syOverArm){UI.syOverArm=true;return}UI.syOverArm=false;syncNow({overwrite:true,force:true});toast('Заменяю данные на сервере')},
  'open-pin':function(){UI.setView='pin';window.scrollTo(0,0)},
  'ver-tap':function(){var n=Date.now();UI.vt=(UI.vt||[]).filter(function(t){return n-t<3000});UI.vt.push(n);if(UI.vt.length>=5&&statsOn()){UI.vt=[];statsLoad(true)}return 'ov'},
  'stats-reload':function(){statsLoad(false)},
  'open-widget':function(){UI.setView='widget';window.scrollTo(0,0);wsSoon()},
  'wg-copy':function(){
    var p=fetch(new URL('worker/widget.js',location.href).href,{cache:'no-store'}).then(function(r){if(!r.ok)throw 0;return r.text()}).then(function(t){return t.replace('__URL__',apBase()).replace('__KEY__',D.ap.key)});
    function fail(){toast('Не скопировалось — попробуй ещё раз')}
    try{
      if(window.ClipboardItem&&navigator.clipboard.write){navigator.clipboard.write([new ClipboardItem({'text/plain':p.then(function(t){return new Blob([t],{type:'text/plain'})})})]).then(function(){toast('Скрипт скопирован')},fail);return}
      p.then(function(t){return navigator.clipboard.writeText(t)}).then(function(){toast('Скрипт скопирован')},fail);
    }catch(e){fail()}
  },
  'open-notif':function(){UI.setView='notif';window.scrollTo(0,0)},
  'pu-on':function(){puEnable()},
  'pu-off':function(){puDisable()},
  'pu-tog':function(el){var k=el.dataset.val;PU[k]=!PU[k];puSave();puUpdSoon()},
  'pu-wd':function(el){PU.wd=+el.dataset.val;puSave();puUpdSoon()},
  'pu-test':function(el){puTest(el.dataset.val)},
  'report-open':function(){UI.report=today();window.scrollTo(0,0)},
  'report-close':function(){UI.report=null;window.scrollTo(0,0)},
  'open-nx':function(){UI.setView='nx';window.scrollTo(0,0)},
  'nx-back':function(){UI.setView='cats';window.scrollTo(0,0)},
  'nx-tog':function(el){var c=C.cat[el.dataset.id];if(!c)return;c.nx=!c.nx;if(!c.nx)delete c.nx;rebuild();persist();toast('«'+splitName(c.name).label+'» — '+(c.nx?(c.type==='inc'?'не доход, возврат вложений':'не расход, вложение'):(c.type==='inc'?'снова доход':'снова расход')))},
  'open-res':function(){UI.setView='res';window.scrollTo(0,0)},
  'g-new':function(){UI.gForm=!UI.gForm},
  'g-create':function(){var n=String(draft('gn','')).trim(),t=+digits(draft('gt','')),d=draft('gd','');if(!n){toast('Введи название');return}if(!(t>0)){toast('Введи сумму цели');return}
    D.goals.push({id:newId(),name:n,target:t,due:/^\d{4}-\d{2}$/.test(d)?d:null,saved:0,t:Date.now()});['gn','gt','gd'].forEach(function(k){delete UI.d[k]});UI.gForm=false;persist();toast('Цель создана')},
  'g-open':function(el){UI.gOpen=UI.gOpen===el.dataset.id?null:el.dataset.id;UI.gDel=null},
  'pg-t':function(el){UI.pgT=el.dataset.val;UI.pgA=today()},
  'pg-nav':function(el){var n=+el.dataset.val,a=pgShift(UI.pgT,UI.pgA,n);if(n>0&&pgRange(UI.pgT,a).from>today())return;UI.pgA=n>0&&pgRange(UI.pgT,a).to>=today()?today():a},
  'pg-add':function(el){pgAdd(el.dataset.val,el.dataset.key)},
  'g-add':function(el){var g=D.goals.filter(function(x){return x.id===el.dataset.id})[0],a=+digits(UI.d['ga-'+el.dataset.id]);if(!g||!(a>0)){toast('Введи сумму');return}
    var fr=reserve().free;if(a>fr){toast(fr>0?'Свободно только '+fmt(fr):'Свободных денег в запасе нет');return}g.saved=(g.saved||0)+a;delete UI.d['ga-'+g.id];persist();toast('Отложено '+fmt(a))},
  'g-take':function(el){var g=D.goals.filter(function(x){return x.id===el.dataset.id})[0],a=+digits(UI.d['ga-'+el.dataset.id]);if(!g||!(a>0)){toast('Введи сумму');return}
    if(a>(g.saved||0)){toast('В цели только '+fmt(g.saved||0));return}g.saved-=a;delete UI.d['ga-'+g.id];persist();toast('Возвращено '+fmt(a))},
  'g-del':function(el){var id=el.dataset.id;if(UI.gDel!==id){UI.gDel=id;return}D.goals=D.goals.filter(function(x){return x.id!==id});UI.gDel=null;UI.gOpen=null;persist();toast('Цель убрана')},
  'open-debts':function(el){dbReset();UI.dbFrom=el.dataset.from||'settings';UI.tab='debts';UI.setView=null;window.scrollTo(0,0)},
  'db-back':function(){dbBack();window.scrollTo(0,0)},
  'db-open':function(el){var s=UI.dbShut;dbReset();UI.dbShut=s;UI.dbId=el.dataset.id;window.scrollTo(0,0)},
  'db-shut':function(){UI.dbShut=!UI.dbShut},
  'db-new':function(){dbClear();UI.dbPay=null;UI.dbForm=!UI.dbForm;if(UI.dbForm){UI.focusK='db-n';setTimeout(function(){var e=document.getElementById('dbform');if(e)e.scrollIntoView({block:'nearest'})},60)}},
  'db-dir':function(el){UI.dbDir=el.dataset.val},
  'db-create':function(){var n=String(draft('db-n','')).trim(),a=+digits(draft('db-a','')),d=draft('db-d',today()),u=draft('db-u','');
    if(!n){toast('Введите имя');return 'ov'}if(!(a>0)){toast('Введите сумму');return 'ov'}if(!isDate(d)||d>today()){toast('Проверьте дату');return 'ov'}if(u&&(!isDate(u)||u<d)){toast('Срок раньше даты долга');return 'ov'}
    var id=newId(),now=Date.now();D.debts.push({id:id,dir:UI.dbDir||'out',name:n,due:u||null,note:String(draft('db-c','')).trim(),t:now});D.dops.push({id:newId(),debt:id,k:'give',date:d,amount:a,t:now});
    dbReset();UI.dbDir=null;persist();toast('Долг записан')},
  'db-pay-open':function(el){dbClear();UI.dbForm=false;UI.dbOp=null;UI.dbPay=el.dataset.val||'pay';UI.dbPayId=el.dataset.id},
  'db-pay-x':function(){dbClear();UI.dbPay=null},
  'db-pay':function(el){var x=dbList().filter(function(y){return y.d.id===el.dataset.id})[0];if(!x)return;var more=UI.dbPay==='more',rest=x.s.rest,a=+digits(draft('db-pa',more?'':String(rest))),d=draft('db-pd',today());
    if(!(a>0)){toast('Введите сумму');return 'ov'}if(!isDate(d)||d>today()){toast('Проверьте дату');return 'ov'}
    var over=more?0:Math.max(0,a-rest);if(over&&!(UI.dbArm&&UI.dbArm.k==='over'&&UI.dbArm.v===over)){UI.dbArm={k:'over',v:over};return}
    D.dops.push({id:newId(),debt:x.d.id,k:more?'give':'back',date:d,amount:a-over,t:Date.now()});if(over){dbTx(x.d,'pct',over,d);rebuild()}
    dbClear();UI.dbPay=null;persist();toast(more?'Долг увеличен':a>=rest?'Долг закрыт':'Записано, осталось '+fmt(rest-a))},
  'db-op':function(el){var id=el.dataset.id;dbClear();UI.dbPay=null;UI.dbOp=UI.dbOp===id?null:id},
  'db-op-save':function(){var o=D.dops.filter(function(y){return y.id===UI.dbOp})[0];if(!o)return;var a=+digits(draft('db-oa',String(o.amount))),d=draft('db-od',o.date);
    if(!(a>0)){toast('Введите сумму');return 'ov'}if(!isDate(d)||d>today()){toast('Проверьте дату');return 'ov'}
    var r=dbSum(dbEvents()[o.debt]).rest+(o.k==='give'?a-o.amount:o.amount-a);if(r<0&&a!==o.amount){toast('Возвратов станет больше, чем сам долг');return 'ov'}
    o.amount=a;o.date=d;dbClear();UI.dbOp=null;persist();toast('Изменено')},
  'db-op-del':function(){var o=D.dops.filter(function(y){return y.id===UI.dbOp})[0];if(!o)return;
    if(o.k==='give'&&dbSum(dbEvents()[o.debt]).rest-o.amount<0){toast('Возвратов станет больше, чем сам долг');return 'ov'}
    if(!(UI.dbArm&&UI.dbArm.k==='op')){UI.dbArm={k:'op'};return}
    D.dops=D.dops.filter(function(y){return y!==o});dbClear();UI.dbOp=null;persist();toast('Удалено')},
  'db-edit':function(){dbClear();UI.dbEdit=!UI.dbEdit},
  'db-edir':function(el){var d=dbGet(UI.dbId);if(d&&d.dir!==el.dataset.val){d.dir=el.dataset.val;persist()}},
  'db-esave':function(){var d=dbGet(UI.dbId);if(!d)return;var n=String(draft('db-en',d.name)).trim(),u=draft('db-eu',d.due||'');if(!n){toast('Введите имя');return 'ov'}if(u&&!isDate(u)){toast('Проверьте срок');return 'ov'}
    d.name=n;d.due=u||null;d.note=String(draft('db-ec',d.note||'')).trim();dbClear();UI.dbEdit=false;persist();toast('Изменено')},
  'db-off':function(){var x=dbList().filter(function(y){return y.d.id===UI.dbId})[0];if(!x||!dbOpen(x))return;if(!(UI.dbArm&&UI.dbArm.k==='off')){UI.dbArm={k:'off'};return}
    var out=x.d.dir==='out';dbTx(x.d,'off',x.s.rest,today());UI.dbPay=null;dbClear();rebuild();persist();toast(out?'Списано в расход':'Записано в доход')},
  'db-del':function(){var id=UI.dbId;if(!(UI.dbArm&&UI.dbArm.k==='del')){UI.dbArm={k:'del'};return}
    D.tx.forEach(function(t){if(t.debt===id){delete t.debt;delete t.dk}});D.dops=D.dops.filter(function(o){return o.debt!==id});D.debts=D.debts.filter(function(d){return d.id!==id});dbReset();rebuild();persist();toast('Долг удалён');window.scrollTo(0,0)},
  'open-lim':function(){UI.setView='lim';window.scrollTo(0,0)},
  'open-imp':function(){UI.setView='imp';window.scrollTo(0,0)},
  'open-bak':function(){UI.setView='bak';window.scrollTo(0,0)},
  'open-trim':function(){UI.setView='trim';UI.trimArm=false;if(!UI.d.trimDate)UI.d.trimDate=mkOf(today())+'-01';window.scrollTo(0,0)},
  'trim-lim':function(){UI.trimLim=UI.trimLim===false;UI.trimArm=false},
  'trim-go':function(){var cut=UI.d.trimDate,pl=trimPlan(cut,UI.trimLim!==false);if(!pl.tx){toast('До этой даты операций нет');return}
    function go(){trimApply(cut,UI.trimLim!==false);UI.trimArm=false;UI.setView=null;toast('Удалено операций: '+pl.tx);render()}
    if(SEC.pin){confirmPin('Подтвердите удаление старых операций',go);return}
    if(!UI.trimArm){UI.trimArm=true;return}go()},
  sp:function(el){UI.sp=el.dataset.val},
  snav:function(el){var n=+el.dataset.val,a=UI.sAnchor;UI.sAnchor=UI.sp==='week'?addDays(a,7*n):UI.sp==='year'?((+a.slice(0,4)+n)+'-01-01'):(addMonths(mkOf(a),n)+'-01')},
  stype:function(el){UI.sType=el.dataset.val;UI.sCat=null;UI.sShop=null},
  scat:function(el){UI.sCat=el.dataset.val;window.scrollTo(0,0)},
  rp:function(el){UI.rp=el.dataset.val;UI.rSort=null},
  'rp-per':function(el){var v=el.dataset.val;if(v==='custom'&&UI.rPer!=='custom'){var R=rpPeriod();UI.rFrom=R.from;UI.rTo=R.to}UI.rPer=v},
  'rp-nav':function(el){var n=+el.dataset.val,a=UI.rAnchor,p=UI.rPer;if(p==='custom'){var R=rpPeriod();UI.rFrom=addDays(R.from,n*R.n);UI.rTo=addDays(R.to,n*R.n);return}UI.rAnchor=addMonths(mkOf(a),n*(p==='year'?12:p==='quarter'?3:1))+'-01'},
  'rp-set':function(el){var v=el.dataset.val;v=v==='true'?true:v==='false'?false:/^\d+$/.test(v)?+v:v;rpc()[el.dataset.key]=v;rpcSave()},
  'rp-cat-t':function(el){var c=rpc(),s=(c.cats||[]).slice(),id=el.dataset.val,i=s.indexOf(id);if(i>=0)s.splice(i,1);else s.push(id);c.cats=s;rpcSave()},
  'rp-cats-all':function(){rpc().cats=[];rpcSave()},
  'rp-col':function(el){var c=rpc();c.hide=c.hide||{};if(c.hide[el.dataset.val])delete c.hide[el.dataset.val];else c.hide[el.dataset.val]=1;rpcSave()},
  'rp-reset':function(){rpc();delete RPC[UI.rp];rpcSave();UI.rSort=null;toast('Настройки сброшены')},
  'rp-fold':function(){UI.rsFold=!(UI.rsFold==null?!DESK&&TOUCH:UI.rsFold)},
  'rp-sort':function(el){var a=el.dataset.val.split(':').map(Number),s=UI.rSort;UI.rSort=s&&s.t===a[0]&&s.i===a[1]?{t:a[0],i:a[1],d:-s.d}:{t:a[0],i:a[1],d:-1}},
  'rp-csv':function(){rpCSV();return 'ov'},
  'rp-print':function(){setTimeout(function(){window.print()},50);return 'ov'},
  'rp-back':function(){UI.tab='stats';window.scrollTo(0,0)},
  'rp-cat':function(el){var R=rpPeriod();UI.tab='stats';UI.sp=UI.rPer==='year'?'year':'month';UI.sAnchor=R.from;UI.sType=(C.cat[el.dataset.val]||{}).type||'exp';UI.sShop=null;UI.sCat=el.dataset.val;window.scrollTo(0,0)},
  'sshop-r':function(el){UI.tab='stats';UI.sCat=null;UI.sShop=el.dataset.val;window.scrollTo(0,0)},
  'ops-scat':function(el){UI.tab='stats';UI.sp='month';UI.sAnchor=UI.month+'-01';UI.sType='exp';UI.sShop=null;UI.sCat=el.dataset.val;window.scrollTo(0,0)},
  'pwa-install':function(){var p=UI.pwa;if(!p)return;p.prompt();p.userChoice.then(function(c){if(c&&c.outcome==='accepted'){UI.pwa=null;toast('Приложение установлено');render()}}).catch(function(){})},
  'scat-back':function(){UI.sCat=null},
  sshop:function(el){UI.sShop=el.dataset.val;window.scrollTo(0,0)},
  'sshop-back':function(){UI.sShop=null},
  'go-res':function(){UI.tab='settings';UI.setView='res';UI.sShop=null;window.scrollTo(0,0)},
  'open-cats':function(){UI.setView='cats';window.scrollTo(0,0)},
  'open-pgs':function(){UI.setView='pgs';UI.pgOpen=null;UI.pgAddT=null;window.scrollTo(0,0)},
  'pgs-back':function(){UI.setView=null},
  'pgs-open':function(el){var id=el.dataset.id;if(!id)return;UI.pgOpen=UI.pgOpen===id?null:id},
  'pgs-addopen':function(el){UI.pgAddT=el.dataset.val||null;UI.pgOpen=null},
  'pgs-mv':function(el){pgMat();var id=el.dataset.id,t=el.dataset.val,f=pgWhere(id);if(!f||f===t)return;D.pg[f]=D.pg[f].filter(function(x){return x!==id});D.pg[t].push(id);persist();toast('Перенесено: '+PG[t].t.toLowerCase())},
  'pgs-up':function(el){pgMat();var id=el.dataset.id,k=pgWhere(id),a=D.pg[k],i=a.indexOf(id);if(i>0){a.splice(i,1);a.splice(i-1,0,id);persist()}},
  'pgs-down':function(el){pgMat();var id=el.dataset.id,k=pgWhere(id),a=D.pg[k],i=a.indexOf(id);if(i>=0&&i<a.length-1){a.splice(i,1);a.splice(i+1,0,id);persist()}},
  'pgs-rm':function(el){pgMat();var id=el.dataset.id,k=pgWhere(id);if(!k)return;D.pg[k]=D.pg[k].filter(function(x){return x!==id});UI.pgOpen=null;persist();toast('Убрано из вкладки. Категория и операции остались')},
  'pgs-add':function(el){pgMat();var id=el.dataset.id,k=el.dataset.val;if(!pgWhere(id))D.pg[k].push(id);UI.pgAddT=null;persist()},
  'pgs-cats':function(){UI.setView='cats';UI.catType='exp';UI.pgAddT=null;window.scrollTo(0,0)},
  'pgs-reset':function(){delete D.pg;UI.pgOpen=null;UI.pgAddT=null;persist();toast('Вкладки как по умолчанию')},
  'cats-back':function(){UI.setView=null},
  'pin-on':function(){UI.lock={mode:'new',step:1,setup:true,buf:''}},
  'pin-change':function(){confirmPin('Введи текущий пароль',function(){UI.lock={mode:'new',step:1,buf:''}})},
  'rec-change':function(){confirmPin('Введи текущий пароль',function(){UI.lock={mode:'recset'}})},
  'pin-off':function(){confirmPin('Введи пароль, чтобы выключить',function(){SEC={};secSave();toast('Пароль выключен')})},
  'fid-toggle':function(){if(SEC.fid){SEC.fid=null;secSave();toast(BIO+' выключен');return}fidEnable()},
  'pin-key':function(el){return pinKey(el.dataset.val)},
  'pin-cancel':function(){var L=UI.lock;if(L&&L.mode!=='unlock'&&!L.forced){UI.lock=null;['rec1','rec2','rec-in'].forEach(function(k){delete UI.d[k]})}},
  'pin-forgot':function(){UI.lock={mode:'recover'};delete UI.d['rec-in']},
  'pin-back':function(){UI.lock={mode:'unlock',buf:''}},
  'rec-check':function(){recCheck()},
  'rec-save':function(){recSave()},
  'fid-go':function(){fidUnlock(false)},
  ctype:function(el){UI.catType=el.dataset.val},
  'cat-grp':function(el){var c=UI.catEdit&&C.cat[UI.catEdit.id];if(!c)return;if(el.dataset.val)c.grp=el.dataset.val;else delete c.grp;persist();return 'ov'},
  'cat-limit':function(el){var c=C.cat[el.dataset.id];if(!c)return;var p=c.parent&&C.cat[c.parent];if(p&&p.nl){toast('Сначала включи «'+splitName(p.name).label+'»');return}c.nl=!c.nl;rebuild();persist();return UI.catEdit?'both':undefined},
  'cat-color':function(el){var e=UI.catEdit,c=e.id&&C.cat[e.id],v=el.dataset.val===''?null:+el.dataset.val;if(!c){e.color=v;return 'ov'}if(v==null)delete c.color;else c.color=v;rebuild();persist()},
  'cat-icon':function(el){var e=UI.catEdit,c=e.id&&C.cat[e.id];if(!c){e.icon=el.dataset.val;return 'ov'}c.icon=el.dataset.val;rebuild();persist()},
  'cat-edit':function(el){UI.catEdit={id:el.dataset.id};delete UI.d.cname;return 'ov'},
  'cat-new':function(){UI.catEdit={id:null,type:UI.catType,parent:null};UI.d.cname='';return 'ov'},
  'cat-sub':function(){var c=C.cat[UI.catEdit.id];UI.catEdit={id:null,type:c.type,parent:c.id};UI.d.cname='';return 'ov'},
  'cat-close':function(){UI.catEdit=null;delete UI.d.cname},
  'cat-save':function(){
    var e=UI.catEdit,name=String(draft('cname',e.id&&C.cat[e.id]?C.cat[e.id].name:'')).trim();if(!name){toast('Введи название');return 'ov'}
    if(e.id){var oc=C.cat[e.id],os=splitName(oc.name);if(name!==os.label)oc.name=name;toast('Сохранено')}
    else{var sib=D.cats.filter(function(c){return c.type===e.type&&c.parent===(e.parent||null)}),mx=sib.reduce(function(a,c){return Math.max(a,c.order)},0);
      var nc={id:newId(),name:name,type:e.type,parent:e.parent||null,order:mx+1,archived:false,nl:false};if(e.icon)nc.icon=e.icon;if(e.color!=null&&!nc.parent)nc.color=e.color;D.cats.push(nc);toast('Категория добавлена')}
    UI.catEdit=null;delete UI.d.cname;rebuild();persist();
  },
  'cat-move':function(el){
    var c=C.cat[UI.catEdit.id],sib=D.cats.filter(function(x){return x.type===c.type&&(x.parent||null)===(c.parent||null)&&x.archived===c.archived}).sort(function(a,b){return a.order-b.order});
    var i=sib.indexOf(c),j=i+(+el.dataset.val);if(j<0||j>=sib.length)return 'ov';var tmp=sib[i];sib[i]=sib[j];sib[j]=tmp;sib.forEach(function(x,k){x.order=k+1});rebuild();persist();return 'both';
  },
  'cat-mopen':function(){var e=UI.catEdit;e.mOpen=!e.mOpen;e.mTo=null;return 'ov'},
  'cat-merge':function(el){var e=UI.catEdit,c=C.cat[e.id],to=C.cat[el.dataset.id];if(!c||!to)return 'ov';if(e.mTo!==to.id){e.mTo=to.id;return 'ov'}
    var n=D.tx.filter(function(t){return t.cat===c.id||(C.cat[t.cat]&&C.cat[t.cat].parent===c.id)}).length;mergeCatInto(c,to);dedupCats();UI.catEdit=null;rebuild();persist();toast('Перенесено операций: '+n+' → «'+splitName(to.name).label+'»');return 'both'},
  'cat-arch':function(){var c=C.cat[UI.catEdit.id];c.archived=!c.archived;rebuild();persist();toast(c.archived?'Скрыта':'Снова в выборе');UI.catEdit=null},
  'cat-del':function(){var e=UI.catEdit;if(!e.delArm){e.delArm=true;return 'ov'}D.cats=D.cats.filter(function(c){return c.id!==e.id});UI.catEdit=null;rebuild();persist();toast('Удалено')},
  'start-empty':function(){D.cats=defaultCats();rebuild();persist()},
  'imp-cancel':function(){UI.pending=null;UI.pendingKind=null},
  'imp-ok':function(){confirmPin('Подтверди замену данных',function(){applyPending();window.scrollTo(0,0)})},
  'export':function(){exportBackup()},
  'do-update':function(){if(UI.updating)return;UI.updating=true;doUpdate()},
  reset:function(){
    function wipe(){if(SY){SY=null;sySave()}HS=null;D=normalize(emptyData());UI.resetArm=false;UI.tab='ops';UI.setView=null;rebuild();persist();toast('Все данные удалены')}
    if(SEC.pin){confirmPin('Подтверди удаление всех данных',wipe);return}
    if(UI.resetArm){wipe();return}UI.resetArm=true;setTimeout(function(){if(UI.resetArm){UI.resetArm=false;render()}},5000)}
};
document.addEventListener('click',function(e){
  var el=e.target.closest('[data-act]');
  if(!el){var tp=e.target.closest('[data-tip]');if(tp)showTip(tp,e);else hideTip();return}
  hideTip();
  if(el.disabled)return;var f=A[el.dataset.act];if(!f)return;
  if(el.dataset.act!=='reset')UI.resetArm=false;
  var r=f(el);
  if(r==='ov')renderOv();else render();
});
function showTip(el,e){tipEl.textContent=el.getAttribute('data-tip');tipEl.classList.add('show');var w=tipEl.offsetWidth,h=tipEl.offsetHeight,x=Math.min(window.innerWidth-w-8,Math.max(8,e.clientX-w/2)),y=e.clientY-h-14;if(y<8)y=e.clientY+18;tipEl.style.left=x+'px';tipEl.style.top=y+'px'}
function hideTip(){tipEl.classList.remove('show')}
window.addEventListener('scroll',hideTip,{passive:true});
document.addEventListener('input',function(e){
  var el=e.target;
  if(el.dataset&&el.dataset.e&&UI.editor){UI.editor[el.dataset.e]=el.value;sugShow(el.dataset.e);return}
  var k=el.dataset&&el.dataset.k;if(!k)return;
  if(k==='search'){UI.search=el.value;render();return}
  if(k==='fltq'){if(UI.flt){UI.flt.q=el.value;render()}return}
  if(k==='rpq'){rpc().q=el.value;rpcSave();UI.focusK='rpq';render();return}
  if(el.hasAttribute('data-money')){var d=digits(el.value).slice(0,12);UI.d[k]=d;var f=d===''?'':nf.format(+d);if(el.value!==f)el.value=f}else UI.d[k]=el.value;
  if(k==='rpmin'){rpc().min=+UI.d[k]||0;rpcSave();UI.focusK='rpmin';render()}
  if(k==='trimDate'&&isDate(el.value))render();
});
document.addEventListener('change',function(e){
  var el=e.target;
  if(el.dataset&&el.dataset.e==='date'&&UI.editor){UI.editor.date=el.value||today();return}
  if(el.dataset&&el.dataset.flt&&UI.flt){UI.flt.cat=el.value;render();return}
  if(el.dataset&&el.dataset.rp&&isDate(el.value)){if(el.dataset.rp==='from')UI.rFrom=el.value;else UI.rTo=el.value;render();return}
  if(el.dataset&&el.dataset.file&&el.files&&el.files[0]){handleFile(el.dataset.file,el.files[0]);el.value=''}
  if(el.dataset&&el.dataset.pu){PU[el.dataset.pu]=+el.value;puSave();puUpdSoon();render()}
});
document.addEventListener('focusin',function(e){var m=e.target.dataset&&e.target.dataset.mode;if(m){UI.d['lim-mode']=m;document.querySelectorAll('.opt').forEach(function(o){o.classList.toggle('on',o.dataset.opt===m)})}});
document.addEventListener('keydown',function(e){if(e.key==='Enter'&&UI.lock){if(e.target.dataset.k==='rec-in')recCheck();else if(e.target.dataset.k==='rec2')recSave()}});
document.addEventListener('focusin',function(e){var ed=document.getElementById('ed');if(ed&&e.target.matches&&e.target.matches('[data-e="note"],[data-e="memo"]')){ed.classList.add('typing');sugShow(e.target.dataset.e);
  setTimeout(function(){var b=document.querySelector('#ed .sug:not(:empty)');if(b)b.scrollIntoView({block:'nearest'})},300)}});
/* нажатие на подсказку не должно убирать фокус с поля раньше времени */
document.addEventListener('mousedown',function(e){if(e.target.closest&&e.target.closest('[data-act="sug"]'))e.preventDefault()});
document.addEventListener('focusout',function(e){var ed=document.getElementById('ed');if(ed&&e.target.matches&&e.target.matches('[data-e="note"],[data-e="memo"]'))setTimeout(function(){var a=document.activeElement;if(!(a&&a.matches&&a.matches('[data-e="note"],[data-e="memo"]'))){ed.classList.remove('typing');sugShow(null)}},50)});
document.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target.matches&&e.target.matches('[data-e]')){e.target.blur()}});
document.addEventListener('keydown',function(e){var t=e.target;if(e.key==='Enter'&&t.dataset&&t.dataset.pg){e.preventDefault();UI.focusK=t.dataset.k;if(pgAdd(t.dataset.pg,t.dataset.k))render()}});

/* клавиатура (компьютер): калькулятор в редакторе, пароль, горячие клавиши */
function inField(e){var t=e.target;return t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.tagName==='SELECT'||t.isContentEditable)}
document.addEventListener('keydown',function(e){
  if(e.ctrlKey&&e.key==='Enter'&&UI.editor){e.preventDefault();var a=document.activeElement;if(a&&a.blur)a.blur();if(edSave(false))render();else renderOv();return}
  if(inField(e)||e.ctrlKey||e.metaKey||e.altKey)return;
  var k=e.key,L=UI.lock;
  if(L&&L.mode!=='recset'&&L.mode!=='recover'){if(/^\d$/.test(k)){e.preventDefault();pinKey(k);render()}else if(k==='Backspace'){e.preventDefault();pinKey('del');render()}return}
  if(L)return;
  if(UI.editor){var E=UI.editor,map={'*':'×','x':'×','/':'÷','-':'−','+':'+','=':'=','Backspace':'⌫','Delete':'C','c':'C','C':'C',',':'000'};
    if(k==='Escape'){e.preventDefault();if(E.panel==='cat'&&E.catParent){E.catParent=null;renderOv()}else{UI.editor=null;render()}return}
    if(k==='Enter'){e.preventDefault();if(E.panel==='calc'||!E.panel&&!E.cat){A.key({dataset:{val:'next'}});renderOv()}else if(edSave(false))render();else renderOv();return}
    if(/^\d$/.test(k)||map[k]){if(E.panel!=='calc'){E.panel='calc'}e.preventDefault();A.key({dataset:{val:/^\d$/.test(k)?k:map[k]}});renderOv()}
    return}
  if(k==='Escape'){if(UI.catEdit){UI.catEdit=null;renderOv()}else if(UI.sheet){UI.sheet=null;renderOv()}else if(UI.search!==null){UI.search=null;render()}else if(UI.flt&&UI.tab==='ops'){UI.flt=null;render()}else if(UI.sShop){UI.sShop=null;render()}else if(UI.sCat){UI.sCat=null;render()}else if(UI.setView){UI.setView=null;render()}else if(UI.tab==='debts'){dbBack();render()}return}
  if(UI.catEdit||UI.sheet||!UI.loaded||!D||!D.cats.length)return;
  if(k==='n'||k==='N'||k==='т'||k==='Т'||k==='+'){e.preventDefault();A.add({dataset:{}});renderOv();return}
  if(k==='/'||k==='.'){e.preventDefault();UI.tab='ops';UI.setView=null;A.search();render();return}
  if((k==='ArrowLeft'||k==='ArrowRight')&&UI.tab==='reports'){A['rp-nav']({dataset:{val:k==='ArrowLeft'?-1:1}});render();return}
  if((k==='ArrowLeft'||k==='ArrowRight')&&(UI.tab==='ops'||UI.tab==='stats'||UI.tab==='per')){var n=k==='ArrowLeft'?-1:1;if(UI.tab==='per')A['pg-nav']({dataset:{val:n}});else if(UI.tab==='ops'){if(UI.ov==='months')UI.year+=n;else A.month({dataset:{val:n}})}else A.snav({dataset:{val:n}});render()}
});
/* Ctrl+V вне полей ввода — вставить чек */
document.addEventListener('paste',function(e){
  if(inField(e)||UI.lock||!UI.loaded||!D||!D.cats.length)return;
  var txt=e.clipboardData&&e.clipboardData.getData('text');if(!txt)return;e.preventDefault();
  if(txt.trim().length<10){toast('В буфере нет чека');return}
  var st=ingestReceipt(txt.slice(0,6000),Date.now());
  if(st==='none'){toast('В буфере не похоже на чек');return}
  if(st==='dup'){toast('Этот чек уже записан');return}
  rebuild();persist();toast(st==='added'?'Чек записан':'Чек ждёт категорию');if(!UI.editor)render();
});
/* кнопка «Назад» Android (версия 17.8): без неё жест «назад» закрывает всё приложение.
   Пока открыто что-то закрываемое — в истории лежит одна запись-заглушка; «назад» закрывает верхний слой (как Esc) и ставит заглушку снова.
   На главном экране («Операции») заглушки нет — «назад» выходит из приложения, как принято на Android. */
var HG=false,HGskip=false;
function canBack(){return !!(UI.loaded&&D&&D.cats.length&&(UI.editor||UI.catEdit||UI.sheet||UI.report||UI.search!==null||UI.flt||UI.sShop||UI.sCat||UI.setView||UI.tab!=='ops'))}
function hgArm(){
  if(!TOUCH||HGskip)return;var cb=canBack();
  try{if(cb&&!HG){history.pushState({bg:1},'');HG=true}else if(!cb&&HG){HG=false;HGskip=true;history.back()}}catch(e){}
}
function backStep(){
  var E=UI.editor;
  if(E){if(E.panel==='cat'&&E.catParent){E.catParent=null;return 'ov'}UI.editor=null;return 'all'}
  if(UI.catEdit){UI.catEdit=null;return 'ov'}
  if(UI.sheet){UI.sheet=null;return 'ov'}
  if(UI.report)UI.report=null;
  else if(UI.search!==null)UI.search=null;
  else if(UI.flt&&UI.tab==='ops')UI.flt=null;
  else if(UI.sShop)UI.sShop=null;
  else if(UI.sCat)UI.sCat=null;
  else if(UI.setView)UI.setView=null;
  else if(UI.tab==='debts')dbBack();
  else if(UI.tab==='reports'&&!DESK)UI.tab='stats';
  else if(UI.tab!=='ops')UI.tab='ops';
  else return false;
  window.scrollTo(0,0);return 'all';
}
window.addEventListener('popstate',function(){
  if(HGskip){HGskip=false;hgArm();return}
  HG=false;if(!TOUCH||UI.lock)return hgArm();
  var r=backStep();if(r==='ov')renderOv();else if(r)render();else hgArm();
});
/* «Поделиться» → «Бюджет» (Android, share_target в манифесте): текст чека приходит в адресе ?text=… ; ярлык на иконке ?a=add */
function shareIn(search){
  var q;try{q=new URLSearchParams(search||'')}catch(e){return}
  var txt=[q.get('title'),q.get('text'),q.get('url')].filter(function(x){return x&&String(x).trim()}).join('\n'),act=q.get('a');
  if(!txt&&!act)return;
  try{history.replaceState(null,'',location.pathname)}catch(e){}
  if(!D||!D.cats.length)return;
  if(act==='add'){UI.tab='ops';UI.setView=null;A.add({dataset:{}});return}
  UI.tab='ops';UI.setView=null;UI.report=null;
  if(txt.trim().length<10){toast('Пришёл пустой текст — чека нет');return}
  var st=ingestReceipt(txt.slice(0,6000),Date.now());
  if(st==='none'){toast('Это не похоже на чек');return}
  if(st==='dup'){toast('Этот чек уже записан');return}
  rebuild();persist();toast(st==='added'?'Чек записан':'Чек ждёт категорию');
}
/* подсказки графиков при наведении мыши */
document.addEventListener('mouseover',function(e){if(TOUCH)return;var tp=e.target.closest&&e.target.closest('[data-tip]');if(tp)showTip(tp,e);else hideTip()});
/* установка в Chrome (Windows): своя кнопка в «Настройках» */
window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();UI.pwa=e;if(UI.tab==='settings'&&!UI.setView)render()});
window.addEventListener('appinstalled',function(){UI.pwa=null});
window.addEventListener('resize',deskCheck);deskCheck();

/* iOS ignores user-scalable=no: block pinch-zoom by hand */
['gesturestart','gesturechange','gestureend'].forEach(function(n){document.addEventListener(n,function(e){e.preventDefault()},{passive:false})});
document.addEventListener('touchmove',function(e){if(e.scale!==undefined&&e.scale!==1)e.preventDefault()},{passive:false});

/* ================= init ================= */
async function init(){
  render();
  idb=await idbOpen();
  var d=idb?await idbGet('state'):null;
  if(!d){try{d=JSON.parse(localStorage.getItem('budget-app-v2')||'null')}catch(e){}}
  var fresh=!d;
  D=normalize(d);HS=hsBuild(D);
  if(fresh){try{var old=JSON.parse(localStorage.getItem('budget-tracker-v1')||'null');if(old&&old.settings&&Array.isArray(old.settings.periods)&&old.settings.periods.length){D.limit=old.settings;persist()}}catch(e){}}
  var sc=idb?await idbGet('sec'):null;if(!sc){try{sc=JSON.parse(localStorage.getItem('budget-sec')||'null')}catch(e){}}SEC=sc||{};
  if(SEC.pin)UI.lock={mode:'unlock',buf:''};
  rebuild();reconcile();UI.loaded=true;dedupNow();fabWant();shareIn(location.search);puOpen(location.search);render();
  if(SEC.pin&&SEC.fid)setTimeout(function(){fidUnlock(true)},350);
  try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist()}catch(e){}
  if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js').catch(function(){});
  setInterval(tick,30000);checkUpdate();apSync(true);statsPing();syncNow();puCheck();
}
window.__budget={get D(){return D},PU:function(){return PU},notesBuild:function(){return notesBuild()},sync:function(o){return syncNow(o)},save:function(){rebuild();persist();flush()},UI:UI,render:render,parseReceipt:parseReceipt,dailyNote:dailyNote,weeklyNote:weeklyNote,widgetSummary:widgetSummary};
init();
})();
