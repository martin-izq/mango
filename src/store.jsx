import React, { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { supabase } from './lib/supabase';

export const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const ULTIMO_ESPACIO = 'mango.espacio';

/** Aplica un evento de realtime sobre una lista local, sin duplicar. */
function aplicar(lista, payload, ordenar) {
  let out;
  if (payload.eventType === 'INSERT') {
    if (lista.some((r) => r.id === payload.new.id)) return lista;
    out = [payload.new, ...lista];
  } else if (payload.eventType === 'UPDATE') {
    out = lista.map((r) => (r.id === payload.new.id ? payload.new : r));
  } else if (payload.eventType === 'DELETE') {
    out = lista.filter((r) => r.id !== payload.old.id);
  } else {
    return lista;
  }
  return ordenar ? [...out].sort(ordenar) : out;
}

const porFecha = (a, b) => new Date(b.occurred_at) - new Date(a.occurred_at);
const porPos = (a, b) => (a.position ?? 0) - (b.position ?? 0);

export function AppProvider({ children }) {
  const [session, setSession] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [perfil, setPerfil] = useState(null);

  const [espacios, setEspacios] = useState([]);
  const [espacioId, setEspacioId] = useState(() => localStorage.getItem(ULTIMO_ESPACIO) || null);
  const [espacio, setEspacio] = useState(null);
  const [miembros, setMiembros] = useState([]);

  const [cuentas, setCuentas] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [presupuestos, setPresupuestos] = useState([]);
  const [movimientos, setMovimientos] = useState([]);

  const [enVivo, setEnVivo] = useState(false);
  const [aviso, setAviso] = useState(null);
  const canalRef = useRef(null);

  const avisar = useCallback((texto, error = false) => {
    setAviso({ texto, error });
    setTimeout(() => setAviso(null), error ? 4200 : 2200);
  }, []);

  const fallar = useCallback(
    (e) => {
      console.error(e);
      avisar(e?.message || 'Algo salió mal', true);
      throw e;
    },
    [avisar]
  );

  // ---------- sesión ----------

  useEffect(() => {
    if (!supabase) { setCargando(false); return; }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
      setCargando(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);

  // ---------- perfil y espacios ----------

  const cargarEspacios = useCallback(async () => {
    if (!session) return;
    const { data: mem, error } = await supabase
      .from('space_members')
      .select('space_id, role, pen, spaces(id, name, base_currency, rates, created_by)')
      .eq('user_id', session.user.id);
    if (error) return console.error(error);

    const lista = (mem || []).map((m) => m.spaces).filter(Boolean);
    setEspacios(lista);

    setEspacioId((actual) => {
      if (actual && lista.some((s) => s.id === actual)) return actual;
      return lista[0]?.id ?? null;
    });
  }, [session]);

  useEffect(() => {
    if (!session) {
      setPerfil(null); setEspacios([]); setEspacio(null); setMiembros([]);
      setCuentas([]); setCategorias([]); setPresupuestos([]); setMovimientos([]);
      return;
    }
    supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle()
      .then(({ data }) => setPerfil(data));
    cargarEspacios();
  }, [session, cargarEspacios]);

  useEffect(() => {
    if (espacioId) localStorage.setItem(ULTIMO_ESPACIO, espacioId);
  }, [espacioId]);

  // ---------- datos del espacio ----------

  const cargarDatos = useCallback(async () => {
    if (!espacioId) { setEspacio(null); return; }

    const [sp, mem, ac, cat, bu, tx] = await Promise.all([
      supabase.from('spaces').select('*').eq('id', espacioId).maybeSingle(),
      supabase.from('space_members').select('*').eq('space_id', espacioId),
      supabase.from('accounts').select('*').eq('space_id', espacioId).order('position'),
      supabase.from('categories').select('*').eq('space_id', espacioId).order('position'),
      supabase.from('budgets').select('*').eq('space_id', espacioId),
      supabase.from('transactions').select('*').eq('space_id', espacioId)
        .order('occurred_at', { ascending: false }).limit(5000),
    ]);

    setEspacio(sp.data ?? null);
    setCuentas(ac.data ?? []);
    setCategorias(cat.data ?? []);
    setPresupuestos(bu.data ?? []);
    setMovimientos(tx.data ?? []);

    const socios = mem.data ?? [];
    const ids = socios.map((m) => m.user_id);
    let nombres = {};
    if (ids.length) {
      const { data: perfiles } = await supabase.from('profiles').select('id, display_name').in('id', ids);
      nombres = Object.fromEntries((perfiles || []).map((p) => [p.id, p.display_name]));
    }
    setMiembros(socios.map((m) => ({ ...m, display_name: nombres[m.user_id] || 'Alguien' })));
  }, [espacioId]);

  useEffect(() => { cargarDatos(); }, [cargarDatos]);

  // ---------- tiempo real ----------

  useEffect(() => {
    if (!espacioId || !supabase) return;
    if (canalRef.current) { supabase.removeChannel(canalRef.current); canalRef.current = null; }

    const filtro = `space_id=eq.${espacioId}`;
    const ch = supabase
      .channel(`espacio:${espacioId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions', filter: filtro },
        (p) => setMovimientos((l) => aplicar(l, p, porFecha)))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'accounts', filter: filtro },
        (p) => setCuentas((l) => aplicar(l, p, porPos)))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'categories', filter: filtro },
        (p) => setCategorias((l) => aplicar(l, p, porPos)))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'budgets', filter: filtro },
        (p) => setPresupuestos((l) => aplicar(l, p)))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'spaces', filter: `id=eq.${espacioId}` },
        (p) => p.new && setEspacio(p.new))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'space_members', filter: filtro },
        () => cargarDatos())
      .subscribe((estado) => setEnVivo(estado === 'SUBSCRIBED'));

    canalRef.current = ch;
    return () => { supabase.removeChannel(ch); canalRef.current = null; setEnVivo(false); };
  }, [espacioId, cargarDatos]);

  // Al volver a la app (cambio de pestaña, celular desbloqueado) revalidamos.
  useEffect(() => {
    const onFoco = () => { if (document.visibilityState === 'visible') cargarDatos(); };
    document.addEventListener('visibilitychange', onFoco);
    window.addEventListener('online', onFoco);
    return () => {
      document.removeEventListener('visibilitychange', onFoco);
      window.removeEventListener('online', onFoco);
    };
  }, [cargarDatos]);

  // ---------- acciones ----------

  const api = useMemo(() => {
    const insertar = (tabla, fila, setter, orden) => async () => {
      const { data, error } = await supabase
        .from(tabla).insert({ ...fila, space_id: espacioId }).select().single();
      if (error) fallar(error);
      setter((l) => aplicar(l, { eventType: 'INSERT', new: data }, orden));
      return data;
    };

    const editarCuenta = async (id, cambios) => {
      const { data, error } = await supabase.from('accounts').update(cambios).eq('id', id).select().single();
      if (error) fallar(error);
      setCuentas((l) => aplicar(l, { eventType: 'UPDATE', new: data }, porPos));
    };

    const editarCategoria = async (id, cambios) => {
      const { data, error } = await supabase.from('categories').update(cambios).eq('id', id).select().single();
      if (error) fallar(error);
      setCategorias((l) => aplicar(l, { eventType: 'UPDATE', new: data }, porPos));
    };

    return {
      // sesión
      async entrar(email, password) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) fallar(error);
      },
      async registrarse(email, password, nombre) {
        const { error } = await supabase.auth.signUp({
          email, password, options: { data: { display_name: nombre } },
        });
        if (error) fallar(error);
      },
      async recuperar(email) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
        if (error) fallar(error);
        avisar('Te mandamos un mail para cambiar la contraseña');
      },
      async salir() {
        await supabase.auth.signOut();
        localStorage.removeItem(ULTIMO_ESPACIO);
        setEspacioId(null);
      },
      async guardarNombre(nombre) {
        const { error } = await supabase.from('profiles')
          .update({ display_name: nombre }).eq('id', session.user.id);
        if (error) fallar(error);
        setPerfil((p) => ({ ...p, display_name: nombre }));
        await cargarDatos();
        avisar('Nombre guardado');
      },

      // espacios
      async crearEspacio(nombre, moneda) {
        const { data, error } = await supabase.rpc('create_space', { p_name: nombre, p_currency: moneda });
        if (error) fallar(error);
        await cargarEspacios();
        setEspacioId(data);
        avisar('Espacio creado');
        return data;
      },
      async unirse(codigo) {
        const { data, error } = await supabase.rpc('join_space', { p_code: codigo });
        if (error) fallar(error);
        await cargarEspacios();
        setEspacioId(data);
        avisar('¡Listo, ya están juntos!');
        return data;
      },
      async invitar() {
        const { data, error } = await supabase.rpc('create_invite', { p_space: espacioId });
        if (error) fallar(error);
        return data;
      },
      elegirEspacio: setEspacioId,
      async guardarEspacio(cambios) {
        const { error } = await supabase.from('spaces').update(cambios).eq('id', espacioId);
        if (error) fallar(error);
        setEspacio((s) => ({ ...s, ...cambios }));
        avisar('Guardado');
      },
      async cambiarLapicera(pen) {
        const { error } = await supabase.from('space_members')
          .update({ pen }).eq('space_id', espacioId).eq('user_id', session.user.id);
        if (error) fallar(error);
        await cargarDatos();
      },

      // movimientos
      async agregarMovimiento(m) {
        const fila = await insertar('transactions', m, setMovimientos, porFecha)();
        avisar(m.type === 'income' ? 'Ingreso anotado' : 'Gasto anotado');
        return fila;
      },
      async editarMovimiento(id, cambios) {
        const { data, error } = await supabase.from('transactions')
          .update(cambios).eq('id', id).select().single();
        if (error) fallar(error);
        setMovimientos((l) => aplicar(l, { eventType: 'UPDATE', new: data }, porFecha));
        avisar('Movimiento actualizado');
      },
      async borrarMovimiento(id) {
        const { error } = await supabase.from('transactions').delete().eq('id', id);
        if (error) fallar(error);
        setMovimientos((l) => l.filter((t) => t.id !== id));
        avisar('Movimiento borrado');
      },

      // cuentas
      agregarCuenta: (c) => insertar('accounts', c, setCuentas, porPos)(),
      editarCuenta,
      async borrarCuenta(id) {
        const usada = movimientos.some((m) => m.account_id === id || m.to_account_id === id);
        if (usada) {
          await editarCuenta(id, { archived: true });
          avisar('La cuenta tiene movimientos, así que la archivamos');
          return;
        }
        const { error } = await supabase.from('accounts').delete().eq('id', id);
        if (error) fallar(error);
        setCuentas((l) => l.filter((c) => c.id !== id));
      },

      // categorías
      agregarCategoria: (c) => insertar('categories', c, setCategorias, porPos)(),
      editarCategoria,
      async borrarCategoria(id) {
        const usada = movimientos.some((m) => m.category_id === id);
        if (usada) {
          await editarCategoria(id, { archived: true });
          avisar('La categoría tiene movimientos, así que la archivamos');
          return;
        }
        const { error } = await supabase.from('categories').delete().eq('id', id);
        if (error) fallar(error);
        setCategorias((l) => l.filter((c) => c.id !== id));
      },

      // presupuestos
      async guardarPresupuesto({ id, category_id, amount, currency, period }) {
        if (id) {
          const { data, error } = await supabase.from('budgets')
            .update({ amount, currency, period }).eq('id', id).select().single();
          if (error) fallar(error);
          setPresupuestos((l) => aplicar(l, { eventType: 'UPDATE', new: data }));
        } else {
          const { data, error } = await supabase.from('budgets')
            .upsert({ space_id: espacioId, category_id, amount, currency, period },
                    { onConflict: 'space_id,category_id,period' })
            .select().single();
          if (error) fallar(error);
          setPresupuestos((l) => {
            const sinViejo = l.filter((b) => b.id !== data.id);
            return [...sinViejo, data];
          });
        }
        avisar('Presupuesto guardado');
      },
      async borrarPresupuesto(id) {
        const { error } = await supabase.from('budgets').delete().eq('id', id);
        if (error) fallar(error);
        setPresupuestos((l) => l.filter((b) => b.id !== id));
        avisar('Presupuesto borrado');
      },

      recargar: cargarDatos,
      avisar,
    };
  }, [espacioId, session, movimientos, cargarDatos, cargarEspacios, avisar, fallar]);

  const valor = {
    cargando, session, perfil, espacios, espacio, espacioId, miembros,
    cuentas, categorias, presupuestos, movimientos, enVivo, aviso,
    yo: session?.user?.id,
    miLapicera: miembros.find((m) => m.user_id === session?.user?.id)?.pen || 'azul',
    ...api,
  };

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}
