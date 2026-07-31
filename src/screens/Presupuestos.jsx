import React, { useMemo, useState } from 'react';
import { useApp } from '../store';
import { Barra, Hoja, Campo, Vacio } from '../components/ui';
import { estadoPresupuestos, plata, leerMonto, formatear, MONEDAS, MESES } from '../lib/money';

export default function Presupuestos() {
  const { espacio, cuentas, categorias, presupuestos, movimientos } = useApp();
  const base = espacio?.base_currency || 'ARS';
  const hoy = new Date();
  const [editando, setEditando] = useState(null); // {id?, category_id}

  const estado = useMemo(
    () => estadoPresupuestos(presupuestos, movimientos, cuentas, categorias, espacio, hoy),
    [presupuestos, movimientos, cuentas, categorias, espacio]
  );

  const mensuales = estado.filter((b) => b.period === 'monthly');
  const anuales = estado.filter((b) => b.period === 'yearly');

  const conPresupuesto = new Set(presupuestos.map((b) => b.category_id));
  const sinPresupuesto = categorias.filter(
    (c) => !c.archived && c.kind === 'expense' && !conPresupuesto.has(c.id)
  );

  const totalMes = mensuales.reduce((t, b) => t + b.tope, 0);
  const gastadoMes = mensuales.reduce((t, b) => t + b.gastado, 0);

  return (
    <div className="screen">
      <div className="balance" style={{ paddingTop: 8 }}>
        <div className="eyebrow">Presupuesto de {MESES[hoy.getMonth()]}</div>
        <div className="row" style={{ alignItems: 'baseline', gap: 8, marginTop: 4 }}>
          <span style={{ fontFamily: 'var(--disp)', fontWeight: 800, fontSize: 34, letterSpacing: '-0.03em' }}>
            {plata(gastadoMes, base, { decimales: 0 })}
          </span>
          <span className="soft num" style={{ fontSize: 14 }}>de {plata(totalMes, base, { decimales: 0 })}</span>
        </div>
        <div className="mt-8"><Barra pct={totalMes ? gastadoMes / totalMes : 0} marca={estado[0]?.pctTiempo} /></div>
        <p className="faint mt-8" style={{ fontSize: 12.5, margin: '8px 0 0' }}>
          La marquita gris muestra por dónde deberían ir según el día del mes.
        </p>
      </div>

      <section>
        <div className="section-head">
          <h2>Por mes</h2>
          <span className="eyebrow">{mensuales.length}</span>
        </div>

        {mensuales.length === 0 ? (
          <Vacio
            titulo="Sin presupuestos todavía"
            texto="Poné un tope por categoría y el resto se calcula solo."
          />
        ) : (
          mensuales.map((b) => <Fila key={b.id} b={b} base={base} onEditar={() => setEditando(b)} />)
        )}
      </section>

      {anuales.length > 0 && (
        <section>
          <div className="section-head"><h2>Por año</h2><span className="eyebrow">{hoy.getFullYear()}</span></div>
          {anuales.map((b) => <Fila key={b.id} b={b} base={base} onEditar={() => setEditando(b)} />)}
        </section>
      )}

      {sinPresupuesto.length > 0 && (
        <section>
          <div className="section-head"><h2>Todavía sin tope</h2></div>
          <div className="chips mt-8">
            {sinPresupuesto.map((c) => (
              <button key={c.id} type="button" className="chip"
                      onClick={() => setEditando({ category_id: c.id })}>
                + {c.emoji} {c.name}
              </button>
            ))}
          </div>
        </section>
      )}

      {editando && <HojaPresupuesto b={editando} onCerrar={() => setEditando(null)} />}
    </div>
  );
}

