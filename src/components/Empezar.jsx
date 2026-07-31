import React, { useState } from 'react';
import { useApp } from '../store';
import { Campo } from './ui';
import { MONEDAS } from '../lib/money';

export default function Empezar() {
  const { crearEspacio, unirse, perfil, salir } = useApp();
  const [modo, setModo] = useState('crear');
  const [nombre, setNombre] = useState('Casa');
  const [moneda, setMoneda] = useState('ARS');
  const [codigo, setCodigo] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    setOcupado(true);
    try {
      if (modo === 'crear') await crearEspacio(nombre.trim() || 'Casa', moneda);
      else await unirse(codigo.trim());
    } catch { /* avisa el store */ }
    setOcupado(false);
  }

  return (
    <div className="screen" style={{ paddingTop: 46, maxWidth: 420 }}>
      <div className="eyebrow">Hola {perfil?.display_name}</div>
      <h1 className="mt-8">Armemos el cuaderno</h1>
      <p className="soft mt-8" style={{ marginBottom: 24 }}>
        Un espacio es un libro de cuentas compartido. Uno lo crea y le pasa el código al otro.
      </p>

      <div className="chips mb-12">
        <button type="button" className="chip" aria-pressed={modo === 'crear'} onClick={() => setModo('crear')}>
          Crear uno nuevo
        </button>
        <button type="button" className="chip" aria-pressed={modo === 'unirse'} onClick={() => setModo('unirse')}>
          Tengo un código
        </button>
      </div>

      <form onSubmit={enviar}>
        {modo === 'crear' ? (
          <>
            <Campo etiqueta="Nombre del espacio">
              <input className="input" value={nombre} onChange={(e) => setNombre(e.target.value)}
                     required placeholder="Casa" />
            </Campo>
            <Campo etiqueta="Moneda en la que quieren ver los totales">
              <select className="input" value={moneda} onChange={(e) => setMoneda(e.target.value)}>
                {MONEDAS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </Campo>
            <p className="faint" style={{ fontSize: 13 }}>
              Podés tener cuentas en otras monedas igual. Esta es solo la que se usa para sumar todo.
            </p>
          </>
        ) : (
          <Campo etiqueta="Código de invitación">
            <input className="input num-in" value={codigo}
                   onChange={(e) => setCodigo(e.target.value.toUpperCase())}
                   required placeholder="A1B2C3D4" autoCapitalize="characters"
                   style={{ letterSpacing: '.18em', textAlign: 'center' }} />
          </Campo>
        )}

        <button className="btn block mt-16" disabled={ocupado}>
          {ocupado ? 'Un segundo…' : modo === 'crear' ? 'Crear espacio' : 'Entrar al espacio'}
        </button>
      </form>

      <button className="btn quiet sm mt-24" onClick={salir}>Cerrar sesión</button>
    </div>
  );
}
