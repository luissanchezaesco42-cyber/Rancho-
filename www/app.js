'use strict';
const KEY = 'rifa-v2';
// Estado inicial tomado del tablero de ejemplo: números ya vendidos (rosados).
const SEED = {"1":["LUIS",true],"2":["PATRI",false],"3":["TIO OSCAR",false],"5":["JEAN",false],"7":["DIANI",false],"8":["SANDRA",false],"9":["YURANIS",false],"10":["SAMUEL A",true],"11":["LUIS IUB",false],"12":["BRIYIT",true],"15":["YARISETH",false],"19":["MAMI",false],"21":["FREDY",false],"22":["SHEILY",false],"23":["TIA MARIA",false],"24":["SANTIAGO",false],"25":["MARLENE",false],"26":["TIA ALE",false],"28":["MALVI",false],"33":["CHEO",false],"36":["SANDRA",false],"37":["KEYLY",false],"38":["BRENDY",true],"40":["LUIS",true],"45":["TIO MARTIN",false],"46":["LUZ MILA",false],"47":["ABUELO",false],"50":["CHEO",false],"54":["EMANUEL",false],"57":["GERAL",false],"59":["MARLENE",false],"61":["TIA ROSI",false],"62":["CHEO",false],"65":["NATALIA",false],"67":["JOISEN",false],"68":["TIA EVELYN",false],"73":["KEYZA",false],"74":["CINDY M",false],"76":["BRENDY",false],"77":["BRIYIT",true],"82":["CARLOS",false],"83":["PAPI",false],"84":["CINDY M",false],"85":["PAPI",false],"87":["BRAYAN",false],"92":["ADRIANA",false],"98":["WALBERTO",false],"99":["KARINA",false],"16":["AVRIL",false],"17":["VALENTIN",false],"30":["GABRIEL",false],"39":["ERIKA",false],"55":["GABRIEL",false],"63":["MÍA",true],"75":["ESTEBAN ISA",false],"89":["MAMÁ",false]}; // número: [responsable, pagó]
const DEFAULTS = {title:'Rifa para Campamento', prize:300000, price:10000, nequi:'3104377736', lottery:'Lotería Sinoano Noche', date:'30 DE DIC'};

const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, '0');
const money = n => '$' + Number(n || 0).toLocaleString('es-CO');

const SEED_V = 2; // sube cuando se agregan números iniciales nuevos
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.cfg && s.nums) {
      if (s.seedV !== SEED_V) { // agrega los nuevos sin tocar lo ya guardado
        Object.entries(SEED).forEach(([n, [name, paid]]) => { const k = pad(+n); if (!s.nums[k]) s.nums[k] = {name, phone:'', note:'', paid, date:''}; });
        if (s.nums['76'] && !s.nums['76'].date) s.nums['76'].paid = false;
        s.seedV = SEED_V; localStorage.setItem(KEY, JSON.stringify(s));
      }
      return s;
    }
  } catch (e) {}
  const nums = {};
  Object.entries(SEED).forEach(([n, [name, paid]]) => nums[pad(+n)] = {name, phone:'', note:'', paid, date:''});
  return {cfg:{...DEFAULTS}, nums, seedV: SEED_V};
}
let state = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(state));

let current = null; // número abierto, ej. '07'

function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 1800);
}

function render() {
  const c = state.cfg;
  const parts = c.title.trim().split(/\s+/);
  $('titleA').textContent = parts.length > 1 ? parts.slice(0, -1).join(' ') : '';
  $('titleB').textContent = parts[parts.length - 1];
  $('prize').textContent = '¡Podrás ganarte ' + money(c.prize) + '!';
  $('price').textContent = money(c.price);
  $('nequi').textContent = c.nequi;
  $('date').textContent = c.date;
  $('lottery').innerHTML = '';
  c.lottery.trim().split(/\s+/).forEach(w => { const d = document.createElement('div'); d.textContent = w; $('lottery').appendChild(d); });
  document.title = c.title;

  const hits = searchHits();
  const grid = $('grid'); grid.textContent = '';
  let sold = 0, paid = 0;
  for (let i = 0; i < 100; i++) {
    const k = pad(i), d = state.nums[k];
    const b = document.createElement('button');
    b.className = 'cell' + (d ? ' sold' + (d.paid ? '' : ' unpaid') : '');
    b.textContent = k; b.dataset.n = k;
    if (hits.has(k)) b.classList.add('hit');
    b.setAttribute('aria-label', 'Número ' + k + (d ? ', vendido' : ', libre'));
    grid.appendChild(b);
    if (d) { sold++; if (d.paid) paid++; }
  }
  renderSearch();
  $('stSold').textContent = sold;
  $('stFree').textContent = 100 - sold;
  $('stMoney').textContent = money(paid * c.price);
}

