'use strict';
const KEY = 'rifa-v2';
// Estado inicial tomado del tablero de ejemplo: números ya vendidos (rosados).
const SEED = {"1":["LUIS",true],"2":["PATRI",false],"3":["TIO OSCAR",false],"5":["JEAN",false],"7":["DIANI",false],"8":["SANDRA",false],"9":["YURANIS",false],"10":["SAMUEL A",true],"11":["LUIS IUB",false],"12":["BRIYIT",true],"15":["YARISETH",false],"19":["MAMI",false],"21":["FREDY",false],"22":["SHEILY",false],"23":["TIA MARIA",false],"24":["SANTIAGO",false],"25":["MARLENE",false],"26":["TIA ALE",false],"28":["MALVI",false],"33":["CHEO",false],"36":["SANDRA",false],"37":["KEYLY",false],"38":["BRENDY",true],"40":["LUIS",true],"45":["TIO MARTIN",false],"46":["LUZ MILA",false],"47":["ABUELO",false],"50":["CHEO",false],"54":["EMANUEL",false],"57":["GERAL",false],"59":["MARLENE",false],"61":["TIA ROSI",false],"62":["CHEO",false],"65":["NATALIA",false],"67":["JOISEN",false],"68":["TIA EVELYN",false],"73":["KEYZA",false],"74":["CINDY M",false],"76":["BRENDY",true],"77":["BRIYIT",true],"82":["CARLOS",false],"83":["PAPI",false],"84":["CINDY M",false],"85":["PAPI",false],"87":["BRAYAN",false],"92":["ADRIANA",false],"98":["WALBERTO",false],"99":["KARINA",false]}; // número: [responsable, pagó]
const DEFAULTS = {title:'Rifa para Campamento', prize:300000, price:10000, nequi:'3104377736', lottery:'Lotería Sinoano Noche', date:'30 DE DIC'};

const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, '0');
const money = n => '$' + Number(n || 0).toLocaleString('es-CO');

function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.cfg && s.nums) return s; } catch (e) {}
  const nums = {};
  Object.entries(SEED).forEach(([n, [name, paid]]) => nums[pad(+n)] = {name, phone:'', note:'', paid, date:''});
  return {cfg:{...DEFAULTS}, nums};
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

  const grid = $('grid'); grid.textContent = '';
  let sold = 0, paid = 0;
  for (let i = 0; i < 100; i++) {
    const k = pad(i), d = state.nums[k];
    const b = document.createElement('button');
    b.className = 'cell' + (d ? ' sold' + (d.paid ? '' : ' unpaid') : '');
    b.textContent = k; b.dataset.n = k;
    b.setAttribute('aria-label', 'Número ' + k + (d ? ', vendido' : ', libre'));
    grid.appendChild(b);
    if (d) { sold++; if (d.paid) paid++; }
  }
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
$('btnExport').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], {type:'application/json'}));
  a.download = 'rifa-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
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

// Compartir libres
$('btnShare').onclick = () => {
  const c = state.cfg;
  const free = []; for (let i = 0; i < 100; i++) if (!state.nums[pad(i)]) free.push(pad(i));
  const txt = `*${c.title}*\n¡Gana ${money(c.prize)}!\nValor: ${money(c.price)} · Nequi ${c.nequi}\nJuega el ${c.date} con ${c.lottery}\n\n*Números libres (${free.length}):*\n${free.join(' ')}`;
  window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank');
};

// Cerrar diálogos tocando el fondo
['dlg', 'dlgSet'].forEach(id => $(id).addEventListener('click', e => { if (e.target.id === id) e.target.close(); }));

render();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
