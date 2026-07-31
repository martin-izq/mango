// Prueba de humo: renderiza cada pantalla con datos inventados.
// No reemplaza probarlo en el navegador, pero agarra los errores tontos.
import React from 'react';
import { renderToString } from 'react-dom/server';
import { Ctx } from '../src/store';
import Inicio from '../src/screens/Inicio';
import Movimientos from '../src/screens/Movimientos';
import Presupuestos from '../src/screens/Presupuestos';
import Reportes from '../src/screens/Reportes';
import Ajustes from '../src/screens/Ajustes';
import MovimientoHoja from '../src/components/MovimientoHoja';
import { leerMonto, saldosPorCuenta, patrimonio, totales, estadoPresupuestos, aCSV, rango } from '../src/lib/money';

const YO = 'u1', ELLA = 'u2';
const espacio = { id: 's1', name: 'Casa', base_currency: 'ARS', rates: { USD: 1350 } };
const cuentas = [
  { id: 'c1', space_id: 's1', name: 'Efectivo', currency: 'ARS', initial_balance: 50000, position: 0 },
  { id: 'c2', space_id: 's1', name: 'Galicia', currency: 'ARS', initial_balance: 300000, position: 1 },
  { id: 'c3', space_id: 's1', name: 'Dólares', currency: 'USD', initial_balance: 800, position: 2 },
];
const categorias = [
  { id: 'k1', name: 'Supermercado', kind: 'expense', emoji: '🛒', position: 0 },
  { id: 'k2', name: 'Alquiler', kind: 'expense', emoji: '🏠', position: 1 },
  { id: 'k3', name: 'Sueldo', kind: 'income', emoji: '💼', position: 0 },
];
const hoy = new Date();
const dia = (d) => new Date(hoy.getFullYear(), hoy.getMonth(), d, 12).toISOString();
const movimientos = [
  { id: 't1', space_id: 's1', type: 'expense', amount: 45300, account_id: 'c1', category_id: 'k1', title: 'Súper', occurred_at: dia(3), paid: true, created_by: YO },
  { id: 't2', space_id: 's1', type: 'expense', amount: 380000, account_id: 'c2', category_id: 'k2', occurred_at: dia(5), paid: true, created_by: ELLA },
  { id: 't3', space_id: 's1', type: 'income', amount: 1250000, account_id: 'c2', category_id: 'k3', occurred_at: dia(1), paid: true, created_by: YO },
  { id: 't4', space_id: 's1', type: 'transfer', amount: 135000, account_id: 'c2', to_account_id: 'c3', to_amount: 100, occurred_at: dia(6), paid: true, created_by: YO },
  { id: 't5', space_id: 's1', type: 'expense', amount: 22000, account_id: 'c1', category_id: null, occurred_at: dia(7), paid: false, created_by: ELLA },
];
const presupuestos = [
  { id: 'b1', space_id: 's1', category_id: 'k1', amount: 250000, currency: 'ARS', period: 'monthly' },
  { id: 'b2', space_id: 's1', category_id: 'k2', amount: 4000000, currency: 'ARS', period: 'yearly' },
];
const miembros = [
  { user_id: YO, pen: 'azul', role: 'owner', display_name: 'Martín' },
  { user_id: ELLA, pen: 'rojo', role: 'member', display_name: 'Ana' },
];

const noop = () => {};
const valor = {
  cargando: false, session: { user: { id: YO } }, perfil: { display_name: 'Martín' },
  espacios: [espacio], espacio, espacioId: 's1', miembros, cuentas, categorias, presupuestos,
  movimientos, enVivo: true, aviso: null, yo: YO, miLapicera: 'azul',
  agregarMovimiento: noop, editarMovimiento: noop, borrarMovimiento: noop,
  agregarCuenta: noop, editarCuenta: noop, borrarCuenta: noop,
  agregarCategoria: noop, editarCategoria: noop, borrarCategoria: noop,
  guardarPresupuesto: noop, borrarPresupuesto: noop, guardarEspacio: noop,
  invitar: noop, salir: noop, elegirEspacio: noop, guardarNombre: noop,
  cambiarLapicera: noop, avisar: noop, recargar: noop,
};

