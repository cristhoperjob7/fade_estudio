import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Hoja from "../../components/Hoja";
import Silueta from "../../components/Silueta";
import { useToast } from "../../components/Toast";
import { exigir, qAdminBarberias, refrescar } from "../../lib/consultas";
import { CUPOS_LOGOS, achicarLogo, qLogos, urlLogo, type LogoCliente } from "../../lib/logos";
import { supabase } from "../../lib/supabase";
import "../../styles/logos.css";

/** Barberías que ya tienen al menos un pago registrado (las fundadoras salen de aquí). */
const qConPago = {
  queryKey: ["admin", "barberias-con-pago"],
  queryFn: async () => {
    const filas = (await exigir<{ barberia_id: string }[] | null>(supabase.from("pagos_suscripcion").select("barberia_id"))) ?? [];
    return [...new Set(filas.map((f) => f.barberia_id))];
  },
};

export default function Logos() {
  const consulta = useQuery(qLogos);
  const lista = consulta.data ?? null;
  const [cupo, setCupo] = useState<number | null>(null);
  const usados = lista?.length ?? 0;

  return (
    <>
      <h1 className="titulo">Logos</h1>
      <p className="suave">
        {usados} de {CUPOS_LOGOS} cupos de barberías fundadoras. Salen en la portada.
      </p>
      <div className="lg-barra">
        <i style={{ width: `${(usados / CUPOS_LOGOS) * 100}%` }} />
      </div>

      {consulta.isError && (
        <p className="aviso error" role="alert">
          No pudimos cargar los logos. Revisa que paso44-logos-fundadoras.sql esté ejecutado.
        </p>
      )}
      {!lista && !consulta.isError && <Silueta filas={3} alto={70} />}

      {lista && (
        <div className="lg-rejilla">
          {Array.from({ length: CUPOS_LOGOS }, (_, k) => k + 1).map((n) => {
            const l = lista.find((x) => x.cupo === n);
            return (
              <button key={n} type="button" className={`lg-cupo${l ? " lleno" : ""}`} onClick={() => setCupo(n)} aria-label={l ? `Cupo ${n}: ${l.nombre}` : `Cupo ${n} libre`}>
                {l ? <img src={urlLogo(l.path)} alt="" className={l.en_blanco ? "lg-blanco" : undefined} /> : n}
              </button>
            );
          })}
        </div>
      )}

      {cupo !== null && <Editor cupo={cupo} actual={lista?.find((x) => x.cupo === cupo) ?? null} onCerrar={() => setCupo(null)} />}
    </>
  );
}

function Editor({ cupo, actual, onCerrar }: { cupo: number; actual: LogoCliente | null; onCerrar: () => void }) {
  const avisar = useToast();
  const barberias = useQuery(qAdminBarberias).data ?? [];
  const conPago = useQuery(qConPago).data ?? [];
  const fundadoras = barberias.filter((b) => conPago.includes(b.id));

  const [barberia, setBarberia] = useState("");
  const [nombre, setNombre] = useState(actual?.nombre ?? "");
  const [enBlanco, setEnBlanco] = useState(actual?.en_blanco ?? false);
  const [imagen, setImagen] = useState<Blob | null>(null);
  const [vista, setVista] = useState(actual ? urlLogo(actual.path) : "");
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [quitando, setQuitando] = useState(false);

  useEffect(() => () => void (vista.startsWith("blob:") && URL.revokeObjectURL(vista)), [vista]);

  const elegir = async (archivo: File | undefined) => {
    if (!archivo) return;
    setError("");
    try {
      const b = await achicarLogo(archivo);
      setImagen(b);
      setVista(URL.createObjectURL(b));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo leer la imagen");
    }
  };

  const listo = async (texto: string) => {
    await Promise.all([refrescar("logos"), refrescar("admin")]);
    avisar(texto);
    onCerrar();
  };

  const guardar = async () => {
    setError("");
    if (nombre.trim().length < 2) return setError("Escribe el nombre de la barbería.");
    if (!imagen && !actual) return setError("Sube la imagen del logo.");
    setOcupado(true);
    let path = actual?.path ?? "";
    if (imagen) {
      path = `${cupo}-${Date.now()}.png`;
      const sube = await supabase.storage.from("logos").upload(path, imagen, { contentType: "image/png", cacheControl: "31536000" });
      if (sube.error) {
        setOcupado(false);
        return setError("No se pudo subir la imagen. Revisa que paso44 esté ejecutado.");
      }
    }
    const fila = { cupo, nombre: nombre.trim(), path, en_blanco: enBlanco, ...(barberia ? { barberia_id: barberia } : {}) };
    const r = actual ? await supabase.from("logos_clientes").update(fila).eq("cupo", cupo) : await supabase.from("logos_clientes").insert(fila);
    if (r.error) {
      if (imagen) void supabase.storage.from("logos").remove([path]); // no dejar archivos sueltos
      setOcupado(false);
      return setError(r.error.code === "23505" ? "Esa barbería ya tiene un logo en otro cupo." : r.error.message);
    }
    if (imagen && actual) void supabase.storage.from("logos").remove([actual.path]);
    await listo("Logo guardado");
  };

  const quitar = async () => {
    if (!actual) return;
    if (!quitando) return setQuitando(true);
    setOcupado(true);
    const r = await supabase.from("logos_clientes").delete().eq("cupo", cupo);
    if (r.error) {
      setOcupado(false);
      return setError(r.error.message);
    }
    void supabase.storage.from("logos").remove([actual.path]);
    await listo("Logo quitado");
  };

  return (
    <Hoja titulo={`Cupo ${cupo}`} onCerrar={onCerrar}>
      <div className="lg-form">
        <label className="lg-subir">
          {vista ? <img src={vista} alt="Vista del logo" className={enBlanco ? "lg-blanco" : undefined} /> : <b>Subir logo</b>}
          <small>{vista ? "Toca para cambiarlo" : "Mejor un PNG con fondo transparente"}</small>
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void elegir(e.target.files?.[0])} />
        </label>

        {fundadoras.length > 0 && (
          <label>
            Barbería que ya paga
            <select
              value={barberia}
              onChange={(e) => {
                setBarberia(e.target.value);
                const b = fundadoras.find((x) => x.id === e.target.value);
                if (b) setNombre(b.nombre);
              }}
            >
              <option value="">Elegir (opcional)</option>
              {fundadoras.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.nombre}
                </option>
              ))}
            </select>
          </label>
        )}

        <label>
          Nombre de la barbería
          <input type="text" value={nombre} maxLength={60} onChange={(e) => setNombre(e.target.value)} />
        </label>

        <label className="lg-check">
          <input type="checkbox" checked={enBlanco} onChange={(e) => setEnBlanco(e.target.checked)} />
          Mostrarlo en un solo tono claro
        </label>

        {error && (
          <p className="aviso error" role="alert">
            {error}
          </p>
        )}

        <button type="button" className="btn btn-primario btn-ancho" disabled={ocupado} onClick={() => void guardar()}>
          {ocupado ? "Guardando…" : "Guardar"}
        </button>
        {actual && (
          <button type="button" className="btn btn-ancho" disabled={ocupado} onClick={() => void quitar()}>
            {quitando ? "Toca otra vez para quitarlo" : "Quitar logo"}
          </button>
        )}
      </div>
    </Hoja>
  );
}
