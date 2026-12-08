import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { supabase } from "../lib/supabase";
import { ROL_LABEL } from "../lib/types";
import Avatar, { iniciales } from "./Avatar";
import { useMiPerfil } from "../lib/perfil";
import { SECCIONES_TU, esSeccionTu } from "../lib/tu";
import Icon from "./Icon";
import type { NombreIcono } from "./Icon";

/**
 * Una opción del menú. `barra`: va en la barra inferior del celular (máximo 4).
 * `tu`: es la pantalla «Tú» (perfil y el resto de las opciones), siempre al final.
 */
export type Pestana = { ruta: string; texto: string; icono: NombreIcono; barra?: boolean; tu?: boolean };

/**
 * Marco del panel. En computador: menú lateral fijo a la izquierda. En celular y tablet en vertical:
 * barra superior con el nombre de la sección y barra inferior flotante (estilo WhatsApp) con las
 * secciones principales y «Tú», donde está todo lo demás. Las opciones dependen del perfil.
 */
export default function Shell({ pestanas }: { pestanas: Pestana[] }) {
  const { perfil, esAdmin, barberia: infoBarberia, cerrarSesion } = useAuth();
  const navegar = useNavigate();
  const { pathname } = useLocation();
  const [barberia, setBarberia] = useState("");
  const [pendientes, setPendientes] = useState(0);
  const [nuevas, setNuevas] = useState(0);
  const { datos: mio, foto } = useMiPerfil(Boolean(perfil || esAdmin));

  useEffect(() => {
    if (perfil?.rol !== "dueno") return;
    supabase
      .from("ajustes")
      .select("nombre")
      .maybeSingle()
      .then(({ data }) => setBarberia((data as { nombre: string } | null)?.nombre ?? ""));
  }, [perfil?.rol]);

  // Contador de comprobantes por revisar (solo el dueño), en vivo.
  useEffect(() => {
    if (perfil?.rol !== "dueno") return;
    const contar = () =>
      supabase
        .from("citas")
        .select("id", { count: "exact", head: true })
        .eq("estado", "por_revisar")
        .then(({ count }) => setPendientes(count ?? 0));
    void contar();
    const canal = supabase
      .channel("pendientes-dueno")
      .on("postgres_changes", { event: "*", schema: "public", table: "citas" }, () => void contar())
      .subscribe();
    return () => {
      void supabase.removeChannel(canal);
    };
  }, [perfil?.rol]);

  // Superadmin: solicitudes nuevas (planes y cambios de plan). Se revisa cada 30 s y al volver a la pestaña.
  useEffect(() => {
    if (!esAdmin || perfil) return;
    let vivo = true;
    const contar = () =>
      supabase.rpc("admin_solicitudes").then(({ data }) => {
        if (vivo) setNuevas(((data ?? []) as { estado: string }[]).filter((x) => x.estado === "nueva").length);
      });
    void contar();
    const id = window.setInterval(() => void contar(), 30_000);
    const alVolver = () => document.visibilityState === "visible" && void contar();
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("fs-solicitudes", alVolver);
    return () => {
      vivo = false;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("fs-solicitudes", alVolver);
    };
  }, [esAdmin, perfil]);

  if (!perfil && !esAdmin) return null;
  const nombreMostrar = mio ? [mio.nombre, mio.apellidos].filter(Boolean).join(" ") : "";
  const rojo = !perfil;
  const plan = (infoBarberia?.plan ?? "basico") as "basico" | "pro" | "vip";
  const titulo = perfil
    ? perfil.rol === "dueno"
      ? barberia || perfil.nombre
      : nombreMostrar || perfil.nombre
    : nombreMostrar || "Fade Studio";
  const rolTexto = perfil ? ROL_LABEL[perfil.rol] : "Superadmin";
  const ini = perfil ? perfil.iniciales || iniciales(perfil.nombre) : mio?.nombre ? iniciales(nombreMostrar) : "FS";
  const tu = pestanas.find((p) => p.tu);
  const rutaTu = tu?.ruta ?? (rojo ? "/admin/tu" : "/panel/tu");
  const actual = pestanas.find((p) => pathname === p.ruta || pathname.startsWith(p.ruta + "/"));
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

  const enlace = (p: Pestana) => (
    <NavLink key={p.ruta} to={p.ruta} className={({ isActive }) => `lat-item${isActive ? " on" : ""}`}>
      <Icon nombre={p.icono} size={21} />
      <span>{p.texto}</span>
      {insignia(p.ruta, "lat-insignia")}
    </NavLink>
  );

  return (
    <div className={`panel${rojo ? " panel-rojo" : ` panel-${plan}`}`}>
      <aside className="lateral" aria-label="Menú principal">
        <div className="lat-marca">
          <svg className="lat-logo" viewBox="0 0 40 30" width="34" height="26" aria-hidden="true">
            <rect x="0" y="1" width="5" height="28" rx="2.5" fill="#2563eb" />
            <rect x="9" y="4" width="5" height="22" rx="2.5" fill="#2f5fd0" />
            <rect x="18" y="9" width="5" height="12" rx="2.5" fill="#c9a24a" />
            <rect x="27" y="12" width="5" height="6" rx="2.5" fill="#e0b24a" />
            <rect x="35" y="13.5" width="5" height="3" rx="1.5" fill="#e0b24a" />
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

        <nav className="lat-nav">
          {pestanas.filter((p) => !p.tu).map(enlace)}
          {tu && <div className="lat-sep" role="presentation" />}
          {tu && enlace(tu)}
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
              <Link to={rutaTu} className="icono-btn" aria-label="Volver a Tú">
                <Icon nombre="back" />
              </Link>
            )}
            <b className="barra-titulo">{tituloBarra}</b>
          </header>
        )}

        <main className={`contenido${conVolver ? "" : " sin-barra"}`}>
          <Outlet />
        </main>
      </div>

      <nav className="bn" aria-label="Navegación">
        <div className="bn-pildora" style={{ "--n": botones.length, "--i": marcado } as CSSProperties}>
          <span className="bn-ind" aria-hidden="true" />
          {botones.map((p, i) => (
            <Link key={p.ruta} to={p.ruta} className={`bn-item${i === marcado ? " on" : ""}`} aria-current={i === marcado ? "page" : undefined}>
              {p.tu ? (
                <span className="bn-yo">{foto ? <img src={foto} alt="" /> : ini.slice(0, 2).toUpperCase()}</span>
              ) : (
                <Icon nombre={p.icono} size={22} />
              )}
              <span>{p.texto}</span>
              {insignia(p.ruta, "bn-insignia")}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
