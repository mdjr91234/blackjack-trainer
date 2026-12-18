'use strict';
// ---------- constants ----------
const UP = ['2','3','4','5','6','7','8','9','10','A'];
const ORDER = ['BASE','-6','-4','-2','-1','+3','+5','+7','+8','+10'];
const RANGE = { 'BASE':[0,2], '-6':[-8,-6], '-4':[-5,-4], '-2':[-3,-2], '-1':[-1,-1],
  '+3':[3,4], '+5':[5,6], '+7':[7,7], '+8':[8,9], '+10':[10,12] };
const CHART_LABEL = c => c==='BASE' ? 'Basic (TC 0 to +2)' : 'TC ' + c + (c[0]==='+' ? ' and up' : ' and below');
const ACTION_NAME = { H:'Hit', S:'Stand', D:'Double', P:'Split', R:'Surrender' };
const CODE_TEXT = {
  H:'Hit', S:'Stand', D:'Double (hit if doubling not allowed)', Ds:'Double (stand if doubling not allowed)',
  P:'Split', Ph:'Split (hit if DAS not allowed)', Rh:'Surrender (hit if not allowed)',
  Rs:'Surrender (stand if not allowed)', Rp:'Surrender (split if not allowed)',
  'S/Rs':'Stand or Surrender (both fine)', 'S/Rh':'Stand or Surrender (both fine)'
};
const ACCEPT = { H:['H'], S:['S'], D:['D'], Ds:['D'], P:['P'], Ph:['P'], Rh:['R'], Rs:['R'], Rp:['R'],
  'S/Rs':['S','R'], 'S/Rh':['S','R'] };
const SUITS = ['♠','♥','♦','♣'];

// ---------- helpers ----------
const $ = id => document.getElementById(id);
const rnd = n => Math.floor(Math.random()*n);
const pick = a => a[rnd(a.length)];
function sig(code){ return ACCEPT[code].slice().sort().join(''); }
function cellCode(chart, type, key, ui){ return CHARTS[chart][type][key][ui]; }
function isDev(chart, type, key, ui){
  return chart !== 'BASE' && sig(cellCode(chart,type,key,ui)) !== sig(cellCode('BASE',type,key,ui));
}
function isObvious(type, key, code){
  if (type==='hard'){ const t=+key; return (t>=17 && code==='S') || (t<=8 && code==='H'); }
  if (type==='soft') return +key>=8 && code==='S';          // A,8 and A,9 standing
  if (type==='pair') return (key==='A' && code==='P') || (key==='10' && code==='S');
  return false;
}
function tcToChart(tc){
  if (tc>=3){ const s=[10,8,7,5,3].find(x=>x<=tc); return '+'+s; }
  if (tc<=-1){ const s=[6,4,2,1].find(x=>x<=-tc); return '-'+s; }
  return 'BASE';
}
function fmtTC(tc){ return (tc>0?'+':'') + tc; }

// ---------- persistence ----------
const DEFAULTS = { mode:'BASE', fixed:'+3', tHard:true, tSoft:true, tPair:true, focus:'interesting',
  smart:true, hintTC:false, ins:false };
let settings = Object.assign({}, DEFAULTS), stats = {};
function load(){ try{ Object.assign(settings, JSON.parse(localStorage.getItem('bj_settings')||'{}')); stats = JSON.parse(localStorage.getItem('bj_stats')||'{}'); }catch(e){} }
function save(){ try{ localStorage.setItem('bj_settings', JSON.stringify(settings)); localStorage.setItem('bj_stats', JSON.stringify(stats)); }catch(e){} }

// ---------- question generation ----------
let current = null, last = null, answered = false, session = {n:0, ok:0};

