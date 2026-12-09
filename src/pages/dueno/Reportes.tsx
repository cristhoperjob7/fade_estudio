import { useQuery } from "@tanstack/react-query";
import { exigir } from "../../lib/consultas";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { clp } from "../../lib/dinero";
import { hm } from "../../lib/fecha";
import { enlaceWhatsapp, formatearTelefono } from "../../lib/whatsapp";
import Silueta from "../../components/Silueta";
import Icon from "../../components/Icon";
import { Link } from "react-router-dom";

type Reporte = {
  dias: { dia: number; citas: number; ingresos: number }[];
  horas: { hora: number; citas: number; ingresos: number }[];
  servicios: { nombre: string; citas: number; ingresos: number }[];
  inactivos: { nombre: string; telefono: string; ultima: string; visitas: number; dias: number }[];
  comisiones: { id: string; nombre: string; pct: number; citas: number; ventas: number; comision: number }[];
  resumen: { citas_30d: number; ingresos_30d: number; no_llego_30d: number; canceladas_30d: number };
};

const DIAS = ["domingos", "lunes", "martes", "miércoles", "jueves", "viernes", "sábados"];
const DIAS_CORTO = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const SEMANAS = 8;

function Barras({ datos }: { datos: { etiqueta: string; valor: number; texto: string }[] }) {
  const max = Math.max(1, ...datos.map((d) => d.valor));
  return (
    <ul className="rp-barras">
      {datos.map((d) => (
        <li key={d.etiqueta}>
          <span className="rp-eti">{d.etiqueta}</span>
          <span className="rp-pista">
            <i style={{ width: `${Math.round((d.valor / max) * 100)}%` }} />
          </span>
          <span className="rp-val">{d.texto}</span>
        </li>
      ))}
    </ul>
  );
}

