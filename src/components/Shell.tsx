import { useEffect, useLayoutEffect, useRef } from "react";
import type { CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { qAdminSolicitudes, qAjustes, qPendientes } from "../lib/consultas";
import { useCitasEnVivo, usePrecarga } from "../lib/precarga";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { PLAN_LABEL, ROL_LABEL } from "../lib/types";
import Avatar, { iniciales } from "./Avatar";
import { useMiPerfil } from "../lib/perfil";
import { SECCIONES_TU, esSeccionTu } from "../lib/tu";
import Icon from "./Icon";
import type { NombreIcono } from "./Icon";

/**
 * Una opción del menú. `barra`: va en la barra inferior del celular (máximo 4).
 * `tu`: es la pantalla «Tú» (perfil y el resto de las opciones), siempre al final.
 */
export type Pestana = {
  ruta: string;
  texto: string;
  icono: NombreIcono;
  barra?: boolean;
  tu?: boolean;
  /** Grupo de la barra lateral: sin grupo = arriba y sin título; «abajo» = junto a «Tu cuenta», tras una línea. */
  grupo?: "clientes" | "negocio" | "abajo";
  /** Función de plan Pro: si el plan de la barbería no la incluye, se ve con candado y «PRO» y lleva a Mi plan. */
  pro?: boolean;
  /** Nombre corto para la barra inferior del celular. */
  corto?: string;
  /** Nombre en la barra lateral, si es distinto del de la barra inferior. */
  lateral?: string;
};

/** Lo que el marco comparte con sus pantallas (la pantalla «Tú» arma sus grupos con la misma lista). */
export type ContextoPanel = { pestanas: Pestana[] };

/**
 * Marco del panel. En computador: menú lateral fijo a la izquierda. En celular y tablet en vertical:
 * barra superior con el nombre de la sección y barra inferior flotante (estilo WhatsApp) con las
 * secciones principales y «Tú», donde está todo lo demás. Las opciones dependen del perfil.
 */
export default function Shell({ pestanas }: { pestanas: Pestana[] }) {
  const { perfil, esAdmin, barberia: infoBarberia, cerrarSesion } = useAuth();
  const navegar = useNavigate();
  const { pathname } = useLocation();
  const { datos: mio, foto } = useMiPerfil(Boolean(perfil || esAdmin));
  const contenidoRef = useRef<HTMLElement>(null);
  // Al cambiar de pestaña, el contenido aparece con un fundido corto.
  useEffect(() => {
    const el = contenidoRef.current;
    if (!el) return;
    el.classList.remove("cambia");
    void el.offsetWidth;
    el.classList.add("cambia");
  }, [pathname]);

  const dueno = perfil?.rol === "dueno" || perfil?.rol === "gerente"; // el gerente ve lo mismo, salvo plan y pagos
  const barberia = useQuery({ ...qAjustes, enabled: dueno }).data?.nombre ?? "";
  // Contador de comprobantes por revisar (solo el dueño).
  const pendientes = useQuery({ ...qPendientes, enabled: dueno || perfil?.rol === "recepcion" }).data ?? 0;
  // Superadmin: solicitudes nuevas (planes y cambios de plan). Se revisa cada 30 s y al volver a la pestaña.
  const solicitudes = useQuery({ ...qAdminSolicitudes, enabled: esAdmin && !perfil, refetchInterval: 30_000 }).data;
  const nuevas = (solicitudes ?? []).filter((x) => x.estado === "nueva").length;

  useCitasEnVivo(Boolean(perfil));
  usePrecarga(perfil, esAdmin);

  if (!perfil && !esAdmin) return null;
  const nombreMostrar = mio ? [mio.nombre, mio.apellidos].filter(Boolean).join(" ") : "";
  const rojo = !perfil;
  const plan = (infoBarberia?.plan ?? "basico") as "basico" | "pro" | "vip";
  const titulo = perfil
    ? perfil.rol === "dueno"
      ? barberia || perfil.nombre
      : nombreMostrar || perfil.nombre
    : nombreMostrar || "Fade Studio";
  const rolTexto = perfil ? ROL_LABEL[perfil.rol] : "Admin";
  const ini = perfil ? perfil.iniciales || iniciales(perfil.nombre) : mio?.nombre ? iniciales(nombreMostrar) : "FS";
  const tu = pestanas.find((p) => p.tu);
  const rutaTu = tu?.ruta ?? (rojo ? "/admin/tu" : "/panel/tu");
  // La pestaña que más se parece a la ruta (así «Mi página» no se confunde con «Tu cuenta»).
  const actual = pestanas
    .filter((p) => pathname === p.ruta || pathname.startsWith(p.ruta + "/"))
    .sort((a, b) => b.ruta.length - a.ruta.length)[0];
  const enBarra = pestanas.filter((p) => p.barra).slice(0, 4);
  const botones = tu ? [...enBarra, tu] : enBarra;
  // Botón marcado en la barra: la sección actual, o «Tú» si se está en algo que se abre desde ahí.
  const iBarra = enBarra.findIndex((p) => p === actual);
  const marcado = iBarra >= 0 ? iBarra : botones.length - 1;
  // Pantallas cortas de «Tú»: título propio y flecha para volver.
  const seccion = pathname.startsWith(rutaTu + "/") ? pathname.slice(rutaTu.length + 1).split("/")[0] : undefined;
  const tituloBarra = esSeccionTu(seccion) ? SECCIONES_TU[seccion].titulo : actual?.texto ?? titulo;
  const conVolver = Boolean(actual && !actual.barra && pathname !== rutaTu);

  // Contador de pendientes de una sección (comprobantes del dueño o solicitudes del superadmin).
  const insignia = (ruta: string, clase: string) => {
    const n = ruta === "/admin/solicitudes" ? nuevas : ruta === "/panel/reservas" ? pendientes : 0;
    if (n <= 0) return null;
    return (
      <em className={clase} aria-label={ruta === "/admin/solicitudes" ? `${n} nuevas` : `${n} por revisar`}>
        {n > 99 ? "99+" : n}
      </em>
    );
  };

  // Rayita bronce de la barra lateral: se desliza hasta el ítem activo.
  const navRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const poner = () => {
      const on = nav.querySelector<HTMLElement>(".lat-item.on");
      if (!on) return nav.style.setProperty("--o", "0");
      const a = nav.getBoundingClientRect();
      const b = on.getBoundingClientRect();
      if (!b.height) return;
      nav.style.setProperty("--y", `${b.top - a.top + 11}px`);
      nav.style.setProperty("--h", `${b.height - 22}px`);
      nav.style.setProperty("--o", "1");
    };
    poner();
    window.addEventListener("resize", poner);
    return () => window.removeEventListener("resize", poner);
  }, [pathname, pestanas.length]);

  const bloqueada = (p: Pestana) => dueno && plan === "basico" && Boolean(p.pro);
  const enlace = (p: Pestana) => {
    const bloq = bloqueada(p);
    const on = p === actual;
    return (
      <Link key={p.ruta} to={bloq ? "/panel/plan" : p.ruta} className={`lat-item${on ? " on" : ""}`} aria-current={on ? "page" : undefined}>
        <Icon nombre={p.icono} size={21} />
        <span>{p.lateral ?? p.texto}</span>
        {insignia(p.ruta, "lat-insignia")}
        {bloq && (
          <em className="lat-pro">
            <Icon nombre="lock" size={13} />
            PRO
          </em>
        )}
        {p.ruta === "/panel/plan" && <em className="lat-det">{PLAN_LABEL[plan]}</em>}
      </Link>
    );
  };
  const principales = pestanas.filter((p) => !p.tu && !p.grupo);
  const gClientes = pestanas.filter((p) => p.grupo === "clientes");
  const gNegocio = pestanas.filter((p) => p.grupo === "negocio");
  const gAbajo = pestanas.filter((p) => p.grupo === "abajo");

  return (
    <div className={`panel${rojo ? " panel-rojo" : ` panel-${plan}`}`}>
      <aside className="lateral" aria-label="Menú principal">
        <div className="lat-marca">
          <svg className="lat-logo" viewBox="0 0 40 30" width="34" height="26" aria-hidden="true">
            <rect x="0" y="1" width="5" height="28" rx="2.5" fill="#c8963e" />
            <rect x="9" y="4" width="5" height="22" rx="2.5" fill="#c8963e" opacity=".7" />
            <rect x="18" y="9" width="5" height="12" rx="2.5" fill="#c8963e" opacity=".45" />
            <rect x="27" y="12" width="5" height="6" rx="2.5" fill="#c8963e" opacity=".25" />
            
          </svg>
          <b>Fade Studio</b>
        </div>

        <Link to={rutaTu} className="lat-yo" aria-label="Tú: perfil y ajustes">
          <Avatar iniciales={ini} foto={foto} rojo={rojo} plan={plan} />
          <span className="quien">
            <b>{titulo}</b>
            <span className={rojo ? "rol-rojo" : `rol-${plan}`}>{rolTexto}</span>
          </span>
        </Link>

        <nav className="lat-nav" ref={navRef}>
          <span className="lat-linea" aria-hidden="true" />
          {principales.map(enlace)}
          {gClientes.length > 0 && <p className="lat-cap">Clientes</p>}
          {gClientes.map(enlace)}
          {gNegocio.length > 0 && <p className="lat-cap">Negocio</p>}
          {gNegocio.map(enlace)}
          <div className="lat-abajo">
            <div className="lat-sep" role="presentation" />
            {gAbajo.map(enlace)}
            {tu && enlace(tu)}
          </div>
        </nav>

        <button
          type="button"
          className="lat-item lat-salir"
          onClick={async () => {
            await cerrarSesion();
            navegar("/login", { replace: true });
          }}
        >
          <Icon nombre="logout" size={21} />
          <span>Cerrar sesión</span>
        </button>
      </aside>

      <div className="panel-der">
        {/* Barra superior solo en las pantallas que se abren desde «Tú» (con flecha para volver).
            Las principales y «Tú» ya tienen su propio título arriba, como en WhatsApp. */}
        {conVolver && (
          <header className="barra-sup">
            {conVolver && (
              <Link state={{ volver: true }} to={rutaTu} className="icono-btn" aria-label="Volver a Tú">
                <Icon nombre="back" />
              </Link>
            )}
            <b className="barra-titulo">{tituloBarra}</b>
          </header>
        )}

        <main ref={contenidoRef} className={`contenido${conVolver ? "" : " sin-barra"}`}>
          <Outlet context={{ pestanas } satisfies ContextoPanel} />
        </main>
      </div>

      <nav className="bn" aria-label="Navegación">
        <div className="bn-pildora" style={{ "--n": botones.length, "--i": marcado } as CSSProperties}>
          <span className="bn-linea" aria-hidden="true" />
          {botones.map((p, i) => (
            <Link key={p.ruta} to={p.ruta} className={`bn-item${i === marcado ? " on" : ""}`} aria-label={p.texto} aria-current={i === marcado ? "page" : undefined}>
              {p.tu ? (
                <span className="bn-yo">{foto ? <img src={foto} alt="" decoding="sync" /> : ini.slice(0, 2).toUpperCase()}</span>
              ) : (
                <Icon nombre={p.icono} size={22} />
              )}
              <span className="bn-nombre">{p.corto ?? p.texto}</span>
              {insignia(p.ruta, "bn-insignia")}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