const wrap = (el) => React.createElement(Ctx.Provider, { value: valor }, el);

let fallas = 0;
const probar = (nombre, el) => {
  try {
    const html = renderToString(wrap(el));
    if (!html || html.length < 40) throw new Error('render vacío');
    console.log(`  ok   ${nombre}  (${html.length} chars)`);
  } catch (e) {
    fallas++;
    console.log(`  FALLA ${nombre}: ${e.message}`);
  }
};

console.log('\nPantallas:');
probar('Inicio', React.createElement(Inicio, { ir: noop, abrirMovimiento: noop }));
probar('Movimientos', React.createElement(Movimientos, { abrirMovimiento: noop }));
probar('Presupuestos', React.createElement(Presupuestos));
probar('Reportes', React.createElement(Reportes));
probar('Ajustes', React.createElement(Ajustes));
probar('Hoja de movimiento', React.createElement(MovimientoHoja, { movimiento: null, onCerrar: noop }));
probar('Hoja editando', React.createElement(MovimientoHoja, { movimiento: movimientos[0], onCerrar: noop }));

console.log('\nCálculos:');
const casos = [
  ['1.500,50', 1500.5], ['1500,5', 1500.5], ['1500.50', 1500.5], ['1.500', 1500],
  ['1200+350', 1550], ['3*450', 1350], ['1200+350*2', 1900], ['10.000-2.500', 7500],
  ['', NaN], ['abc', NaN],
];
for (const [entrada, esperado] of casos) {
  const r = leerMonto(entrada);
  const ok = Number.isNaN(esperado) ? Number.isNaN(r) : Math.abs(r - esperado) < 0.001;
  if (!ok) fallas++;
  console.log(`  ${ok ? 'ok  ' : 'FALLA'} leerMonto("${entrada}") = ${r} (esperado ${esperado})`);
}

const saldos = saldosPorCuenta(cuentas, movimientos);
// c1: 50000 - 45300 = 4700 (el planificado de 22000 no cuenta)
// c2: 300000 - 380000 + 1250000 - 135000 = 1035000
// c3: 800 + 100 = 900
const esperados = { c1: 4700, c2: 1035000, c3: 900 };
for (const [id, v] of Object.entries(esperados)) {
  const ok = Math.abs(saldos[id] - v) < 0.01;
  if (!ok) fallas++;
  console.log(`  ${ok ? 'ok  ' : 'FALLA'} saldo ${id} = ${saldos[id]} (esperado ${v})`);
}

// patrimonio: 4700 + 1035000 + 900*1350 = 2254700
const pat = patrimonio(cuentas, movimientos, espacio);
const okPat = Math.abs(pat - 2254700) < 0.01;
if (!okPat) fallas++;
console.log(`  ${okPat ? 'ok  ' : 'FALLA'} patrimonio = ${pat} (esperado 2254700)`);

const [d, h] = rango(hoy.getFullYear(), hoy.getMonth());
const t = totales(movimientos, cuentas, espacio, d, h);
const okT = t.ingresos === 1250000 && t.gastos === 425300;
if (!okT) fallas++;
console.log(`  ${okT ? 'ok  ' : 'FALLA'} totales del mes = +${t.ingresos} / -${t.gastos}`);

const est = estadoPresupuestos(presupuestos, movimientos, cuentas, categorias, espacio, hoy);
const sup = est.find((b) => b.category_id === 'k1');
const okB = Math.abs(sup.gastado - 45300) < 0.01 && Math.abs(sup.tope - 250000) < 0.01;
if (!okB) fallas++;
console.log(`  ${okB ? 'ok  ' : 'FALLA'} presupuesto súper: ${sup.gastado} de ${sup.tope}`);

const csv = aCSV(movimientos, { cuentas, categorias, miembros });
const okCsv = csv.split('\n').length === movimientos.length + 1 && csv.includes('Supermercado');
if (!okCsv) fallas++;
console.log(`  ${okCsv ? 'ok  ' : 'FALLA'} CSV con ${csv.split('\n').length - 1} filas`);

console.log(fallas === 0 ? '\n✓ Todo en orden\n' : `\n✗ ${fallas} problema(s)\n`);
process.exit(fallas === 0 ? 0 : 1);
