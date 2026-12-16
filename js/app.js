/**
 * Exámenes de admisión v2 · Colegio La Colina
 * El aspirante entra con un código; presenta todas sus áreas en una sesión, una sección tras otra.
 * Este archivo NO califica ni tiene respuestas: solo muestra preguntas y envía respuestas al servidor.
 */
var API = {
  // Veces que el aspirante puede escuchar cada audio (Listening). Un banco puede cambiarlo con "audio": {"maxReproducciones": n}.
  MAX_REPRODUCCIONES: 3,
  // URL de la implementación "Examen" de Apps Script (termina en /exec).
  URL: 'https://script.google.com/macros/s/AKfycbx3sR22sGNQJ1kdqDUEXqsf16w60fmoR9BYXPLGfdjqhxO_RZuZOsVmguLat41VnCGqyw/exec',
  GUARDAR_CADA_MS: 4000
};

var E = {
  codigo: null, aspirante: '', grado: null, tipo: '', secciones: [],
  area: null, banco: null, respuestas: {}, total: 0,
  segundos: 0, timer: null, guardarTimer: null, sucio: false,
  cambiosPestana: 0, enviando: false, enSeccion: false,
  nombreSeccion: '', tokens: {}, adjuntos: {}, adjPoll: null, pide: {}
};

/* ------------------------------- servidor ------------------------------- */
function llamarServidor(datos) {
  if (window.API_SIMULADA) return window.API_SIMULADA(datos);   // solo en demo local
  return fetch(API.URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },     // evita preflight CORS con Apps Script
    body: JSON.stringify(datos)
  }).then(function (r) { return r.json(); });
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
  });
}
function $(id) { return document.getElementById(id); }
function app() { return $('app'); }

function encabezado() {
  return '<div class="colina-header"><div class="colina-header-inner"><div class="marca">' +
    '<img src="assets/logo-la-colina.png" alt="Colegio La Colina" class="logo-real"></div></div></div>';
}

/* --------------------------------- código --------------------------------- */
function pantallaCodigo(mensaje) {
  app().innerHTML = encabezado() +
    '<div class="contenedor"><div class="tarjeta" style="max-width:520px;margin:0 auto;">' +
    '<h1>Prueba académica de admisiones</h1>' +
    '<p>Escribe el código de acceso que te entregó el área de admisiones.</p>' +
    '<form id="formCodigo"><input type="text" id="campoCodigo" class="campo-codigo permitir-seleccion" ' +
    'placeholder="CLC-XXXX-XXXX" autocomplete="off" maxlength="16" required>' +
    '<div style="margin-top:16px"><button class="btn btn-primario" id="btnEntrar" style="width:100%">Entrar</button></div>' +
    '<div class="error-caja" id="errorCodigo"></div></form>' +
    '<div class="caja-tip">Usa un computador con buena conexión a internet. Si se va la conexión, vuelve a entrar con el mismo código: ' +
    'tus respuestas quedan guardadas y el tiempo sigue corriendo.</div>' +
    '</div></div><div class="footer-marca">Colegio La Colina · www.colegiolacolinaclc.edu.co</div>';
  var campo = $('campoCodigo');
  campo.addEventListener('input', function () {
    var v = campo.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    while (v.indexOf('CLC') === 0) v = v.slice(3);   // los códigos no usan la letra L
    v = v.slice(0, 8);
    campo.value = 'CLC-' + v.slice(0, 4) + (v.length > 4 ? '-' + v.slice(4) : '');
  });
  campo.addEventListener('focus', function () { if (!campo.value) campo.value = 'CLC-'; });
  if (mensaje) mostrarError(mensaje);
  $('formCodigo').addEventListener('submit', function (e) {
    e.preventDefault();
    entrar(campo.value.trim());
  });
}

function mostrarError(msg) { var c = $('errorCodigo'); if (c) { c.textContent = msg; c.style.display = 'block'; } }

function entrar(codigo) {
  var b = $('btnEntrar'); if (b) { b.disabled = true; b.textContent = 'Verificando…'; }
  llamarServidor({ accion: 'iniciar', codigo: codigo }).then(function (r) {
    if (!r.ok) {
      try { sessionStorage.removeItem('clc_codigo'); } catch (e) {}
      pantallaCodigo(r.error);
      return;
    }
    E.codigo = r.codigo; E.aspirante = r.aspirante; E.grado = r.grado; E.tipo = r.tipo; E.secciones = r.secciones;
    try { sessionStorage.setItem('clc_codigo', r.codigo); } catch (e) {}
    pantallaBienvenida();
  }).catch(function () {
    pantallaCodigo('No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.');
  });
}

