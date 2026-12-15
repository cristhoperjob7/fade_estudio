import { useEffect } from "react";
import { Navigate, Outlet, Route, Routes, useLocation, useNavigationType } from "react-router-dom";
import { useAuth } from "./lib/auth";
import type { Rol } from "./lib/types";
import { FadeMark } from "./components/FadeLogo";
import Shell from "./components/Shell";
import type { Pestana } from "./components/Shell";
import Home from "./pages/publico/Home";
import Reservar from "./pages/publico/Reservar";
import Privacidad from "./pages/publico/Privacidad";
import Reserva from "./pages/publico/Reserva";
import Login from "./pages/Login";
import Inicio from "./pages/dueno/Inicio";
import Reservas from "./pages/dueno/Reservas";
import Agenda from "./pages/barbero/Agenda";
import Historial from "./pages/Historial";
import Ganancias from "./pages/barbero/Ganancias";
import PlanDueno from "./pages/dueno/Plan";
import AgendaGeneral from "./pages/dueno/AgendaGeneral";
import Equipo from "./pages/dueno/Equipo";
import Tu from "./pages/Tu";
import Reportes from "./pages/dueno/Reportes";
import Recordatorios from "./pages/dueno/Recordatorios";
import Espera from "./pages/dueno/Espera";
import TuSeccion from "./pages/TuSeccion";
import RequiereDatos from "./components/RequiereDatos";
import Landing from "./pages/Landing";
import Vencida from "./pages/Vencida";
import Resumen from "./pages/admin/Resumen";
import Barberias from "./pages/admin/Barberias";
import Solicitudes from "./pages/admin/Solicitudes";
import Planes from "./pages/admin/Planes";
import Descuentos from "./pages/admin/Descuentos";
import Logos from "./pages/admin/Logos";
import Contratar from "./pages/Contratar";
import { SLUG_DEFECTO } from "./lib/publico";

// `barra`: va en la barra inferior del celular (máximo 4). `tu`: la pantalla «Tú», con todo lo demás.
const PESTANAS_DUENO: Pestana[] = [
  { ruta: "/panel/inicio", texto: "Inicio", icono: "home", barra: true },
  { ruta: "/panel/agenda-general", texto: "Agenda", icono: "cal", barra: true },
  { ruta: "/panel/reservas", texto: "Reservas", icono: "receipt", barra: true },
  { ruta: "/panel/espera", texto: "Lista de espera", icono: "hourglass", pro: true },
  { ruta: "/panel/recordatorios", texto: "Recordatorios", icono: "whatsapp", grupo: "clientes", pro: true },
  { ruta: "/panel/tu/pagina", texto: "Mi página", icono: "pagina", grupo: "clientes", pro: true },
  { ruta: "/panel/equipo", texto: "Equipo", icono: "users", barra: true, grupo: "negocio" },
  { ruta: "/panel/reportes", texto: "Reportes", icono: "barras", grupo: "negocio", pro: true },
  { ruta: "/panel/historial", texto: "Historial", icono: "historial", grupo: "negocio" },
  { ruta: "/panel/plan", texto: "Mi plan", icono: "tag", grupo: "abajo" },
  { ruta: "/panel/tu", texto: "Tú", lateral: "Tu cuenta", icono: "user", tu: true },
];
const PESTANAS_GERENTE: Pestana[] = PESTANAS_DUENO.filter((p) => p.ruta !== "/panel/plan");
const PESTANAS_ADMIN: Pestana[] = [
  { ruta: "/admin/resumen", texto: "Resumen", icono: "home", barra: true },
  { ruta: "/admin/barberias", texto: "Barberías", icono: "shop", barra: true },
  { ruta: "/admin/solicitudes", texto: "Solicitudes", icono: "inbox", barra: true },
  { ruta: "/admin/planes", texto: "Planes", icono: "tag", barra: true },
  { ruta: "/admin/descuentos", texto: "Descuentos", icono: "percent" },
  { ruta: "/admin/logos", texto: "Logos", icono: "camera" },
  { ruta: "/admin/tu", texto: "Tú", lateral: "Tu cuenta", icono: "user", tu: true },
];
const PESTANAS_RECEPCION: Pestana[] = [
  { ruta: "/panel/agenda-general", texto: "Agenda", icono: "cal", barra: true },
  { ruta: "/panel/reservas", texto: "Reservas", icono: "receipt", barra: true },
  { ruta: "/panel/recordatorios", texto: "Recordatorios", corto: "Avisos", icono: "whatsapp", barra: true, grupo: "clientes" },
  { ruta: "/panel/espera", texto: "Lista de espera", corto: "Espera", icono: "hourglass", barra: true },
  { ruta: "/panel/historial", texto: "Historial", icono: "historial", grupo: "clientes" },
  { ruta: "/panel/tu", texto: "Tú", lateral: "Tu cuenta", icono: "user", tu: true },
];
const PESTANAS_BARBERO: Pestana[] = [
  { ruta: "/panel/agenda", texto: "Agenda", icono: "cal", barra: true },
  { ruta: "/panel/ganancias", texto: "Mis ganancias", lateral: "Mis ganancias", icono: "cash", barra: true },
  { ruta: "/panel/tu", texto: "Tú", lateral: "Tu cuenta", icono: "user", tu: true },
];

function Cargando() {
  return (
    <div className="splash" role="status" aria-label="Cargando">
      <FadeMark size={72} />
    </div>
  );
}

