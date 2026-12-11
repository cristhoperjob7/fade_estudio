import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import { clp } from "../lib/dinero";
import { fechaCorta, hm } from "../lib/fecha";
import { enlaceWhatsapp } from "../lib/whatsapp";
import { useToast } from "./Toast";
import "../styles/devoluciones.css";

type Devolucion = { cita_id: string; monto: number; cita: Datos };
type Datos = {
  cliente_nombre: string;
  cliente_telefono: string;
  servicio_nombre: string;
  fecha: string;
  inicio_min: number;
};

/** Horas canceladas por el cliente que ya había pagado: se quedan arriba hasta marcar la devolución. */
export default function Devoluciones() {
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
        .select("cita_id,monto,cita:citas!inner(cliente_nombre,cliente_telefono,servicio_nombre,fecha,inicio_min)")
        .is("devuelta_en", null)
        .order("creada_en");
      if (error) throw error;
      return (data ?? []) as unknown as Devolucion[];
    },
    refetchInterval: 60_000,
  });

  if (!data?.length) return null;
  const visibles = todas ? data : data.slice(0, 1);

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
    <section className="dv" aria-label="Devoluciones pendientes">
      <h2>{data.length === 1 ? "Devolución pendiente" : `${data.length} devoluciones pendientes`}</h2>
      <ul>
        {visibles.map(({ cita, ...d }) => (
          <li key={d.cita_id}>
            <div className="dv-fila">
              <b>{cita.cliente_nombre}</b>
              <span className="dv-monto num">{clp(d.monto)}</span>
            </div>
            <p>
              Canceló: {cita.servicio_nombre} · {fechaCorta(cita.fecha)}, {hm(cita.inicio_min)}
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
      {data.length > 1 && (
        <button type="button" className="btn btn-texto dv-mas" onClick={() => setTodas(!todas)}>
          {todas ? "Ver menos" : `Ver las otras ${data.length - 1}`}
        </button>
      )}
    </section>
  );
}
