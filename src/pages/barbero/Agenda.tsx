import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { qAjustes, qMiAgenda, refrescar } from "../../lib/consultas";
import Silueta from "../../components/Silueta";
import { useAuth } from "../../lib/auth";
import { supabase } from "../../lib/supabase";
import { clp } from "../../lib/dinero";
import { hm, hoyChile, minutosChile } from "../../lib/fecha";
import Devoluciones from "../../components/Devoluciones";
import { enlaceWhatsapp, formatearTelefono, mensajeClienteNoLlega } from "../../lib/whatsapp";
import { ESTADO_LABEL } from "../../lib/types";
import type { Cita, EstadoCita } from "../../lib/types";
import { useToast } from "../../components/Toast";
import SelectorDia from "../../components/SelectorDia";
import FichaDetalle from "../../components/FichaDetalle";
import Icon from "../../components/Icon";

const PX_HORA = 84; // alto en pantalla de una hora

export default function Agenda() {
  const { perfil } = useAuth();
  const avisar = useToast();
  const hoy = hoyChile();
  const [fecha, setFecha] = useState(hoy);
  const consulta = useQuery({ ...qMiAgenda(perfil?.id ?? "", fecha), enabled: Boolean(perfil) });
  const citas = consulta.data ?? null;
  const aj = useQuery(qAjustes).data;
  const horario = { nombre: aj?.nombre ?? "", apertura: aj?.hora_apertura ?? 600, cierre: aj?.hora_cierre ?? 1200 };
  const [sel, setSel] = useState<Cita | null>(null);
  const [ahora, setAhora] = useState(minutosChile());
  const error = consulta.isError ? "No pudimos cargar tu agenda. Revisa tu conexión." : "";

  // La línea roja de "ahora" se mueve cada minuto.
  useEffect(() => {
    const id = window.setInterval(() => setAhora(minutosChile()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const cambiar = async (c: Cita, estado: EstadoCita, mensaje: string) => {
    const { data, error: err } = await supabase.from("citas").update({ estado }).eq("id", c.id).select("id");
    if (err || !data || data.length === 0) {
      avisar("No se pudo guardar el cambio.", "error");
      return;
    }
    setSel(null);
    avisar(mensaje);
    void refrescar("citas");
  };

  const desde = Math.floor(horario.apertura / 60) * 60;
  const hasta = Math.ceil(horario.cierre / 60) * 60;
  const horas = useMemo(() => Array.from({ length: (hasta - desde) / 60 + 1 }, (_, i) => desde + i * 60), [desde, hasta]);
  const y = (min: number) => ((min - desde) / 60) * PX_HORA;
  const lineaAhora = fecha === hoy && ahora >= desde && ahora <= hasta ? y(ahora) : null;

  const lista = citas ?? [];
  const enSilla = fecha === hoy ? lista.find((c) => c.estado === "en_silla") : undefined;
  const siguiente = fecha === hoy ? lista.find((c) => c.estado === "confirmada" && c.inicio_min + c.dur_min > ahora) : undefined;
  const tarjeta = enSilla ?? siguiente;

  return (
    <>
      <h1 className="titulo">Tu agenda</h1>
      <p className="suave capital">
        {lista.length} {lista.length === 1 ? "cita" : "citas"}
        {siguiente ? ` · siguiente ${hm(siguiente.inicio_min)}` : ""}
      </p>

      <Devoluciones />

      {tarjeta && (
        <section className="bs-sig" aria-label={enSilla ? "Ahora en tu silla" : "Tu siguiente cliente"}>
          <small>{enSilla ? "Ahora en tu silla" : "Tu siguiente cliente"}</small>
          <b>{tarjeta.cliente_nombre}</b>
          <span>
            {tarjeta.servicio_nombre} · <span className="num">{hm(tarjeta.inicio_min)}</span>
          </span>
          {/* Sin cobrar: el cliente ya pagó por transferencia. «Terminar» solo marca la reserva como atendida. */}
          <div className="bs-botones">
            {enSilla ? (
              <button className="btn btn-primario" onClick={() => cambiar(tarjeta, "atendida", "Corte terminado")}>
                <Icon nombre="check" size={20} /> Terminar
              </button>
            ) : (
              <>
                <button className="btn btn-primario" onClick={() => cambiar(tarjeta, "en_silla", `${tarjeta.cliente_nombre.split(" ")[0]} está en tu silla`)}>
                  Llegó
                </button>
                <button className="btn btn-borde" onClick={() => cambiar(tarjeta, "no_llego", "Marcada como «no vino»")}>
                  No vino
                </button>
              </>
            )}
          </div>
        </section>
      )}

      <SelectorDia fecha={fecha} onCambiar={setFecha} />

      {error && (
        <p className="aviso error" role="alert">
          {error}
        </p>
      )}

      {!citas && !error && <Silueta filas={1} alto={40} />}
      <div className="grilla" style={{ height: (hasta - desde) / 60 * PX_HORA }}>
        {horas.map((m) => (
          <div key={m} className="grilla-hora" style={{ top: y(m) }}>
            <em className="num">{hm(m)}</em>
          </div>
        ))}
        {lineaAhora !== null && <div className="ahora" style={{ top: lineaAhora }} aria-label="Hora actual" />}
        {lista.map((c) => (
          <button
            key={c.id}
            className={`ev ${c.estado === "atendida" ? "ok" : c.estado === "no_llego" ? "nollego" : ""} ${c.dur_min < 30 ? "micro" : c.dur_min <= 30 ? "corto" : ""}`}
            style={{ top: y(c.inicio_min) + 1, height: (c.dur_min / 60) * PX_HORA - 3 }}
            onClick={() => setSel(c)}
          >
            <b className="num">
              {hm(c.inicio_min)} · {c.cliente_nombre}
            </b>
            <small>{c.servicio_nombre}</small>
          </button>
        ))}
      </div>

      {citas && lista.length === 0 && <div className="vacio">No tienes citas confirmadas para este día.</div>}

      {sel && (
        <FichaDetalle titulo={sel.cliente_nombre} sub={`${sel.servicio_nombre} · ${clp(sel.precio)}`} onCerrar={() => setSel(null)}>
          <div className="fc-tarjeta fc-tb">
          <div className="datos">
            <div>
              <span>Hora</span>
              <b className="num">
                {hm(sel.inicio_min)} – {hm(sel.inicio_min + sel.dur_min)}
              </b>
            </div>
            <div>
              <span>Servicio</span>
              <b>{sel.servicio_nombre}</b>
            </div>
            <div>
              <span>Teléfono</span>
              <b className="num">{formatearTelefono(sel.cliente_telefono)}</b>
            </div>
            <div>
              <span>Precio</span>
              <b className="num">{clp(sel.precio)}</b>
            </div>
            <div>
              <span>Estado</span>
              <b>{ESTADO_LABEL[sel.estado]}</b>
            </div>
          </div>

          {sel.estado === "confirmada" || sel.estado === "en_silla" ? (
            <div className="acciones">
              <button className="btn btn-primario" onClick={() => cambiar(sel, "atendida", "Cita marcada como atendida")}>
                <Icon nombre="check" size={20} />
                Marcar atendida
              </button>
              <a
                className="btn btn-borde"
                target="_blank"
                rel="noreferrer"
                href={enlaceWhatsapp(
                  sel.cliente_telefono,
                  mensajeClienteNoLlega({
                    cliente: sel.cliente_nombre.split(" ")[0],
                    servicio: sel.servicio_nombre,
                    fecha: sel.fecha,
                    inicioMin: sel.inicio_min,
                    barbero: perfil?.nombre.split(" ")[0] ?? "tu barbero",
                    barberia: horario.nombre || "la barbería",
                  }),
                )}
              >
                <Icon nombre="whatsapp" size={20} />
                Escribirle por WhatsApp
              </a>
              <button className="btn btn-texto" onClick={() => cambiar(sel, "no_llego", "Marcada como «no llegó»")}>
                El cliente no llegó
              </button>
            </div>
          ) : (
            <div className="acciones">
              <button className="btn btn-borde" onClick={() => cambiar(sel, "confirmada", "Cita restaurada")}>
                Deshacer
              </button>
            </div>
          )}
          </div>
        </FichaDetalle>
      )}
    </>
  );
}
