import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import './styles.css';
import { h, icon } from './ui/dom.js';
import { matchRoute, navDirection } from './ui/router.js';
import { navigate, goBack, setGuard, installBackHandler } from './ui/nav.js';
import { closeSheet } from './ui/sheet.js';
import { loadCompany } from './lib/store.js';
import * as home from './ui/screens/home.js';
import * as quotes from './ui/screens/quotes.js';
import * as quote from './ui/screens/quoteEditor.js';
import * as remisiones from './ui/screens/remisiones.js';
import * as remision from './ui/screens/remisionEditor.js';
import * as reports from './ui/screens/reports.js';
import * as clients from './ui/screens/clients.js';
import * as products from './ui/screens/products.js';
import * as company from './ui/screens/company.js';
import * as more from './ui/screens/more.js';
import * as client from './ui/screens/client.js';
import * as account from './ui/screens/account.js';
import { initSync } from './lib/sync/index.js';

const screens = { home, quotes, quote, remisiones, remision, client, clients, products, company, account, more, reports };

// Barra de pestañas (celular): [ruta, etiqueta, icono]
const TABS = [['home', 'Inicio', 'home'], ['quotes', 'Cotizaciones', 'quotes'], ['remisiones', 'Remisiones', 'truck'], ['clients', 'Clientes', 'clients'], ['more', 'Más', 'more']];
// Menú lateral (PC): [ruta, etiqueta, icono]
const SIDEBAR = [
  ['home', 'Inicio', 'home'], ['quotes', 'Cotizaciones', 'quotes'], ['remisiones', 'Remisiones', 'truck'], ['clients', 'Clientes', 'clients'],
  ['products', 'Productos', 'products'], ['reports', 'Reportes', 'chart'], ['company', 'Empresa', 'company'],
];
const TITLES = { home: 'Cotizador', quotes: 'Cotizaciones', remisiones: 'Remisiones', clients: 'Clientes', products: 'Productos', company: 'Mi empresa', account: 'Cuenta y sincronización', more: 'Más', reports: 'Reportes' };
// Pantallas que muestran la flecha "atrás" (las de la barra de pestañas no)
const BACK = ['quote', 'remision', 'client', 'company', 'account', 'products', 'reports'];
// Qué pestaña se ilumina en cada pantalla
const TAB_OF = { quote: 'quotes', remision: 'remisiones', client: 'clients', company: 'more', account: 'more', products: 'more', reports: 'more' };
// Qué entrada se ilumina en el menú lateral (PC)
// Solo se muestra el número de compilación de las versiones reales, nunca "desarrollo".
const buildText = typeof __BUILD__ === 'undefined' || __BUILD__ === 'desarrollo' ? '' : __BUILD__;
const SIDE_OF = { quote: 'quotes', remision: 'remisiones', client: 'clients' };

const titleFor = ({ name, params }) => {
  if (name === 'quote') return params.id === 'new' ? 'Nueva cotización' : 'Editar cotización';
  if (name === 'remision') return params.id === 'new' ? 'Nueva remisión' : 'Editar remisión';
  if (name === 'client') return 'Historial del cliente';
  return TITLES[name];
};
const link = (hash, cls, ...children) => h('a', { href: hash, class: cls, onClick: (e) => { e.preventDefault(); navigate(hash); } }, ...children);

let lastName = null;
let enterTimer = null;

function mount(refresh = false) {
  const scrollY = refresh ? window.scrollY : 0;
  const route = matchRoute(location.hash);
  const { name, params } = route;
  setGuard(null);
  closeSheet();
  const activeTab = TAB_OF[name] || name;
  const showBack = BACK.includes(name);
  const brand = loadCompany().name;
  const dir = refresh ? 'none' : navDirection(lastName, name);
  lastName = name;

  document.getElementById('app').replaceChildren(
    h('div', { class: `shell${name === 'quote' || name === 'remision' ? ' editing' : ''}` },
      h('aside', { class: 'sidebar' },
        h('div', { class: 'brand' }, h('span', { class: 'brand-mark' }, icon('quotes')), 'Cotizador'),
        SIDEBAR.map(([key, label, ic]) => link(`#/${key}`, key === (SIDE_OF[name] || name) ? 'side-item active' : 'side-item', icon(ic), h('span', {}, label))),
        h('div', { class: 'side-foot muted' }, brand, buildText && h('div', {}, buildText))),
      h('div', { class: 'content' },
        h('header', { class: 'appbar' },
          showBack && h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Atrás', onClick: () => goBack(name) }, icon('back')),
          h('h1', {}, titleFor(route))),
        h('main', { class: dir === 'none' ? 'main' : `main enter-${dir}` }, screens[name].render(params))),
      h('nav', { class: 'tabbar', 'aria-label': 'Secciones' },
        TABS.map(([key, label, ic]) => link(`#/${key}`, key === activeTab ? 'tab active' : 'tab', icon(ic), h('span', {}, label)))),
    ),
  );
  // La clase de entrada solo sirve para la animación inicial: se quita para que no se repita si algo se redibuja.
  clearTimeout(enterTimer);
  const main = document.querySelector('.main');
  enterTimer = setTimeout(() => main?.classList.remove('enter-fade', 'enter-forward', 'enter-back'), 450);
  window.scrollTo?.(0, scrollY);
}

window.addEventListener('hashchange', () => mount());
// Cambios que llegan de otro dispositivo: se redibuja solo donde no se está escribiendo (los formularios no se tocan).
window.addEventListener('cotizador:data', () => {
  const { name } = matchRoute(location.hash);
  if (!['quote', 'remision', 'company', 'account'].includes(name)) mount(true);
});
installBackHandler(() => matchRoute(location.hash).name);
mount();
initSync();
