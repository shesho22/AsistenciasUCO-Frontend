// PB-11: entrega a la SPA (mismo origen) la respuesta del IdP recibida en el marco oculto. Archivo aparte porque la CSP
// no admite JavaScript en linea.
if (window.parent !== window) {
  window.parent.postMessage(window.location.search, window.location.origin);
}
