// Avvolge fuego.html (che non ha <html>/<head>/<body>) in un documento completo.
'use strict';
module.exports = function wrapPage(page) {
  return '<!doctype html><html lang="it"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
    '<style>:root{color-scheme:light}body{margin:0;font:14px system-ui}[hidden]{display:none!important}</style></head><body>' +
    page + '</body></html>';
};