function openNum(k) {
  current = k;
  const d = state.nums[k];
  $('dNum').textContent = k;
  $('dState').textContent = d ? 'Vendido' : 'Libre';
  $('dState').className = 'state ' + (d ? 'sold' : 'free');
  if (d) {
    $('vName').textContent = d.name || 'Sin datos';
    $('vPhone').textContent = d.phone || '—';
    $('vPaid').innerHTML = d.paid
      ? '<svg class="ic ok" viewBox="0 0 24 24"><path d="M4 12.5l5 5L20 6.5"/></svg>Pagado'
      : '<svg class="ic wait" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>Pendiente';
    $('vNote').textContent = d.note || '—';
    $('vDate').textContent = d.date ? new Date(d.date).toLocaleDateString('es-CO') : '—';
    showEdit(false);
  } else {
    fillForm({name:'', phone:'', note:'', paid:false});
    showEdit(true);
  }
  $('dlg').showModal();
}
function showEdit(on) { $('editBox').hidden = !on; $('viewBox').hidden = on; }
function fillForm(d) { $('fName').value = d.name; $('fPhone').value = d.phone; $('fNote').value = d.note; $('fPaid').checked = d.paid; }

// Buscador
const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
function searchHits() {
  const q = norm($('q').value), out = new Set();
  if (!q) return out;
  for (const [k, d] of Object.entries(state.nums)) {
    if (norm(d.name).includes(q) || norm(d.phone).includes(q) || norm(d.note).includes(q) || k === q || k === q.padStart(2, '0')) out.add(k);
  }
  return out;
}
function renderSearch() {
  const q = $('q').value, box = $('results');
  $('qClear').hidden = !q;
  if (!q.trim()) { box.hidden = true; box.textContent = ''; return; }
  const groups = {};
  searchHits().forEach(k => { const d = state.nums[k], key = norm(d.name) || '(sin nombre)'; (groups[key] = groups[key] || {name: d.name.trim() || 'Sin nombre', list: []}).list.push(k); });
  box.hidden = false; box.textContent = '';
  const gs = Object.values(groups).sort((a, b) => a.name.localeCompare(b.name));
  if (!gs.length) { box.innerHTML = '<p class="empty">Sin resultados. Ese nombre o número no está registrado.</p>'; return; }
  gs.forEach(g => {
    g.list.sort();
    const owed = g.list.filter(k => !state.nums[k].paid).length, price = state.cfg.price;
    const el = document.createElement('div'); el.className = 'res';
    const top = document.createElement('div'); top.className = 'res-top';
    const nm = document.createElement('b'); nm.textContent = g.name;
    const sm = document.createElement('span');
    sm.textContent = g.list.length + (g.list.length === 1 ? ' número' : ' números') + (owed ? ' · Debe ' + money(owed * price) : ' · Todo pagado');
    sm.className = owed ? 'owe' : 'okk';
    top.append(nm, sm);
    const chips = document.createElement('div'); chips.className = 'chips';
    g.list.forEach(k => { const c = document.createElement('button'); c.className = 'chip' + (state.nums[k].paid ? '' : ' unpaid'); c.textContent = k; c.dataset.n = k; chips.appendChild(c); });
    el.append(top, chips); box.appendChild(el);
  });
}
$('q').addEventListener('input', render);
$('qClear').onclick = () => { $('q').value = ''; render(); $('q').focus(); };
$('results').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) openNum(b.dataset.n); });

