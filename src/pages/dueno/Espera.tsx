import { useQueries, useQuery } from "@tanstack/react-query";
import { consultas, exigir } from "../../lib/consultas";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { cargarHoras } from "../../lib/reserva";
import { fechaLarga, hm, hoyChile } from "../../lib/fecha";
import { enlaceWhatsapp, formatearTelefono } from "../../lib/whatsapp";
import Silueta from "../../components/Silueta";
import Icon from "../../components/Icon";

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
  const hoy = hoyChile();
  const lista = useQuery({
    queryKey: claveLista,
    queryFn: () =>
      exigir<Fila[]>(
        supabase.from("lista_espera").select("id,servicio_id,servicio_nombre,barbero_id,fecha,cliente_nombre,cliente_telefono,estado").in("estado", ["esperando", "avisada"]).gte("fecha", hoy).order("fecha").order("creada_en"),
      ),
  });
  const filas = lista.data ?? null;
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
  const pendientes = (filas ?? []).filter((f) => f.estado === "esperando");
  const avisada = async (f: Fila) => {
    await supabase.from("lista_espera").update({ estado: "avisada" }).eq("id", f.id);
    void refrescar();
  };
  // WhatsApp solo abre un chat por vez: cada toque avisa a la siguiente persona de la lista.
  const avisarSiguiente = () => {
    const f = pendientes[0];
    if (!f) return;
    window.open(enlaceWhatsapp(f.cliente_telefono, mensajeDe(f)), "_blank", "noopener");
    void avisada(f);
  };
  const quitar = async (f: Fila) => {
    await supabase.from("lista_espera").update({ estado: "cerrada" }).eq("id", f.id);
    void refrescar();
  };

  return (
    <>
      <h1 className="titulo">Lista de espera</h1>
      <p className="suave">Personas que quieren una hora en un día lleno. Cuando se libere una, avísales por WhatsApp con el mensaje ya escrito y el enlace para reservar.</p>
      {pendientes.length > 0 && (
        <button type="button" className="btn btn-primario btn-ancho" onClick={avisarSiguiente}>
          <Icon nombre="whatsapp" size={18} /> {pendientes.length === 1 ? "Avisar que se liberó una hora" : `Avisar a todos (${pendientes.length}), uno por uno`}
        </button>
      )}
      {pendientes.length > 1 && <p className="suave">WhatsApp abre un chat por vez: toca el botón de nuevo para avisar a la siguiente persona.</p>}
      {!filas && !lista.isError && <Silueta filas={3} alto={72} />}
      {lista.isError && <p className="aviso error">No pudimos cargar la lista. Revisa que paso33-confirmar-espera-reportes.sql esté ejecutado.</p>}
      {filas && filas.length === 0 && <div className="vacio">Nadie en espera por ahora.</div>}
      {filas && filas.length > 0 && (
        <ul className="lista">
          {filas.map((f, i) => {
            const horas = libres[i]?.data ?? [];
            const hay = horas.length > 0;
            const texto = mensajeDe(f);
            return (
              <li key={f.id} className="fila">
                <span className="fila-cuerpo">
                  <b>{f.cliente_nombre}</b>
                  <small>
                    {f.servicio_nombre} · {fechaLarga(f.fecha)} · {formatearTelefono(f.cliente_telefono)}
                  </small>
                  {hay && <small style={{ color: "#34d399" }}>Hay horas: {horas.slice(0, 4).map(hm).join(", ")}</small>}
                </span>
                <span style={{ display: "flex", gap: 8 }}>
                  {f.estado === "avisada" && <span className="chip sus-ok">Avisada</span>}
                  {(
                    <a className={`btn ${hay || f.estado === "esperando" ? "btn-primario" : "btn-borde"} btn-chico`} href={enlaceWhatsapp(f.cliente_telefono, texto)} target="_blank" rel="noreferrer" onClick={() => void avisada(f)}>
                      <Icon nombre="whatsapp" size={16} /> {f.estado === "avisada" ? "Otra vez" : "Avisar"}
                    </a>
                  )}
                  <button type="button" className="btn btn-borde btn-chico" aria-label="Quitar de la lista" onClick={() => void quitar(f)}>
                    <Icon nombre="trash" size={16} />
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
