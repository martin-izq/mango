import React, { useMemo, useState } from 'react';
import { useApp } from '../store';
import { Renglon, Chips, Vacio } from '../components/ui';
import { plata, diaEtiqueta, horaCorta, rango, enRango, aBase, MESES } from '../lib/money';

export default function Movimientos({ abrirMovimiento }) {
  const { espacio, cuentas, categorias, movimientos, miembros, yo } = useApp();
  const base = espacio?.base_currency || 'ARS';

  const hoy = new Date();
  const [anio, setAnio] = useState(hoy.getFullYear());
  const [mes, setMes] = useState(hoy.getMonth());
  const [tipo, setTipo] = useState(null);
  const [quien, setQuien] = useState(null);
  const [cat, setCat] = useState(null);
  const [busca, setBusca] = useState('');

  const ctaById = Object.fromEntries(cuentas.map((c) => [c.id, c]));
  const catById = Object.fromEntries(categorias.map((c) => [c.id, c]));
  const memById = Object.fromEntries(miembros.map((m) => [m.user_id, m]));

  const [desde, hasta] = rango(anio, mes);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return movimientos.filter((m) => {
      if (mes != null && !enRango(m.occurred_at, desde, hasta)) return false;
      if (tipo && m.type !== tipo) return false;
      if (quien && m.created_by !== quien) return false;
      if (cat && m.category_id !== cat) return false;
      if (q) {
        const txt = [
          m.title, m.notes, catById[m.category_id]?.name, ctaById[m.account_id]?.name,
        ].filter(Boolean).join(' ').toLowerCase();
        if (!txt.includes(q)) return false;
      }
      return true;
    });
  }, [movimientos, desde, hasta, mes, tipo, quien, cat, busca, catById, ctaById]);

  const suma = useMemo(() => {
    let ing = 0, gas = 0;
    for (const m of filtrados) {
      if (m.paid === false || m.type === 'transfer') continue;
      const v = aBase(Number(m.amount), ctaById[m.account_id]?.currency, espacio);
      if (m.type === 'income') ing += v; else gas += v;
    }
    return { ing, gas };
  }, [filtrados, ctaById, espacio]);

  // agrupado por día
  const grupos = useMemo(() => {
    const g = [];
    let actual = null;
    for (const m of filtrados) {
      const k = new Date(m.occurred_at).toDateString();
      if (!actual || actual.k !== k) { actual = { k, etiqueta: diaEtiqueta(m.occurred_at), items: [] }; g.push(actual); }
      actual.items.push(m);
    }
    return g;
  }, [filtrados]);

  const anios = useMemo(() => {
    const set = new Set(movimientos.map((m) => new Date(m.occurred_at).getFullYear()));
    set.add(hoy.getFullYear());
    return [...set].sort((a, b) => b - a);
  }, [movimientos]);

  function mover(delta) {
    let m = mes + delta;
    let a = anio;
    if (m < 0) { m = 11; a--; }
    if (m > 11) { m = 0; a++; }
    setMes(m); setAnio(a);
  }

  return (
    <div className="screen">
      <div className="between mb-12">
        <button className="btn quiet sm" onClick={() => mover(-1)} aria-label="Mes anterior">←</button>
        <div className="center">
          <div style={{ fontFamily: 'var(--disp)', fontWeight: 700, fontSize: 18 }}>
            {mes == null ? 'Todo el año' : MESES[mes]}
          </div>
          <select
            className="eyebrow"
            value={anio}
            onChange={(e) => setAnio(Number(e.target.value))}
            style={{ border: 0, background: 'none', textAlign: 'center' }}
          >
            {anios.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <button className="btn quiet sm" onClick={() => mover(1)} aria-label="Mes siguiente">→</button>
      </div>

      <div className="duo mb-12">
        <div>
          <div className="eyebrow">Entró</div>
          <div className="v" style={{ color: 'var(--verde)' }}>{plata(suma.ing, base, { decimales: 0 })}</div>
        </div>
        <div>
          <div className="eyebrow">Salió</div>
          <div className="v">{plata(suma.gas, base, { decimales: 0 })}</div>
        </div>
      </div>

      <input
        className="input mb-12"
        placeholder="Buscar…"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        type="search"
      />

      <div className="stack gap-8 mb-12">
        <Chips
          valor={tipo}
          onChange={(v) => setTipo(tipo === v ? null : v)}
          opciones={[
            { value: 'expense', label: 'Gastos' },
            { value: 'income', label: 'Ingresos' },
            { value: 'transfer', label: 'Entre cuentas' },
          ]}
        />
        {miembros.length > 1 && (
          <Chips
            valor={quien}
            onChange={(v) => setQuien(quien === v ? null : v)}
            opciones={miembros.map((m) => ({
              value: m.user_id,
              label: m.user_id === yo ? 'Vos' : m.display_name,
            }))}
          />
        )}
        <select className="input" value={cat || ''} onChange={(e) => setCat(e.target.value || null)}>
          <option value="">Todas las categorías</option>
          {categorias.filter((c) => !c.archived).map((c) => (
            <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>
          ))}
        </select>
      </div>

      {grupos.length === 0 ? (
        <Vacio titulo="No hay movimientos acá" texto="Probá con otro mes o sacá algún filtro." />
      ) : (
        grupos.map((g) => (
          <section key={g.k} style={{ marginTop: 18 }}>
            <div className="eyebrow" style={{ paddingBottom: 5, borderBottom: '1px solid var(--rule)' }}>
              {g.etiqueta}
            </div>
            {g.items.map((m) => {
              const cta = ctaById[m.account_id];
              const c = catById[m.category_id];
              const p = memById[m.created_by];
              return (
                <Renglon
                  key={m.id}
                  pen={p?.pen}
                  titulo={m.title || (m.type === 'transfer'
                    ? `→ ${ctaById[m.to_account_id]?.name || 'otra cuenta'}`
                    : c ? `${c.emoji} ${c.name}` : 'Sin categoría')}
                  meta={[
                    horaCorta(m.occurred_at),
                    cta?.name,
                    m.title && c ? c.name : null,
                    m.paid === false ? 'planificado' : null,
                  ].filter(Boolean).join(' · ')}
                  monto={Number(m.amount)}
                  moneda={cta?.currency || base}
                  tipo={m.type}
                  onClick={() => abrirMovimiento(m)}
                />
              );
            })}
          </section>
        ))
      )}
    </div>
  );
}