/** Solo entra quien tiene sesión y un perfil activo. Si la suscripción de su barbería venció, ve el aviso. */
function RequiereSesion() {
  const { cargando, sesion, perfil, esAdmin, barberia } = useAuth();
  if (cargando) return <Cargando />;
  if (!sesion) return <Navigate to="/login" replace />;
  if (!perfil) return <Navigate to={esAdmin ? "/admin" : "/login"} replace />; // el login explica por qué no tiene acceso
  if (barberia && !barberia.vigente) return <Vencida />;
  return <RequiereDatos><Outlet /></RequiereDatos>;
}

/** Solo el superadmin de Fade Studio. */
function RequiereAdmin() {
  const { cargando, sesion, esAdmin } = useAuth();
  if (cargando) return <Cargando />;
  if (!sesion) return <Navigate to="/login" replace />;
  if (!esAdmin) return <Navigate to="/panel" replace />;
  return <RequiereDatos><Outlet /></RequiereDatos>;
}

function RequiereRol({ roles }: { roles: Rol[] }) {
  const { perfil } = useAuth();
  if (!perfil || !roles.includes(perfil.rol)) return <Navigate to="/panel" replace />;
  return <Outlet />;
}

/** Un solo panel para todos; las opciones del menú dependen del perfil. */
function ShellPanel() {
  const { perfil } = useAuth();
  return <Shell pestanas={perfil?.rol === "dueno" ? PESTANAS_DUENO : perfil?.rol === "gerente" ? PESTANAS_GERENTE : perfil?.rol === "recepcion" ? PESTANAS_RECEPCION : PESTANAS_BARBERO} />;
}

function IrAlInicio() {
  const { perfil } = useAuth();
  return <Navigate to={perfil?.rol === "dueno" || perfil?.rol === "gerente" ? "/panel/inicio" : perfil?.rol === "recepcion" ? "/panel/agenda-general" : "/panel/agenda"} replace />;
}

/** Al entrar a otra página pública, se muestra desde arriba (no donde estaba el scroll de la anterior). */
function SubirAlCambiar() {
  const { pathname } = useLocation();
  const tipo = useNavigationType();
  useEffect(() => {
    if (tipo === "POP" || /^\/(panel|admin)(\/|$)/.test(pathname)) return;
    window.scrollTo(0, 0);
  }, [pathname, tipo]);
  return null;
}

export default function App() {
  return (
    <>
    <SubirAlCambiar />
    <Routes>
      <Route path="/" element={SLUG_DEFECTO ? <Home /> : <Landing />} />
      <Route path="/fade-studio" element={<Landing />} />
      <Route path="/contratar" element={<Contratar />} />
      <Route path="/privacidad" element={<Privacidad />} />
      <Route path="/reservar" element={<Reservar />} />
      <Route path="/reserva/:codigo" element={<Reserva />} />
      <Route path="/b/:slug" element={<Home />} />
      <Route path="/b/:slug/reservar" element={<Reservar />} />
      <Route path="/b/:slug/reserva/:codigo" element={<Reserva />} />
      <Route path="/login" element={<Login />} />

      <Route path="/admin" element={<RequiereAdmin />}>
        <Route index element={<Navigate to="resumen" replace />} />
        <Route element={<Shell pestanas={PESTANAS_ADMIN} />}>
          <Route path="resumen" element={<Resumen />} />
          <Route path="barberias" element={<Barberias />} />
          <Route path="solicitudes" element={<Solicitudes />} />
          <Route path="planes" element={<Planes />} />
          <Route path="descuentos" element={<Descuentos />} />
          <Route path="logos" element={<Logos />} />
          <Route path="tu" element={<Tu />} />
          <Route path="tu/:seccion" element={<TuSeccion />} />
          <Route path="perfil" element={<Navigate to="/admin/tu/perfil" replace />} />
        </Route>
      </Route>

      <Route path="/panel" element={<RequiereSesion />}>
        <Route index element={<IrAlInicio />} />

        <Route element={<ShellPanel />}>
          <Route path="tu" element={<Tu />} />
          <Route path="tu/:seccion" element={<TuSeccion />} />
          <Route path="perfil" element={<Navigate to="/panel/tu/perfil" replace />} />

          <Route element={<RequiereRol roles={["dueno", "gerente", "recepcion"]} />}>
            <Route path="historial" element={<Historial />} />
            <Route path="agenda-general" element={<AgendaGeneral />} />
            <Route path="reservas" element={<Reservas />} />
            <Route path="recordatorios" element={<Recordatorios />} />
            <Route path="espera" element={<Espera />} />
          </Route>

          <Route element={<RequiereRol roles={["dueno", "gerente"]} />}>
            <Route path="inicio" element={<Inicio />} />
            <Route path="reportes" element={<Reportes />} />
            <Route path="equipo" element={<Equipo />} />
          </Route>

          <Route element={<RequiereRol roles={["dueno"]} />}>
            <Route path="plan" element={<PlanDueno />} />
            <Route path="ajustes" element={<Navigate to="/panel/tu" replace />} />
          </Route>

          <Route element={<RequiereRol roles={["barbero"]} />}>
            <Route path="agenda" element={<Agenda />} />
            <Route path="ganancias" element={<Ganancias />} />
            <Route path="cuenta" element={<Navigate to="/panel/tu/perfil" replace />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  );
}
