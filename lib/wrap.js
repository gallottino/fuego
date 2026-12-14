// Avvolge fuego.html (che non ha <html>/<head>/<body>) in un documento completo.
'use strict';
// opts.v2: la pagina e' la versione 2 (immagini in ../img/ e link per tornare alla versione attuale).
// Il piccolo pulsante in basso a sinistra permette di passare da una versione all'altra.
module.exports = function wrapPage(page, opts) {
  opts = opts || {};
  if (opts.v2) page = page.replace(/(["(])img\//g, '$1../img/');
  const badge = opts.v2
    ? '<a href="../" style="position:fixed;left:8px;bottom:8px;z-index:99;font:600 11px system-ui;background:#1d6fd1;color:#fff;border-radius:12px;padding:5px 10px;text-decoration:none;opacity:.85">v2 · plancia &nbsp;\u2190 versione attuale</a>'
    : '<a href="v2/" style="position:fixed;left:8px;bottom:8px;z-index:99;font:600 11px system-ui;background:#222;color:#fff;border-radius:12px;padding:5px 10px;text-decoration:none;opacity:.85">versione attuale &nbsp;prova la v2 \u2192</a>';
  return '<!doctype html><html lang="it"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
    '<style>:root{color-scheme:light}body{margin:0;font:14px system-ui}[hidden]{display:none!important}</style></head><body>' +
    page + badge + '</body></html>';
};