function Fila({ b, base, onEditar }) {
  const pasado = b.resta < 0;
  const adelantado = b.pct > b.pctTiempo + 0.12;

  return (
    <button
      type="button"
      onClick={onEditar}
      style={{
        display: 'block', width: '100%', textAlign: 'left', background: 'none',
        border: 0, borderBottom: '1px solid var(--rule)', padding: '14px 0', color: 'inherit',
      }}
    >
      <div className="between mb-8">
        <span style={{ fontWeight: 600 }}>{b.categoria?.emoji} {b.categoria?.name || 'Categoría borrada'}</span>
        <span className="monto" style={{ fontSize: 13 }}>
          {plata(b.gastado, base, { decimales: 0 })}
          <span className="faint"> / {plata(b.tope, base, { decimales: 0 })}</span>
        </span>
      </div>
      <Barra pct={b.pct} marca={b.period === 'monthly' ? b.pctTiempo : b.pctTiempo} />
      <div className="eyebrow mt-8" style={{ color: pasado ? 'var(--rojo)' : adelantado ? 'var(--ink)' : 'var(--faint)' }}>
        {pasado
          ? `Se pasaron ${plata(-b.resta, base, { decimales: 0 })}`
          : adelantado
            ? `Van rápido — quedan ${plata(b.resta, base, { decimales: 0 })}`
            : `Quedan ${plata(b.resta, base, { decimales: 0 })}`}
      </div>
    </button>
  );
}

function HojaPresupuesto({ b, onCerrar }) {
  const { categorias, espacio, guardarPresupuesto, borrarPresupuesto } = useApp();
  const base = espacio?.base_currency || 'ARS';

  const [categoria, setCategoria] = useState(b.category_id || '');
  const [monto, setMonto] = useState(b.amount ? formatear(Number(b.amount)) : '');
  const [moneda, setMoneda] = useState(b.currency || base);
  const [periodo, setPeriodo] = useState(b.period || 'monthly');
  const [ocupado, setOcupado] = useState(false);

  const valor = leerMonto(monto);
  const valido = categoria && Number.isFinite(valor) && valor > 0;

  async function guardar(e) {
    e.preventDefault();
    setOcupado(true);
    try {
      await guardarPresupuesto({
        id: b.id, category_id: categoria, amount: valor, currency: moneda, period: periodo,
      });
      onCerrar();
    } catch { setOcupado(false); }
  }

  return (
    <Hoja onCerrar={onCerrar} titulo="Presupuesto">
      <h2 className="mb-12">{b.id ? 'Editar presupuesto' : 'Nuevo presupuesto'}</h2>
      <form onSubmit={guardar}>
        <Campo etiqueta="Categoría">
          <select className="input" value={categoria} onChange={(e) => setCategoria(e.target.value)} disabled={!!b.id}>
            <option value="">Elegí una</option>
            {categorias.filter((c) => !c.archived && c.kind === 'expense')
              .map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}
          </select>
        </Campo>

        <div className="row gap-8">
          <div className="grow">
            <Campo etiqueta="Tope">
              <input className="input num-in" value={monto} inputMode="decimal"
                     onChange={(e) => setMonto(e.target.value)} placeholder="0,00" autoFocus />
            </Campo>
          </div>
          <div style={{ width: 106 }}>
            <Campo etiqueta="Moneda">
              <select className="input" value={moneda} onChange={(e) => setMoneda(e.target.value)}>
                {MONEDAS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </Campo>
          </div>
        </div>

        <Campo etiqueta="Cada cuánto se reinicia">
          <div className="chips">
            <button type="button" className="chip" aria-pressed={periodo === 'monthly'}
                    onClick={() => setPeriodo('monthly')}>Todos los meses</button>
            <button type="button" className="chip" aria-pressed={periodo === 'yearly'}
                    onClick={() => setPeriodo('yearly')}>Una vez al año</button>
          </div>
        </Campo>

        <div className="row gap-8 mt-16">
          {b.id && (
            <button type="button" className="btn danger"
                    onClick={async () => { await borrarPresupuesto(b.id); onCerrar(); }}>
              Borrar
            </button>
          )}
          <button className="btn grow" disabled={!valido || ocupado}>
            {ocupado ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </form>
    </Hoja>
  );
}
