import { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { clp } from "../../lib/dinero";
import { fechaLarga, hm, hoyChile, minutosChile } from "../../lib/fecha";
import type { EstadoCita } from "../../lib/types";
import { useAuth } from "../../lib/auth";
import { useMiPerfil } from "../../lib/perfil";
import { useColoresBarberos } from "../../lib/colores";
import Icon from "../../components/Icon";

type FilaCita = {
  id: string;
  inicio_min: number;
  dur_min: number;
  servicio_nombre: string;
  cliente_nombre: string;
  estado: EstadoCita;
  barbero_id: string;
  barbero: { nombre: string } | { nombre: string }[] | null;
};
type Cobro = { monto: number; metodo: string; comision_monto: number | null };

type Resumen = {
  ventas: number;
  comisiones: number;
  efectivo: number;
  cobros: number;
  citas: number;
  atendidas: number;
  proximas: FilaCita[];
  porRevisar: number;
};

const nombreBarbero = (b: FilaCita["barbero"]) => (Array.isArray(b) ? b[0]?.nombre : b?.nombre) ?? "—";

function saludo(): string {
  const h = Math.floor(minutosChile() / 60);
  return h < 12 ? "Buenos días" : h < 20 ? "Buenas tardes" : "Buenas noches";
}

/** «Ahora», «en 25 min» o «a las 15:00», según cuánto falta. */
function cuando(c: FilaCita, ahora: number): string {
  if (c.inicio_min <= ahora) return "Ahora";
  const falta = c.inicio_min - ahora;
  if (falta < 60) return `En ${falta} min`;
  if (falta < 180) return `En ${Math.floor(falta / 60)} h ${falta % 60 ? `${falta % 60} min` : ""}`.trim();
  return `A las ${hm(c.inicio_min)}`;
}

/** Inicio del dueño: resumen del día (ventas y 3 datos), la siguiente cita destacada y el resto del día. */
export default function Inicio() {
  const hoy = hoyChile();
  const { perfil } = useAuth();
  const { datos } = useMiPerfil();
  const color = useColoresBarberos();
  const nombre = (datos?.nombre || perfil?.nombre || "").split(" ")[0];
  const [r, setR] = useState<Resumen | null>(null);
  const [error, setError] = useState("");

  const cargar = useCallback(async () => {
    const [cobros, citas, pend] = await Promise.all([
      supabase.from("cobros").select("monto,metodo,comision_monto").eq("fecha", hoy),
      supabase
        .from("citas")
        .select("id,inicio_min,dur_min,servicio_nombre,cliente_nombre,estado,barbero_id,barbero:perfiles!barbero_id(nombre)")
        .eq("fecha", hoy)
        .in("estado", ["confirmada", "atendida"])
        .order("inicio_min"),
      supabase.from("citas").select("id", { count: "exact", head: true }).eq("estado", "por_revisar"),
    ]);
    if (cobros.error || citas.error) {
      setError("No pudimos cargar el resumen. Revisa tu conexión.");
      return;
    }
    setError("");
    const cb = (cobros.data ?? []) as Cobro[];
    const ct = (citas.data ?? []) as unknown as FilaCita[];
    const ahora = minutosChile();
    setR({
      ventas: cb.reduce((a, c) => a + c.monto, 0),
      comisiones: cb.reduce((a, c) => a + (c.comision_monto ?? 0), 0),
      efectivo: cb.filter((c) => c.metodo === "efectivo").reduce((a, c) => a + c.monto, 0),
      cobros: cb.length,
      citas: ct.length,
      atendidas: ct.filter((c) => c.estado === "atendida").length,
      proximas: ct.filter((c) => c.estado === "confirmada" && c.inicio_min + c.dur_min > ahora).slice(0, 7),
      porRevisar: pend.count ?? 0,
    });
  }, [hoy]);

  useEffect(() => {
    void cargar();
    const canal = supabase
      .channel("inicio-dueno")
      .on("postgres_changes", { event: "*", schema: "public", table: "citas" }, () => void cargar())
      .on("postgres_changes", { event: "*", schema: "public", table: "cobros" }, () => void cargar())
      .subscribe();
    const reloj = window.setInterval(() => void cargar(), 60_000);
    return () => {
      window.clearInterval(reloj);
      void supabase.removeChannel(canal);
    };
  }, [cargar]);

  const ahora = minutosChile();
  const [siguiente, ...despues] = r?.proximas ?? [];

  return (
    <>
      <header className="in-cab">
        <p className="in-fecha capital">{fechaLarga(hoy)}</p>
        <h1 className="titulo">
          {saludo()}
          {nombre ? `, ${nombre}` : ""}
        </h1>
      </header>

      {error && (
        <p className="aviso error" role="alert">
          {error}
        </p>
      )}

      {r && r.porRevisar > 0 && (
        <Link to="/panel/reservas" className="pendientes">
          <span>
            {r.porRevisar} {r.porRevisar === 1 ? "comprobante por revisar" : "comprobantes por revisar"}
          </span>
          <span aria-hidden="true">Revisar</span>
        </Link>
      )}

      <section className="in-ventas" aria-label="Resumen de hoy">
        <small>Ventas de hoy</small>
        <b className="in-total num">{r ? clp(r.ventas) : "—"}</b>
        <span className="in-nota">{r ? `${r.cobros} ${r.cobros === 1 ? "cobro" : "cobros"}` : " "}</span>
        <div className="in-datos">
          <Dato etiqueta="Citas" valor={r ? `${r.atendidas} de ${r.citas}` : "—"} nota="atendidas" />
          <Dato etiqueta="Comisiones" valor={r ? clp(r.comisiones) : "—"} nota="a pagar" />
          <Dato etiqueta="Caja" valor={r ? clp(r.efectivo) : "—"} nota="efectivo" />
        </div>
      </section>

      {!r ? (
        <p className="suave" style={{ marginTop: 18 }}>Cargando…</p>
      ) : !siguiente ? (
        <div className="vacio">No quedan citas por atender hoy.</div>
      ) : (
        <>
          <Link to="/panel/agenda-general" className="in-sig" style={{ "--c": color(siguiente.barbero_id) } as CSSProperties}>
            <span className="in-cuando">{siguiente.inicio_min <= ahora ? "Atendiendo ahora" : `Siguiente · ${cuando(siguiente, ahora).toLowerCase()}`}</span>
            <b>
              <span className="num">{hm(siguiente.inicio_min)}</span> {siguiente.cliente_nombre}
            </b>
            <small>
              {siguiente.servicio_nombre} · con <i className="in-punto" aria-hidden="true" /> {nombreBarbero(siguiente.barbero).split(" ")[0]}
            </small>
          </Link>

          {despues.length > 0 && (
            <>
              <h2 className="seccion">Más tarde hoy</h2>
              <ul className="in-lista">
                {despues.map((c) => (
                  <li key={c.id} style={{ "--c": color(c.barbero_id) } as CSSProperties}>
                    <span className="in-hora num">{hm(c.inicio_min)}</span>
                    <i className="in-punto" aria-hidden="true" />
                    <span className="in-cuerpo">
                      <b>{c.cliente_nombre}</b>
                      <small>
                        {c.servicio_nombre} · {nombreBarbero(c.barbero).split(" ")[0]}
                      </small>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}

      <Link to="/panel/agenda-general" className="in-ver">
        Ver la agenda completa <Icon nombre="adelante" size={18} />
      </Link>
    </>
  );
}

function Dato({ etiqueta, valor, nota }: { etiqueta: string; valor: string; nota: string }) {
  return (
    <div className="in-dato">
      <small>{etiqueta}</small>
      <b className="num">{valor}</b>
      <span>{nota}</span>
    </div>
  );
}
