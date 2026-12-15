import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { consultas, qAjustes, qTransferencia, refrescar } from "../../lib/consultas";
import Silueta from "../../components/Silueta";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { useToast } from "../../components/Toast";
import AvisosPush from "../../components/AvisosPush";
import Selector from "../../components/Selector";
import Ficha from "../../components/Ficha";
import ServiciosEditor from "../../components/ServiciosEditor";
import MiPagina from "../../components/MiPagina";
import MiPaginaExtra from "../../components/MiPaginaExtra";
import UbicacionBarberia from "../../components/UbicacionBarberia";
import { useAuth } from "../../lib/auth";
import { aMinutos, hm } from "../../lib/fecha";
import { formatearTelefono, normalizarTelefono } from "../../lib/whatsapp";
import CampoWhatsapp from "../../components/CampoWhatsapp";
import type { Ajustes as TAjustes, DatosTransferencia } from "../../lib/types";
import type { SeccionTu } from "../../lib/tu";

const TIPOS_CUENTA = ["Cuenta corriente", "Cuenta vista", "Cuenta RUT", "Cuenta de ahorro"];

/** Ajustes de la barbería que se abren desde «Tú», una sección por pantalla. */
export type SeccionAjustes = Exclude<SeccionTu, "perfil" | "clave">;

