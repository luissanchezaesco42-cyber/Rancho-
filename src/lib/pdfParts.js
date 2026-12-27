import { jsPDF } from 'jspdf';
import { formatCOP } from './format.js';

// Misma paleta que la app (ver docs/diseno.md): tinta, dorado de la marca y línea fina cálida
export const INK = [29, 32, 37];
export const ACCENT = [122, 92, 16];      // dorado oscuro de la marca (texto legible sobre blanco)
export const GOLD = [208, 168, 80];        // dorado del logo (detalles)
export const LINE = [196, 192, 184];
export const MUTED = [100, 106, 115];
export const M = 12; // margen

export function logoFormat(dataUrl) {
  const m = /^data:image\/(png|jpe?g|webp)/i.exec(dataUrl || '');
  if (!m) return null;
  return m[1].toLowerCase() === 'png' ? 'PNG' : m[1].toLowerCase() === 'webp' ? 'WEBP' : 'JPEG';
}

export function newDoc(options = {}) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', ...options });
  doc.setTextColor(...INK);
  doc.setDrawColor(...LINE);
  return doc;
}

/** Escribe una línea; si aun así no cabe en el ancho (palabra muy larga, p. ej. un correo), reduce la letra hasta que quepa. */
function textFit(doc, text, x, y, maxW, size, minSize = 6) {
  let sz = size;
  doc.setFontSize(sz);
  while (sz > minSize && doc.getTextWidth(text) > maxW) { sz -= 0.5; doc.setFontSize(sz); }
  doc.text(text, x, y);
  doc.setFontSize(size);
}

/**
 * Encabezado: logo y datos de la empresa a la izquierda; recuadro con el tipo de documento y su número a la derecha.
 * El texto se ajusta al espacio libre entre el logo y el recuadro (parte el nombre en líneas y baja las siguientes).
 * Devuelve { bottom, nameBaselines, infoBaselines } en mm para que el resto del documento empiece debajo.
 */
export function drawHeader(doc, company, label, number) {
  const W = doc.internal.pageSize.getWidth();
  const bx = W - M - 62; // recuadro del número
  let textX = M;
  const fmt = logoFormat(company.logoDataUrl);
  if (fmt) {
    try {
      const props = doc.getImageProperties(company.logoDataUrl);
      const maxH = 22;
      const w = Math.min(40, (props.width / props.height) * maxH);
      const hh = (props.height / props.width) * w;
      doc.addImage(company.logoDataUrl, fmt, M, 10, w, hh > maxH ? maxH : hh);
      textX = M + w + 5;
    } catch {
      /* logo inválido: se omite */
    }
  }
  const availW = bx - textX - 4;

  // Nombre: 13 pt; si necesita más de 2 líneas baja a 11 pt
  doc.setFont('helvetica', 'bold');
  let size = 13;
  let nameLines = doc.setFontSize(size).splitTextToSize(company.name || 'Mi empresa', availW);
  if (nameLines.length > 2) {
    size = 11;
    nameLines = doc.setFontSize(size).splitTextToSize(company.name || 'Mi empresa', availW);
  }
  const lineH = size * 0.42;
  const nameBaselines = nameLines.map((l, i) => {
    const y = 14 + i * lineH;
    textFit(doc, l, textX, y, availW, size, 8);
    return y;
  });

  // Datos: Nit, dirección, y teléfono + correo (en una línea si caben, si no en dos)
  doc.setFont('helvetica', 'normal').setFontSize(9);
  const phone = company.phone && `Tel. ${company.phone}`;
  const both = [phone, company.email].filter(Boolean).join('   ');
  const contact = both && doc.getTextWidth(both) <= availW ? [both] : [phone, company.email].filter(Boolean);
  const raw = [[company.nit && `Nit: ${company.nit}`, company.taxNote].filter(Boolean).join(' · '), [company.address, company.city].filter(Boolean).join(' - '), ...contact].filter(Boolean);
  const infoLines = raw.flatMap((l) => doc.splitTextToSize(l, availW));
  let y = nameBaselines[nameBaselines.length - 1] + 5.5;
  const infoBaselines = infoLines.map((l) => {
    textFit(doc, l, textX, y, availW, 9);
    const at = y;
    y += 4.5;
    return at;
  });
  const lastBaseline = infoBaselines.length ? infoBaselines[infoBaselines.length - 1] : nameBaselines[nameBaselines.length - 1];
  const bottom = Math.max(32, lastBaseline + 2);

  doc.setLineWidth(0.4).rect(bx, 10, 62, 20);
  doc.setFillColor(...GOLD).rect(bx, 10, 62, 1.4, 'F');
  doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(...ACCENT);
  doc.text(label, bx + 31, 17.5, { align: 'center' });
  doc.setFontSize(14).setTextColor(...INK);
  doc.text(number, bx + 31, 25.5, { align: 'center' });
  return { bottom, nameBaselines, infoBaselines };
}

/** Recuadro de datos del cliente (5 filas). Devuelve la y donde termina. */
export function drawClientBlock(doc, rows, y) {
  const W = doc.internal.pageSize.getWidth();
  doc.setLineWidth(0.3).rect(M, y, W - 2 * M, 26);
  doc.setFontSize(9);
  rows.forEach(([k, v], i) => {
    doc.setFont('helvetica', 'bold').text(k, M + 3, y + 5 + i * 4.2);
    doc.setFont('helvetica', 'normal').text(String(v || ''), M + 34, y + 5 + i * 4.2, { maxWidth: W - 2 * M - 38 });
  });
  return y + 26;
}

