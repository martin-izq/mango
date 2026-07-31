import React, { useEffect, useState } from 'react';
import { useApp } from './store';
import { configOk } from './lib/supabase';
import Acceso from './components/Acceso';
import Empezar from './components/Empezar';
import MovimientoHoja from './components/MovimientoHoja';
import Inicio from './screens/Inicio';
import Movimientos from './screens/Movimientos';
import Presupuestos from './screens/Presupuestos';
import Reportes from './screens/Reportes';
import Ajustes from './screens/Ajustes';
import { IconoInicio, IconoLista, IconoSobre, IconoGrafico, IconoTuerca } from './components/ui';

const PANTALLAS = [
  { id: 'inicio', label: 'Inicio', Icono: IconoInicio },
  { id: 'movimientos', label: 'Movs', Icono: IconoLista },
  { id: 'presupuestos', label: 'Topes', Icono: IconoSobre },
  { id: 'reportes', label: 'Reportes', Icono: IconoGrafico },
];

function leerHash() {
  const h = window.location.hash.replace('#/', '') || 'inicio';
  return h === 'nuevo' ? 'inicio' : h;
}

export default function App() {
  const { cargando, session, espacio, espacios, aviso, enVivo, perfil } = useApp();
  const [pantalla, setPantalla] = useState(leerHash);
  const [hoja, setHoja] = useState(null); // null | {} | movimiento
  const [promptInstall, setPromptInstall] = useState(null);

  useEffect(() => {
    const handler = (e) => { e.preventDefault(); setPromptInstall(e); };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => {
    const onHash = () => {
      if (window.location.hash === '#/nuevo') { setHoja({}); return; }
      setPantalla(leerHash());
    };
    window.addEventListener('hashchange', onHash);
    if (window.location.hash === '#/nuevo') setHoja({});
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const ir = (p) => { window.location.hash = `#/${p}`; setPantalla(p); };

  if (!configOk) {
    return (
      <div className="screen" style={{ paddingTop: 60 }}>
        <h1>Falta configurar Supabase</h1>
        <p className="soft mt-8">
          Creá un archivo <code>.env</code> en la raíz del proyecto con <code>VITE_SUPABASE_URL</code> y{' '}
          <code>VITE_SUPABASE_ANON_KEY</code>, y volvé a levantar <code>npm run dev</code>.
        </p>
      </div>
    );
  }

  if (cargando) {
    return <div className="screen center" style={{ paddingTop: 90 }}><span className="eyebrow">Abriendo el cuaderno…</span></div>;
  }

  if (!session) return <><Acceso />{aviso && <Aviso {...aviso} />}</>;
  if (!perfil && espacios.length === 0) {
    return <div className="screen center" style={{ paddingTop: 90 }}><span className="eyebrow">Un segundo…</span></div>;
  }
  if (!espacio) return <><Empezar />{aviso && <Aviso {...aviso} />}</>;

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-in">
          <div>
            <div className="eyebrow">{espacio.name}</div>
            <div style={{ fontFamily: 'var(--disp)', fontWeight: 700, fontSize: 17, letterSpacing: '-0.02em' }}>
              {titulo(pantalla)}
            </div>
          </div>
          <div className="row gap-8">
            <span className={`live ${enVivo ? '' : 'off'}`} title={enVivo ? 'Sincronizado' : 'Sin conexión en vivo'}>
              <b /> {enVivo ? 'en vivo' : 'offline'}
            </span>
            <button className="btn quiet sm" onClick={() => ir('ajustes')} aria-label="Ajustes">
              <IconoTuerca style={{ width: 16, height: 16, display: 'block' }} />
            </button>
          </div>
        </div>
      </header>

      {pantalla === 'inicio' && <Inicio ir={ir} abrirMovimiento={setHoja} />}
      {pantalla === 'movimientos' && <Movimientos abrirMovimiento={setHoja} />}
      {pantalla === 'presupuestos' && <Presupuestos />}
      {pantalla === 'reportes' && <Reportes />}
      {pantalla === 'ajustes' && <Ajustes promptInstall={promptInstall} onInstall={() => setPromptInstall(null)} />}

      <button className="fab" onClick={() => setHoja({})} aria-label="Anotar un movimiento">+</button>

      <nav className="tabs">
        <div className="tabs-in">
          {PANTALLAS.map(({ id, label, Icono }) => (
            <button key={id} className="tab" onClick={() => ir(id)}
                    aria-current={pantalla === id ? 'page' : undefined}>
              <Icono />
              {label}
            </button>
          ))}
        </div>
      </nav>

      {hoja && <MovimientoHoja movimiento={hoja.id ? hoja : null} onCerrar={() => setHoja(null)} />}
      {aviso && <Aviso {...aviso} />}
    </div>
  );
}

function titulo(p) {
  return {
    inicio: 'Cómo venimos',
    movimientos: 'Movimientos',
    presupuestos: 'Presupuestos',
    reportes: 'Reportes',
    ajustes: 'Ajustes',
  }[p] || 'Mango';
}

function Aviso({ texto, error }) {
  return <div className={`toast ${error ? 'err' : ''}`} role="status">{texto}</div>;
}
