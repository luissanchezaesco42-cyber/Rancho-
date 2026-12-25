// Íconos SVG compartidos (sin emojis). Uso: ico('nombre','clase') o <i data-i="nombre" class="clase"></i>
(function(){
const S='fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const F='fill="currentColor" stroke="none"';
const B={
 dice:`<rect x="3" y="3" width="18" height="18" rx="4"/><g ${F}><circle cx="8" cy="8" r="1.5"/><circle cx="16" cy="8" r="1.5"/><circle cx="8" cy="16" r="1.5"/><circle cx="16" cy="16" r="1.5"/><circle cx="12" cy="12" r="1.5"/></g>`,
 bolt:`<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>`,
 tag:`<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.3" ${F}/>`,
 tree:`<path d="M12 3l5 6h-3l4 5H6l4-5H7z"/><path d="M12 14v7"/>`,
 sparkle:`<path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z"/>`,
 utensils:`<path d="M7 3v8M4 3v5a3 3 0 0 0 6 0V3M7 11v10M17 3c-2 2-3 5-3 8h3v10"/>`,
 music:`<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>`,
 column:`<path d="M3 21h18M5 21V10M9 21V10M15 21V10M19 21V10M3 10l9-6 9 6"/>`,
 flask:`<path d="M9 3h6M10 3v6l-5.5 10a2 2 0 0 0 1.8 3h11.4a2 2 0 0 0 1.8-3L14 9V3"/>`,
 ball:`<circle cx="12" cy="12" r="9"/><path d="M12 7l4 3-1.5 5h-5L8 10zM12 3v4M16 10l5-1.5M14.5 15l3 4M9.5 15l-3 4M8 10L3 8.5"/>`,
 globe:`<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>`,
 film:`<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>`,
 home:`<path d="M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6"/>`,
 speaker:`<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>`,
 speakeroff:`<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/>`,
 trophy:`<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/>`,
 bell:`<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>`,
 arrow:`<path d="M5 12h14M13 6l6 6-6 6"/>`,
 x:`<path d="M6 6l12 12M18 6L6 18" stroke-width="3"/>`,
 check:`<path d="M5 12l5 5L20 7" stroke-width="3"/>`,
 swap:`<path d="M4 8h13l-3-3M20 16H7l3 3"/>`,
 target:`<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1" ${F}/>`,
 hourglass:`<path d="M7 3h10v4l-5 5 5 5v4H7v-4l5-5-5-5z"/>`,
 lock:`<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>`,
 mic:`<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>`,
 phone:`<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>`,
 play:`<path d="M7 4l13 8-13 8z"/>`,
 dot:`<circle cx="12" cy="12" r="7" ${F}/>`,
 logo:`<rect x="1" y="4" width="22" height="16" rx="4" ${F}/><text x="12" y="16.5" text-anchor="middle" font-family="Trebuchet MS,Arial,sans-serif" font-weight="bold" font-size="10" fill="#2a1700" stroke="none">100</text>`
};
const dotted=new Set(['dot','logo']);
window.ICO_CAT={'Todos':'dice','Superhéroes':'bolt','Marcas':'tag','Navidad':'tree','Cultura':'sparkle','Comida':'utensils','Música':'music','Historia':'column','Ciencia':'flask','Deportes':'ball','Geografía':'globe','Cine y TV':'film','Vida diaria':'home'};
window.ico=function(n,c){const b=B[n]||'';return `<svg class="i ${c||''}" viewBox="0 0 24 24" ${dotted.has(n)?'':S} aria-hidden="true">${b}</svg>`};
window.esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
window.hydrate=function(root){(root||document).querySelectorAll('i[data-i]').forEach(e=>{const t=document.createElement('span');t.innerHTML=ico(e.dataset.i,e.className);e.replaceWith(t.firstChild)})};
const st=document.createElement('style');
st.textContent='.i{width:1.15em;height:1.15em;vertical-align:-.2em;flex:none}.i.azul{color:#3b82f6}.i.rojo{color:#ef4444}.i.ok{color:#22c55e}.i.off{color:#9ca3af}svg.i[viewBox]{overflow:visible}';
document.head.appendChild(st);
document.addEventListener('DOMContentLoaded',()=>hydrate());
})();