/** Fila de casillas (FECHA, VENDEDOR, …). Devuelve la y donde termina. */
export function drawMetaRow(doc, y, meta) {
  const W = doc.internal.pageSize.getWidth();
  const cw = (W - 2 * M) / meta.length;
  meta.forEach(([k, v], i) => {
    const x = M + i * cw;
    doc.setLineWidth(0.3).rect(x, y, cw, 11);
    doc.setFont('helvetica', 'bold').setFontSize(7).text(k, x + 2, y + 4);
    doc.setFont('helvetica', 'normal').setFontSize(9).text(String(v || ''), x + 2, y + 9, { maxWidth: cw - 4 });
  });
  return y + 11;
}

/** Bloque de totales a la derecha: filas [etiqueta, valor]; la última va resaltada. Devuelve la y donde termina. */
export function drawTotals(doc, rows, y) {
  const W = doc.internal.pageSize.getWidth();
  if (y + rows.length * 7 + 40 > doc.internal.pageSize.getHeight() - 20) {
    doc.addPage();
    y = 16;
  }
  const tx = W - M - 70;
  rows.forEach(([k, v], i) => {
    const last = i === rows.length - 1;
    const yy = y + i * 7;
    doc.setLineWidth(0.3);
    if (last) doc.setFillColor(...INK).rect(tx, yy, 70, 7, 'F');
    else doc.rect(tx, yy, 70, 7);
    doc.setFont('helvetica', 'bold').setFontSize(9).setTextColor(...(last ? [255, 255, 255] : INK));
    doc.text(k, tx + 2, yy + 4.8);
    doc.text(formatCOP(v), tx + 68, yy + 4.8, { align: 'right' });
  });
  doc.setTextColor(...INK);
  return y + rows.length * 7;
}

/** Texto con título (OBSERVACIONES…). Devuelve la y donde termina. */
export function drawNotes(doc, title, text, y) {
  const W = doc.internal.pageSize.getWidth();
  if (!text) return y;
  doc.setFont('helvetica', 'bold').setFontSize(9).text(title, M, y);
  const lines = doc.splitTextToSize(text, W - 2 * M);
  doc.setFont('helvetica', 'normal').text(lines, M, y + 4.5);
  return y + 4.5 * lines.length + 4;
}

/** Firma y sello de la empresa al pie del contenido. Devuelve la y donde termina. */
export function drawSignature(doc, company, y) {
  const fmt = logoFormat(company.signatureDataUrl);
  if (!fmt) return y;
  try {
    const props = doc.getImageProperties(company.signatureDataUrl);
    const k = Math.min(50 / props.width, 24 / props.height);
    const sw = props.width * k;
    const sh = props.height * k;
    let fy = y + 4;
    if (fy + sh + 8 > doc.internal.pageSize.getHeight() - 14) { doc.addPage(); fy = 20; }
    doc.addImage(company.signatureDataUrl, fmt, M, fy, sw, sh);
    doc.setLineWidth(0.3).line(M, fy + sh + 1, M + 60, fy + sh + 1);
    doc.setFont('helvetica', 'normal').setFontSize(7.5).text('FIRMA AUTORIZADA', M, fy + sh + 5);
    return fy + sh + 8;
  } catch {
    return y; /* firma inválida: se omite */
  }
}

/** Espacio para que el cliente acepte la cotización: nombre, identificación, firma y fecha. Devuelve la y donde termina. */
export function drawAcceptance(doc, y) {
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const boxH = 42;
  if (y + 6 + boxH > H - 16) { doc.addPage(); y = 20; } else y += 6;
  doc.setDrawColor(...LINE).setLineWidth(0.3).rect(M, y, W - 2 * M, boxH);
  doc.setFont('helvetica', 'bold').setFontSize(8).setTextColor(...INK).text('ACEPTACIÓN DEL CLIENTE', M + 3, y + 5);
  doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(...MUTED).text('Acepto esta cotización y sus condiciones.', M + 3, y + 9.5);
  doc.setFontSize(8.5).setTextColor(...INK);
  const half = (W - 2 * M) / 2;
  const field = (label, x, yy, w) => {
    doc.text(label, x, yy);
    doc.setDrawColor(...LINE).line(x + doc.getTextWidth(label) + 1.5, yy, x + w, yy);
  };
  field('Nombre:', M + 3, y + 18, half - 8);
  field('Identificación:', M + half + 2, y + 18, half - 5);
  field('Firma:', M + 3, y + 32, half - 8);
  field('Fecha:', M + half + 2, y + 32, half - 5);
  return y + boxH;
}

/** Una página por imagen adjunta, ajustada a la hoja. */
export function drawAttachments(doc, attachments) {
  const list = (attachments || []).filter((a) => logoFormat(a?.dataUrl));
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  list.forEach((a, i) => {
    try {
      const props = doc.getImageProperties(a.dataUrl);
      doc.addPage();
      doc.setFont('helvetica', 'bold').setFontSize(10).setTextColor(...INK);
      doc.text(`ANEXO ${i + 1} de ${list.length}${a.name ? ` · ${a.name}` : ''}`, M, 16, { maxWidth: W - 2 * M });
      const k = Math.min((W - 2 * M) / props.width, (H - 46) / props.height);
      doc.addImage(a.dataUrl, logoFormat(a.dataUrl), M, 22, props.width * k, props.height * k);
    } catch {
      /* imagen inválida: se omite */
    }
  });
}

/** Pie en todas las páginas: aviso legal y número de documento con paginación. */
export function drawFooters(doc, note, number) {
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'italic').setFontSize(7.5).setTextColor(...MUTED);
    doc.text(note, W / 2, H - 8, { align: 'center' });
    doc.text(`${number} · Página ${p} de ${pages}`, W / 2, H - 4.5, { align: 'center' });
  }
}
