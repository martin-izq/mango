import React, { useMemo, useState } from 'react';
import { useApp } from '../store';
import { Vacio } from '../components/ui';
import {
  rango, totales, gastoPorCategoria, gastoPorPersona, plata, aCSV, bajarArchivo,
  MESES, MESES_CORTO, aBase, enRango,
} from '../lib/money';

const PALETA = ['#23409A', '#B3372C', '#2F6B4B', '#8A6D1F', '#5C4B8A', '#1F6F7A', '#9A5B23', '#4A5A52'];

export default function Reportes() {
  const { espacio, cuentas, categorias, movimientos, miembros, yo } = useApp();
  const base = espacio?.base_currency || 'ARS';
  const hoy = new Date();

  const [anio, setAnio] = useState(hoy.getFullYear());
  const [mes, setMes] = useState(hoy.getMonth()); // null = año entero
  const [tipo, setTipo] = useState('expense');

  const anios = useMemo(() => {
    const s = new Set(movimientos.map((m) => new Date(m.occurred_at).getFullYear()));
    s.add(hoy.getFullYear());
    return [...s].sort((a, b) => b - a);
  }, [movimientos]);

  const [desde, hasta] = rango(anio, mes);
  const t = useMemo(() => totales(movimientos, cuentas, espacio, desde, hasta),
    [movimientos, cuentas, espacio, desde, hasta]);

  const porCat = useMemo(
    () => gastoPorCategoria(movimientos, cuentas, espacio, desde, hasta, tipo),
    [movimientos, cuentas, espacio, desde, hasta, tipo]
  );

  const catById = Object.fromEntries(categorias.map((c) => [c.id, c]));
  const filas = useMemo(() => {
    const total = Object.values(porCat).reduce((a, b) => a + b, 0);
    return Object.entries(porCat)
      .map(([id, v], i) => ({
        id,
        nombre: id === 'sin' ? 'Sin categoría' : catById[id]?.name || 'Categoría borrada',
        emoji: id === 'sin' ? '·' : catById[id]?.emoji || '',
        valor: v,
        parte: total > 0 ? v / total : 0,
      }))
      .sort((a, b) => b.valor - a.valor)
      .map((f, i) => ({ ...f, color: PALETA[i % PALETA.length] }));
  }, [porCat, catById]);

  const porPersona = useMemo(
    () => gastoPorPersona(movimientos, cuentas, espacio, desde, hasta),
    [movimientos, cuentas, espacio, desde, hasta]
  );

  // Tendencia: los 12 meses del año elegido
  const tendencia = useMemo(() => {
    const cur = Object.fromEntries(cuentas.map((c) => [c.id, c.currency]));
    const g = Array(12).fill(0);
    const i = Array(12).fill(0);
    for (const m of movimientos) {
      if (m.paid === false || m.type === 'transfer') continue;
      const d = new Date(m.occurred_at);
      if (d.getFullYear() !== anio) continue;
      const v = aBase(Number(m.amount), cur[m.account_id], espacio);
      if (m.type === 'income') i[d.getMonth()] += v; else g[d.getMonth()] += v;
    }
    return { gastos: g, ingresos: i };
  }, [movimientos, cuentas, espacio, anio]);

  const enRangoLista = movimientos.filter((m) => enRango(m.occurred_at, desde, hasta));

  function exportar() {
    const nombre = mes == null ? `mango-${anio}.csv` : `mango-${anio}-${String(mes + 1).padStart(2, '0')}.csv`;
    bajarArchivo(nombre, aCSV(enRangoLista, { cuentas, categorias, miembros }));
  }

  const periodo = mes == null ? `${anio}` : `${MESES[mes]} ${anio}`;

  return (
    <div className="screen">
      <div className="between mb-12">
        <h1>Reportes</h1>
        <button className="btn quiet sm" onClick={exportar}>Bajar CSV</button>
      </div>

      <div className="row gap-8 mb-12">
        <select className="input" value={anio} onChange={(e) => setAnio(Number(e.target.value))}>
          {anios.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <select className="input" value={mes == null ? 'anio' : mes}
                onChange={(e) => setMes(e.target.value === 'anio' ? null : Number(e.target.value))}>
          <option value="anio">Todo el año</option>
          {MESES.map((m, i) => <option key={m} value={i}>{m}</option>)}
        </select>
      </div>

      <div className="duo">
        <div>
          <div className="eyebrow">Entró</div>
          <div className="v" style={{ color: 'var(--verde)' }}>{plata(t.ingresos, base, { decimales: 0 })}</div>
        </div>
        <div>
          <div className="eyebrow">Salió</div>
          <div className="v">{plata(t.gastos, base, { decimales: 0 })}</div>
        </div>
      </div>
      <div className="card mt-8">
        <div className="between">
          <span className="eyebrow">Quedó en el bolsillo</span>
          <span className="monto" style={{ fontSize: 17, color: t.neto >= 0 ? 'var(--verde)' : 'var(--rojo)' }}>
            {t.neto >= 0 ? '+' : '−'}{plata(Math.abs(t.neto), base, { decimales: 0 })}
          </span>
        </div>
      </div>

      <div className="two-col mt-24">
        <section>
          <div className="section-head">
            <h2>En qué se fue</h2>
            <div className="chips">
              <button className="chip" aria-pressed={tipo === 'expense'} onClick={() => setTipo('expense')}>Gastos</button>
              <button className="chip" aria-pressed={tipo === 'income'} onClick={() => setTipo('income')}>Ingresos</button>
            </div>
          </div>

          {filas.length === 0 ? (
            <Vacio titulo={`Sin datos en ${periodo}`} texto="Elegí otro período." />
          ) : (
            <>
              <div className="row" style={{ justifyContent: 'center', padding: '16px 0' }}>
                <Torta filas={filas} />
              </div>
              {filas.map((f) => (
                <div key={f.id} className="renglon" style={{ paddingLeft: 0 }}>
                  <span style={{ width: 9, height: 9, borderRadius: 2, background: f.color, flexShrink: 0 }} />
                  <span className="concepto">
                    <b>{f.emoji} {f.nombre}</b>
                    <span className="meta">{(f.parte * 100).toFixed(1)}%</span>
                  </span>
                  <span className="leader" />
                  <span className="monto">{plata(f.valor, base, { decimales: 0 })}</span>
                </div>
              ))}
            </>
          )}
        </section>

        <section>
          <div className="section-head">
            <h2>Mes a mes</h2>
            <span className="eyebrow">{anio}</span>
          </div>
          <Columnas datos={tendencia} base={base} activo={mes} onElegir={setMes} />

          {miembros.length > 1 && (
            <>
              <div className="section-head mt-24">
                <h2>Aporte de cada uno</h2>
                <span className="eyebrow">{periodo}</span>
              </div>
              {miembros.map((m) => {
                const d = porPersona[m.user_id] || { gastos: 0, ingresos: 0 };
                return (
                  <div key={m.user_id} className="renglon" style={{ paddingLeft: 11 }}>
                    <span className={`pen ${m.pen === 'rojo' ? 'rojo' : ''}`} />
                    <span className="concepto">
                      <b>{m.user_id === yo ? 'Vos' : m.display_name}</b>
                      <span className="meta">puso {plata(d.ingresos, base, { decimales: 0 })}</span>
                    </span>
                    <span className="leader" />
                    <span className="monto">{plata(d.gastos, base, { decimales: 0 })}</span>
                  </div>
                );
              })}
              <p className="faint" style={{ fontSize: 12.5 }}>
                La columna de la derecha es lo que gastó cada uno; abajo del nombre, lo que ingresó.
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

/* ---------- torta (SVG a mano, sin librerías) ---------- */

function Torta({ filas, tamano = 168 }) {
  const r = tamano / 2;
  const grosor = 26;
  let acum = 0;

  const arco = (parte) => {
    const inicio = acum * 2 * Math.PI - Math.PI / 2;
    acum += parte;
    const fin = acum * 2 * Math.PI - Math.PI / 2;
    const rr = r - grosor / 2;
    const x1 = r + rr * Math.cos(inicio), y1 = r + rr * Math.sin(inicio);
    const x2 = r + rr * Math.cos(fin), y2 = r + rr * Math.sin(fin);
    const grande = parte > 0.5 ? 1 : 0;
    return `M ${x1} ${y1} A ${rr} ${rr} 0 ${grande} 1 ${x2} ${y2}`;
  };

  return (
    <svg width={tamano} height={tamano} viewBox={`0 0 ${tamano} ${tamano}`} role="img" aria-label="Reparto por categoría">
      <circle cx={r} cy={r} r={r - grosor / 2} fill="none" stroke="var(--card-2)" strokeWidth={grosor} />
      {filas.filter((f) => f.parte > 0.002).map((f) => (
        <path key={f.id} d={arco(f.parte)} fill="none" stroke={f.color} strokeWidth={grosor} />
      ))}
      <text x={r} y={r - 2} textAnchor="middle" fontFamily="var(--mono)" fontSize="11"
            fill="var(--faint)" letterSpacing="1.4">CATEGORÍAS</text>
      <text x={r} y={r + 20} textAnchor="middle" fontFamily="var(--disp)" fontSize="24"
            fontWeight="700" fill="var(--ink)">{filas.length}</text>
    </svg>
  );
}

/* ---------- columnas mes a mes ---------- */

function Columnas({ datos, base, activo, onElegir }) {
  const max = Math.max(...datos.gastos, ...datos.ingresos, 1);
  const alto = 132;

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: alto, marginTop: 10 }}>
        {datos.gastos.map((g, i) => {
          const ing = datos.ingresos[i];
          const sel = activo === i;
          return (
            <button
              key={i}
              type="button"
              onClick={() => onElegir(i)}
              title={`${MESES[i]}: salió ${plata(g, base, { decimales: 0 })}`}
              style={{
                flex: 1, height: '100%', display: 'flex', alignItems: 'flex-end', gap: 1,
                background: sel ? 'var(--card-2)' : 'none', border: 0, padding: 0, borderRadius: 2,
              }}
            >
              <span style={{
                flex: 1, height: `${(g / max) * 100}%`, minHeight: g > 0 ? 2 : 0,
                background: 'var(--ink)', borderRadius: '2px 2px 0 0',
              }} />
              <span style={{
                flex: 1, height: `${(ing / max) * 100}%`, minHeight: ing > 0 ? 2 : 0,
                background: 'var(--verde)', opacity: .55, borderRadius: '2px 2px 0 0',
              }} />
            </button>
          );
        })}
      </div>
      <div style={{ display: 'flex', gap: 3, marginTop: 5 }}>
        {MESES_CORTO.map((m, i) => (
          <span key={m} className="eyebrow" style={{
            flex: 1, textAlign: 'center', fontSize: 9,
            color: activo === i ? 'var(--ink)' : 'var(--faint)',
          }}>{m.slice(0, 1)}</span>
        ))}
      </div>
      <div className="row gap-12 mt-8">
        <span className="eyebrow row gap-6">
          <span style={{ width: 8, height: 8, background: 'var(--ink)', borderRadius: 2 }} /> salió
        </span>
        <span className="eyebrow row gap-6">
          <span style={{ width: 8, height: 8, background: 'var(--verde)', opacity: .55, borderRadius: 2 }} /> entró
        </span>
      </div>
    </div>
  );
}
