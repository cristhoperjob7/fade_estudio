import CampoWhatsapp from "./CampoWhatsapp";
import SelectorComuna from "./SelectorComuna";
import SelectorGenero, { validarGenero } from "./SelectorGenero";
import { validarCelular, validarNombre, validarObligatorio } from "../lib/validacion";
import type { MiPerfil } from "../lib/perfil";
import "../styles/panel-lateral.css";
import "../styles/datos-perfil.css";

export type ValoresDatos = { nombre: string; apellidos: string; celular: string; genero: string; trato: string; generoTexto: string; aceptaGenero: boolean; region: string; comuna: string; direccion: string };
export type ErroresDatos = Partial<Record<keyof ValoresDatos, string>>;

/** Pasa lo guardado a lo que se escribe en el formulario (celular = solo los 8 números después del +569). */
export function valoresDesde(d: MiPerfil | null): ValoresDatos {
  const tel = (d?.telefono ?? "").replace(/\D/g, "");
  return {
    nombre: d?.nombre ?? "",
    apellidos: d?.apellidos ?? "",
    celular: /^569\d{8}$/.test(tel) ? tel.slice(3) : "",
    genero: d?.genero ?? "",
    trato: d?.sexo ?? (d?.genero === "personalizado" ? "otro" : ""),
    generoTexto: d?.genero_texto ?? "",
    aceptaGenero: Boolean(d?.genero_texto),
    region: d?.region ?? "",
    comuna: d?.comuna ?? "",
    direccion: d?.direccion ?? "",
  };
}

/** Las mismas reglas del formulario de contratar (sin la restricción de dominios de correo). */
export function validarDatos(v: ValoresDatos, exigeDireccion = false): ErroresDatos {
  const e: ErroresDatos = {
    nombre: validarNombre(v.nombre, "tu nombre"),
    apellidos: validarNombre(v.apellidos, "tu apellido"),
    celular: validarCelular(v.celular),
    genero: validarGenero(v),
    region: validarObligatorio(v.region, "Elige tu región."),
    comuna: validarObligatorio(v.comuna, "Elige tu comuna."),
    direccion: exigeDireccion ? (v.direccion.trim().length < 5 ? "Escribe tu dirección: calle y número." : "") : "",
  };
  for (const k of Object.keys(e) as (keyof ValoresDatos)[]) if (!e[k]) delete e[k];
  return e;
}

/** Formulario de datos personales: lo usan «Mi perfil» y la pantalla obligatoria al entrar. */
export default function FormularioDatos({
  v,
  onCambio,
  errores,
  correo,
  dueno = false,
}: {
  v: ValoresDatos;
  onCambio: (v: ValoresDatos) => void;
  errores: ErroresDatos;
  correo?: string;
  /** El dueño además da su domicilio. */
  dueno?: boolean;
}) {
  const poner = (k: keyof ValoresDatos, valor: string) => onCambio({ ...v, [k]: valor });
  const msg = (k: keyof ValoresDatos) => (errores[k] ? <small className="dp-error" role="alert">{errores[k]}</small> : null);
  const mal = (k: keyof ValoresDatos) => (errores[k] ? true : undefined);

  return (
    <div className="dp">
      <h3 className="dp-sub">Sobre ti</h3>
      <div className="dp-par">
        <label className="campo">
          <span>Nombre</span>
          <input value={v.nombre} onChange={(e) => poner("nombre", e.target.value)} maxLength={40} autoComplete="given-name" aria-invalid={mal("nombre")} />
          {msg("nombre")}
        </label>
        <label className="campo">
          <span>Apellido</span>
          <input value={v.apellidos} onChange={(e) => poner("apellidos", e.target.value)} maxLength={40} autoComplete="family-name" aria-invalid={mal("apellidos")} />
          {msg("apellidos")}
        </label>
      </div>
      <div className="campo">
        <span>Tu celular</span>
        <CampoWhatsapp valor={v.celular} onCambio={(d) => poner("celular", d)} error={Boolean(errores.celular)} />
        {msg("celular")}
      </div>
      <SelectorGenero v={v} onCambio={(g) => onCambio({ ...v, ...g })} error={errores.genero} />
      <h3 className="dp-sub">Dónde vives</h3>
      <p className="dp-nota">{dueno ? "Es tu domicilio, no la dirección de la barbería (esa se cambia después en Ajustes)." : "Es tu comuna, no la de la barbería."}</p>
      <SelectorComuna region={v.region} comuna={v.comuna} onCambio={(region, comuna) => onCambio({ ...v, region, comuna })} />
      {(errores.region || errores.comuna) && <small className="dp-error" role="alert">{errores.region || errores.comuna}</small>}
      {dueno && (
        <label className="campo">
          <span>Tu dirección (calle y número)</span>
          <input value={v.direccion} onChange={(e) => poner("direccion", e.target.value)} maxLength={120} autoComplete="street-address" placeholder="Ej: Los Aromos 1234, depto 5" aria-invalid={mal("direccion")} />
          {msg("direccion")}
          <small>Solo la ves tú y la usamos para la facturación y la seguridad de tu cuenta.</small>
        </label>
      )}
      {correo !== undefined && (
        <label className="campo">
          <span>Correo</span>
          <input value={correo} readOnly disabled />
          <small>Es con el que entras; no se cambia aquí.</small>
        </label>
      )}
    </div>
  );
}
