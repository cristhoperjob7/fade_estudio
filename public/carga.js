// Animación de carga: solo al abrir o recargar la portada de Fade Studio.
// Va aparte (no dentro de index.html) porque la política de contenido no permite código incrustado.
(function () {
  var ruta = location.pathname.replace(/\/+$/, "");
  var quieto = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if ((ruta !== "" && ruta !== "/fade-studio") || quieto) return;
  var raiz = document.documentElement;
  raiz.classList.add("con-carga");
  // Cuando el logo llega a su lugar, se quita la carga y aparece el logo real.
  setTimeout(function () {
    raiz.classList.remove("con-carga");
  }, 1850);
})();