/* ------------------------------- bienvenida ------------------------------- */
function pantallaBienvenida() {
  var pendientes = E.secciones.filter(function (s) { return s.estado !== 'terminada'; });
  if (!pendientes.length) return pantallaFinal();
  var siguiente = pendientes[0];
  var hechas = E.secciones.length - pendientes.length;
  var lista = E.secciones.map(function (s) {
    var hecha = s.estado === 'terminada';
    var cls = hecha ? 'hecha' : (s.area === siguiente.area ? 'actual' : '');
    var meta = s.tiempoMinutos ? (s.numPreguntas + ' preguntas · ' + s.tiempoMinutos + ' minutos') : 'No disponible';
    return '<li class="' + cls + '"><div><strong>' + esc(s.nombre) + '</strong><div class="meta">' + meta + '</div></div>' +
      (hecha ? '<span class="chip chip-verde">✔ Enviada</span>' : (s.estado === 'en_curso' ? '<span class="chip chip-ambar">En curso</span>' : '')) + '</li>';
  }).join('');
  app().innerHTML = encabezado() +
    '<div class="contenedor"><div class="tarjeta">' +
    '<span class="chip chip-verde">Grado ' + esc(E.grado) + '° · ' + esc(E.tipo) + '</span>' +
    '<h1 style="margin-top:10px">Hola, ' + esc(E.aspirante) + '</h1>' +
    (hechas === 0
      ? '<p>Tu prueba tiene <strong>' + E.secciones.length + ' secciones</strong>. Las presentas una después de otra, en este orden:</p>'
      : '<p>Llevas ' + hechas + ' de ' + E.secciones.length + ' secciones. Sigue con la próxima cuando estés listo.</p>') +
    '<ul class="lista-secciones">' + lista + '</ul>' +
    '<ul><li>Cada sección tiene su propio tiempo. El reloj empieza cuando abres la sección y no se detiene.</li>' +
    '<li>Tus respuestas se guardan solas mientras avanzas.</li>' +
    '<li>Cuando envías una sección ya no puedes volver a ella.</li>' +
    '<li>No copies, pegues ni cambies de pestaña: queda registrado.</li></ul>' +
    '<div class="caja-tip">Verifica que el nombre sea el tuyo. Si no lo es, no continúes y avisa al área de admisiones.</div>' +
    '<button class="btn btn-primario" id="btnSeccion">' + (siguiente.estado === 'en_curso' ? 'Continuar' : 'Comenzar') +
    ' sección de ' + esc(siguiente.nombre) + '</button>' +
    '<div class="error-caja" id="errorCodigo"></div>' +
    '</div></div>';
  $('btnSeccion').addEventListener('click', function () { abrirSeccion(siguiente.area); });
}

/* --------------------------------- sección --------------------------------- */
function abrirSeccion(area) {
  var b = $('btnSeccion'); if (b) { b.disabled = true; b.textContent = 'Cargando preguntas…'; }
  llamarServidor({ accion: 'abrirSeccion', codigo: E.codigo, area: area }).then(function (r) {
    if (!r.ok) { if (b) { b.disabled = false; b.textContent = 'Intentar de nuevo'; } mostrarError(r.error); return; }
    if (r.terminada) { return refrescarYContinuar(r.porTiempo ? 'Se agotó el tiempo de esa sección y se envió con lo que tenías guardado.' : ''); }
    E.area = area; E.banco = r.banco; E.respuestas = r.respuestas || {}; E.nombreSeccion = r.nombre;
    E.tokens = r.tokensAdjunto || {}; E.adjuntos = r.adjuntos || {};
    E.segundos = r.segundosRestantes; E.cambiosPestana = r.cambiosPestana || 0; E.enviando = false; E.enSeccion = true;
    if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {});
    pintarSeccion(r.nombre);
    iniciarReloj();
  }).catch(function () {
    if (b) { b.disabled = false; b.textContent = 'Intentar de nuevo'; }
    mostrarError('No hay conexión con el servidor. Intenta de nuevo.');
  });
}

function img(src, alt, cls) {
  if (!src) return '';
  return '<img src="' + esc(src) + '" alt="' + esc(alt || '') + '" class="' + (cls || 'imagen-examen imagen-bloque') + '">';
}
function credito(c) { return c ? '<div class="credito">' + esc(c) + '</div>' : ''; }

