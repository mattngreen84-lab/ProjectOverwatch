const REFRESH_MS=10000, RADIUS_NM=250;
const $=id=>document.getElementById(id);
const map=L.map('map',{worldCopyJump:true,zoomControl:false}).setView([52.6,-2.1],6);
L.control.zoom({position:'bottomright'}).addTo(map);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19
}).addTo(map);
let markers=new Map(), aircraft=[], selected=null, filter='all', timer=null, lastFetch=0;
const fmtAlt=a=>a==null?'—':typeof a==='number'?`${Math.round(a).toLocaleString()} ft`:String(a).toUpperCase();
const ageText=a=>a==null?'AGE N/A':`${Math.round(a)}s`;
function iconFor(a){const stale=a.seen_pos==null||a.seen_pos>60;return L.divIcon({className:`aircraft-icon ${a.military?'mil':''} ${stale?'stale':''}`,html:`<span style="transform:rotate(${Number(a.track)||0}deg)">▲</span>`,iconSize:[22,22],iconAnchor:[11,11]})}
function visible(a){if(filter==='mil'&&!a.military)return false;if(filter==='moving'&&!(Number(a.gs)>0))return false;const q=$('search').value.trim().toLowerCase();if(q&&!`${a.flight} ${a.hex} ${a.registration} ${a.type}`.toLowerCase().includes(q))return false;return true}
function render(){
  $('count').textContent=aircraft.length;$('milcount').textContent=aircraft.filter(a=>a.military).length;
  const shown=aircraft.filter(visible).sort((a,b)=>(a.seen_pos??999)-(b.seen_pos??999));
  const keep=new Set(shown.map(a=>a.hex||`${a.lat}:${a.lon}`));
  for(const [k,m] of markers){if(!keep.has(k)){map.removeLayer(m);markers.delete(k)}}
  shown.forEach(a=>{const k=a.hex||`${a.lat}:${a.lon}`;let m=markers.get(k);if(!m){m=L.marker([a.lat,a.lon],{icon:iconFor(a)}).addTo(map);m.on('click',()=>select(a.hex));markers.set(k,m)}else{m.setLatLng([a.lat,a.lon]);m.setIcon(iconFor(a))}m.bindTooltip(`${a.flight||a.hex||'UNKNOWN'} · ${fmtAlt(a.alt_baro)}`)});
  $('contacts').innerHTML=shown.slice(0,500).map(a=>{const k=a.hex||`${a.lat}:${a.lon}`;return `<div class="contact ${a.military?'mil':''} ${selected===a.hex?'selected':''}" data-hex="${a.hex}"><i class="pin"></i><div><div class="callsign">${esc(a.flight||'NO CALLSIGN')} ${a.military?'◆':''}</div><div class="meta">${esc(a.hex||'—')} · ${esc(a.type||'TYPE N/A')} · ${ageText(a.seen_pos)}</div></div><div class="alt">${fmtAlt(a.alt_baro)}<br>${a.gs==null?'—':Math.round(a.gs)+' kt'}</div></div>`}).join('')||'<div class="empty">NO CONTACTS MATCH FILTER / SEARCH</div>';
  document.querySelectorAll('.contact').forEach(el=>el.onclick=()=>select(el.dataset.hex));
  if(selected){const a=aircraft.find(x=>x.hex===selected);if(a)detail(a)}
}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function detail(a){$('detail').innerHTML=`<h3>${esc(a.flight||a.hex||'AIRCRAFT')} ${a.military?' // MILITARY FLAG':''}</h3><div class="grid">${[['ICAO',a.hex],['REGISTRATION',a.registration],['TYPE',a.type],['ALTITUDE',fmtAlt(a.alt_baro)],['GROUNDSPEED',a.gs==null?'—':Math.round(a.gs)+' kt'],['HEADING',a.track==null?'—':Math.round(a.track)+'°'],['VERTICAL RATE',a.baro_rate==null?'—':a.baro_rate+' ft/min'],['SQUAWK',a.squawk],['POSITION AGE',ageText(a.seen_pos)],['SOURCE',(a.sources||[a.source]).join(', ')],['LATITUDE',Number(a.lat).toFixed(4)],['LONGITUDE',Number(a.lon).toFixed(4)]].map(([k,v])=>`<div class="kv"><small>${k}</small><b>${esc(v??'—')}</b></div>`).join('')}</div>`}
function select(hex){selected=hex;const a=aircraft.find(x=>x.hex===hex);if(a){detail(a);map.panTo([a.lat,a.lon]);render()}}
async function poll(){
  $('conn').textContent='QUERYING';const c=map.getCenter();
  try{
    const r=await fetch(`/api/aircraft?lat=${c.lat.toFixed(4)}&lon=${c.lng.toFixed(4)}&radius=${RADIUS_NM}`,{cache:'no-store'});
    if(!r.ok)throw new Error(`Aggregator HTTP ${r.status}`);
    const d=await r.json();aircraft=d.aircraft||[];lastFetch=Date.now();$('conn').textContent='FEEDS ACTIVE';$('updated').textContent='UPDATED '+new Date().toISOString().slice(11,19)+'Z';
    const errs=d.sources?.errors||{};const names=['airplanes.live','adsb.lol','adsb.fi'];$('sourceStatus').innerHTML=names.map(n=>`${errs[n]?'<span style="color:#c76e5d">● '+n+' · OFFLINE</span>':'<span style="color:#a8d67b">● '+n+' · OK</span>'}${errs[n]?' — '+esc(errs[n]):''}`).join('<br>')+`<br>Query radius: ${RADIUS_NM} NM · ${aircraft.length} merged tracks`;
    render();
  }catch(e){$('conn').textContent='DATA DEGRADED';$('sourceStatus').textContent='Aggregator error: '+e.message}
}
function schedule(){clearInterval(timer);poll();timer=setInterval(poll,REFRESH_MS)}
$('refresh').onclick=poll;$('search').oninput=render;
document.querySelectorAll('.filter').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;document.querySelectorAll('.filter').forEach(x=>x.classList.toggle('active',x===b));render()});
map.on('moveend',()=>{if(Date.now()-lastFetch>1500)poll()});
$('locate').onclick=()=>{if(!navigator.geolocation)return; navigator.geolocation.getCurrentPosition(p=>{map.setView([p.coords.latitude,p.coords.longitude],7);poll()},()=>alert('Location permission unavailable'))};
setInterval(()=>$('clock').textContent=new Date().toISOString().slice(11,19)+'Z',1000);
let deferredPrompt=null;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredPrompt=e;$('install').classList.remove('hidden')});
$('install').onclick=async()=>{if(!deferredPrompt)return;deferredPrompt.prompt();await deferredPrompt.userChoice;deferredPrompt=null;$('install').classList.add('hidden')};
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(console.warn));
schedule();
