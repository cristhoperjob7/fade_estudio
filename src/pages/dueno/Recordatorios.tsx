import { useQuery } from "@tanstack/react-query";
import { exigir } from "../../lib/consultas";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { fechaLarga, hm, hoyChile, sumarDias } from "../../lib/fecha";
import { enlaceWhatsapp } from "../../lib/whatsapp";
import Silueta from "../../components/Silueta";
import Icon from "../../components/Icon";

type Fila = {
  id: string;
  codigo: string;
  token_seguimiento: string;
  cliente_nombre: string;
  cliente_telefono: string;
  servicio_nombre: string;
  fecha: string;
  inicio_min: number;
  confirmada_cliente_en: string | null;
};

/** Citas de hoy y mañana con un botón de WhatsApp que lleva el mensaje listo para que el cliente confirme o cancele. */
export default function Recordatorios() {
  const { barberia } = useAuth();
  const hoy = hoyChile();
  const consulta = useQuery({
    queryKey: ["citas", "recordatorios", hoy],
    queryFn: () =>
      exigir<Fila[]>(
        supabase
          .from("citas")
          .select("id,codigo,token_seguimiento,cliente_nombre,cliente_telefono,servicio_nombre,fecha,inicio_min,confirmada_cliente_en")
          .eq("estado", "confirmada")
          .gte("fecha", hoy)
          .lte("fecha", sumarDias(hoy, 1))
          .order("fecha")
          .order("inicio_min"),
      ),
  });
  const filas = consulta.data ?? null;
  const dias = [hoy, sumarDias(hoy, 1)];

  const mensaje = (f: Fila) => {
    const primero = f.cliente_nombre.trim().split(" ")[0] || "";
    const enlace = `${window.location.origin}/b/${barberia?.slug ?? ""}/reserva/${f.codigo}?t=${f.token_seguimiento}`;
    return `Hola ${primero}, te recordamos tu hora en ${barberia?.nombre ?? "la barbería"}: ${fechaLarga(f.fecha)} a las ${hm(f.inicio_min)} (${f.servicio_nombre}).\n¿Vas a venir? Confírmalo o cancélalo aquí:\n${enlace}`;
  };

  return (
    <>
      <h1 className="titulo">Recordatorios</h1>
      <p className="suave">Escríbeles por WhatsApp con el mensaje ya armado. El cliente confirma o cancela con un toque, y si cancela la hora queda libre.</p>
      {!filas && !consulta.isError && <Silueta filas={4} alto={64} />}
      {consulta.isError && <p className="aviso error">No pudimos cargar las citas. Inténtalo de nuevo.</p>}
      {filas &&
        dias.map((d) => {
          const del = filas.filter((f) => f.fecha === d);
          return (
            <section key={d} className="barb-grupo">
              <h2 className="barb-comuna">
                <span>{d === hoy ? "Hoy" : "Mañana"}</span>
                <small>
                  {del.length} {del.length === 1 ? "cita" : "citas"}
                </small>
              </h2>
              {del.length === 0 ? (
                <div className="vacio">No hay citas confirmadas.</div>
              ) : (
                <ul className="lista">
                  {del.map((f) => (
                    <li key={f.id} className="fila">
                      <span className="fila-cuerpo">
                        <b>
                          {hm(f.inicio_min)} · {f.cliente_nombre}
                        </b>
                        <small>{f.servicio_nombre}</small>
                      </span>
                      {f.confirmada_cliente_en ? (
                        <span className="chip sus-ok">Confirmó</span>
                      ) : (
                        <a className="btn btn-borde btn-chico" href={enlaceWhatsapp(f.cliente_telefono, mensaje(f))} target="_blank" rel="noreferrer">
                          <Icon nombre="whatsapp" size={16} /> Recordar
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
    </>
  );
}
