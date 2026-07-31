import React, { useEffect } from 'react';
import { partes, plata } from '../lib/money';

/* ---------- íconos (trazo simple, como dibujados a mano) ---------- */

const svg = (d, extra) => (props) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
       strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    {d}
    {extra}
  </svg>
);

export const IconoInicio = svg(<><path d="M4 10 12 4l8 6v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" /><path d="M9 20v-6h6v6" /></>);
export const IconoLista  = svg(<><path d="M8 6h12M8 12h12M8 18h12" /><circle cx="4" cy="6" r="1" /><circle cx="4" cy="12" r="1" /><circle cx="4" cy="18" r="1" /></>);
export const IconoSobre  = svg(<><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 9h18M8 14h4" /></>);
export const IconoGrafico= svg(<><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>);
export const IconoTuerca = svg(<><circle cx="12" cy="12" r="3.2" /><path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6l1.4 1.4m10 10 1.4 1.4m0-12.8-1.4 1.4m-10 10-1.4 1.4" /></>);

/* ---------- renglón: la fila base de todo el cuaderno ---------- */

export function Renglon({ pen, titulo, meta, monto, moneda, tipo, onClick, extra }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className="renglon" onClick={onClick} type={onClick ? 'button' : undefined}>
      {pen && <span className={`pen ${pen === 'rojo' ? 'rojo' : ''}`} />}
      <span className="concepto">
        <b>{titulo}</b>
        {meta && <span className="meta">{meta}</span>}
      </span>
      <span className="leader" />
      {extra}
      {monto != null && (
        <span className={`monto ${tipo === 'income' ? 'in' : 'out'}`}>
          {tipo === 'income' ? '+' : tipo === 'expense' ? '−' : ''}
          {plata(Math.abs(monto), moneda)}
        </span>
      )}
    </Tag>
  );
}

/* ---------- cifra grande con centavos chicos ---------- */

export function Cifra({ valor, moneda }) {
  const p = partes(valor, moneda);
  return (
    <div className="cifra">
      {p.neg && '−'}{p.signo} {p.ent}<span className="cents">,{p.cent}</span>
    </div>
  );
}

/* ---------- barra de presupuesto ---------- */

export function Barra({ pct, marca }) {
  const ancho = Math.min(1, Math.max(0, pct));
  return (
    <div className="bar">
      <i className={pct > 1 ? 'over' : ''} style={{ width: `${ancho * 100}%` }} />
      {marca != null && marca > 0 && marca < 1 && <u style={{ left: `${marca * 100}%` }} title="Vas por acá en el mes" />}
    </div>
  );
}

/* ---------- hoja modal ---------- */

export function Hoja({ children, onCerrar, titulo }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onCerrar();
    document.addEventListener('keydown', esc);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', esc);
      document.body.style.overflow = '';
    };
  }, [onCerrar]);

  return (
    <div className="sheet-bg" onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="grabber" />
        {children}
      </div>
    </div>
  );
}

/* ---------- campos ---------- */

export function Campo({ etiqueta, children }) {
  return (
    <label className="field">
      <span>{etiqueta}</span>
      {children}
    </label>
  );
}

export function Chips({ opciones, valor, onChange, multiple = false }) {
  return (
    <div className="chips">
      {opciones.map((o) => {
        const activo = multiple ? valor.includes(o.value) : valor === o.value;
        return (
          <button
            key={o.value ?? 'todos'}
            type="button"
            className="chip"
            aria-pressed={activo}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Vacio({ titulo, texto, accion }) {
  return (
    <div className="empty">
      <h3>{titulo}</h3>
      {texto && <p>{texto}</p>}
      {accion}
    </div>
  );
}
