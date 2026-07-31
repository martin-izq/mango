import React, { useMemo, useState } from 'react';
import { useApp } from '../store';
import { Hoja, Campo, Renglon } from '../components/ui';
import { saldosPorCuenta, plata, MONEDAS, leerMonto, formatear } from '../lib/money';

const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const estaInstalada = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;

export default function Ajustes({ promptInstall, onInstall }) {
  const {
    espacio, espacios, cuentas, categorias, movimientos, miembros, yo, perfil,
    invitar, salir, guardarEspacio, elegirEspacio, guardarNombre, cambiarLapicera, avisar,
  } = useApp();

  const base = espacio?.base_currency || 'ARS';
  const [hoja, setHoja] = useState(null);
  const [codigo, setCodigo] = useState(null);
  const saldos = useMemo(() => saldosPorCuenta(cuentas, movimientos), [cuentas, movimientos]);

  const monedasEnUso = useMemo(
    () => [...new Set(cuentas.map((c) => c.currency))].filter((m) => m !== base),
    [cuentas, base]
  );

  async function generarCodigo() {
    try {
      const c = await invitar();
      setCodigo(c);
    } catch {}
  }

  async function copiar(texto) {
    try {
      await navigator.clipboard.writeText(texto);
      avisar('Copiado');
    } catch {
      avisar('Copialo a mano: ' + texto, true);
    }
  }

  return (
    <div className="screen">
      <h1 className="mb-12">Ajustes</h1>

      <section>
        <div className="section-head"><h2>Quiénes anotan acá</h2></div>
        {miembros.map((m) => (
          <div key={m.user_id} className="renglon">
            <span className={`pen ${m.pen === 'rojo' ? 'rojo' : ''}`} />
            <span className="concepto">
              <b>{m.display_name}{m.user_id === yo ? ' (vos)' : ''}</b>
              <span className="meta">lapicera {m.pen} · {m.role === 'owner' ? 'creó el espacio' : 'miembro'}</span>
            </span>
            <span className="leader" />
            {m.user_id === yo && (
              <button className="btn quiet sm"
                      onClick={() => cambiarLapicera(m.pen === 'azul' ? 'rojo' : 'azul')}>
                Cambiar color
              </button>
            )}
          </div>
        ))}

        {codigo ? (
          <div className="card mt-16">
            <div className="eyebrow">Código de invitación</div>
            <div className="num" style={{ fontSize: 27, letterSpacing: '.16em', margin: '8px 0 4px' }}>{codigo}</div>
            <p className="faint" style={{ fontSize: 12.5, margin: '0 0 12px' }}>
              Sirve una sola vez y vence en 14 días.
            </p>
            <div className="row gap-8">
              <button className="btn sm" onClick={() => copiar(codigo)}>Copiar</button>
              <button className="btn quiet sm" onClick={() => setCodigo(null)}>Listo</button>
            </div>
          </div>
        ) : (
          <button className="btn ghost block mt-16" onClick={generarCodigo}>
            Invitar a alguien
          </button>
        )}
      </section>

      <section>
        <div className="section-head">
          <h2>Cuentas</h2>
          <button className="btn quiet sm" onClick={() => setHoja({ tipo: 'cuenta', dato: {} })}>Agregar</button>
        </div>
        {cuentas.filter((c) => !c.archived).map((c) => (
          <Renglon
            key={c.id}
            titulo={c.name}
            meta={`${c.currency}${c.exclude_from_total ? ' · fuera del total' : ''}`}
            monto={saldos[c.id] || 0}
            moneda={c.currency}
            onClick={() => setHoja({ tipo: 'cuenta', dato: c })}
          />
        ))}
      </section>

      <section>
        <div className="section-head">
          <h2>Categorías</h2>
          <button className="btn quiet sm" onClick={() => setHoja({ tipo: 'categoria', dato: {} })}>Agregar</button>
        </div>
        {categorias.filter((c) => !c.archived).map((c) => (
          <Renglon
            key={c.id}
            titulo={`${c.emoji} ${c.name}`}
            meta={c.kind === 'income' ? 'ingreso' : 'gasto'}
            onClick={() => setHoja({ tipo: 'categoria', dato: c })}
          />
        ))}
      </section>

      <section>
        <div className="section-head"><h2>El espacio</h2></div>
        <Campo etiqueta="Nombre">
          <input className="input" defaultValue={espacio?.name}
                 onBlur={(e) => e.target.value !== espacio?.name && guardarEspacio({ name: e.target.value })} />
        </Campo>
        <Campo etiqueta="Moneda de los totales">
          <select className="input" value={base} onChange={(e) => guardarEspacio({ base_currency: e.target.value })}>
            {MONEDAS.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </Campo>

        {monedasEnUso.length > 0 && (
          <div className="card">
            <div className="eyebrow mb-8">Cotizaciones</div>
            <p className="faint" style={{ fontSize: 12.5, margin: '0 0 12px' }}>
              Cuántos {base} vale 1 unidad. Las ponés vos y las cambiás cuando quieras —
              nadie decide por ustedes a qué dólar miran la plata.
            </p>
            {monedasEnUso.map((m) => (
              <div key={m} className="row gap-8" style={{ marginBottom: 8 }}>
                <span className="num" style={{ width: 62 }}>1 {m}</span>
                <span className="faint">=</span>
                <input
                  className="input num-in grow"
                  defaultValue={espacio?.rates?.[m] ? formatear(espacio.rates[m]) : ''}
                  placeholder="0,00"
                  inputMode="decimal"
                  onBlur={(e) => {
                    const v = leerMonto(e.target.value);
                    if (!Number.isFinite(v) || v <= 0) return;
                    guardarEspacio({ rates: { ...(espacio.rates || {}), [m]: v } });
                  }}
                />
                <span className="num faint">{base}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="section-head"><h2>Vos</h2></div>
        <Campo etiqueta="Tu nombre">
          <input className="input" defaultValue={perfil?.display_name}
                 onBlur={(e) => e.target.value !== perfil?.display_name && guardarNombre(e.target.value)} />
        </Campo>

        {espacios.length > 1 && (
          <Campo etiqueta="Espacio activo">
            <select className="input" value={espacio?.id || ''} onChange={(e) => elegirEspacio(e.target.value)}>
              {espacios.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Campo>
        )}

        {!estaInstalada() && (
          <div className="mt-16" style={{ fontSize: 13, lineHeight: 1.6 }}>
            {promptInstall
              ? <button className="btn block" onClick={() => { promptInstall.prompt(); onInstall(); }}>📲 Instalar app</button>
              : esIOS()
                ? <p className="soft">📲 <b>Instalar en iPhone:</b> tocá ⬆️ en Safari → <b>"Añadir a pantalla de inicio"</b>.</p>
                : <p className="soft">📲 <b>Instalar:</b> menú de Chrome → <b>"Añadir a pantalla de inicio"</b>.</p>
            }
          </div>
        )}
        <button className="btn quiet block mt-16" onClick={salir}>Cerrar sesión</button>
      </section>

      {hoja?.tipo === 'cuenta' && <HojaCuenta c={hoja.dato} onCerrar={() => setHoja(null)} />}
      {hoja?.tipo === 'categoria' && <HojaCategoria c={hoja.dato} onCerrar={() => setHoja(null)} />}
    </div>
  );
}

function HojaCuenta({ c, onCerrar }) {
  const { espacio, agregarCuenta, editarCuenta, borrarCuenta } = useApp();
  const editando = Boolean(c.id);
  const [name, setName] = useState(c.name || '');
  const [currency, setCurrency] = useState(c.currency || espacio?.base_currency || 'ARS');
  const [inicial, setInicial] = useState(c.initial_balance != null ? formatear(Number(c.initial_balance)) : '0,00');
  const [excluir, setExcluir] = useState(Boolean(c.exclude_from_total));

  async function guardar(e) {
    e.preventDefault();
    const fila = {
      name: name.trim(),
      currency,
      initial_balance: Number.isFinite(leerMonto(inicial)) ? leerMonto(inicial) : 0,
      exclude_from_total: excluir,
    };
    try {
      if (editando) await editarCuenta(c.id, fila);
      else await agregarCuenta(fila);
      onCerrar();
    } catch {}
  }

  return (
    <Hoja onCerrar={onCerrar} titulo="Cuenta">
      <h2 className="mb-12">{editando ? 'Editar cuenta' : 'Nueva cuenta'}</h2>
      <form onSubmit={guardar}>
        <Campo etiqueta="Nombre">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)}
                 required placeholder="Banco Galicia" autoFocus />
        </Campo>
        <div className="row gap-8">
          <div className="grow">
            <Campo etiqueta="Saldo inicial">
              <input className="input num-in" value={inicial} inputMode="decimal"
                     onChange={(e) => setInicial(e.target.value)} />
            </Campo>
          </div>
          <div style={{ width: 106 }}>
            <Campo etiqueta="Moneda">
              <select className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                {MONEDAS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </Campo>
          </div>
        </div>
        <label className="row gap-8 mb-12">
          <input type="checkbox" checked={excluir} onChange={(e) => setExcluir(e.target.checked)} />
          <span style={{ fontSize: 14 }}>No sumarla al total (ahorros, plata de terceros)</span>
        </label>
        <div className="row gap-8">
          {editando && (
            <button type="button" className="btn danger"
                    onClick={async () => { await borrarCuenta(c.id); onCerrar(); }}>
              Borrar
            </button>
          )}
          <button className="btn grow">Guardar</button>
        </div>
      </form>
    </Hoja>
  );
}

function HojaCategoria({ c, onCerrar }) {
  const { agregarCategoria, editarCategoria, borrarCategoria } = useApp();
  const editando = Boolean(c.id);
  const [name, setName] = useState(c.name || '');
  const [emoji, setEmoji] = useState(c.emoji || '');
  const [kind, setKind] = useState(c.kind || 'expense');

  async function guardar(e) {
    e.preventDefault();
    const fila = { name: name.trim(), emoji: emoji.trim(), kind };
    try {
      if (editando) await editarCategoria(c.id, fila);
      else await agregarCategoria(fila);
      onCerrar();
    } catch {}
  }

  return (
    <Hoja onCerrar={onCerrar} titulo="Categoría">
      <h2 className="mb-12">{editando ? 'Editar categoría' : 'Nueva categoría'}</h2>
      <form onSubmit={guardar}>
        <div className="row gap-8">
          <div style={{ width: 76 }}>
            <Campo etiqueta="Ícono">
              <input className="input center" value={emoji} maxLength={2}
                     onChange={(e) => setEmoji(e.target.value)} placeholder="🛒" />
            </Campo>
          </div>
          <div className="grow">
            <Campo etiqueta="Nombre">
              <input className="input" value={name} onChange={(e) => setName(e.target.value)}
                     required placeholder="Supermercado" autoFocus />
            </Campo>
          </div>
        </div>
        <Campo etiqueta="Tipo">
          <div className="chips">
            <button type="button" className="chip" aria-pressed={kind === 'expense'}
                    onClick={() => setKind('expense')}>Gasto</button>
            <button type="button" className="chip" aria-pressed={kind === 'income'}
                    onClick={() => setKind('income')}>Ingreso</button>
          </div>
        </Campo>
        <div className="row gap-8 mt-16">
          {editando && (
            <button type="button" className="btn danger"
                    onClick={async () => { await borrarCategoria(c.id); onCerrar(); }}>
              Borrar
            </button>
          )}
          <button className="btn grow">Guardar</button>
        </div>
      </form>
    </Hoja>
  );
}
