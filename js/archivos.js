/**
 * Preparar un archivo para subirlo al servidor (lo usan el examen y la página del celular).
 * Las fotos se reducen a máx. 1800 px y se guardan como JPG: pesan menos y suben rápido con el wifi del colegio.
 * Los PDF se envían tal cual (máx. 10 MB).
 */
var ARCHIVOS = { MAX_BYTES: 10 * 1024 * 1024, LADO_MAX: 1800, CALIDAD: 0.82 };

function leerComoBase64(blob) {
  return new Promise(function (ok, mal) {
    var fr = new FileReader();
    fr.onload = function () { ok(String(fr.result).split(',')[1] || ''); };
    fr.onerror = function () { mal(new Error('No se pudo leer el archivo.')); };
    fr.readAsDataURL(blob);
  });
}

function prepararArchivo(file) {
  var tipo = (file.type || '').toLowerCase();
  if (tipo === 'application/pdf') {
    if (file.size > ARCHIVOS.MAX_BYTES) return Promise.reject(new Error('El PDF pesa más de 10 MB.'));
    return leerComoBase64(file).then(function (b64) { return { tipo: tipo, base64: b64 }; });
  }
  if (tipo.indexOf('image/') !== 0) return Promise.reject(new Error('Solo se aceptan fotos o archivos PDF.'));
  return new Promise(function (ok, mal) {
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var esc = Math.min(1, ARCHIVOS.LADO_MAX / Math.max(img.naturalWidth, img.naturalHeight));
      var c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * esc); c.height = Math.round(img.naturalHeight * esc);
      var ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob(function (blob) {
        if (!blob) return mal(new Error('No se pudo procesar la foto.'));
        leerComoBase64(blob).then(function (b64) { ok({ tipo: 'image/jpeg', base64: b64 }); }, mal);
      }, 'image/jpeg', ARCHIVOS.CALIDAD);
    };
    img.onerror = function () { URL.revokeObjectURL(url); mal(new Error('Ese formato de foto no se puede abrir. Usa JPG o PNG.')); };
    img.src = url;
  });
}
