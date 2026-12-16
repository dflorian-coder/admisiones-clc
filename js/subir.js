/**
 * Página del celular: el aspirante escanea el QR de una pregunta y sube la foto de su procedimiento.
 * Solo sirve para subir archivos a ESA pregunta mientras la sección está abierta en el computador.
 */
var API_URL = 'https://script.google.com/macros/s/AKfycbx3sR22sGNQJ1kdqDUEXqsf16w60fmoR9BYXPLGfdjqhxO_RZuZOsVmguLat41VnCGqyw/exec';   // la misma URL de la implementación "Examen" (js/app.js)
var P = {};
location.search.slice(1).split('&').forEach(function (kv) {
  var i = kv.indexOf('='); if (i > 0) P[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' '));
});
var S = { adjuntos: [], max: 3 };

function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function servidor(datos) {
  datos.codigo = P.c; datos.area = P.a; datos.n = P.n; datos.token = P.t;
  return fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(datos) })
    .then(function (r) { return r.json(); });
}
function marco(html) {
  $('app').innerHTML = '<div class="colina-header"><div class="colina-header-inner"><div class="marca">' +
    '<img src="assets/logo-la-colina.png" alt="Colegio La Colina" class="logo-real"></div></div></div>' +
    '<div class="contenedor"><div class="tarjeta" style="max-width:520px;margin:0 auto">' + html + '</div></div>';
}
function error(msg) { marco('<h2>⚠️ No se puede subir</h2><p>' + esc(msg) + '</p>'); }

function pintar(estado) {
  var lleno = S.adjuntos.length >= S.max;
  marco('<span class="chip chip-verde">' + esc(S.areaNombre) + ' · pregunta ' + esc(S.n) + '</span>' +
    '<h2 style="margin-top:10px">Hola, ' + esc(S.nombre) + '</h2>' +
    '<p>' + esc(S.instruccion || 'Toma una foto clara de tu procedimiento, con buena luz y con toda la hoja visible.') + '</p>' +
    (S.enunciado ? '<div class="caja-tip" style="font-size:14px">' + esc(S.enunciado) + '</div>' : '') +
    '<div class="subir-acciones">' +
    (lleno ? '<div class="caja-tip">Ya subiste ' + S.max + ' archivos. Quita uno si quieres reemplazarlo.</div>' :
      '<label class="btn btn-primario">📷 Tomar foto<input type="file" accept="image/*" capture="environment" hidden id="inFoto"></label>' +
      '<label class="btn btn-secundario">Elegir foto o PDF del celular<input type="file" accept="image/*,application/pdf" hidden id="inArchivo"></label>') +
    '</div>' +
    '<div id="estado" class="adjunto-estado" style="margin-top:12px">' + esc(estado || '') + '</div>' +
    '<h3 style="margin-top:16px">Archivos de esta pregunta</h3>' +
    (S.adjuntos.length ? S.adjuntos.map(function (a) {
      return '<div class="adjunto-item">✔ ' + (a.tipo === 'application/pdf' ? 'PDF' : 'Foto') + ' <span class="muted">(' + esc(a.nombre.split(' — ').pop()) + ')</span>' +
        '<button class="btn-link" data-quitar="' + esc(a.id) + '">Quitar</button></div>';
    }).join('') : '<div class="adjunto-vacio">Todavía no has subido nada.</div>') +
    (S.adjuntos.length ? '<div class="caja-tip" style="margin-top:14px">✅ Listo. Ya aparece en el computador del examen. Guarda el celular y sigue con tu examen.</div>' : ''));
  ['inFoto', 'inArchivo'].forEach(function (id) {
    var el = $(id); if (el) el.addEventListener('change', function () { var f = el.files && el.files[0]; if (f) subir(f); });
  });
  document.querySelectorAll('[data-quitar]').forEach(function (b) {
    b.addEventListener('click', function () {
      servidor({ accion: 'quitarAdjunto', id: b.dataset.quitar }).then(function (r) {
        if (!r.ok) return pintar('⚠️ ' + r.error); S.adjuntos = r.adjuntos; pintar('Archivo quitado.');
      });
    });
  });
}

function subir(file) {
  $('estado').textContent = 'Preparando la foto…';
  prepararArchivo(file).then(function (a) {
    $('estado').textContent = 'Subiendo…';
    return servidor({ accion: 'subirAdjunto', tipo: a.tipo, base64: a.base64, desde: 'celular' });
  }).then(function (r) {
    if (!r.ok) throw new Error(r.error);
    S.adjuntos = r.adjuntos; pintar('Archivo subido ✔');
  }).catch(function (e) { pintar('⚠️ ' + (e.message || 'No se pudo subir. Revisa la conexión e intenta de nuevo.')); });
}

document.addEventListener('DOMContentLoaded', function () {
  if (!P.c || !P.a || !P.n || !P.t) return error('Este enlace está incompleto. Escanea de nuevo el código QR que aparece en el examen.');
  marco('<p>Cargando…</p>');
  servidor({ accion: 'infoAdjunto' }).then(function (r) {
    if (!r.ok) return error(r.error);
    S.nombre = r.nombre; S.areaNombre = r.areaNombre; S.n = r.n; S.enunciado = r.enunciado;
    S.instruccion = r.instruccion; S.adjuntos = r.adjuntos || []; S.max = r.max || 3;
    pintar();
  }).catch(function () { error('No hay conexión con el servidor. Revisa el wifi del celular e intenta de nuevo.'); });
});