function chooseChart(){
  const m = settings.mode;
  if (m==='BASE') return {chart:'BASE', tc:pick([0,1,2])};
  if (m==='FIXED'){ const c=settings.fixed; const r=RANGE[c]; return {chart:c, tc:r[0]+rnd(r[1]-r[0]+1)}; }
  let pool = ORDER.filter(c => m==='RANDOM' || (m==='NEG' ? c[0]==='-' : c[0]==='+'));
  const c = pick(pool); const r = RANGE[c];
  return {chart:c, tc:r[0]+rnd(r[1]-r[0]+1)};
}
function candidates(chart){
  const types = [settings.tHard&&'hard', settings.tSoft&&'soft', settings.tPair&&'pair'].filter(Boolean);
  const out = [];
  for (const type of types) for (const key of Object.keys(CHARTS[chart][type])){
    if (type==='hard' && (+key>=20)) continue;           // 20/21 covered by pair row / trivial
    if (type==='pair' && key==='5') continue;            // 5,5 is played as hard 10, never split
    if (type==='hard' && key==='11') continue;          // hard 11 doubling questions excluded by request
    for (let ui=0; ui<10; ui++){
      const code = cellCode(chart,type,key,ui), dev = isDev(chart,type,key,ui);
      const f = settings.focus;
      if (f==='dev' && chart!=='BASE' && !dev) continue;
      if (f!=='all' && !dev && isObvious(type,key,code)) continue;
      out.push({chart,type,key,ui,code,dev});
    }
  }
  return out;
}
function weight(c){
  if (!settings.smart) return 1;
  const s = stats[c.chart+'|'+c.type+'|'+c.key+'|'+c.ui];
  if (!s) return 2.5;                                     // unseen cells first
  const miss = s[1]/s[0];
  return 0.6 + 5*miss + (s[0]<3 ? 1 : 0);
}
function nextQuestion(){
  let tries=0, q;
  do {
    const {chart,tc} = chooseChart();
    let cands = candidates(chart);
    if (!cands.length) cands = candidates('BASE');
    if (last && cands.length>1) cands = cands.filter(c => !(c.chart===last.chart&&c.type===last.type&&c.key===last.key&&c.ui===last.ui));
    if (!cands.length) { alert('No hands match your settings - enable a hand type.'); return; }
    const w = cands.map(weight), tot = w.reduce((a,b)=>a+b,0);
    let r = Math.random()*tot, i=0; while ((r-=w[i])>0 && i<cands.length-1) i++;
    q = Object.assign({tc}, cands[i]);
  } while (false && tries++<3);
  q.isIns = settings.ins && UP[q.ui]==='A' && Math.random()<0.4;
  q.cards = dealCards(q);
  buildTable(q);
  last = q; current = q; answered = false;
  render();
}
// ---------- count drill: table of hands ----------
const RANKS = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
const SEATS = 5, DECK_OPTS = [1,1.5,2,2.5,3,3.5,4,4.5,5];
function hiLo(r){ return ['2','3','4','5','6'].includes(r) ? 1 : ['7','8','9'].includes(r) ? 0 : -1; }
function handTotal(ranks){
  let t=0, aces=0;
  for (const r of ranks){ if (r==='A'){ aces++; t+=11; } else t += ['J','Q','K'].includes(r) ? 10 : +r; }
  while (t>21 && aces-- > 0) t-=10;
  return t;
}
function otherHand(played){
  const draw = () => ({r:pick(RANKS), s:pick(SUITS)});
  const h = [draw(), draw()];
  if (played){                                    // seats that acted before you show their final hand
    const stand = pick([12,13,14,15,16,17]);
    while (h.length<5 && handTotal(h.map(c=>c.r)) < stand) h.push(draw());
  }
  return h;
}
// Seats are in action order (0 = first base). RC shown at the start excludes every card on the table;
// decks are chosen so tc*decks is a whole number, making the true count exact (no rounding ambiguity).
function buildTable(q){
  const me = rnd(SEATS), seats = [];
  for (let i=0;i<SEATS;i++) seats.push(i===me ? q.cards.player : otherHand(i<me));
  const delta = [q.cards.dealer, ...seats.flat()].reduce((a,c)=>a+hiLo(c.r), 0);
  const decks = pick(DECK_OPTS.filter(d => Number.isInteger(q.tc*d)));
  const rcEnd = q.tc*decks;
  q.table = { seats, me, decks, delta, rcEnd, rcStart: rcEnd-delta };
}
function dealCards(q){
  const face = v => v===10 ? pick(['10','J','Q','K']) : String(v);
  const suit = () => pick(SUITS);
  const dealer = UP[q.ui]==='A' ? 'A' : face(+UP[q.ui]);
  let p;
  if (q.type==='pair'){
    p = q.key==='A' ? ['A','A'] : q.key==='10' ? [face(10),face(10)] : [q.key,q.key];
  } else if (q.type==='soft'){
    p = ['A', q.key];
    if (Math.random()<.5) p.reverse();
  } else {
    const t=+q.key, opts=[];
    for (let a=2;a<=10;a++){ const b=t-a; if (b>=2 && b<=10 && a<b) opts.push([a,b]); }
    const [a,b] = pick(opts); p = [face(a),face(b)]; if (Math.random()<.5) p.reverse();
  }
  return { dealer:{r:dealer,s:suit()}, player:p.map(r=>({r,s:suit()})) };
}

