import { useState } from "react";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { consultas, qEquipo, refrescar } from "../lib/consultas";
import { supabase } from "../lib/supabase";
import type { Perfil } from "../lib/types";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useMiPerfil } from "../lib/perfil";
import { SECCIONES_TU } from "../lib/tu";
import type { SeccionTu } from "../lib/tu";
import { PLAN_LABEL } from "../lib/types";
import Avatar, { iniciales } from "../components/Avatar";
import Icon from "../components/Icon";
import type { NombreIcono } from "../components/Icon";
import { useToast } from "../components/Toast";
import type { ContextoPanel, Pestana } from "../components/Shell";

const SOPORTE = ((import.meta.env.VITE_SOPORTE_WHATSAPP as string | undefined) ?? "").replace(/\D/g, "");

/** Lo que incluye cada plan, en una línea (para la fila «Mi plan»). */
const INCLUYE_PLAN = {
  basico: "Reservas 24/7, pago con comprobante y panel de barbero",
  pro: "Hasta 5 barberos, avisos, promos, caja y página propia",
  vip: "Barberos sin límite y página hecha a medida",
} as const;

/**
 * «Tú» en celular y «Tu cuenta» en tablet y computador.
 * Computador: solo los datos (barbería, plan y cuenta); todo lo demás ya está en la barra lateral.
 * Celular: además, lo que no está en las pestañas de abajo, con los mismos grupos y orden de la barra.
 */
