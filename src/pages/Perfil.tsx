import { GENEROS } from "../components/SelectorGenero";
import Silueta from "../components/Silueta";
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import Avatar, { iniciales } from "../components/Avatar";
import { useAuth } from "../lib/auth";
import Ficha from "../components/Ficha";
import { formatearTelefono } from "../lib/whatsapp";
import Icon from "../components/Icon";
import { useToast } from "../components/Toast";
import FormularioDatos, { validarDatos, valoresDesde } from "../components/FormularioDatos";
import type { ErroresDatos, ValoresDatos } from "../components/FormularioDatos";
import { guardarDatosCompletos, quitarFoto, subirFoto, useMiPerfil } from "../lib/perfil";
const ROL_TEXTO = { dueno: "Dueño", gerente: "Gerente", barbero: "Barbero", recepcion: "Recepcionista", superadmin: "Admin" } as const;

/** «Editar perfil» (se abre desde Tú): foto y datos personales. Sirve para Dueño, Barbero y Admin. */
export default function Perfil() {
  const avisar = useToast();
  const { perfil, barberia: infoBarberia } = useAuth();
  const plan = (infoBarberia?.plan ?? "basico") as "basico" | "pro" | "vip";
  const { datos, foto } = useMiPerfil();
  const archivo = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [f, setF] = useState<ValoresDatos>(() => valoresDesde(null));
  const [errores, setErrores] = useState<ErroresDatos>({});

  const restaurar = () => {
    setF(valoresDesde(datos));
    setErrores({});
  };
  useEffect(restaurar, [datos]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!datos) return <Silueta filas={4} alto={56} />;
  const rojo = datos.rol === "superadmin";
  const nombreCompleto = [datos.nombre, datos.apellidos].filter(Boolean).join(" ");

  async function alElegir(e: ChangeEvent<HTMLInputElement>) {
    const a = e.target.files?.[0];
    e.target.value = "";
    if (!a || !datos) return;
    setSubiendo(true);
    try {
      await subirFoto(a, datos.avatar_path);
      avisar("Foto actualizada");
    } catch (err) {
      avisar((err as Error).message, "error");
    } finally {
      setSubiendo(false);
    }
  }

  async function sacar() {
    if (!datos) return;
    setSubiendo(true);
    try {
      await quitarFoto(datos.avatar_path);
      avisar("Foto quitada");
    } catch (err) {
      avisar((err as Error).message, "error");
    } finally {
      setSubiendo(false);
    }
  }

  async function guardar(): Promise<boolean> {
    const er = validarDatos(f, datos?.rol === "dueno");
    setErrores(er);
    if (Object.keys(er).length) {
      avisar("Revisa los campos marcados", "error");
      return false;
    }
    setGuardando(true);
    try {
      await guardarDatosCompletos({ ...f, nombre: f.nombre.trim(), apellidos: f.apellidos.trim() });
      avisar("Datos guardados");
      return true;
    } catch (err) {
      avisar((err as Error).message, "error");
      return false;
    } finally {
      setGuardando(false);
    }
  }

  return (
    <>
      <div className="perfil-foto">
        <Avatar iniciales={nombreCompleto ? iniciales(nombreCompleto) : "?"} foto={foto} rojo={rojo} plan={plan} grande />
        <div style={{ textAlign: "center" }}>
          <b>{nombreCompleto || "Sin nombre"}</b>
          <div>
            <span className={rojo ? "rol-rojo" : `rol-${plan}`}>{ROL_TEXTO[datos.rol] ?? "Admin"}</span>
          </div>
        </div>
        <input ref={archivo} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={alElegir} />
        <div className="acciones">
          <button type="button" className="btn btn-borde btn-chico" disabled={subiendo} onClick={() => archivo.current?.click()}>
            <Icon nombre="camera" size={18} /> {subiendo ? "Subiendo…" : foto ? "Cambiar foto" : "Subir foto"}
          </button>
          {foto && (
            <button type="button" className="btn btn-borde btn-chico" disabled={subiendo} onClick={sacar}>
              Quitar
            </button>
          )}
        </div>
      </div>

      <Ficha
        filas={[
          { etiqueta: "Nombre", valor: datos.nombre },
          { etiqueta: "Apellidos", valor: datos.apellidos },
          { etiqueta: "Celular", valor: datos.telefono ? formatearTelefono(datos.telefono) : "" },
          { etiqueta: "Género", valor: datos.genero === "personalizado" && datos.genero_texto ? datos.genero_texto : GENEROS.find(([g]) => g === datos.genero)?.[1] ?? "" },
          { etiqueta: "Dónde vives", valor: datos.comuna ? `${datos.comuna}, ${datos.region}` : "" },
          ...(datos.rol === "dueno" ? [{ etiqueta: "Tu dirección", valor: datos.direccion ?? "" }] : []),
          { etiqueta: "Correo", valor: datos.correo },
          ...(datos.rol === "barbero" && perfil ? [{ etiqueta: "Comisión", valor: `${perfil.comision_pct}%` }] : []),
        ]}
        onGuardar={guardar}
        onCancelar={restaurar}
        guardando={guardando}
        textoEditar="Editar mis datos"
      >
        <FormularioDatos v={f} onCambio={(n) => { setF(n); if (Object.keys(errores).length) setErrores(validarDatos(n, datos.rol === "dueno")); }} errores={errores} correo={datos.correo} dueno={datos.rol === "dueno"} />
      </Ficha>
    </>
  );
}
