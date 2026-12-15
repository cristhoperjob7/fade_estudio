import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../lib/auth";
import { exigir, refrescar } from "../lib/consultas";
import { supabase } from "../lib/supabase";
import { cargarBarberos, cargarHoras, crearReserva, textoError } from "../lib/reserva";
import type { DatosPublicos } from "../lib/publico";
import { fechaCorta, hm, hoyChile, sumarDias } from "../lib/fecha";
import { clp } from "../lib/dinero";
import { normalizarTelefono } from "../lib/whatsapp";
import { useToast } from "./Toast";
import Hoja from "./Hoja";
import CampoWhatsapp from "./CampoWhatsapp";
import "../styles/buscador.css";

/**
 * Reserva rápida para clientes que llegan o llaman. Usa el mismo camino que la página pública:
 * queda «por confirmar pago» (con el tiempo de espera de siempre) hasta que llegue la transferencia.
 */
export default function NuevaReservaRapida({ onCerrar }: { onCerrar: () => void }) {
  const { barberia } = useAuth();
  const avisar = useToast();
  const slug = barberia?.slug ?? "";
  const hoy = hoyChile();
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [servicio, setServicio] = useState("");
  const [barbero, setBarbero] = useState<string | null>(null);
  const [fecha, setFecha] = useState(hoy);
  const [hora, setHora] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const datos = useQuery({
    queryKey: ["publico", slug, "datos"],
    enabled: Boolean(slug),
    queryFn: async () => (await exigir<DatosPublicos | null>(supabase.rpc("datos_publicos", { p_slug: slug }))) ?? null,
  }).data;
  const servicios = (datos?.servicios ?? []).filter((s) => s.activo);
  const barberos = useQuery({ queryKey: ["publico", slug, "barberos"], enabled: Boolean(slug), queryFn: () => cargarBarberos(slug) }).data ?? [];
  const horas = useQuery({
    queryKey: ["publico", slug, "horas", fecha, servicio, barbero],
    enabled: Boolean(slug && servicio),
    queryFn: () => cargarHoras(slug, fecha, servicio, barbero),
  });
  useEffect(() => setHora(null), [fecha, servicio, barbero]);
  const dias = Array.from({ length: 7 }, (_, i) => sumarDias(hoy, i));
  const s = servicios.find((x) => x.id === servicio);

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (nombre.trim().length < 2) return setError("Escribe el nombre del cliente.");
    if (!servicio) return setError("Elige el servicio.");
    if (hora === null) return setError("Elige una hora.");
    setOcupado(true);
    setError("");
    try {
      await crearReserva({ slug, servicio, barbero, fecha, inicio: hora, nombre: nombre.trim(), telefono: telefono ? normalizarTelefono(telefono) : "" });
      avisar(`Reserva guardada para las ${hm(hora)}. Falta su transferencia`);
      void refrescar("citas");
      onCerrar();
    } catch (err) {
      setError(textoError(err));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Hoja titulo="Nueva reserva" onCerrar={onCerrar}>
      <form className="nr" onSubmit={(e) => void guardar(e)} noValidate>
        <label className="nr-campo">
          <span>Cliente</span>
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre" autoComplete="off" />
        </label>
        <div className="nr-campo nr-tel">
          <span>WhatsApp</span>
          <CampoWhatsapp valor={telefono} onCambio={setTelefono} />
        </div>
        <div className="nr-campo">
          <span>Servicio</span>
          <div className="bq-fil nr-fil wrap" role="group">
            {servicios.map((x) => (
              <button key={x.id} type="button" aria-pressed={servicio === x.id} onClick={() => setServicio(x.id)}>
                {x.nombre}
              </button>
            ))}
          </div>
        </div>
        {barberos.length > 1 && (
          <div className="nr-campo">
            <span>Barbero</span>
            <div className="bq-fil nr-fil wrap" role="group">
              <button type="button" aria-pressed={barbero === null} onClick={() => setBarbero(null)}>
                Cualquiera
              </button>
              {barberos.map((b) => (
                <button key={b.id} type="button" aria-pressed={barbero === b.id} onClick={() => setBarbero(b.id)}>
                  {b.nombre.split(" ")[0]}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="nr-campo">
          <span>Día</span>
          <div className="bq-fil nr-fil" role="group">
            {dias.map((d) => (
              <button key={d} type="button" aria-pressed={fecha === d} onClick={() => setFecha(d)}>
                {d === hoy ? "Hoy" : fechaCorta(d)}
              </button>
            ))}
          </div>
        </div>
        <div className="nr-campo">
          <span>Hora libre</span>
          {!servicio ? (
            <small>Elige primero el servicio.</small>
          ) : horas.isLoading ? (
            <small>Buscando horas…</small>
          ) : (horas.data ?? []).length === 0 ? (
            <small>No quedan horas ese día.</small>
          ) : (
            <div className="bq-fil nr-fil wrap" role="group">
              {(horas.data ?? []).map((h) => (
                <button key={h} type="button" aria-pressed={hora === h} onClick={() => setHora(h)}>
                  {hm(h)}
                </button>
              ))}
            </div>
          )}
        </div>
        <p className="nr-nota">
          Para clientes que llegan o llaman. Queda por confirmar pago hasta que llegue su transferencia.{s ? ` Valor: ${clp(s.precio)}.` : ""}
        </p>
        {error && (
          <p className="aviso error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-primario btn-ancho" disabled={ocupado}>
          {ocupado ? "Guardando…" : "Guardar reserva"}
        </button>
      </form>
    </Hoja>
  );
}
