// ------------------------------------------------------------
// Plata, fechas y cuentas. Todo en es-AR.
// ------------------------------------------------------------

export const MONEDAS = ['ARS', 'USD', 'EUR', 'BRL', 'CLP', 'UYU', 'USDT', 'BTC'];

export const SIGNOS = { ARS: '$', USD: 'US$', EUR: '€', BRL: 'R$', CLP: '$', UYU: '$U', USDT: '₮', BTC: '₿' };

export function signo(cur) {
  return SIGNOS[cur] || cur + ' ';
}

/** 12345.6 → "12.345,60" */
export function formatear(n, { decimales = 2 } = {}) {
  const v = Number.isFinite(n) ? n : 0;
  return new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  }).format(v);
}

/** 12345.6, 'ARS' → "$ 12.345,60" */
export function plata(n, cur = 'ARS', opts) {
  return `${signo(cur)} ${formatear(n, opts)}`;
}

/** Separa enteros y centavos para poder achicar los centavos en pantalla. */
export function partes(n, cur = 'ARS') {
  const neg = n < 0;
  const s = formatear(Math.abs(n));
  const [ent, cent] = s.split(',');
  return { signo: signo(cur), neg, ent, cent: cent ?? '00' };
}

/** Convierte de `desde` a la moneda base usando las cotizaciones del espacio. */
export function aBase(monto, desde, space) {
  if (!space) return monto;
  const base = space.base_currency || 'ARS';
  if (!desde || desde === base) return monto;
  const r = Number((space.rates || {})[desde]);
  return Number.isFinite(r) && r > 0 ? monto * r : monto;
}

/**
 * Lee un monto escrito como se escribe acá: "1.500,50", "1500,5", "1500.50".
 * Acepta cuentas simples para sumar el ticket del súper: "1200+350*2".
 */
export function leerMonto(texto) {
  if (texto == null) return NaN;
  const t = String(texto).trim().replace(/\s+/g, '');
  if (!t) return NaN;
  if (!/^[\d.,+\-*/()]+$/.test(t)) return NaN;

  const normalizar = (n) => {
    if (n.includes(',')) return n.replace(/\./g, '').replace(',', '.');
    const p = n.split('.');
    if (p.length > 2) return p.join('');            // 1.234.567
    if (p.length === 2 && p[1].length === 3) return p.join(''); // 1.500 → 1500
    return n;
  };

  // Sin operadores: es un número solo.
  if (!/[+\-*/]/.test(t.slice(1))) return parseFloat(normalizar(t));

  // Con operadores: evaluamos a mano, sin eval.
  const tokens = t.match(/(\d[\d.,]*|[+\-*/])/g);
  if (!tokens) return NaN;

  const nums = [];
  const ops = [];
  for (const tk of tokens) {
    if ('+-*/'.includes(tk)) ops.push(tk);
    else nums.push(parseFloat(normalizar(tk)));
  }
  if (nums.length !== ops.length + 1) return NaN;

  // primero * y /
  for (let i = 0; i < ops.length; ) {
    if (ops[i] === '*' || ops[i] === '/') {
      const r = ops[i] === '*' ? nums[i] * nums[i + 1] : nums[i] / nums[i + 1];
      nums.splice(i, 2, r);
      ops.splice(i, 1);
    } else i++;
  }
  let total = nums[0];
  for (let i = 0; i < ops.length; i++) {
    total = ops[i] === '+' ? total + nums[i + 1] : total - nums[i + 1];
  }
  return Number.isFinite(total) ? Math.round(total * 100) / 100 : NaN;
}

// ---------------- fechas ----------------

export const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

export const MESES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function hoyISO() {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
}

export function fechaCorta(iso) {
  const d = new Date(iso);
  return `${d.getDate()} ${MESES_CORTO[d.getMonth()]}`;
}