function pintarPregunta(p) {
  var id = String(p.n);
  var val = E.respuestas[id] == null ? '' : E.respuestas[id];
  var etiqueta = '<span class="numero-pregunta' + (id.length > 2 ? ' largo' : '') + '">' + esc(id) + '</span>';
  var cuerpo = '';
  if (p.tipo === 'mc') {
    var conImagen = p.opciones.some(function (o) { return o.imagen; });
    cuerpo = '<div class="' + (conImagen ? 'opciones-imagen' : 'opciones') + '">' + p.opciones.map(function (o) {
      var sel = String(val).toLowerCase() === String(o.id).toLowerCase() ? ' seleccionada' : '';
      if (conImagen) {
        return '<div class="opcion-imagen' + sel + '" data-pregunta="' + esc(id) + '" data-valor="' + esc(o.id) + '">' +
          img(o.imagen, 'Opción ' + o.id, 'imagen-examen') +
          '<div style="margin-top:6px;font-weight:700;color:var(--verde-oscuro)">' + esc(String(o.id).toUpperCase()) +
          (o.texto ? '. ' + o.texto : '') + '</div></div>';
      }
      return '<label class="opcion' + sel + '" data-pregunta="' + esc(id) + '" data-valor="' + esc(o.id) + '">' +
        '<input type="radio" name="r_' + esc(id) + '"' + (sel ? ' checked' : '') + '>' +
        '<span class="opcion-letra">' + esc(String(o.id).toUpperCase()) + '</span><span>' + o.texto + '</span></label>';
    }).join('') + '</div>';
  } else if (p.tipo === 'multi') {
    // Varias respuestas: casillas; se envía "a,c" (letras marcadas, en orden).
    var marcadas = String(val).toLowerCase().split(',').map(function (x) { return x.trim(); });
    cuerpo = '<div class="caja-tip" style="margin:4px 0 8px">Marca <strong>todas</strong> las opciones correctas.</div>' +
      '<div class="opciones" data-multi="' + esc(id) + '">' + p.opciones.map(function (o) {
      var sel = marcadas.indexOf(String(o.id).toLowerCase()) >= 0;
      return '<label class="opcion' + (sel ? ' seleccionada' : '') + '">' +
        '<input type="checkbox" value="' + esc(o.id) + '"' + (sel ? ' checked' : '') + '>' +
        '<span class="opcion-letra">' + esc(String(o.id).toUpperCase()) + '</span><span>' + o.texto + '</span></label>';
    }).join('') + '</div>';
  } else if (p.tipo === 'largo') {
    cuerpo = '<textarea class="permitir-seleccion" rows="' + (p.filas || 7) + '" data-campo="' + esc(id) + '" placeholder="' +
      esc(p.placeholder || 'Escribe tu respuesta') + '">' + esc(val) + '</textarea>';
  } else if (p.tipo === 'relacionar') {
    var partes = {};
    String(val).split(',').forEach(function (x) { var m = x.trim().match(/^(\S+?)-(\S+)$/); if (m) partes[m[1]] = m[2]; });
    cuerpo = '<div class="relacionar" data-relacionar="' + esc(id) + '">' + p.items.map(function (it) {
      return '<div>' + esc(it.id) + '. ' + it.texto + '</div><select data-item="' + esc(it.id) + '"><option value="">—</option>' +
        p.letras.map(function (l) { return '<option' + (partes[it.id] === l ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join('') +
        '</select>';
    }).join('') + '</div>';
  } else { // 'texto' o 'numero'
    cuerpo = '<input type="text" class="permitir-seleccion" data-campo="' + esc(id) + '" value="' + esc(val) +
      '" placeholder="' + esc(p.placeholder || (p.tipo === 'numero' ? 'Escribe el número' : 'Escribe tu respuesta')) + '"' +
      (p.tipo === 'numero' ? ' inputmode="decimal"' : '') + '>';
  }
  return '<div class="bloque-pregunta" id="preg_' + esc(id) + '"><div class="enunciado">' + etiqueta + p.enunciado + '</div>' +
    (p.imagen ? img(p.imagen, p.imagenAlt, 'imagen-pregunta') + credito(p.credito) : '') + cuerpo +
    (p.adjunto ? cajaAdjunto(id, p.adjunto) : '') + '</div>';
}

/* ------------------------- procedimiento adjunto ------------------------- */
function cajaAdjunto(id, cfg) {
  return '<div class="adjunto-caja" data-adjunto="' + esc(id) + '">' +
    '<div class="adjunto-titulo">📎 Sube tu procedimiento <span class="chip chip-ambar">Obligatorio</span></div>' +
    '<p>' + esc(cfg.instruccion || 'Resuelve en la hoja que te entregaron y toma una foto clara de tu procedimiento.') + '</p>' +
    '<div class="adjunto-opciones">' +
    '<div class="adjunto-qr"><div class="qr" id="qr_' + esc(id) + '"></div>' +
    '<div><strong>Con el celular</strong><br>Escanea este código, toma la foto y súbela. Aparecerá aquí en unos segundos.</div></div>' +
    '<div class="adjunto-pc"><strong>Desde este computador</strong><br>' +
    '<label class="btn btn-secundario" style="margin-top:6px">Elegir foto o PDF<input type="file" accept="image/*,application/pdf" hidden data-subir="' + esc(id) + '"></label></div>' +
    '</div><div class="adjunto-lista" id="adjl_' + esc(id) + '"></div></div>';
}

function urlCelular(n) {
  var base = location.href.split(/[?#]/)[0].replace(/[^\/]*$/, '');
  return base + 'subir.html?c=' + encodeURIComponent(E.codigo) + '&a=' + encodeURIComponent(E.area) +
    '&n=' + encodeURIComponent(n) + '&t=' + encodeURIComponent(E.tokens[n] || '');
}

function activarAdjuntos() {
  E.pide = {};
  document.querySelectorAll('[data-adjunto]').forEach(function (caja) {
    var n = caja.dataset.adjunto; E.pide[n] = true;
    try {
      var qr = qrcode(0, 'M'); qr.addData(urlCelular(n)); qr.make();
      $('qr_' + n).innerHTML = qr.createSvgTag({ cellSize: 3, margin: 2 });
    } catch (e) { $('qr_' + n).textContent = 'QR no disponible'; }
    pintarListaAdjuntos(n);
  });
  document.querySelectorAll('[data-subir]').forEach(function (inp) {
    // Abrir el selector de archivos quita el foco de la página: no cuenta como "salir de la pantalla".
    inp.addEventListener('click', function () { E.eligiendoArchivo = Date.now(); });
    inp.addEventListener('change', function () {
      E.eligiendoArchivo = 0;
      var f = inp.files && inp.files[0]; inp.value = '';
      if (f) subirDesdePC(inp.dataset.subir, f);
    });
  });
  clearInterval(E.adjPoll);
  if (Object.keys(E.pide).length) E.adjPoll = setInterval(consultarAdjuntos, 6000);
}

function pintarListaAdjuntos(n, estado) {
  var el = $('adjl_' + n); if (!el) return;
  var lista = E.adjuntos[n] || [];
  el.innerHTML = (lista.length
    ? lista.map(function (a) {
        return '<div class="adjunto-item">✔ ' + esc(a.tipo === 'application/pdf' ? 'PDF' : 'Foto') + ' subida <span class="muted">(' + esc(a.nombre.split(' — ').pop()) + ')</span>' +
          '<button class="btn-link" data-quitar="' + esc(a.id) + '" data-n="' + esc(n) + '">Quitar</button></div>';
      }).join('')
    : '<div class="adjunto-vacio">Todavía no has subido el procedimiento de esta pregunta.</div>') +
    (estado ? '<div class="adjunto-estado">' + esc(estado) + '</div>' : '');
  el.querySelectorAll('[data-quitar]').forEach(function (b) {
    b.addEventListener('click', function () { quitarAdjunto(b.dataset.n, b.dataset.quitar); });
  });
  var caja = el.closest('.adjunto-caja'); if (caja) caja.classList.toggle('completo', lista.length > 0);
  if ($('progreso')) actualizarProgreso();
}

function subirDesdePC(n, file) {
  pintarListaAdjuntos(n, 'Subiendo…');
  prepararArchivo(file).then(function (a) {
    return llamarServidor({ accion: 'subirAdjunto', codigo: E.codigo, area: E.area, n: n, token: E.tokens[n],
      tipo: a.tipo, base64: a.base64, desde: 'computador' });
  }).then(function (r) {
    if (!r.ok) throw new Error(r.error);
    E.adjuntos[n] = r.adjuntos; pintarListaAdjuntos(n, 'Archivo subido ✔');
  }).catch(function (e) { pintarListaAdjuntos(n, '⚠️ ' + (e.message || 'No se pudo subir. Intenta de nuevo.')); });
}

function quitarAdjunto(n, idArchivo) {
  llamarServidor({ accion: 'quitarAdjunto', codigo: E.codigo, area: E.area, n: n, token: E.tokens[n], id: idArchivo })
    .then(function (r) { if (r.ok) { E.adjuntos[n] = r.adjuntos; pintarListaAdjuntos(n); } });
}

function consultarAdjuntos() {
  if (!E.enSeccion || E.enviando) { clearInterval(E.adjPoll); return; }
  llamarServidor({ accion: 'listarAdjuntos', codigo: E.codigo, area: E.area }).then(function (r) {
    if (!r.ok) return;
    Object.keys(E.pide).forEach(function (n) {
      var antes = (E.adjuntos[n] || []).length, ahora = (r.adjuntos[n] || []).length;
      E.adjuntos[n] = r.adjuntos[n] || [];
      if (antes !== ahora) pintarListaAdjuntos(n, ahora > antes ? 'Llegó el archivo desde el celular ✔' : '');
    });
  }).catch(function () {});
}

function faltanAdjuntos() {
  return Object.keys(E.pide).filter(function (n) { return !(E.adjuntos[n] || []).length; });
}

/* ------------------------- audio con reproducciones limitadas ------------------------- */
// Sin controles de adelantar/retroceder: cada clic en "Escuchar" reproduce el audio completo desde el inicio
// y gasta una reproducción. El conteo se guarda en el servidor (no se reinicia al recargar la página).
var CLAVE_AUDIO = '__reproducciones';
function idAudio(b) { return String(b.id || b.audio.src); }
function maxAudio(b) { return Number(b.audio.maxReproducciones) || API.MAX_REPRODUCCIONES; }
function usadasAudio(id) {
  var m = {}; try { m = JSON.parse(E.respuestas[CLAVE_AUDIO] || '{}'); } catch (e) {}
  return Number(m[id]) || 0;
}
function sumarAudio(id) {
  var m = {}; try { m = JSON.parse(E.respuestas[CLAVE_AUDIO] || '{}'); } catch (e) {}
  m[id] = (Number(m[id]) || 0) + 1;
  E.respuestas[CLAVE_AUDIO] = JSON.stringify(m);
  E.sucio = true; clearTimeout(E.guardarTimer); guardar();          // se guarda de inmediato
}
function reproductor(b) {
  var id = idAudio(b);
  return '<div class="audio-caja" data-audio="' + esc(id) + '" data-max="' + maxAudio(b) + '">' +
    '<div class="audio-fila"><button class="btn btn-primario audio-btn" type="button">▶ Escuchar</button>' +
    '<div class="audio-barra"><div class="audio-relleno"></div></div><span class="audio-tiempo">0:00</span></div>' +
    '<div class="audio-quedan"></div>' +
    '<audio preload="auto" src="' + esc(b.audio.src) + '"></audio></div>';
}
function mmss(t) { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + ('0' + t % 60).slice(-2); }
function pintarAudio(caja, sonando) {
  var id = caja.dataset.audio, max = Number(caja.dataset.max), quedan = Math.max(0, max - usadasAudio(id));
  var btn = caja.querySelector('.audio-btn');
  btn.disabled = sonando || quedan <= 0;
  btn.textContent = sonando ? '🔊 Reproduciendo…' : (quedan <= 0 ? 'Sin reproducciones' : (quedan === max ? '▶ Escuchar' : '▶ Escuchar de nuevo'));
  caja.querySelector('.audio-quedan').innerHTML = quedan <= 0 && !sonando
    ? 'Ya usaste las <strong>' + max + '</strong> reproducciones de este audio.'
    : 'Puedes escuchar este audio <strong>' + max + ' veces</strong>. Te quedan <strong>' + quedan + '</strong>.' +
      (sonando ? ' Escucha hasta el final: no se puede pausar ni adelantar.' : '');
}
function activarAudios() {
  document.querySelectorAll('[data-audio]').forEach(function (caja) {
    var audio = caja.querySelector('audio'), btn = caja.querySelector('.audio-btn');
    var relleno = caja.querySelector('.audio-relleno'), tiempo = caja.querySelector('.audio-tiempo');
    pintarAudio(caja, false);
    btn.addEventListener('click', function () {
      if (usadasAudio(caja.dataset.audio) >= Number(caja.dataset.max) || !audio.paused) return;
      document.querySelectorAll('[data-audio] audio').forEach(function (o) { if (o !== audio) o.pause(); });
      audio.currentTime = 0;
      audio.play().then(function () {
        sumarAudio(caja.dataset.audio); pintarAudio(caja, true);
      }).catch(function () { caja.querySelector('.audio-quedan').textContent = 'No se pudo reproducir el audio. Avisa al supervisor.'; });
    });
    audio.addEventListener('timeupdate', function () {
      relleno.style.width = (audio.duration ? audio.currentTime / audio.duration * 100 : 0) + '%';
      tiempo.textContent = mmss(audio.currentTime) + (audio.duration ? ' / ' + mmss(audio.duration) : '');
    });
    audio.addEventListener('ended', function () { relleno.style.width = '100%'; pintarAudio(caja, false); });
    audio.addEventListener('pause', function () { if (!audio.ended) pintarAudio(caja, false); });
  });
}

function pintarBloque(b) {
  var h = '<div class="tarjeta">';
  if (b.titulo) h += '<div class="titulo-bloque">' + b.titulo + '</div>';
  if (b.instruccion) h += '<div class="instruccion-bloque">' + b.instruccion + '</div>';
  if (b.contexto) h += '<div class="texto-lectura caja-concepto">' + b.contexto + '</div>';
  // Fuente del texto de lectura (los bancos son contenido propio del colegio: se permite cursiva).
  if (b.credito) h += '<div class="credito">' + b.credito + '</div>';
  if (b.audio) {
    h += b.audio.src ? reproductor(b) : '<div class="caja-tip">🔊 Audio pendiente de cargar.</div>';
  }
  (b.imagenes || []).forEach(function (im) { h += img(im.src, im.alt) + credito(im.credito); });
  if (b.tabla) {
    h += '<table class="tabla-datos"><thead><tr>' + b.tabla.encabezados.map(function (x) { return '<th>' + x + '</th>'; }).join('') +
      '</tr></thead><tbody>' + b.tabla.filas.map(function (f) { return '<tr>' + f.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') +
      '</tbody></table>';
  }
  (b.imagenesDespues || []).forEach(function (im) { h += img(im.src, im.alt) + credito(im.credito); });
  if (b.nota) h += '<div class="texto-lectura">' + b.nota + '</div>';
  h += b.preguntas.map(pintarPregunta).join('');
  return h + '</div>';
}

function pintarSeccion(nombre) {
  E.total = 0;
  E.banco.bloques.forEach(function (b) { E.total += b.preguntas.length; });
  app().innerHTML =
    '<div class="barra-superior"><div class="barra-superior-inner">' +
    '<div><div class="titulo-seccion">' + esc(nombre) + '</div><div class="guardado" id="guardado" style="text-align:left">Guardado</div></div>' +
    '<div id="reloj" class="temporizador">--:--</div>' +
    '<div class="progreso-wrap"><div class="progreso-barra"><div class="progreso-relleno" id="progreso"></div></div>' +
    '<div class="progreso-texto" id="progresoTexto"></div></div>' +
    '<button class="btn btn-primario" id="btnTerminar">Enviar sección</button></div></div>' +
    '<div class="contenedor" style="margin-top:20px">' +
    (E.banco.instrucciones ? '<div class="tarjeta"><div class="caja-tip" style="margin:0">' + E.banco.instrucciones + '</div></div>' : '') +
    E.banco.bloques.map(pintarBloque).join('') +
    '<div class="tarjeta" style="text-align:center"><p>¿Revisaste todas tus respuestas?</p>' +
    '<button class="btn btn-primario" id="btnTerminar2">Enviar sección de ' + esc(nombre) + '</button></div></div>' +
    '<div class="aviso-seguridad" id="avisoSeguridad" style="display:none"><div class="tarjeta">' +
    '<h3>⚠️ Saliste de la pantalla del examen</h3><p>Quedó registrado (van <strong id="contadorSalidas">0</strong>). ' +
    'Mantente en esta pestaña hasta terminar.</p><button class="btn btn-primario" id="btnVolver">Volver al examen</button></div></div>';

  document.querySelectorAll('[data-pregunta]').forEach(function (el) {
    el.addEventListener('click', function () {
      var id = el.dataset.pregunta;
      document.querySelectorAll('[data-pregunta="' + id + '"]').forEach(function (o) { o.classList.remove('seleccionada'); });
      el.classList.add('seleccionada');
      var r = el.querySelector('input[type=radio]'); if (r) r.checked = true;
      cambiar(id, el.dataset.valor);
    });
  });
  document.querySelectorAll('[data-campo]').forEach(function (el) {
    el.addEventListener('input', function () { cambiar(el.dataset.campo, el.value); });
  });
  document.querySelectorAll('[data-multi]').forEach(function (cont) {
    cont.addEventListener('change', function () {
      var cajas = [].slice.call(cont.querySelectorAll('input[type=checkbox]'));
      cajas.forEach(function (c) { c.closest('.opcion').classList.toggle('seleccionada', c.checked); });
      cambiar(cont.dataset.multi, cajas.filter(function (c) { return c.checked; }).map(function (c) { return c.value; }).join(','));
    });
  });
  document.querySelectorAll('[data-relacionar]').forEach(function (cont) {
    cont.addEventListener('change', function () {
      var partes = [].slice.call(cont.querySelectorAll('select')).map(function (s) {
        return s.value ? s.dataset.item + '-' + s.value : '';
      }).filter(String);
      cambiar(cont.dataset.relacionar, partes.join(', '));
    });
  });
  activarAdjuntos();
  activarAudios();
  $('btnTerminar').addEventListener('click', confirmarEnvio);
  $('btnTerminar2').addEventListener('click', confirmarEnvio);
  $('btnVolver').addEventListener('click', function () { $('avisoSeguridad').style.display = 'none'; });
  actualizarProgreso();
}

function cambiar(id, valor) {
  E.respuestas[id] = valor;
  E.sucio = true;
  $('guardado').textContent = 'Sin guardar…';
  actualizarProgreso();
  clearTimeout(E.guardarTimer);
  E.guardarTimer = setTimeout(guardar, API.GUARDAR_CADA_MS);
}

function respondidas() {
  var hechas = {};
  Object.keys(E.respuestas).forEach(function (k) { if (k.indexOf('__') !== 0 && String(E.respuestas[k]).trim() !== '') hechas[k] = true; });
  Object.keys(E.pide || {}).forEach(function (k) { if ((E.adjuntos[k] || []).length) hechas[k] = true; });
  return Object.keys(hechas).length;
}
function actualizarProgreso() {
  var n = respondidas();
  $('progreso').style.width = (E.total ? Math.round(n / E.total * 100) : 0) + '%';
  $('progresoTexto').textContent = n + ' de ' + E.total + ' respondidas';
}

function guardar() {
  if (!E.sucio || E.enviando || !E.enSeccion) return;
  E.sucio = false;
  var g = $('guardado'); if (g) g.textContent = 'Guardando…';
  llamarServidor({ accion: 'guardar', codigo: E.codigo, area: E.area, respuestas: E.respuestas, cambiosPestana: E.cambiosPestana })
    .then(function (r) { var g2 = $('guardado'); if (g2) g2.textContent = r.ok ? 'Guardado ✔' : 'No se pudo guardar'; })
    .catch(function () { E.sucio = true; var g3 = $('guardado'); if (g3) g3.textContent = 'Sin conexión: reintentando…'; E.guardarTimer = setTimeout(guardar, 8000); });
  try { localStorage.setItem('clc_respaldo_' + E.codigo + '_' + E.area, JSON.stringify(E.respuestas)); } catch (e) {}
}

/* ---------------------------------- reloj ---------------------------------- */
function iniciarReloj() {
  clearInterval(E.timer);
  pintarReloj();
  E.timer = setInterval(function () {
    E.segundos--;
    pintarReloj();
    if (E.segundos <= 0) { clearInterval(E.timer); enviarSeccion(true); }
  }, 1000);
}
function pintarReloj() {
  var el = $('reloj'); if (!el) return;
  var s = Math.max(0, E.segundos);
  var m = Math.floor(s / 60), r = s % 60;
  el.textContent = (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
  el.classList.toggle('urgente', s <= 120);
}

/* ---------------------------------- envío ---------------------------------- */
function modal(html, botones) {
  var fondo = document.createElement('div');
  fondo.className = 'modal-fondo';
  fondo.innerHTML = '<div class="tarjeta">' + html + '<div class="modal-acciones"></div></div>';
  var acc = fondo.querySelector('.modal-acciones');
  botones.forEach(function (b) {
    var btn = document.createElement('button');
    btn.className = 'btn ' + (b.primario ? 'btn-primario' : 'btn-secundario');
    btn.textContent = b.texto;
    btn.addEventListener('click', function () { document.body.removeChild(fondo); if (b.accion) b.accion(); });
    acc.appendChild(btn);
  });
  document.body.appendChild(fondo);
}

function confirmarEnvio() {
  var sinAdj = faltanAdjuntos();
  if (sinAdj.length) {
    modal('<h3>Falta tu procedimiento</h3><p>Antes de enviar debes subir el procedimiento de la(s) pregunta(s) <strong>' +
      sinAdj.map(esc).join(', ') + '</strong>. Es obligatorio.</p>',
      [{ texto: 'Ir a la pregunta ' + sinAdj[0], primario: true, accion: function () {
        var el = $('preg_' + sinAdj[0]); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }]);
    return;
  }
  var faltan = E.total - respondidas();
  modal('<h3>¿Enviar esta sección?</h3>' +
    (faltan > 0 ? '<p class="sin-responder">Tienes ' + faltan + ' pregunta(s) sin responder.</p>' : '<p>Respondiste todas las preguntas.</p>') +
    '<p>Después de enviarla no podrás volver a ella.</p>',
    [{ texto: 'Seguir revisando' }, { texto: 'Sí, enviar', primario: true, accion: function () { enviarSeccion(false); } }]);
}

function enviarSeccion(porTiempo) {
  if (E.enviando) return;
  E.enviando = true;
  clearInterval(E.timer); clearTimeout(E.guardarTimer);
  var datos = { accion: 'terminarSeccion', codigo: E.codigo, area: E.area, respuestas: E.respuestas,
    cambiosPestana: E.cambiosPestana, porTiempo: porTiempo };
  try { localStorage.setItem('clc_respaldo_' + E.codigo + '_' + E.area, JSON.stringify(E.respuestas)); } catch (e) {}
  app().innerHTML = '<div class="pantalla-completa"><div class="tarjeta" style="text-align:center;max-width:420px">' +
    '<h2>Enviando tus respuestas…</h2><p>No cierres esta ventana.</p></div></div>';
  var intentos = 0;
  (function intentar() {
    intentos++;
    llamarServidor(datos).then(function (r) {
      if (!r.ok && r.faltanAdjuntos) {
        // El servidor no deja enviar sin el procedimiento: se vuelve a la sección con todo lo respondido.
        E.enviando = false;
        pintarSeccion(E.nombreSeccion); iniciarReloj();
        modal('<h3>Falta tu procedimiento</h3><p>' + esc(r.error) + '</p>', [{ texto: 'Entendido', primario: true }]);
        return;
      }
      if (!r.ok) throw new Error(r.error);
      E.enSeccion = false; clearInterval(E.adjPoll);
      refrescarYContinuar(porTiempo ? 'Se acabó el tiempo y la sección se envió automáticamente.' : '');
    }).catch(function () {
      if (intentos < 4) { setTimeout(intentar, 3000 * intentos); return; }
      app().innerHTML = '<div class="pantalla-completa"><div class="tarjeta" style="text-align:center;max-width:460px">' +
        '<h2>⚠️ No se pudo enviar</h2><p>Tus respuestas están guardadas en el servidor y en este equipo. ' +
        'Revisa tu conexión y vuelve a intentarlo.</p><button class="btn btn-primario" id="btnReintentar">Reintentar envío</button></div></div>';
      $('btnReintentar').addEventListener('click', function () { E.enviando = false; enviarSeccion(porTiempo); });
    });
  })();
}

function refrescarYContinuar(mensaje) {
  llamarServidor({ accion: 'iniciar', codigo: E.codigo }).then(function (r) {
    if (!r.ok) return pantallaFinal();      // el código ya quedó "Finalizado"
    E.secciones = r.secciones;
    pantallaBienvenida();
    if (mensaje) modal('<h3>Sección enviada</h3><p>' + esc(mensaje) + '</p>', [{ texto: 'Entendido', primario: true }]);
  }).catch(function () { pantallaCodigo('Se perdió la conexión. Vuelve a entrar con tu código para continuar.'); });
}

function pantallaFinal() {
  try { sessionStorage.removeItem('clc_codigo'); } catch (e) {}
  if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
  app().innerHTML = encabezado() + '<div class="contenedor"><div class="tarjeta" style="text-align:center">' +
    '<h1>✅ ¡Terminaste tu prueba!</h1><p>Gracias' + (E.aspirante ? ', <strong>' + esc(E.aspirante) + '</strong>' : '') +
    '. Tus respuestas fueron enviadas al área de admisiones, que se comunicará con tu familia.</p>' +
    '<p>Ya puedes cerrar esta ventana.</p></div></div>';
}

/* ------------------------------- integridad ------------------------------- */
function activarBloqueos() {
  ['contextmenu', 'copy', 'cut', 'paste'].forEach(function (ev) {
    document.addEventListener(ev, function (e) { if (E.enSeccion) e.preventDefault(); });
  });
  document.addEventListener('keydown', function (e) {
    if (!E.enSeccion) return;
    var k = (e.key || '').toLowerCase();
    if (((e.ctrlKey || e.metaKey) && ['c', 'x', 'v', 'u', 'p', 's'].indexOf(k) >= 0) || k === 'f12' ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c'].indexOf(k) >= 0)) e.preventDefault();
  });
  var ultimo = 0;
  function salida() {
    if (!E.enSeccion || E.enviando) return;
    if (E.eligiendoArchivo && Date.now() - E.eligiendoArchivo < 120000) return;   // está eligiendo su foto/PDF
    var ahora = Date.now(); if (ahora - ultimo < 1500) return;   // blur + visibilitychange cuentan una sola vez
    ultimo = ahora;
    E.cambiosPestana++; E.sucio = true;
    var c = $('contadorSalidas'); if (c) c.textContent = E.cambiosPestana;
    var a = $('avisoSeguridad'); if (a) a.style.display = 'flex';
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) salida(); });
  window.addEventListener('blur', salida);
  window.addEventListener('focus', function () { if (E.eligiendoArchivo) setTimeout(function () { E.eligiendoArchivo = 0; }, 1500); });
  window.addEventListener('beforeunload', function (e) {
    if (E.enSeccion && !E.enviando) { guardar(); e.preventDefault(); e.returnValue = ''; }
  });
}

document.addEventListener('DOMContentLoaded', function () {
  activarBloqueos();
  var guardado = null;
  try { guardado = sessionStorage.getItem('clc_codigo'); } catch (e) {}
  if (guardado) entrar(guardado); else pantallaCodigo();
});
