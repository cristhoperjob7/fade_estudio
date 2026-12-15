import { useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { consultas, exigir } from "../../lib/consultas";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { cargarHoras } from "../../lib/reserva";
import { fechaLarga, hm, hoyChile } from "../../lib/fecha";
import { enlaceWhatsapp, formatearTelefono } from "../../lib/whatsapp";
import Silueta from "../../components/Silueta";
import Icon from "../../components/Icon";
import FilaDeslizable from "../../components/FilaDeslizable";
import { useToast } from "../../components/Toast";

type Fila = {
  id: string;
  servicio_id: string | null;
  servicio_nombre: string;
  barbero_id: string | null;
  fecha: string;
  cliente_nombre: string;
  cliente_telefono: string;
  estado: "esperando" | "avisada";
};

const claveLista = ["citas", "espera"];

/** Clientes que pidieron que les avisen si se libera una hora. Se marca cuando ya hay horas libres. */
export default function Espera() {
  const { barberia } = useAuth();
  const slug = barberia?.slug ?? "";
  const avisar = useToast();
  const [ocultas, setOcultas] = useState<string[]>([]);
  const hoy = hoyChile();
  const lista = useQuery({
    queryKey: claveLista,
    queryFn: () =>
      exigir<Fila[]>(
        supabase.from("lista_espera").select("id,servicio_id,servicio_nombre,barbero_id,fecha,cliente_nombre,cliente_telefono,estado").in("estado", ["esperando", "avisada"]).gte("fecha", hoy).order("fecha").order("creada_en"),
      ),
  });
  const filas = lista.data ? lista.data.filter((f) => !ocultas.includes(f.id)) : null;
  const libres = useQueries({
    queries: (filas ?? []).map((f) => ({
      queryKey: ["citas", "espera-horas", slug, f.servicio_id, f.barbero_id, f.fecha],
      queryFn: () => cargarHoras(slug, f.fecha, f.servicio_id ?? "", f.barbero_id),
      enabled: Boolean(slug && f.servicio_id),
      staleTime: 20_000,
    })),
  });

  const refrescar = () => consultas.invalidateQueries({ queryKey: ["citas", "espera"] });
  const enlaceReserva = (f: Fila) => `${window.location.origin}/b/${slug}/reservar${f.servicio_id ? `?servicio=${f.servicio_id}` : ""}`;
  const mensajeDe = (f: Fila) =>
    `Hola ${f.cliente_nombre.trim().split(" ")[0]}, se liberó una hora en ${barberia?.nombre ?? "la barbería"} para ${f.servicio_nombre} el ${fechaLarga(f.fecha)}. Puedes reservarla aquí antes de que se ocupe:
${enlaceReserva(f)}`;

  const avisada = async (f: Fila) => {
    await supabase.from("lista_espera").update({ estado: "avisada" }).eq("id", f.id);
    void refrescar();
  };
  const avisarA = (f: Fila) => {
    window.open(enlaceWhatsapp(f.cliente_telefono, mensajeDe(f)), "_blank", "noopener");
    void avisada(f);
  };
  // WhatsApp solo abre un chat por vez: cada toque avisa a la siguiente persona de ese día.
  const avisarSiguiente = (grupo: Fila[]) => {
    const f = grupo.find((x) => x.estado === "esperando");
    if (f) avisarA(f);
  };
  // Se quita al soltar; el aviso da unos segundos para deshacer.
  const quitar = (f: Fila) => {
    setOcultas((o) => [...o, f.id]);
    void supabase.from("lista_espera").update({ estado: "cerrada" }).eq("id", f.id).then(() => refrescar());
    avisar(`${f.cliente_nombre.trim().split(" ")[0]} salió de la lista`, "ok", {
      accion: {
        texto: "Deshacer",
        alHacer: () => {
          void supabase.from("lista_espera").update({ estado: f.estado }).eq("id", f.id).then(() => {
            setOcultas((o) => o.filter((id) => id !== f.id));
            void refrescar();
          });
        },
      },
    });
  };

  // Un bloque por día: si se libera una hora, solo se avisa a quienes esperan ESE día.
  const dias = Array.from(new Set((filas ?? []).map((f) => f.fecha)));

  return (
    <>
      <h1 className="titulo">Lista de espera</h1>
      <p className="suave">Quienes quieren una hora en un día lleno. Cuando se libere una, avísales por WhatsApp con el mensaje ya escrito y el enlace para reservar. Desliza a la derecha para quitar a alguien.</p>
      {!filas && !lista.isError && <Silueta filas={3} alto={72} />}
      {lista.isError && <p className="aviso error">No pudimos cargar la lista. Revisa que paso33-confirmar-espera-reportes.sql esté ejecutado.</p>}
      {filas && filas.length === 0 && <div className="vacio">Nadie en espera por ahora.</div>}
      {dias.map((dia) => {
        const grupo = (filas ?? []).filter((f) => f.fecha === dia);
        const esperando = grupo.filter((f) => f.estado === "esperando").length;
        return (
          <section key={dia} className="es-dia">
            <div className="es-barra">
              <div>
                <b>{fechaLarga(dia)}</b>
                <small>
                  {esperando} esperando
                  {grupo.length - esperando > 0 ? ` · ${grupo.length - esperando} ${grupo.length - esperando === 1 ? "avisada" : "avisadas"}` : ""}
                </small>
              </div>
              {esperando > 0 && (
                <button type="button" className="es-wa es-wa-grande" onClick={() => avisarSiguiente(grupo)}>
                  <Icon nombre="whatsapp" size={18} /> {esperando === 1 ? "Avisar" : "Avisar a todos"}
                </button>
              )}
            </div>
            {esperando > 1 && <p className="es-nota">WhatsApp abre un chat por vez: toca de nuevo para avisar a la siguiente persona.</p>}
            <ul className="lista">
              {grupo.map((f) => {
                const horas = libres[(filas ?? []).indexOf(f)]?.data ?? [];
                return (
                  <li key={f.id}>
                    <FilaDeslizable onEliminar={() => quitar(f)}>
                      <div className="es-fila">
                        <span className="es-ini">{f.cliente_nombre.trim().slice(0, 2).toUpperCase()}</span>
                        <span className="fila-cuerpo">
                          <b>
                            {f.cliente_nombre}
                            {f.estado === "avisada" && <i className="es-av">AVISADA</i>}
                          </b>
                          <small>
                            {f.servicio_nombre} · {formatearTelefono(f.cliente_telefono)}
                          </small>
                          {horas.length > 0 && <small className="es-hay">Hay horas: {horas.slice(0, 4).map(hm).join(", ")}</small>}
                        </span>
                        <button type="button" className={`es-wa${f.estado === "avisada" ? " es-wa-otra" : ""}`} onClick={() => avisarA(f)}>
                          {f.estado === "avisada" ? "Otra vez" : (<><Icon nombre="whatsapp" size={16} /> Avisar</>)}
                        </button>
                      </div>
                    </FilaDeslizable>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </>
  );
}