export function fechaLarga(iso) {
  const d = new Date(iso);
  return `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
}

export function horaCorta(iso) {
  const d = new Date(iso);
  return d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
}

/** Etiqueta relativa para agrupar la lista de movimientos. */
export function diaEtiqueta(iso) {
  const d = new Date(iso);
  const hoy = new Date();
  const mismoDia = (a, b) =>
    a.getDate() === b.getDate() && a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
  const ayer = new Date(hoy);
  ayer.setDate(hoy.getDate() - 1);
  if (mismoDia(d, hoy)) return 'Hoy';
  if (mismoDia(d, ayer)) return 'Ayer';
  return `${d.getDate()} de ${MESES[d.getMonth()]}`;
}

/** Rango [desde, hasta) de un mes o de un año entero. */
export function rango(anio, mes /* 0-11 o null = año entero */) {
  const desde = mes == null ? new Date(anio, 0, 1) : new Date(anio, mes, 1);
  const hasta = mes == null ? new Date(anio + 1, 0, 1) : new Date(anio, mes + 1, 1);
  return [desde, hasta];
}

export function enRango(iso, desde, hasta) {
  const t = new Date(iso).getTime();
  return t >= desde.getTime() && t < hasta.getTime();
}

// ---------------- cálculos ----------------

/** Saldo de cada cuenta, en la moneda de la cuenta. */
export function saldosPorCuenta(cuentas, movimientos) {
  const saldo = {};
  for (const c of cuentas) saldo[c.id] = Number(c.initial_balance || 0);
  for (const m of movimientos) {
    if (m.paid === false) continue; // los planificados no mueven plata todavía
    const monto = Number(m.amount || 0);
    if (m.type === 'income') saldo[m.account_id] = (saldo[m.account_id] || 0) + monto;
    else if (m.type === 'expense') saldo[m.account_id] = (saldo[m.account_id] || 0) - monto;
    else if (m.type === 'transfer') {
      saldo[m.account_id] = (saldo[m.account_id] || 0) - monto;
      const recibe = m.to_amount != null ? Number(m.to_amount) : monto;
      if (m.to_account_id) saldo[m.to_account_id] = (saldo[m.to_account_id] || 0) + recibe;
    }
  }
  return saldo;
}

/** Patrimonio total convertido a la moneda base. */
export function patrimonio(cuentas, movimientos, space) {
  const saldo = saldosPorCuenta(cuentas, movimientos);
  return cuentas
    .filter((c) => !c.exclude_from_total && !c.archived)
    .reduce((t, c) => t + aBase(saldo[c.id] || 0, c.currency, space), 0);
}

/** Ingresos y gastos de un período, en moneda base. Las transferencias no cuentan. */
export function totales(movimientos, cuentas, space, desde, hasta) {
  const cur = Object.fromEntries(cuentas.map((c) => [c.id, c.currency]));
  let ingresos = 0;
  let gastos = 0;
  for (const m of movimientos) {
    if (m.paid === false) continue;
    if (m.type === 'transfer') continue;
    if (desde && !enRango(m.occurred_at, desde, hasta)) continue;
    const v = aBase(Number(m.amount || 0), cur[m.account_id], space);
    if (m.type === 'income') ingresos += v;
    else gastos += v;
  }
  return { ingresos, gastos, neto: ingresos - gastos };
}

/** Cuánto se gastó por categoría en el período, en moneda base. */
export function gastoPorCategoria(movimientos, cuentas, space, desde, hasta, tipo = 'expense') {
  const cur = Object.fromEntries(cuentas.map((c) => [c.id, c.currency]));
  const acc = {};
  for (const m of movimientos) {
    if (m.paid === false || m.type !== tipo) continue;
    if (desde && !enRango(m.occurred_at, desde, hasta)) continue;
    const k = m.category_id || 'sin';
    acc[k] = (acc[k] || 0) + aBase(Number(m.amount || 0), cur[m.account_id], space);
  }
  return acc;
}

/** Cuánto puso cada persona en el período. */
export function gastoPorPersona(movimientos, cuentas, space, desde, hasta) {
  const cur = Object.fromEntries(cuentas.map((c) => [c.id, c.currency]));
  const acc = {};
  for (const m of movimientos) {
    if (m.paid === false || m.type === 'transfer') continue;
    if (desde && !enRango(m.occurred_at, desde, hasta)) continue;
    const v = aBase(Number(m.amount || 0), cur[m.account_id], space);
    const k = m.created_by;
    if (!acc[k]) acc[k] = { ingresos: 0, gastos: 0 };
    if (m.type === 'income') acc[k].ingresos += v;
    else acc[k].gastos += v;
  }
  return acc;
}

/**
 * Estado de cada presupuesto para la fecha de referencia.
 * Los mensuales se miden contra el mes de `ref`; los anuales, contra el año.
 */
export function estadoPresupuestos(presupuestos, movimientos, cuentas, categorias, space, ref = new Date()) {
  const catById = Object.fromEntries(categorias.map((c) => [c.id, c]));
  const anio = ref.getFullYear();
  const mes = ref.getMonth();

  return presupuestos
    .map((b) => {
      const [desde, hasta] = b.period === 'yearly' ? rango(anio, null) : rango(anio, mes);
      const porCat = gastoPorCategoria(movimientos, cuentas, space, desde, hasta);
      const gastado = porCat[b.category_id] || 0;
      const tope = aBase(Number(b.amount || 0), b.currency, space);
      const pctTiempo = pctTranscurrido(desde, hasta, ref);
      return {
        ...b,
        categoria: catById[b.category_id],
        gastado,
        tope,
        resta: tope - gastado,
        pct: tope > 0 ? gastado / tope : 0,
        pctTiempo,
        desde,
        hasta,
      };
    })
    .sort((a, b) => b.pct - a.pct);
}

/** Qué proporción del período ya pasó (para la marca de "vas al día"). */
export function pctTranscurrido(desde, hasta, ref = new Date()) {
  const total = hasta - desde;
  const ido = ref.getTime() - desde.getTime();
  return Math.min(1, Math.max(0, ido / total));
}

// ---------------- CSV ----------------

export function aCSV(movimientos, { cuentas, categorias, miembros }) {
  const cta = Object.fromEntries(cuentas.map((c) => [c.id, c.name]));
  const cur = Object.fromEntries(cuentas.map((c) => [c.id, c.currency]));
  const cat = Object.fromEntries(categorias.map((c) => [c.id, c.name]));
  const per = Object.fromEntries(miembros.map((m) => [m.user_id, m.display_name]));

  const esc = (v) => {
    const s = String(v ?? '');
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const cab = ['Fecha', 'Hora', 'Tipo', 'Monto', 'Moneda', 'Cuenta', 'Categoría', 'Título', 'Anotó', 'Notas'];
  const tipoTxt = { income: 'Ingreso', expense: 'Gasto', transfer: 'Transferencia' };

  const filas = movimientos.map((m) => {
    const d = new Date(m.occurred_at);
    return [
      d.toLocaleDateString('es-AR'),
      d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
      tipoTxt[m.type] || m.type,
      // separador decimal coma: así entra derecho en Excel y Sheets en es-AR
      formatear(Number(m.amount || 0)),
      cur[m.account_id] || '',
      cta[m.account_id] || '',
      m.type === 'transfer' ? `→ ${cta[m.to_account_id] || ''}` : cat[m.category_id] || 'Sin categoría',
      m.title || '',
      per[m.created_by] || '',
      m.notes || '',
    ].map(esc).join(';');
  });

  // BOM para que Excel respete los acentos
  return '\uFEFF' + [cab.join(';'), ...filas].join('\n');
}

export function bajarArchivo(nombre, contenido, tipo = 'text/csv;charset=utf-8') {
  const blob = new Blob([contenido], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