// ---------- rendering ----------
function cardEl(c){ const d=document.createElement('div'); d.className='pc'+((c.s==='♥'||c.s==='♦')?' red':''); d.innerHTML=c.r+'<span>'+c.s+'</span>'; return d; }
function miniEl(c){ const d=document.createElement('div'); d.className='mc'+((c.s==='♥'||c.s==='♦')?' red':''); d.innerHTML=c.r+'<span>'+c.s+'</span>'; return d; }
function render(){
  const q=current;
  $('dealer').replaceChildren(cardEl(q.cards.dealer), Object.assign(document.createElement('div'),{className:'pc',textContent:'?',style:'background:#2a6b57;color:#9cc'}));
  $('player').replaceChildren(...q.cards.player.map(cardEl));
  $('handName').textContent = q.type==='hard' ? '' : '';
  const t=q.table, badge = $('tcBadge');
  badge.innerHTML = 'Running count ' + fmtTC(t.rcStart) + '<small>' + t.decks + ' deck' + (t.decks===1?'':'s') + ' remaining'
    + (settings.hintTC ? ' &middot; true count ' + fmtTC(q.tc) : '') + '</small>';
  $('tableRow').replaceChildren(...t.seats.map((_,n)=>{        // you on the left, then action order to the right (wrapping to first base)
    const i=(t.me+n)%t.seats.length, h=t.seats[i];
    const d=document.createElement('div'); d.className='seat'+(i===t.me?' me':'');
    d.append(...h.map(miniEl)); d.append(Object.assign(document.createElement('div'),{className:'sl',textContent:i===t.me?'YOU':''}));
    return d; }));
  $('zoom').innerHTML='';
  $('actions').hidden = q.isIns; $('insActions').hidden = !q.isIns;
  document.querySelectorAll('#actions button, #insActions button').forEach(b=>b.disabled=false);
  $('feedback').className=''; $('feedback').innerHTML=''; $('next').hidden=true;
  $('session').textContent = session.n ? `Session: ${session.ok}/${session.n} correct (${Math.round(100*session.ok/session.n)}%)` : '';
}
function describeHand(q){
  if (q.type==='pair') return `pair of ${q.key==='A'?'Aces':q.key+'s'}`;
  if (q.type==='soft') return `soft ${11+ +q.key} (A,${q.key})`;
  return `hard ${q.key}`;
}
function answer(a){
  if (!current || answered) return;
  answered = true;
  const q=current;
  let ok, msg;
  if (q.isIns){
    const should = q.tc>=3; ok = (a==='Y')===should;
    msg = `Insurance at TC ${fmtTC(q.tc)}: <b>${should?'Take it':'Decline'}</b> (take at TC +3 or higher).`;
    record(q.chart+'|ins|-|9', ok);
  } else {
    ok = ACCEPT[q.code].includes(a);
    const base = cellCode('BASE',q.type,q.key,q.ui);
    msg = `${describeHand(q)} vs ${UP[q.ui]} - <b>${CODE_TEXT[q.code]}</b>`;
    if (q.dev) msg += `<br>Count deviation - basic strategy is ${CODE_TEXT[base]}.`;
    if (q.type==='hard' && q.key==='16' && /R/.test(q.code)) msg += '<br>(Surrender only on a 2-card 16.)';
    record(q.chart+'|'+q.type+'|'+q.key+'|'+q.ui, ok);
  }
  session.n++; if (ok) session.ok++;
  const t=q.table;
  msg += `<div class="calc">Count: RC ${fmtTC(t.rcStart)} ${t.delta<0?'−':'+'} ${Math.abs(t.delta)} (cards seen, incl. dealer upcard &amp; yours) = ${fmtTC(t.rcEnd)}; &divide; ${t.decks} deck${t.decks===1?'':'s'} = <b>TC ${fmtTC(q.tc)}</b> &rarr; ${CHART_LABEL(q.chart)}</div>`;
  const f=$('feedback'); f.className = ok?'ok':'bad';
  f.innerHTML = (ok?'✅ Correct. ':'❌ Wrong. ') + msg;
  $('tcBadge').innerHTML = 'Running count ' + fmtTC(t.rcEnd) + ' &middot; true count ' + fmtTC(q.tc)
    + '<small>after this round &middot; ' + t.decks + ' deck' + (t.decks===1?'':'s') + ' remaining</small>';
  renderZoom(q);
  document.querySelectorAll('#actions button, #insActions button').forEach(b=>b.disabled=true);
  $('session').textContent = `Session: ${session.ok}/${session.n} correct (${Math.round(100*session.ok/session.n)}%)`;
  $('next').hidden=false;                                  // no auto-advance: leave time to study the zoomed chart
}
function record(k, ok){ const s=stats[k]||(stats[k]=[0,0]); s[0]++; if(!ok) s[1]++; save(); }