export default function Tu() {
  const { perfil, esAdmin, barberia, cerrarSesion } = useAuth();
  const { datos, foto } = useMiPerfil();
  const navegar = useNavigate();
  const { pestanas } = useOutletContext<ContextoPanel>();

  const rojo = !perfil && esAdmin;
  const gerente = perfil?.rol === "gerente";
  const dueno = perfil?.rol === "dueno" || gerente; // el gerente ve lo del dueño, menos plan y datos de transferencia
  const base = rojo ? "/admin/tu" : "/panel/tu";
  const plan = barberia?.plan ?? "basico";
  const nombre = datos ? [datos.nombre, datos.apellidos].filter(Boolean).join(" ") : perfil?.nombre ?? "";
  const titulo = dueno ? barberia?.nombre || nombre : nombre || "Fade Studio";
  const ella = datos?.sexo === "femenino";
  const neutro = !datos?.sexo && Boolean(datos?.genero);
  const recepcion = perfil?.rol === "recepcion";
  const rol = rojo ? "Admin" : gerente ? "Gerente" : dueno ? (ella ? "Dueña" : neutro ? "Dueño/a" : "Dueño") : recepcion ? "Recepcionista" : ella ? "Barbera" : neutro ? "Barbero/a" : "Barbero";

  const fila = (s: SeccionTu, detalle?: ReactNode) => (
    <Fila to={`${base}/${s}`} icono={SECCIONES_TU[s].icono} texto={SECCIONES_TU[s].titulo} detalle={detalle} />
  );

  // Lo que no está en las pestañas de abajo, con los grupos de la barra lateral.
  const enBarra = pestanas.filter((p) => p.barra).slice(0, 4);
  const resto = pestanas.filter((p) => !p.tu && !enBarra.includes(p) && p.grupo !== "abajo");
  const bloqueada = (p: Pestana) => dueno && plan === "basico" && Boolean(p.pro);
  const filaMenu = (p: Pestana) => {
    const bloq = bloqueada(p);
    return (
      <Fila
        key={p.ruta}
        to={bloq ? "/panel/plan" : p.ruta}
        icono={p.icono}
        texto={p.texto}
        detalle={
          bloq ? (
            <span className="tu-pro">
              <Icon nombre="lock" size={13} />
              PRO
            </span>
          ) : undefined
        }
      />
    );
  };
  const grupoMenu = (titulo: string | undefined, lista: Pestana[]) => (lista.length ? <Grupo titulo={titulo}>{lista.map(filaMenu)}</Grupo> : null);

  async function salir() {
    await cerrarSesion();
    navegar("/login", { replace: true });
  }

  return (
    <div className="tu">
      <Link to={dueno ? `${base}/barberia` : `${base}/perfil`} className="tu-cab tu-cab-mov tu-solo-mov">
        <Avatar iniciales={perfil?.iniciales || (nombre ? iniciales(nombre) : "?")} foto={foto} rojo={rojo} plan={plan} grande />
        <h1 className="tu-nombre">{titulo}</h1>
        <p className="tu-rol">
          {dueno && nombre && nombre !== titulo ? `${nombre} · ` : ""}
          <span className={rojo ? "rol-rojo" : `rol-${plan}`}>{rol}</span>
          {dueno && <b className={`tu-plan tu-plan-${plan}`}>{PLAN_LABEL[plan]}</b>}
        </p>
      </Link>
      <header className="tu-solo-pc">
        <h1 className="titulo">Tu cuenta</h1>
        <p className="tu-sub">Tus datos y los de tu barbería. Todo lo demás está en la barra.</p>
      </header>

      <div className="tu-solo-mov">
        {grupoMenu(undefined, resto.filter((p) => !p.grupo))}
        {grupoMenu("Clientes", resto.filter((p) => p.grupo === "clientes"))}
        {grupoMenu("Negocio", resto.filter((p) => p.grupo === "negocio"))}
      </div>

      <div className={`tu-cols${dueno ? "" : " tu-cols-solo"}`}>
        {dueno && (
          <div>
            <Grupo titulo="Barbería">
              {fila("servicios")}
              {fila("barberia")}
              {fila("horario")}
              {!gerente && fila("transferencia")}
              <Atiendo />
            </Grupo>

            {!gerente && (
            <Grupo titulo="Plan">
              <Fila to="/panel/plan" icono="tag" texto="Mi plan" sub={INCLUYE_PLAN[plan]} detalle={<span className={plan === "basico" ? undefined : "tu-oro"}>{PLAN_LABEL[plan]}</span>} />
            </Grupo>
            )}

            {plan === "vip" && !gerente && SOPORTE && (
              <section className="tu-grupo" aria-label="Soporte VIP">
                <div className="tu-caja tu-vip">
                  <a
                    className="tu-fila"
                    href={`https://wa.me/${SOPORTE}?text=${encodeURIComponent(`Hola, soy de ${titulo} (plan VIP) y necesito ayuda.`)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <span className="tu-ico">
                      <Icon nombre="ayuda" size={20} />
                    </span>
                    <span className="tu-txt">Soporte VIP</span>
                    <span className="tu-det">WhatsApp directo</span>
                    <span className="tu-flecha">
                      <Icon nombre="adelante" size={18} />
                    </span>
                  </a>
                </div>
              </section>
            )}
          </div>
        )}

        <div>
          <Grupo titulo="Cuenta">
            {fila("perfil")}
            {(dueno || rojo || perfil?.rol === "barbero") && fila("avisos")}
            {fila("clave")}
            <button type="button" className="tu-fila tu-salir" onClick={salir}>
              <span className="tu-ico">
                <Icon nombre="logout" size={20} />
              </span>
              <span className="tu-txt">Cerrar sesión</span>
            </button>
          </Grupo>
        </div>
      </div>

      <p className="tu-pie">
        <Link to="/privacidad">Política de Privacidad</Link>
      </p>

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

/** Si el dueño también corta pelo: aparece (o no) como barbero al reservar. */
function Atiendo() {
  const { perfil } = useAuth();
  const avisar = useToast();
  const equipo = useQuery(qEquipo).data;
  const [ocupado, setOcupado] = useState(false);
  const yo = equipo?.find((p) => p.id === perfil?.id);

  const cambiar = async (atiende: boolean) => {
    if (!yo) return;
    setOcupado(true);
    const { data, error } = await supabase.from("perfiles").update({ atiende }).eq("id", yo.id).select("id");
    setOcupado(false);
    if (error || !data?.length) return avisar("No se pudo guardar.", "error");
    consultas.setQueryData<Perfil[]>(qEquipo.queryKey, (l) => l?.map((x) => (x.id === yo.id ? { ...x, atiende } : x)));
    void refrescar("equipo", "citas", "publico", "perfil");
    avisar(atiende ? "Ahora apareces como barbero" : "Ya no apareces como barbero");
  };

  return (
    <label className="tu-fila">
      <span className="tu-ico">
        <Icon nombre="users" size={20} />
      </span>
      <span className="tu-txt">Atiendo como barbero</span>
      <input className="ep-sw" type="checkbox" role="switch" checked={yo?.atiende ?? false} disabled={!yo || ocupado} onChange={(e) => void cambiar(e.target.checked)} />
    </label>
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

function Fila({ to, icono, texto, detalle, sub }: { to: string; icono: NombreIcono; texto: string; detalle?: ReactNode; sub?: string }) {
  return (
    <Link to={to} className="tu-fila">
      <span className="tu-ico">
        <Icon nombre={icono} size={20} />
      </span>
      <span className="tu-txt">
        {texto}
        {sub && <small>{sub}</small>}
      </span>
      {detalle && <span className="tu-det">{detalle}</span>}
      <span className="tu-flecha">
        <Icon nombre="adelante" size={18} />
      </span>
    </Link>
  );
}
