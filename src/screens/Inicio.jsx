import React, { useMemo } from 'react';
import { useApp } from '../store';
import { Cifra, Renglon, Barra, Vacio } from '../components/ui';
import {
  patrimonio, totales, rango, estadoPresupuestos, plata, diaEtiqueta,
  gastoPorPersona, MESES,
} from '../lib/money';

export default function Inicio({ ir, abrirMovimiento }) {
  const {
    espacio, cuentas, categorias, presupuestos, movimientos, miembros, yo,
  } = useApp();

  const base = espacio?.base_currency || 'ARS';
  const hoy = new Date();
  const [desde, hasta] = rango(hoy.getFullYear(), hoy.getMonth());

  const total = useMemo(() => patrimonio(cuentas, movimientos, espacio), [cuentas, movimientos, espacio]);
  const mes = useMemo(() => totales(movimientos, cuentas, espacio, desde, hasta),
    [movimientos, cuentas, espacio, desde, hasta]);

  const apretados = useMemo(
    () => estadoPresupuestos(presupuestos, movimientos, cuentas, categorias, espacio, hoy)
      .filter((b) => b.period === 'monthly')
      .slice(0, 3),
    [presupuestos, movimientos, cuentas, categorias, espacio]
  );

  const porPersona = useMemo(
    () => gastoPorPersona(movimientos, cuentas, espacio, desde, hasta),
    [movimientos, cuentas, espacio, desde, hasta]
  );

  const catById = Object.fromEntries(categorias.map((c) => [c.id, c]));
  const ctaById = Object.fromEntries(cuentas.map((c) => [c.id, c]));
  const memById = Object.fromEntries(miembros.map((m) => [m.user_id, m]));

  const ultimos = movimientos.filter((m) => m.paid !== false).slice(0, 8);

  return (
    <div className="screen">
      <div className="balance">
        <div className="eyebrow">Tienen en total</div>
        <Cifra valor={total} moneda={base} />
        <div className="duo">
          <div>
            <div className="eyebrow">Entró en {MESES[hoy.getMonth()]}</div>
            <div className="v" style={{ color: 'var(--verde)' }}>{plata(mes.ingresos, base)}</div>
          </div>
          <div>
            <div className="eyebrow">Salió</div>
            <div className="v">{plata(mes.gastos, base)}</div>
          </div>
        </div>
      </div>

      {miembros.length > 1 && (
        <section>
          <div className="section-head">
            <h2>Quién puso qué</h2>
            <span className="eyebrow">este mes</span>
          </div>
          {miembros.map((m) => {
            const d = porPersona[m.user_id] || { gastos: 0, ingresos: 0 };
            const totalGastos = Object.values(porPersona).reduce((t, x) => t + x.gastos, 0);
            const parte = totalGastos > 0 ? d.gastos / totalGastos : 0;
            return (
              <div key={m.user_id} style={{ padding: '11px 0', borderBottom: '1px solid var(--rule)' }}>
                <div className="between mb-8">
                  <span className="row gap-8">
                    <span style={{
                      width: 3, height: 15, borderRadius: 2,
                      background: m.pen === 'rojo' ? 'var(--rojo)' : 'var(--azul)',
                    }} />
                    <b style={{ fontWeight: 600 }}>{m.user_id === yo ? 'Vos' : m.display_name}</b>
                  </span>
                  <span className="monto">{plata(d.gastos, base)}</span>
                </div>
                <Barra pct={parte} />
              </div>
            );
          })}
        </section>
      )}

      {apretados.length > 0 && (
        <section>
          <div className="section-head">
            <h2>Presupuestos</h2>
            <button className="btn quiet sm" onClick={() => ir('presupuestos')}>Ver todos</button>
          </div>
          {apretados.map((b) => (
            <div key={b.id} style={{ padding: '12px 0', borderBottom: '1px solid var(--rule)' }}>
              <div className="between mb-8">
                <span>{b.categoria?.emoji} {b.categoria?.name || 'Sin categoría'}</span>
                <span className="monto faint" style={{ fontSize: 12.5 }}>
                  {plata(b.gastado, base, { decimales: 0 })} de {plata(b.tope, base, { decimales: 0 })}
                </span>
              </div>
              <Barra pct={b.pct} marca={b.pctTiempo} />
            </div>
          ))}
        </section>
      )}

      <section>
        <div className="section-head">
          <h2>Últimos movimientos</h2>
          <button className="btn quiet sm" onClick={() => ir('movimientos')}>Ver todos</button>
        </div>

        {ultimos.length === 0 ? (
          <Vacio
            titulo="Todavía no hay nada anotado"
            texto="Tocá el botón de abajo a la derecha y anotá el primer gasto."
          />
        ) : (
          ultimos.map((m) => {
            const cta = ctaById[m.account_id];
            const cat = catById[m.category_id];
            const quien = memById[m.created_by];
            return (
              <Renglon
                key={m.id}
                pen={quien?.pen}
                titulo={m.title || (m.type === 'transfer'
                  ? `→ ${ctaById[m.to_account_id]?.name || 'otra cuenta'}`
                  : cat ? `${cat.emoji} ${cat.name}` : 'Sin categoría')}
                meta={`${diaEtiqueta(m.occurred_at)} · ${cta?.name || ''}`}
                monto={Number(m.amount)}
                moneda={cta?.currency || 'ARS'}
                tipo={m.type}
                onClick={() => abrirMovimiento(m)}
              />
            );
          })
        )}
      </section>
    </div>
  );
}