// ---------- charts view ----------
function sortedKeys(chart, type){
  const keys = Object.keys(CHARTS[chart][type]);
  return type==='pair' ? keys.sort((a,b)=>(b==='A'?11:+b)-(a==='A'?11:+a)) : keys.sort((a,b)=>b-a);
}
function rowLabel(type,k){ return type==='soft' ? 'A,'+k : type==='pair' ? (k==='A'?'A,A':k+','+k) : k; }
function renderZoom(q){
  if (q.isIns){ $('zoom').innerHTML=''; return; }
  const W=5, keys=sortedKeys(q.chart,q.type);
  const r0=Math.max(0,Math.min(keys.indexOf(q.key)-2, keys.length-W)), rows=keys.slice(r0,r0+W);
  const c0=Math.max(0,Math.min(q.ui-2, UP.length-W)), cols=UP.map((u,i)=>i).slice(c0,c0+W);
  let h='<table class="ch zoom"><caption>'+CHART_LABEL(q.chart)+' chart (zoomed)</caption><tr><th></th>'
    + cols.map(i=>'<th'+(i===q.ui?' class="hl"':'')+'>'+UP[i]+'</th>').join('')+'</tr>';
  for (const k of rows){
    h+='<tr><th'+(k===q.key?' class="hl"':'')+'>'+rowLabel(q.type,k)+'</th>'+cols.map(i=>{
      const code=cellCode(q.chart,q.type,k,i), target=k===q.key&&i===q.ui;
      return '<td class="a-'+code.split('/')[0]+(isDev(q.chart,q.type,k,i)?' dev':'')+(target?' target':'')+'">'+code+'</td>';
    }).join('')+'</tr>';
  }
  $('zoom').innerHTML = h+'</table>';
}
function renderChart(){
  const c=$('chartSel').value;
  $('chartNote').textContent = c==='BASE' ? 'Basic strategy (H17, DAS, late surrender) - used for TC 0 to +2.'
    : 'Cumulative Hi-Lo deviations active at this true count (' + CHART_LABEL(c) + '). Gold = differs from basic.';
  const heads = '<tr><th></th>'+UP.map(u=>'<th>'+u+'</th>').join('')+'</tr>';
  const nm = {hard:'Hard totals', soft:'Soft totals (A,x)', pair:'Pairs'};
  let html='';
  for (const type of ['hard','soft','pair']){
    html += '<table class="ch"><caption>'+nm[type]+'</caption>'+heads;
    const keys = Object.keys(CHARTS[c][type]);
    if (type==='hard') keys.sort((a,b)=>b-a);
    if (type==='soft') keys.sort((a,b)=>b-a);
    if (type==='pair') keys.sort((a,b)=> (b==='A'?11:+b)-(a==='A'?11:+a));
    for (const k of keys){
      const lab = type==='soft' ? 'A,'+k : type==='pair' ? (k==='A'?'A,A':k+','+k) : k;
      html += '<tr><th>'+lab+'</th>'+UP.map((u,i)=>{
        const code=cellCode(c,type,k,i);
        return '<td class="a-'+code.split('/')[0]+(isDev(c,type,k,i)?' dev':'')+'">'+code+'</td>';
      }).join('')+'</tr>';
    }
    html += '</table>';
  }
  $('chartOut').innerHTML = html;
}

