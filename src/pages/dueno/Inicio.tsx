import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { qInicio, qReservas, refrescar } from "../../lib/consultas";
import type { Cobro, FilaInicio as FilaCita } from "../../lib/consultas";
import Silueta from "../../components/Silueta";
import { clp } from "../../lib/dinero";
import { fechaLarga, hm, hoyChile, minutosChile } from "../../lib/fecha";
import { useAuth } from "../../lib/auth";
import { useMiPerfil } from "../../lib/perfil";
import { useColoresBarberos } from "../../lib/colores";
import Icon from "../../components/Icon";
import { supabase } from "../../lib/supabase";
import { useToast } from "../../components/Toast";
import { useState } from "react";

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

function resumir({ cobros: cb, citas: ct, porRevisar }: { cobros: Cobro[]; citas: FilaCita[]; porRevisar: number }): Resumen {
  const ahora = minutosChile();
  return {
    ventas: cb.reduce((a, c) => a + c.monto, 0),
    comisiones: cb.reduce((a, c) => a + (c.comision_monto ?? 0), 0),
    efectivo: cb.filter((c) => c.metodo === "efectivo").reduce((a, c) => a + c.monto, 0),
    cobros: cb.length,
    citas: ct.length,
    atendidas: ct.filter((c) => c.estado === "atendida").length,
    proximas: ct.filter((c) => c.estado === "confirmada" && c.inicio_min + c.dur_min > ahora).slice(0, 7),
    porRevisar,
  };
}

/** Inicio del dueño: resumen del día (ventas y 3 datos), la siguiente cita destacada y el resto del día. */
export default function Inicio() {
  const hoy = hoyChile();
  const { perfil } = useAuth();
  const { datos } = useMiPerfil();
  const color = useColoresBarberos();
  const nombre = (datos?.nombre || perfil?.nombre || "").split(" ")[0];
  // Se revisa cada minuto; los cambios en las citas llegan solos (ver Shell).
  const consulta = useQuery({ ...qInicio(hoy), refetchInterval: 60_000 });
  const error = consulta.isError ? "No pudimos cargar el resumen. Revisa tu conexión." : "";
  const r: Resumen | null = consulta.data ? resumir(consulta.data) : null;

  const avisar = useToast();
  const porRevisar = useQuery(qReservas).data?.porRevisar ?? [];
  const [confirmando, setConfirmando] = useState<string[]>([]);
  // Confirma el pago ahí mismo (si hay dudas, se abre el comprobante en Reservas).
  const confirmar = async (id: string, nombreCliente: string) => {
    setConfirmando((l) => [...l, id]);
    const { error: err } = await supabase.rpc("aprobar_cita", { p_cita: id });
    setConfirmando((l) => l.filter((x) => x !== id));
    if (err) return avisar(err.message || "No se pudo confirmar.", "error");
    avisar(`Pago confirmado. ${nombreCliente.split(" ")[0]} ya tiene su hora`);
    void refrescar("citas");
  };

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

      {porRevisar.length > 0 && (
        <section className="in-comp" aria-label="Comprobantes por revisar">
          <h2 className="seccion">
            Comprobantes por revisar <span className="in-cuenta">{porRevisar.length}</span>
          </h2>
          <ul className="in-lista">
            {porRevisar.slice(0, 5).map((c) => (
              <li key={c.id}>
                <span className="in-cuerpo">
                  <b>{c.cliente_nombre}</b>
                  <small>
                    {c.servicio_nombre} · {clp(c.precio)} · {c.fecha === hoy ? "hoy" : c.fecha.slice(8) + "/" + c.fecha.slice(5, 7)} {hm(c.inicio_min)}
                  </small>
                </span>
                <button className="btn btn-chico btn-borde" disabled={confirmando.includes(c.id)} onClick={() => void confirmar(c.id, c.cliente_nombre)}>
                  <Icon nombre="check" size={16} /> {confirmando.includes(c.id) ? "…" : "Confirmar"}
                </button>
              </li>
            ))}
          </ul>
          {porRevisar.length > 5 && (
            <Link to="/panel/reservas" className="in-ver">
              Ver los {porRevisar.length} <Icon nombre="adelante" size={18} />
            </Link>
          )}
        </section>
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
        !error && <Silueta filas={3} />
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