export default function Ajustes({ seccion }: { seccion: SeccionAjustes }) {
  const avisar = useToast();
  const { barberia } = useAuth();
  const rAj = useQuery(qAjustes);
  const rTr = useQuery(qTransferencia);
  const a = rAj.data ?? null;
  const t = rTr.data ?? null;
  const cargado = !rAj.isPending && !rTr.isPending;
  const setA = (v: TAjustes) => consultas.setQueryData(qAjustes.queryKey, v);
  const setT = (v: DatosTransferencia) => consultas.setQueryData(qTransferencia.queryKey, v);
  const [guardando, setGuardando] = useState("");

  // Borradores: lo que se escribe mientras se edita. Los datos guardados se ven en solo lectura.
  const [bar, setBar] = useState({ nombre: "", direccion: "", whatsapp: "" });
  const [borradorTr, setTr] = useState<DatosTransferencia | null>(t);
  const tr = borradorTr ?? t;
  const [hor, setHor] = useState({ apertura: "10:00", cierre: "20:00", paso: 30, dias: 15, hold: 20, tol: 15 });

  const borradorBarberia = (aj: TAjustes) => setBar({ nombre: aj.nombre, direccion: aj.direccion, whatsapp: aj.whatsapp ? normalizarTelefono(aj.whatsapp).slice(3) : "" });
  const borradorHorario = (aj: TAjustes) =>
    setHor({ apertura: hm(aj.hora_apertura), cierre: hm(aj.hora_cierre), paso: aj.paso_min, dias: aj.dias_agenda, hold: aj.hold_min, tol: aj.tolerancia_min });

  // Los borradores parten con lo guardado (y se ponen al día si cambia).
  useEffect(() => {
    if (!a) return;
    borradorBarberia(a);
    borradorHorario(a);
  }, [a]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (t) setTr(t);
  }, [t]);

  // Estas secciones no usan los datos de ajustes: se muestran de inmediato.
  if (seccion === "servicios") return <ServiciosEditor />;
  if (seccion === "avisos") {
    return barberia?.plan === "basico" ? (
      <div className="tu-form">
        <p className="suave" style={{ margin: 0 }}>
          Los avisos al celular, para enterarte apenas llega un comprobante, vienen con el plan Pro o VIP.
        </p>
        <Link to="/panel/plan" className="btn btn-primario">
          Ver planes
        </Link>
      </div>
    ) : (
      <AvisosPush />
    );
  }

  if (!cargado) return <Silueta filas={3} alto={56} />;
  if (!a || !t || !tr) {
    return (
      <p className="aviso error" role="alert">
        No encontramos los ajustes. Ejecuta paso01.sql en Supabase y recarga.
      </p>
    );
  }

  const guardar = async (clave: string, tabla: "ajustes" | "datos_transferencia", cambios: Record<string, unknown>) => {
    setGuardando(clave);
    const { data, error } = await supabase.from(tabla).update(cambios).eq("barberia_id", a.barberia_id).select("barberia_id");
    setGuardando("");
    if (error || !data || data.length === 0) {
      avisar("No se pudo guardar. Revisa tu conexión o tus permisos.", "error");
      return false;
    }
    avisar("Cambios guardados");
    void refrescar("publico");
    return true;
  };

  const guardarBarberia = async () => {
    const tel = bar.whatsapp.length === 8 ? `569${bar.whatsapp}` : "";
    if (bar.whatsapp && !tel) {
      avisar(`Al WhatsApp le faltan ${8 - bar.whatsapp.length} números (son 8 después del +56 9).`, "error");
      return false;
    }
    if (!bar.nombre.trim()) {
      avisar("Escribe el nombre de la barbería.", "error");
      return false;
    }
    const nuevo = { nombre: bar.nombre.trim(), direccion: bar.direccion.trim(), whatsapp: tel };
    if (!(await guardar("barberia", "ajustes", nuevo))) return false;
    const aj = { ...a, ...nuevo };
    setA(aj);
    borradorBarberia(aj);
    return true;
  };

  const guardarTransferencia = async () => {
    const nuevo = {
      banco: tr.banco.trim(),
      tipo_cuenta: tr.tipo_cuenta,
      numero_cuenta: tr.numero_cuenta.trim(),
      rut: tr.rut.trim(),
      titular: tr.titular.trim(),
      correo: tr.correo.trim(),
    };
    if (!(await guardar("transferencia", "datos_transferencia", nuevo))) return false;
    const nt = { ...t, ...nuevo };
    setT(nt);
    setTr(nt);
    return true;
  };

  const guardarHorario = async () => {
    const desde = aMinutos(hor.apertura);
    const hasta = aMinutos(hor.cierre);
    if (hasta <= desde) {
      avisar("La hora de cierre debe ser después de la apertura.", "error");
      return false;
    }
    const nuevo = { hora_apertura: desde, hora_cierre: hasta, paso_min: hor.paso, dias_agenda: hor.dias, hold_min: hor.hold, tolerancia_min: hor.tol };
    if (!(await guardar("horario", "ajustes", nuevo))) return false;
    setA({ ...a, ...nuevo });
    return true;
  };

  const num = (v: string, min: number, max: number, previo: number) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n >= min && n <= max ? n : previo;
  };

  const enlace = barberia ? `${window.location.origin}/b/${barberia.slug}` : "";

  if (seccion === "pagina") {
    return (
      <div className="tu-secc">
        {barberia && (
          <div className="tu-enlace">
            <span className="tu-cap">Tu enlace de reservas</span>
            <p className="suave chico" style={{ margin: 0 }}>
              Compártelo en Instagram, WhatsApp o Google.
            </p>
            <input className="enlace-pagina" readOnly value={enlace} onFocus={(e) => e.currentTarget.select()} />
            <button
              type="button"
              className="btn btn-borde btn-chico"
              onClick={() =>
                navigator.clipboard
                  ?.writeText(enlace)
                  .then(() => avisar("Enlace copiado"))
                  .catch(() => avisar("No se pudo copiar. Mantén presionado el enlace para copiarlo.", "error"))
              }
            >
              Copiar enlace
            </button>
          </div>
        )}
        <MiPagina />
        <MiPaginaExtra />
      </div>
    );
  }

  if (seccion === "barberia") {
    return (
      <div className="tu-secc">
        <Ficha
          filas={[
            { etiqueta: "Nombre", valor: a.nombre },
            { etiqueta: "Dirección", valor: a.direccion },
            { etiqueta: "WhatsApp del dueño", valor: a.whatsapp ? formatearTelefono(a.whatsapp) : "" },
          ]}
          onGuardar={guardarBarberia}
          onCancelar={() => borradorBarberia(a)}
          guardando={guardando === "barberia"}
        >
          <Campo etiqueta="Nombre">
            <input value={bar.nombre} onChange={(e) => setBar({ ...bar, nombre: e.target.value })} maxLength={60} />
          </Campo>
          <Campo etiqueta="Dirección">
            <input value={bar.direccion} onChange={(e) => setBar({ ...bar, direccion: e.target.value })} maxLength={120} />
          </Campo>
          <Campo etiqueta="WhatsApp del dueño" ayuda="Aquí te escriben los clientes cuando envían su comprobante.">
            <CampoWhatsapp valor={bar.whatsapp} onCambio={(w) => setBar({ ...bar, whatsapp: w })} />
          </Campo>
        </Ficha>
        <UbicacionBarberia />
      </div>
    );
  }

  if (seccion === "transferencia") {
    return (
      <div className="tu-secc">
        <Ficha
          filas={[
            { etiqueta: "Banco", valor: t.banco },
            { etiqueta: "Tipo de cuenta", valor: t.tipo_cuenta },
            { etiqueta: "Número de cuenta", valor: t.numero_cuenta },
            { etiqueta: "RUT del titular", valor: t.rut },
            { etiqueta: "Titular", valor: t.titular },
            { etiqueta: "Correo", valor: t.correo },
          ]}
          nota={<p className="suave chico" style={{ margin: 0 }}>Solo aparecen en el paso de pago, cuando el cliente ya eligió su hora.</p>}
          onGuardar={guardarTransferencia}
          onCancelar={() => setTr(t)}
          guardando={guardando === "transferencia"}
        >
          <Campo etiqueta="Banco">
            <input value={tr.banco} onChange={(e) => setTr({ ...tr, banco: e.target.value })} maxLength={60} />
          </Campo>
          <div className="campo">
            <span>Tipo de cuenta</span>
            <Selector etiqueta="Tipo de cuenta" valor={tr.tipo_cuenta} onCambio={(v) => setTr({ ...tr, tipo_cuenta: v })} opciones={TIPOS_CUENTA.map((x) => ({ valor: x, etiqueta: x }))} />
          </div>
          <Campo etiqueta="Número de cuenta">
            <input inputMode="numeric" value={tr.numero_cuenta} onChange={(e) => setTr({ ...tr, numero_cuenta: e.target.value })} maxLength={30} />
          </Campo>
          <Campo etiqueta="RUT del titular">
            <input value={tr.rut} onChange={(e) => setTr({ ...tr, rut: e.target.value })} maxLength={14} placeholder="12.345.678-9" />
          </Campo>
          <Campo etiqueta="Nombre del titular">
            <input value={tr.titular} onChange={(e) => setTr({ ...tr, titular: e.target.value })} maxLength={80} />
          </Campo>
          <Campo etiqueta="Correo para comprobantes (opcional)">
            <input type="email" inputMode="email" value={tr.correo} onChange={(e) => setTr({ ...tr, correo: e.target.value })} maxLength={80} />
          </Campo>
        </Ficha>
      </div>
    );
  }

  // Horario y reservas
  return (
    <div className="tu-secc">
      <Ficha
        filas={[
          { etiqueta: "Abre", valor: hm(a.hora_apertura) },
          { etiqueta: "Cierra", valor: hm(a.hora_cierre) },
          { etiqueta: "Intervalo entre horas", valor: `${a.paso_min} minutos` },
          { etiqueta: "Se puede reservar hasta", valor: `${a.dias_agenda} días antes` },
          { etiqueta: "Tiempo para enviar el comprobante", valor: `${a.hold_min} minutos` },
          { etiqueta: "Tolerancia por atraso", valor: `${a.tolerancia_min} minutos` },
        ]}
        onGuardar={guardarHorario}
        onCancelar={() => borradorHorario(a)}
        guardando={guardando === "horario"}
      >
        <div className="dos">
          <Campo etiqueta="Abre">
            <input type="time" value={hor.apertura} onChange={(e) => setHor({ ...hor, apertura: e.target.value })} required />
          </Campo>
          <Campo etiqueta="Cierra">
            <input type="time" value={hor.cierre} onChange={(e) => setHor({ ...hor, cierre: e.target.value })} required />
          </Campo>
        </div>
        <div className="campo">
          <span>Intervalo entre horas</span>
          <Selector
            etiqueta="Intervalo entre horas"
            valor={String(hor.paso)}
            onCambio={(v) => setHor({ ...hor, paso: Number(v) })}
            opciones={[15, 30, 60].map((n) => ({ valor: String(n), etiqueta: `Cada ${n} minutos` }))}
          />
        </div>
        <Campo etiqueta="Días de anticipación" ayuda="Hasta cuántos días adelante se puede reservar.">
          <input type="number" min={1} max={90} value={hor.dias} onChange={(e) => setHor({ ...hor, dias: num(e.target.value, 1, 90, hor.dias) })} />
        </Campo>
        <Campo etiqueta="Minutos para enviar el comprobante" ayuda="Mientras tanto la hora queda guardada.">
          <input type="number" min={5} max={120} value={hor.hold} onChange={(e) => setHor({ ...hor, hold: num(e.target.value, 5, 120, hor.hold) })} />
        </Campo>
        <Campo etiqueta="Minutos de tolerancia por atraso" ayuda="Pasado este tiempo, la hora se libera.">
          <input type="number" min={0} max={60} value={hor.tol} onChange={(e) => setHor({ ...hor, tol: num(e.target.value, 0, 60, hor.tol) })} />
        </Campo>
      </Ficha>
    </div>
  );
}

function Campo({ etiqueta, ayuda, children }: { etiqueta: string; ayuda?: string; children: ReactNode }) {
  return (
    <label className="campo">
      <span>{etiqueta}</span>
      {children}
      {ayuda && <small>{ayuda}</small>}
    </label>
  );
}