// ---------- stats view ----------
function renderStats(){
  const agg = (fn)=>{ const m={}; for (const [k,[n,w]] of Object.entries(stats)){ const g=fn(k.split('|')); const a=m[g]||(m[g]=[0,0]); a[0]+=n; a[1]+=w; } return m; };
  const tbl=(title,m,order)=>{
    const keys=(order||Object.keys(m)).filter(k=>m[k]);
    if(!keys.length) return '';
    return '<table class="st"><tr><th>'+title+'</th><th>Seen</th><th>Correct</th></tr>'+keys.map(k=>`<tr><td>${k}</td><td>${m[k][0]}</td><td>${Math.round(100*(1-m[k][1]/m[k][0]))}%</td></tr>`).join('')+'</table>';
  };
  const all=Object.values(stats).reduce((a,[n,w])=>[a[0]+n,a[1]+w],[0,0]);
  let h = all[0] ? `<h3>Overall: ${all[0]-all[1]}/${all[0]} (${Math.round(100*(1-all[1]/all[0]))}%)</h3>` : '<p>No answers yet. Go train!</p>';
  h += tbl('By chart', agg(p=>p[0]==='BASE'?'Basic':'TC '+p[0]), ['Basic',...ORDER.slice(1).map(c=>'TC '+c)]);
  h += tbl('By hand type', agg(p=>({hard:'Hard',soft:'Soft',pair:'Pairs',ins:'Insurance'})[p[1]]));
  const worst = Object.entries(stats).filter(([k,[n,w]])=>w>0).sort((a,b)=>b[1][1]/b[1][0]-a[1][1]/a[1][0] || b[1][1]-a[1][1]).slice(0,12);
  if (worst.length) h += '<table class="st"><tr><th>Hands you miss most</th><th>Missed</th></tr>'+worst.map(([k,[n,w]])=>{
    const [c,t,key,ui]=k.split('|'); const hand = t==='ins'?'Insurance':t==='pair'?(key==='A'?'A,A':key+','+key):t==='soft'?'A,'+key:'Hard '+key;
    return `<tr><td>${hand} vs ${t==='ins'?'A':UP[+ui]} @ ${c==='BASE'?'basic':'TC '+c}</td><td>${w}/${n}</td></tr>`;}).join('')+'</table>';
  $('statsOut').innerHTML=h;
}

// ---------- wiring ----------
function bindSettings(){
  const fx=$('fixed'), cs=$('chartSel');
  for (const c of ORDER){ if(c!=='BASE') fx.add(new Option(CHART_LABEL(c),c)); cs.add(new Option(CHART_LABEL(c),c)); }
  const ids={mode:'sel',fixed:'sel',focus:'sel',tHard:'chk',tSoft:'chk',tPair:'chk',smart:'chk',hintTC:'chk',ins:'chk'};
  for (const [id,t] of Object.entries(ids)){
    const el=$(id); if(t==='chk') el.checked=!!settings[id]; else el.value=settings[id];
    el.addEventListener('change',()=>{ settings[id]= t==='chk'?el.checked:el.value; save(); $('fixedWrap').hidden = settings.mode!=='FIXED';
      if (!settings.tHard&&!settings.tSoft&&!settings.tPair){ settings.tHard=true; $('tHard').checked=true; }
      nextQuestion(); });
  }
  $('fixedWrap').hidden = settings.mode!=='FIXED';
  cs.addEventListener('change',renderChart);
}
document.querySelectorAll('nav button').forEach(b=>b.addEventListener('click',()=>{
  document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('on',x===b));
  for (const t of ['train','chart','stats']) $(t).hidden = t!==b.dataset.tab;
  if (b.dataset.tab==='chart') renderChart(); if (b.dataset.tab==='stats') renderStats();
}));
document.querySelectorAll('#actions button, #insActions button').forEach(b=>b.addEventListener('click',()=>answer(b.dataset.a)));
$('next').addEventListener('click',nextQuestion);
$('reset').addEventListener('click',()=>{ if(confirm('Erase all stats?')){ stats={}; save(); renderStats(); }});
document.addEventListener('keydown',e=>{
  if (e.target.tagName==='SELECT'||e.metaKey||e.ctrlKey||$('train').hidden) return;
  const k=e.key.toUpperCase();
  if (!answered){ if (current&&current.isIns){ if(k==='Y'||k==='N') answer(k); } else if ('HSDPR'.includes(k)&&k.length===1) answer(k); }
  else if (k==='ENTER'||k===' '||k==='ARROWRIGHT'){ e.preventDefault(); nextQuestion(); }
});
load(); bindSettings(); nextQuestion();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(()=>{});
