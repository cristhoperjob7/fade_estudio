import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useMiPerfil } from "../lib/perfil";
import { hapticaDisponible, useHaptica } from "../lib/haptica";
import { SECCIONES_TU } from "../lib/tu";
import type { SeccionTu } from "../lib/tu";
import { PLAN_LABEL } from "../lib/types";
import Avatar, { iniciales } from "../components/Avatar";
import Icon from "../components/Icon";
import type { NombreIcono } from "../components/Icon";
import { useToast } from "../components/Toast";

const SOPORTE = ((import.meta.env.VITE_SOPORTE_WHATSAPP as string | undefined) ?? "").replace(/\D/g, "");

/**
 * «Tú» (como en WhatsApp): foto y nombre arriba, y debajo todo lo que no está en la barra inferior,
 * ordenado en grupos. Cada fila abre una pantalla corta (/panel/tu/<seccion>).
 */
export default function Tu() {
  const { perfil, esAdmin, barberia, cerrarSesion } = useAuth();
  const { datos, foto } = useMiPerfil();
  const [hapOn, setHap] = useHaptica();
  const avisar = useToast();
  const navegar = useNavigate();

  const rojo = !perfil && esAdmin;
  const dueno = perfil?.rol === "dueno";
  const base = rojo ? "/admin/tu" : "/panel/tu";
  const plan = barberia?.plan ?? "basico";
  const nombre = datos ? [datos.nombre, datos.apellidos].filter(Boolean).join(" ") : perfil?.nombre ?? "";
  const titulo = dueno ? barberia?.nombre || nombre : nombre || "Fade Studio";
  const rol = rojo ? "Superadmin" : dueno ? "Dueño" : "Barbero";
  const enlace = barberia ? `${window.location.origin}/b/${barberia.slug}` : "";

  const fila = (s: SeccionTu, detalle?: ReactNode) => (
    <Fila to={`${base}/${s}`} icono={SECCIONES_TU[s].icono} texto={SECCIONES_TU[s].titulo} detalle={detalle} />
  );

  async function compartir() {
    if (!enlace) return;
    try {
      if (navigator.share) {
        await navigator.share({ title: titulo, text: `Reserva tu hora en ${titulo}`, url: enlace });
        return;
      }
      await navigator.clipboard.writeText(enlace);
      avisar("Enlace de tu página copiado");
    } catch (err) {
      // Si la persona cierra el menú de compartir no es un error.
      if ((err as Error).name !== "AbortError") avisar("No se pudo compartir. Copia el enlace desde Mi página.", "error");
    }
  }

  async function salir() {
    await cerrarSesion();
    navegar("/login", { replace: true });
  }

  return (
    <div className="tu">
      <header className="tu-cab">
        <Avatar iniciales={perfil?.iniciales || (nombre ? iniciales(nombre) : "?")} foto={foto} rojo={rojo} plan={plan} grande />
        <h1 className="tu-nombre">{titulo}</h1>
        <p className="tu-rol">
          {dueno && nombre && nombre !== titulo ? `${nombre} · ` : ""}
          {rol}
          {dueno && <b className={`tu-plan tu-plan-${plan}`}>{PLAN_LABEL[plan]}</b>}
        </p>
        <div className="tu-acciones">
          <Link to={`${base}/perfil`} className="tu-accion">
            <Icon nombre="edit" size={18} /> Editar perfil
          </Link>
          {dueno && enlace && (
            <button type="button" className="tu-accion" onClick={compartir}>
              <Icon nombre="compartir" size={18} /> Compartir
            </button>
          )}
        </div>
      </header>

      {dueno && (
        <Grupo titulo="Mi barbería">
          {fila("servicios")}
          {fila("pagina", plan === "basico" ? <span className="tu-oro">Pro</span> : undefined)}
          {fila("barberia")}
          {fila("horario")}
          {fila("transferencia")}
        </Grupo>
      )}

      {dueno && (
        <Grupo titulo="Negocio">
          <Fila to="/panel/historial" icono="clock" texto="Historial" />
          <Fila to="/panel/plan" icono="tag" texto="Mi plan" detalle={<span className={plan === "basico" ? undefined : "tu-oro"}>{PLAN_LABEL[plan]}</span>} />
        </Grupo>
      )}

      {rojo && (
        <Grupo titulo="Fade Studio">
          <Fila to="/admin/descuentos" icono="percent" texto="Descuentos" />
        </Grupo>
      )}

      <Grupo titulo="Cuenta">
        {(dueno || rojo) && fila("avisos")}
        <label className={`tu-fila tu-interruptor${hapticaDisponible() ? "" : " apagado"}`}>
          <span className="tu-ico">
            <Icon nombre="vibrar" size={20} />
          </span>
          <span className="tu-txt">
            Vibración suave
            {!hapticaDisponible() && <small>Este celular no la permite desde el navegador</small>}
          </span>
          <input type="checkbox" role="switch" checked={hapOn} disabled={!hapticaDisponible()} onChange={(e) => setHap(e.target.checked)} />
        </label>
        {fila("clave")}
      </Grupo>

      <Grupo>
        <button type="button" className="tu-fila tu-salir" onClick={salir}>
          <span className="tu-ico">
            <Icon nombre="logout" size={20} />
          </span>
          <span className="tu-txt">Cerrar sesión</span>
        </button>
      </Grupo>

      {SOPORTE && (
        <p className="tu-pie">
          ¿Necesitas ayuda?{" "}
          <a href={`https://wa.me/${SOPORTE}`} target="_blank" rel="noreferrer">
            Escríbenos por WhatsApp
          </a>
        </p>
      )}
    </div>
  );
}

function Grupo({ titulo, children }: { titulo?: string; children: ReactNode }) {
  return (
    <section className="tu-grupo" aria-label={titulo}>
      {titulo && <h2 className="tu-cap">{titulo}</h2>}
      <div className="tu-caja">{children}</div>
    </section>
  );
}

function Fila({ to, icono, texto, detalle }: { to: string; icono: NombreIcono; texto: string; detalle?: ReactNode }) {
  return (
    <Link to={to} className="tu-fila">
      <span className="tu-ico">
        <Icon nombre={icono} size={20} />
      </span>
      <span className="tu-txt">{texto}</span>
      {detalle && <span className="tu-det">{detalle}</span>}
      <span className="tu-flecha">
        <Icon nombre="adelante" size={18} />
      </span>
    </Link>
  );
}
