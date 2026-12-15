import "../styles/deslizar.css";

/*
 * Hace que el resalte de los selectores y pestañas se deslice de una opción a otra.
 * Para sumar otro selector basta agregar su clase aquí y su color en deslizar.css.
 */
const GRUPOS = ".la-ciclo, .ag-vista, .filtro-barberos, .sol-tabs, .selector-semana, .pb-dias, .pl-menu, .pl-seg, .pl-opciones, .rq-seg, .rq-tabs";
const ELEGIDO = ':scope > .on, :scope > [aria-pressed="true"], :scope > [aria-selected="true"], :scope > [aria-checked="true"]';

const medidos = new WeakSet<Element>();
const talla = new ResizeObserver(() => ubicarTodos());

function ubicar(grupo: HTMLElement) {
  for (const el of [grupo, ...grupo.children]) {
    if (!medidos.has(el)) {
      medidos.add(el);
      talla.observe(el);
    }
  }
  const a = grupo.querySelector<HTMLElement>(ELEGIDO);
  if (!a || !a.offsetWidth) {
    grupo.dataset.dz = "no";
    return;
  }
  // La primera vez aparece en su lugar, sin viajar desde la esquina.
  const nuevo = !grupo.dataset.dz || grupo.dataset.dz === "no";
  if (nuevo) grupo.dataset.dz = "quieto";
  grupo.style.setProperty("--dz-x", `${a.offsetLeft}px`);
  grupo.style.setProperty("--dz-y", `${a.offsetTop}px`);
  grupo.style.setProperty("--dz-w", `${a.offsetWidth}px`);
  grupo.style.setProperty("--dz-h", `${a.offsetHeight}px`);
  if (nuevo) {
    void grupo.offsetWidth;
    grupo.dataset.dz = "si";
  }
}

function ubicarTodos() {
  document.querySelectorAll<HTMLElement>(GRUPOS).forEach(ubicar);
}

new MutationObserver(ubicarTodos).observe(document.body, {
  subtree: true,
  childList: true,
  attributes: true,
  attributeFilter: ["class", "aria-pressed", "aria-selected", "aria-checked"],
});
ubicarTodos();
