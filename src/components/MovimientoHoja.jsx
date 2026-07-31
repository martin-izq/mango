import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../store';
import { Hoja, Campo } from './ui';
import { leerMonto, plata, hoyISO, formatear } from '../lib/money';

const TIPOS = [
  { value: 'expense', label: 'Gasto' },
  { value: 'income', label: 'Ingreso' },
  { value: 'transfer', label: 'Entre cuentas' },
];

export default function MovimientoHoja({ movimiento, onCerrar }) {
  const { cuentas, categorias, agregarMovimiento, editarMovimiento, borrarMovimiento } = useApp();
  const editando = Boolean(movimiento?.id);

  const activas = useMemo(() => cuentas.filter((c) => !c.archived), [cuentas]);

  const [tipo, setTipo] = useState(movimiento?.type || 'expense');
  const [monto, setMonto] = useState(movimiento ? formatear(Number(movimiento.amount)) : '');
  const [cuenta, setCuenta] = useState(movimiento?.account_id || activas[0]?.id || '');
  const [destino, setDestino] = useState(movimiento?.to_account_id || '');
  const [montoDestino, setMontoDestino] = useState(
    movimiento?.to_amount != null ? formatear(Number(movimiento.to_amount)) : ''
  );
  const [categoria, setCategoria] = useState(movimiento?.category_id || '');
  const [titulo, setTitulo] = useState(movimiento?.title || '');
  const [notas, setNotas] = useState(movimiento?.notes || '');
  const [cuando, setCuando] = useState(
    movimiento ? new Date(movimiento.occurred_at).toISOString().slice(0, 16) : hoyISO()
  );
  const [pendiente, setPendiente] = useState(movimiento ? movimiento.paid === false : false);
  const [detalle, setDetalle] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const cuentaSel = activas.find((c) => c.id === cuenta);
  const destinoSel = activas.find((c) => c.id === destino);
  const distintaMoneda = tipo === 'transfer' && cuentaSel && destinoSel && cuentaSel.currency !== destinoSel.currency;

  const cats = useMemo(
    () => categorias.filter((c) => !c.archived && c.kind === (tipo === 'income' ? 'income' : 'expense')),
    [categorias, tipo]
  );

  useEffect(() => {
    if (tipo !== 'transfer' && categoria && !cats.some((c) => c.id === categoria)) setCategoria('');
  }, [tipo, cats, categoria]);

  const valor = leerMonto(monto);
  const valido = Number.isFinite(valor) && valor > 0 && cuenta && (tipo !== 'transfer' || (destino && destino !== cuenta));

  async function guardar(e) {
    e.preventDefault();
    if (!valido) return;
    setOcupado(true);
    const fila = {
      type: tipo,
      amount: valor,
      account_id: cuenta,
      to_account_id: tipo === 'transfer' ? destino : null,
      to_amount: distintaMoneda && leerMonto(montoDestino) > 0 ? leerMonto(montoDestino) : null,
      category_id: tipo === 'transfer' ? null : categoria || null,
      title: titulo.trim() || null,
      notes: notas.trim() || null,
      occurred_at: new Date(cuando).toISOString(),
      paid: !pendiente,
      due_at: pendiente ? new Date(cuando).toISOString() : null,
    };
    try {
      if (editando) await editarMovimiento(movimiento.id, fila);
      else await agregarMovimiento(fila);
      onCerrar();
    } catch { setOcupado(false); }
  }

  async function borrar() {
    if (!confirm('¿Borrar este movimiento?')) return;
    try { await borrarMovimiento(movimiento.id); onCerrar(); } catch {}
  }

  return (
    <Hoja onCerrar={onCerrar} titulo={editando ? 'Editar movimiento' : 'Anotar movimiento'}>
      <form onSubmit={guardar}>
        <div className="chips center" style={{ justifyContent: 'center' }}>
          {TIPOS.map((t) => (
            <button key={t.value} type="button" className="chip"
                    aria-pressed={tipo === t.value} onClick={() => setTipo(t.value)}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="center" style={{ margin: '18px 0 4px' }}>
          <div className="eyebrow">{cuentaSel?.currency || ''}</div>
          <input
            className="amount-in num"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            inputMode="decimal"
            placeholder="0,00"
            autoFocus={!editando}
            aria-label="Monto"
          />
          {/[+\-*/]/.test(monto.slice(1)) && Number.isFinite(valor) && (
            <div className="eyebrow">= {plata(valor, cuentaSel?.currency)}</div>
          )}
        </div>

        {tipo !== 'transfer' && (
          <div style={{ margin: '14px 0 18px' }}>
            <div className="eyebrow mb-8">Categoría</div>
            <div className="chips">
              {cats.map((c) => (
                <button key={c.id} type="button" className="chip"
                        aria-pressed={categoria === c.id}
                        onClick={() => setCategoria(categoria === c.id ? '' : c.id)}>
                  {c.emoji} {c.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <Campo etiqueta={tipo === 'transfer' ? 'Sale de' : 'Cuenta'}>
          <select className="input" value={cuenta} onChange={(e) => setCuenta(e.target.value)}>
            {activas.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.currency}</option>)}
          </select>
        </Campo>

        {tipo === 'transfer' && (
          <>
            <Campo etiqueta="Entra en">
              <select className="input" value={destino} onChange={(e) => setDestino(e.target.value)}>
                <option value="">Elegí una cuenta</option>
                {activas.filter((c) => c.id !== cuenta)
                  .map((c) => <option key={c.id} value={c.id}>{c.name} · {c.currency}</option>)}
              </select>
            </Campo>
            {distintaMoneda && (
              <Campo etiqueta={`Cuánto entra en ${destinoSel.currency}`}>
                <input className="input num-in" value={montoDestino} inputMode="decimal"
                       onChange={(e) => setMontoDestino(e.target.value)} placeholder="0,00" />
              </Campo>
            )}
          </>
        )}

        <Campo etiqueta="Detalle (opcional)">
          <input className="input" value={titulo} onChange={(e) => setTitulo(e.target.value)}
                 placeholder={tipo === 'income' ? 'Sueldo de julio' : 'Súper del sábado'} />
        </Campo>

        {!detalle ? (
          <button type="button" className="btn quiet sm" onClick={() => setDetalle(true)}>
            Fecha y notas
          </button>
        ) : (
          <>
            <Campo etiqueta="Cuándo">
              <input className="input" type="datetime-local" value={cuando}
                     onChange={(e) => setCuando(e.target.value)} />
            </Campo>
            <Campo etiqueta="Notas">
              <textarea className="input" rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} />
            </Campo>
            <label className="row gap-8" style={{ marginBottom: 14 }}>
              <input type="checkbox" checked={pendiente} onChange={(e) => setPendiente(e.target.checked)} />
              <span style={{ fontSize: 14 }}>Todavía no se pagó (queda planificado)</span>
            </label>
          </>
        )}

        <div className="row gap-8 mt-16">
          {editando && <button type="button" className="btn danger" onClick={borrar}>Borrar</button>}
          <button className="btn grow" disabled={!valido || ocupado}>
            {ocupado ? 'Guardando…' : editando ? 'Guardar cambios' : 'Anotar'}
          </button>
        </div>
      </form>
    </Hoja>
  );
}
