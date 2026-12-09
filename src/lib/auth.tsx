import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { limpiarCache } from "./consultas";
import type { BarberiaInfo, Perfil } from "./types";

const CAMPOS = "id,barberia_id,rol,nombre,iniciales,correo,telefono,comision_pct,activo,atiende";

type Contexto = {
  cargando: boolean;
  sesion: Session | null;
  /** null si no hay sesión, o si el usuario existe pero no es personal activo */
  perfil: Perfil | null;
  /** true si es administrador de Fade Studio (no pertenece a ninguna barbería) */
  esAdmin: boolean;
  /** barbería del personal (con su estado de suscripción); null para el superadmin */
  barberia: BarberiaInfo | null;
  iniciarSesion: (correo: string, clave: string) => Promise<string>;
  cerrarSesion: () => Promise<void>;
};

const Auth = createContext<Contexto | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<Session | null>(null);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [esAdmin, setEsAdmin] = useState(false);
  const [barberia, setBarberia] = useState<BarberiaInfo | null>(null);
  const [cargando, setCargando] = useState(true);

  /** Lee quién es la persona de la sesión, sin tocar el estado. */
  const leer = useCallback(async (s: Session) => {
    const [{ data }, { data: admin }] = await Promise.all([
      supabase.from("perfiles").select(CAMPOS).eq("id", s.user.id).maybeSingle(),
      supabase.rpc("soy_superadmin"),
    ]);
    const p = data as Perfil | null;
    const activo = p && p.activo ? p : null;
    let info: BarberiaInfo | null = null;
    if (activo) {
      const r = await supabase.rpc("mi_barberia_info");
      info = (r.data as BarberiaInfo | null) ?? null;
    }
    return { perfil: activo, esAdmin: admin === true, barberia: info };
  }, []);

  const aplicar = useCallback((r: { perfil: Perfil | null; esAdmin: boolean; barberia: BarberiaInfo | null } | null) => {
    // Si no cambió nada (renovación de la sesión), se conserva el mismo objeto y ninguna pantalla se recarga.
    const mantener = <T,>(nuevo: T) => (antes: T) => (JSON.stringify(antes) === JSON.stringify(nuevo) ? antes : nuevo);
    setPerfil(mantener<Perfil | null>(r?.perfil ?? null));
    setEsAdmin(r?.esAdmin ?? false);
    setBarberia(mantener<BarberiaInfo | null>(r?.barberia ?? null));
  }, []);

  // Al cambiar de cuenta (o salir) se borra todo lo guardado de la anterior.
  const cuenta = useRef<string | null>(null);
  const anotarCuenta = useCallback((id: string | null) => {
    if (cuenta.current && cuenta.current !== id) limpiarCache();
    cuenta.current = id;
  }, []);

  const cargarPerfil = useCallback(
    async (s: Session | null) => {
      aplicar(s ? await leer(s) : null);
    },
    [leer, aplicar],
  );

  // Mientras se inicia sesión a mano, el aviso automático de Supabase no debe adelantarse.
  const entrando = useRef(false);

  useEffect(() => {
    let vivo = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!vivo) return;
      anotarCuenta(data.session?.user.id ?? null);
      setSesion(data.session);
      await cargarPerfil(data.session);
      if (vivo) setCargando(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_evento, s) => {
      if (entrando.current) return;
      anotarCuenta(s?.user.id ?? null);
      setSesion(s);
      // Se difiere para no llamar a Supabase dentro de su propio callback.
      window.setTimeout(() => {
        void cargarPerfil(s);
      }, 0);
    });
    return () => {
      vivo = false;
      sub.subscription.unsubscribe();
    };
  }, [cargarPerfil, anotarCuenta]);

  const iniciarSesion = useCallback(
    async (correo: string, clave: string): Promise<string> => {
      entrando.current = true;
      try {
        const { data, error } = await supabase.auth.signInWithPassword({ email: correo.trim(), password: clave });
        if (error || !data.session) {
          return error?.message.toLowerCase().includes("invalid")
            ? "Correo o clave incorrectos."
            : "No pudimos iniciar sesión. Intenta de nuevo.";
        }
        anotarCuenta(data.session.user.id);
        const r = await leer(data.session);
        setSesion(data.session);
        aplicar(r);
        return "";
      } finally {
        entrando.current = false;
      }
    },
    [leer, aplicar, anotarCuenta],
  );

  const cerrarSesion = useCallback(async () => {
    await supabase.auth.signOut();
    setSesion(null);
    setPerfil(null);
    setEsAdmin(false);
    setBarberia(null);
    anotarCuenta(null);
  }, [anotarCuenta]);

  const valor = useMemo(
    () => ({ cargando, sesion, perfil, esAdmin, barberia, iniciarSesion, cerrarSesion }),
    [cargando, sesion, perfil, esAdmin, barberia, iniciarSesion, cerrarSesion],
  );
  return <Auth.Provider value={valor}>{children}</Auth.Provider>;
}

export function useAuth(): Contexto {
  const c = useContext(Auth);
  if (!c) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return c;
}