$('grid').addEventListener('click', e => { const b = e.target.closest('.cell'); if (b) openNum(b.dataset.n); });
$('dClose').onclick = () => $('dlg').close();
$('btnEdit').onclick = () => { fillForm(state.nums[current]); showEdit(true); };
$('btnCancel').onclick = () => state.nums[current] ? showEdit(false) : $('dlg').close();
$('btnFree').onclick = () => {
  if (!confirm('¿Liberar el número ' + current + '?')) return;
  delete state.nums[current]; save(); render(); $('dlg').close(); toast('Número ' + current + ' liberado');
};
$('numForm').addEventListener('submit', e => {
  e.preventDefault();
  const prev = state.nums[current];
  state.nums[current] = {
    name: $('fName').value.trim(), phone: $('fPhone').value.trim(), note: $('fNote').value.trim(),
    paid: $('fPaid').checked, date: (prev && prev.date) || new Date().toISOString()
  };
  save(); render(); $('dlg').close(); toast('Número ' + current + ' guardado');
});

// Ajustes
$('btnMenu').onclick = () => {
  const c = state.cfg;
  $('sTitle').value = c.title; $('sPrize').value = c.prize; $('sPrice').value = c.price;
  $('sNequi').value = c.nequi; $('sLottery').value = c.lottery; $('sDate').value = c.date;
  $('dlgSet').showModal();
};
$('sClose').onclick = () => $('dlgSet').close();
$('setForm').addEventListener('submit', e => {
  e.preventDefault();
  state.cfg = {title:$('sTitle').value.trim() || DEFAULTS.title, prize:+$('sPrize').value || 0, price:+$('sPrice').value || 0,
    nequi:$('sNequi').value.trim(), lottery:$('sLottery').value.trim(), date:$('sDate').value.trim()};
  save(); render(); $('dlgSet').close(); toast('Ajustes guardados');
});
$('btnReset').onclick = () => {
  if (!confirm('Se borrarán TODOS los números vendidos. ¿Continuar?')) return;
  state.nums = {}; save(); render(); $('dlgSet').close(); toast('Rifa reiniciada');
};
$('btnExport').onclick = async () => {
  const name = 'rifa-' + new Date().toISOString().slice(0, 10) + '.json', json = JSON.stringify(state, null, 2);
  try {
    const P = window.Capacitor && window.Capacitor.Plugins;
    if (P && P.Filesystem && P.Share) {
      const f = await P.Filesystem.writeFile({path: name, data: json, directory: 'CACHE', encoding: 'utf8'});
      await P.Share.share({title: 'Copia de la rifa', url: f.uri, dialogTitle: 'Guardar o enviar copia'});
    } else {
      const blob = new Blob([json], {type: 'application/json'});
      const file = new File([blob], name, {type: 'application/json'});
      if (navigator.canShare && navigator.canShare({files: [file]})) await navigator.share({files: [file]});
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
    }
  } catch (e) { if (!e || e.name !== 'AbortError') toast('No se pudo exportar'); }
};
$('btnImport').onclick = () => $('fileIn').click();
$('fileIn').onchange = async e => {
  try {
    const s = JSON.parse(await e.target.files[0].text());
    if (!s.cfg || !s.nums) throw 0;
    state = s; save(); render(); $('dlgSet').close(); toast('Copia importada');
  } catch (_) { toast('Archivo no válido'); }
  e.target.value = '';
};

