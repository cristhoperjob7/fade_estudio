import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import { clp } from "../lib/dinero";
import { fechaCorta, hm } from "../lib/fecha";
import { enlaceWhatsapp } from "../lib/whatsapp";
import { useToast } from "./Toast";
import "../styles/devoluciones.css";

type Devolucion = { cita_id: string; monto: number; creada_en: string; devuelta_en?: string | null; cita: Datos };
type Datos = {
  cliente_nombre: string;
  cliente_telefono: string;
  servicio_nombre: string;
  fecha: string;
  inicio_min: number;
};

/** Horas canceladas por el cliente que ya había pagado: se quedan arriba hasta marcar la devolución. */
const DIAS_ATRASO = 2;
const diasDesde = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
const fechaHecha = (iso: string) => new Date(iso).toLocaleDateString("es-CL", { day: "numeric", month: "short", timeZone: "America/Santiago" });

export default function Devoluciones({ historial = false }: { historial?: boolean }) {
  const [verHechas, setVerHechas] = useState(false);
  const avisar = useToast();
  const consultas = useQueryClient();
  const [todas, setTodas] = useState(false);
  const [confirmar, setConfirmar] = useState("");
  const [ocupado, setOcupado] = useState("");
  // La clave empieza con "citas": así se refresca sola cuando cambia una cita.
  const clave = ["citas", "devoluciones"];
  const { data } = useQuery({
    queryKey: clave,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("devoluciones")
        .select("cita_id,monto,creada_en,cita:citas!inner(cliente_nombre,cliente_telefono,servicio_nombre,fecha,inicio_min)")
        .is("devuelta_en", null)
        .order("creada_en");
      if (error) throw error;
      return (data ?? []) as unknown as Devolucion[];
    },
    refetchInterval: 60_000,
  });

  // Las ya devueltas (historial): para poder responder «sí, te devolví el martes».
  const hechas = useQuery({
    queryKey: ["citas", "devoluciones-hechas"],
    enabled: verHechas,
    queryFn: async () => {
      const { data: h, error } = await supabase
        .from("devoluciones")
        .select("cita_id,monto,creada_en,devuelta_en,cita:citas!inner(cliente_nombre,cliente_telefono,servicio_nombre,fecha,inicio_min)")
        .not("devuelta_en", "is", null)
        .order("devuelta_en", { ascending: false })
        .limit(20);
      if (error) throw error;
      return (h ?? []) as unknown as Devolucion[];
    },
  });

  if (!data?.length && !historial) return null;
  const pendientes = data ?? [];
  const atrasada = pendientes.some((d) => diasDesde(d.creada_en) >= DIAS_ATRASO);
  const visibles = todas ? pendientes : pendientes.slice(0, 1);

  const devolver = async (id: string) => {
    if (confirmar !== id) return setConfirmar(id);
    setOcupado(id);
    const { error } = await supabase.rpc("marcar_devolucion", { p_cita: id });
    setOcupado("");
    setConfirmar("");
    if (error) return avisar(error.message || "No se pudo marcar la devolución.", "error");
    avisar("Devolución anotada");
    await consultas.invalidateQueries({ queryKey: clave });
  };

  return (
    <section className={`dv${atrasada ? " atrasada" : ""}${pendientes.length === 0 ? " vacia" : ""}`} aria-label="Devoluciones pendientes">
      {pendientes.length > 0 && (
        <h2>
          <span className="dv-n num">{pendientes.length}</span>
          {pendientes.length === 1 ? "Devolución pendiente" : "Devoluciones pendientes"}
          {atrasada && <em className="dv-atraso">Con atraso</em>}
        </h2>
      )}
      <ul>
        {visibles.map(({ cita, ...d }) => (
          <li key={d.cita_id}>
            <div className="dv-fila">
              <b>{cita.cliente_nombre}</b>
              <span className="dv-monto num">{clp(d.monto)}</span>
            </div>
            <p>
              Canceló: {cita.servicio_nombre} · {fechaCorta(cita.fecha)}, {hm(cita.inicio_min)}
              {diasDesde(d.creada_en) >= 1 && <span className={diasDesde(d.creada_en) >= DIAS_ATRASO ? "dv-hace mal" : "dv-hace"}> · hace {diasDesde(d.creada_en)} {diasDesde(d.creada_en) === 1 ? "día" : "días"}</span>}
            </p>
            <div className="dv-botones">
              <a
                className="btn btn-borde"
                target="_blank"
                rel="noreferrer"
                href={enlaceWhatsapp(
                  cita.cliente_telefono,
                  `Hola ${cita.cliente_nombre.split(" ")[0]}, vimos que cancelaste tu hora del ${fechaCorta(cita.fecha)} a las ${hm(cita.inicio_min)}. Para devolverte ${clp(d.monto)}, ¿me envías los datos de tu cuenta?`,
                )}
              >
                WhatsApp
              </a>
              <button type="button" className="btn btn-primario" disabled={ocupado === d.cita_id} onClick={() => void devolver(d.cita_id)}>
                {confirmar === d.cita_id ? "¿Confirmar?" : "Ya devolví"}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {pendientes.length > 1 && (
        <button type="button" className="btn btn-texto dv-mas" onClick={() => setTodas(!todas)}>
          {todas ? "Ver menos" : `Ver las otras ${pendientes.length - 1}`}
        </button>
      )}
      <button type="button" className="btn btn-texto dv-mas" onClick={() => setVerHechas(!verHechas)}>
        {verHechas ? "Ocultar devoluciones hechas" : "Ver devoluciones hechas"}
      </button>
      {verHechas && (
        <ul className="dv-hechas">
          {(hechas.data ?? []).map((d) => (
            <li key={d.cita_id}>
              <div className="dv-fila">
                <b>{d.cita.cliente_nombre}</b>
                <span className="dv-monto num">{clp(d.monto)}</span>
              </div>
              <p>
                Devuelta el {d.devuelta_en ? fechaHecha(d.devuelta_en) : "—"} · {d.cita.servicio_nombre} del {fechaCorta(d.cita.fecha)}
              </p>
            </li>
          ))}
          {hechas.data?.length === 0 && <li><p>Aún no hay devoluciones hechas.</p></li>}
        </ul>
      )}
    </section>
  );
}
