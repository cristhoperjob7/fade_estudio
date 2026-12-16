import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { SECCIONES_DUENO, SECCIONES_TU, esSeccionTu } from "../lib/tu";
import { FormularioClave } from "../components/CambiarClave";
import AvisosPush from "../components/AvisosPush";
import Icon from "../components/Icon";
import Perfil from "./Perfil";
import Ajustes from "./dueno/Ajustes";

/** Pantalla corta que se abre desde «Tú». En celular el título y la flecha están en la barra superior. */
export default function TuSeccion() {
  const { seccion } = useParams();
  const { perfil, esAdmin } = useAuth();
  const navegar = useNavigate();
  const rojo = !perfil && esAdmin;
  const base = rojo ? "/admin/tu" : "/panel/tu";

  if (!esSeccionTu(seccion)) return <Navigate to={base} replace />;
  const soloDueno = SECCIONES_DUENO.includes(seccion);
  const permitido = perfil?.rol === "dueno" || (perfil?.rol === "gerente" && seccion !== "transferencia");
  if (soloDueno && !permitido) return <Navigate to={base} replace />;

  return (
    <div className="tu-pantalla">
      <div className="tu-pcab">
        <Link state={{ volver: true }} to={base} className="tu-volver">
          <Icon nombre="back" size={18} /> Tu cuenta
        </Link>
        <h1 className="titulo">{SECCIONES_TU[seccion].titulo}</h1>
      </div>
      {seccion === "perfil" ? (
        <Perfil />
      ) : seccion === "clave" ? (
        <div className="tu-form">
          <FormularioClave conTitulo={false} onListo={() => navegar(base)} />
        </div>
      ) : seccion === "avisos" && (rojo || perfil?.rol === "barbero") ? (
        <AvisosPush para={rojo ? "admin" : "barbero"} />
      ) : (
        <Ajustes seccion={seccion} />
      )}
    </div>
  );
}