// Compartir números disponibles como imagen
function flake(ctx, x, y, r, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.strokeStyle = '#fff'; ctx.lineWidth = r / 11; ctx.lineCap = 'round';
  for (let a = 0; a < 6; a++) {
    ctx.save(); ctx.rotate(a * Math.PI / 3); ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(0, -r);
    [[.32, .25], [.62, .2]].forEach(([p, l]) => { ctx.moveTo(0, -r * p); ctx.lineTo(-r * l, -r * (p + l)); ctx.moveTo(0, -r * p); ctx.lineTo(r * l, -r * (p + l)); });
    ctx.stroke(); ctx.restore();
  }
  ctx.restore();
}
async function buildImage() {
  await Promise.all(['400 100px Playball', "400 100px 'Abril Fatface'", '400 100px Anton', '300 40px Lexend', '500 40px Lexend', '600 40px Lexend'].map(f => document.fonts.load(f)));
  const c = state.cfg, W = 1080, H = 1880, WINE = '#a5192f', PINK = '#ffd1e1';
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = PINK; g.fillRect(0, 0, W, H);
  [[520, 160, 190], [140, 1720, 200], [900, 110, 80], [980, 900, 160]].forEach(([x, y, r]) => { const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, '#ffffff99'); rg.addColorStop(1, '#ffffff00'); g.fillStyle = rg; g.fillRect(0, 0, W, H); });
  flake(g, 70, 210, 100, .2); flake(g, 900, 130, 62, .3); flake(g, 1030, 330, 85, -.2); flake(g, 30, 1760, 95, .1); flake(g, 1040, 1790, 58, .4);
  g.textAlign = 'center'; g.fillStyle = WINE;
  const parts = c.title.trim().split(/\s+/), top = parts.slice(0, -1).join(' '), last = parts[parts.length - 1];
  g.save(); g.translate(560, 235); g.rotate(-.05); g.font = '400 190px Playball'; g.fillText(top, 0, 0); g.restore();
  g.font = "400 164px 'Abril Fatface'"; g.letterSpacing = '-4px'; g.fillText(last, W / 2, 400); g.letterSpacing = '0px';
  g.font = '600 54px Lexend'; g.fillText('¡Podrás ganarte ' + money(c.prize) + '!', W / 2, 520);
  // tablero
  const gx = 10, gy = 580, cw = 106, ch = 80;
  g.fillStyle = '#fff0f6'; g.fillRect(gx - 2, gy - 2, cw * 10 + 4, ch * 10 + 4);
  g.font = '500 38px Lexend';
  for (let i = 0; i < 100; i++) {
    const x = gx + (i % 10) * cw, y = gy + Math.floor(i / 10) * ch, sold = !!state.nums[pad(i)];
    g.fillStyle = sold ? '#fdcfe0' : '#fff'; g.fillRect(x + 1.5, y + 1.5, cw - 3, ch - 3);
    g.fillStyle = '#1c1c1c'; g.fillText(pad(i), x + cw / 2, y + ch / 2 + 13);
  }
  // tarjetas
  const by = gy + ch * 10 + 36, bh = 160;
  g.fillStyle = '#fff'; g.fillRect(10, by, 523, bh); g.fillRect(547, by, 523, bh);
  g.fillStyle = WINE; g.font = '600 40px Lexend'; g.fillText('Valor número', 271, by + 56); g.fillText('Nequi', 808, by + 56);
  g.fillStyle = '#1c1c1c'; g.font = '300 76px Lexend'; g.fillText(money(c.price), 271, by + 132);
  g.font = '500 50px Lexend'; g.fillText(c.nequi, 808, by + 125);
  // juega
  const py = by + bh + 80;
  g.fillStyle = WINE; g.font = '500 40px Lexend'; g.fillText('Juega el', 270, py);
  g.font = '400 100px Anton'; g.letterSpacing = '-2px'; g.fillText(c.date.toUpperCase(), 270, py + 115);
  const words = c.lottery.trim().toUpperCase().split(/\s+/); g.font = '400 64px Anton';
  words.forEach((w, k) => g.fillText(w, 810, py + 10 + k * 64));
  g.letterSpacing = '0px'; g.fillStyle = '#ffffffcc'; g.fillRect(541, py - 50, 3, 190); g.fillRect(1066, py - 50, 3, 190);
  return new Promise(r => cv.toBlob(r, 'image/png'));
}
const toB64 = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(b); });

$('btnShare').onclick = async () => {
  const btn = $('btnShare'); btn.disabled = true;
  try {
    const c = state.cfg, free = 100 - Object.keys(state.nums).length;
    const text = `${c.title}: quedan ${free} números disponibles. Valor ${money(c.price)} · Nequi ${c.nequi}`;
    const blob = await buildImage();
    const P = window.Capacitor && window.Capacitor.Plugins;
    if (P && P.Filesystem && P.Share) {
      const f = await P.Filesystem.writeFile({path: 'rifa-disponibles.png', data: await toB64(blob), directory: 'CACHE'});
      await P.Share.share({title: c.title, text, url: f.uri, dialogTitle: 'Compartir números disponibles'});
    } else {
      const file = new File([blob], 'rifa-disponibles.png', {type: 'image/png'});
      if (navigator.canShare && navigator.canShare({files: [file]})) await navigator.share({files: [file], text});
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); toast('Imagen descargada'); }
    }
  } catch (e) { if (!e || e.name !== 'AbortError') toast('No se pudo compartir'); }
  btn.disabled = false;
};

// Cerrar diálogos tocando el fondo
['dlg', 'dlgSet'].forEach(id => $(id).addEventListener('click', e => { if (e.target.id === id) e.target.close(); }));

render();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