/** Reportes que dicen qué hacer: días flojos, clientes que no vuelven, servicios y horas más rentables, comisiones. */
export default function Reportes() {
  const { barberia } = useAuth();
  const bloqueado = (barberia?.plan ?? "basico") === "basico";
  const consulta = useQuery({ queryKey: ["citas", "reporte"], queryFn: () => exigir<Reporte>(supabase.rpc("reporte_negocio")), staleTime: 60_000, enabled: !bloqueado });
  const r = consulta.data;

  if (bloqueado)
    return (
      <>
        <h1 className="titulo">Reportes</h1>
        <div className="rp-candado">
          <span className="rp-cand-ico">
            <Icon nombre="lock" size={30} />
          </span>
          <b>Esta función es PREMIUM</b>
          <p>Los reportes te dicen qué días están flojos, qué clientes no vuelven y cuánto le corresponde a cada barbero. Están en los planes Pro y VIP.</p>
          <Link to="/panel/plan" className="btn btn-primario">
            Ver planes
          </Link>
        </div>
      </>
    );
  if (consulta.isError) return <p className="aviso error">No pudimos cargar los reportes. Revisa que paso33-confirmar-espera-reportes.sql esté ejecutado.</p>;
  if (!r) return <Silueta filas={5} alto={90} />;

  const conCitas = r.dias.filter((d) => d.citas > 0);
  const flojo = conCitas.length > 1 ? [...conCitas].sort((a, b) => a.citas - b.citas)[0] : null;
  const fuerte = conCitas.length > 0 ? [...conCitas].sort((a, b) => b.citas - a.citas)[0] : null;
  const topHoras = [...r.horas].sort((a, b) => b.citas - a.citas).slice(0, 3);
  const consejos: string[] = [];
  if (flojo && fuerte && flojo.dia !== fuerte.dia)
    consejos.push(`Tus ${DIAS[flojo.dia]} son los más flojos (${(flojo.citas / SEMANAS).toFixed(1)} citas por día). Prueba una promoción ese día. Los ${DIAS[fuerte.dia]} son los más fuertes (${(fuerte.citas / SEMANAS).toFixed(1)}).`);
  if (r.inactivos.length > 0) consejos.push(`${r.inactivos.length} ${r.inactivos.length === 1 ? "cliente no vuelve" : "clientes no vuelven"} hace más de 45 días. Escríbeles abajo.`);
  if (topHoras.length > 0 && topHoras[0].citas > 0) consejos.push(`Tus horas más pedidas son ${topHoras.map((h) => `${hm(h.hora * 60)}`).join(", ")}.`);
  if (r.resumen.no_llego_30d > 0) consejos.push(`${r.resumen.no_llego_30d} ${r.resumen.no_llego_30d === 1 ? "cliente no llegó" : "clientes no llegaron"} este mes. Usa «Recordatorios» el día antes.`);

  const mensaje = (nombre: string) =>
    `Hola ${nombre.trim().split(" ")[0]}, hace tiempo que no te vemos en ${barberia?.nombre ?? "la barbería"}. ¿Te agendo una hora? Reserva aquí: ${window.location.origin}/b/${barberia?.slug ?? ""}/reservar`;

  return (
    <>
      <h1 className="titulo">Reportes</h1>

      <section className="rp-resumen" aria-label="Últimos 30 días">
        <div>
          <small>Citas (30 días)</small>
          <b>{r.resumen.citas_30d}</b>
        </div>
        <div>
          <small>Ventas (30 días)</small>
          <b>{clp(r.resumen.ingresos_30d)}</b>
        </div>
      </section>

      {consejos.length > 0 && (
        <section className="rp-caja" aria-label="Qué hacer">
          <h2 className="tu-cap">Qué hacer</h2>
          <ul className="rp-consejos">
            {consejos.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="rp-caja">
        <h2 className="tu-cap">Citas por día (últimas 8 semanas)</h2>
        <Barras datos={[1, 2, 3, 4, 5, 6, 0].map((d) => ({ etiqueta: DIAS_CORTO[d], valor: r.dias[d].citas, texto: String(r.dias[d].citas) }))} />
      </section>

      <section className="rp-caja">
        <h2 className="tu-cap">Servicios más rentables (90 días)</h2>
        {r.servicios.length === 0 ? <p className="suave">Aún no hay datos.</p> : <Barras datos={r.servicios.map((s) => ({ etiqueta: s.nombre, valor: s.ingresos, texto: clp(s.ingresos) }))} />}
      </section>

      <section className="rp-caja">
        <h2 className="tu-cap">Comisiones del mes</h2>
        {r.comisiones.length === 0 ? (
          <p className="suave">Aún no hay datos.</p>
        ) : (
          <ul className="lista">
            {r.comisiones.map((c) => (
              <li key={c.id} className="fila">
                <span className="fila-cuerpo">
                  <b>{c.nombre}</b>
                  <small>
                    {c.citas} {c.citas === 1 ? "atendida" : "atendidas"} · ventas {clp(c.ventas)} · {c.pct}%
                  </small>
                </span>
                <b>{clp(c.comision)}</b>
              </li>
            ))}
          </ul>
        )}
        <p className="suave">Solo cuentan las citas marcadas como atendidas este mes.</p>
      </section>

      <section className="rp-caja">
        <h2 className="tu-cap">Clientes que no vuelven</h2>
        {r.inactivos.length === 0 ? (
          <p className="suave">Todos tus clientes han vuelto hace poco.</p>
        ) : (
          <ul className="lista">
            {r.inactivos.map((c) => (
              <li key={c.telefono} className="fila">
                <span className="fila-cuerpo">
                  <b>{c.nombre}</b>
                  <small>
                    Hace {c.dias} días · {c.visitas} {c.visitas === 1 ? "visita" : "visitas"} · {formatearTelefono(c.telefono)}
                  </small>
                </span>
                <a className="btn btn-borde btn-chico" href={enlaceWhatsapp(c.telefono, mensaje(c.nombre))} target="_blank" rel="noreferrer">
                  <Icon nombre="whatsapp" size={16} /> Escribir
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
