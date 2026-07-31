import React, { useState } from 'react';
import { useApp } from '../store';
import { Campo } from './ui';

export default function Acceso() {
  const { entrar, registrarse, recuperar } = useApp();
  const [modo, setModo] = useState('entrar');
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [listo, setListo] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    setOcupado(true);
    try {
      if (modo === 'entrar') await entrar(email.trim(), pass);
      else if (modo === 'crear') { await registrarse(email.trim(), pass, nombre.trim()); setListo(true); }
      else { await recuperar(email.trim()); setModo('entrar'); }
    } catch { /* el aviso lo muestra el store */ }
    setOcupado(false);
  }

  if (listo) {
    return (
      <div className="screen" style={{ paddingTop: 60 }}>
        <h1>Revisá tu correo</h1>
        <p className="soft mt-8">
          Te mandamos un mail a <b>{email}</b> para confirmar la cuenta. Cuando lo confirmes, volvé acá y entrá.
        </p>
        <button className="btn ghost mt-16" onClick={() => { setListo(false); setModo('entrar'); }}>
          Volver
        </button>
      </div>
    );
  }

  return (
    <div className="screen" style={{ paddingTop: 56, maxWidth: 400 }}>
      <div className="eyebrow">Gastos compartidos</div>
      <h1 style={{ fontSize: 40, marginTop: 6, letterSpacing: '-0.04em' }}>Mango</h1>
      <p className="soft" style={{ marginTop: 10, marginBottom: 30 }}>
        El cuaderno de la cocina, pero en el bolsillo de los dos.
      </p>

      <form onSubmit={enviar}>
        {modo === 'crear' && (
          <Campo etiqueta="Cómo te llamás">
            <input className="input" value={nombre} onChange={(e) => setNombre(e.target.value)}
                   required autoComplete="name" placeholder="Martín" />
          </Campo>
        )}

        <Campo etiqueta="Correo">
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                 required autoComplete="email" inputMode="email" />
        </Campo>

        {modo !== 'olvide' && (
          <Campo etiqueta="Contraseña">
            <input className="input" type="password" value={pass} onChange={(e) => setPass(e.target.value)}
                   required minLength={6}
                   autoComplete={modo === 'crear' ? 'new-password' : 'current-password'} />
          </Campo>
        )}

        <button className="btn block mt-8" disabled={ocupado}>
          {ocupado ? 'Un segundo…'
            : modo === 'entrar' ? 'Entrar'
            : modo === 'crear' ? 'Crear cuenta'
            : 'Mandarme el mail'}
        </button>
      </form>

      <div className="row gap-12 mt-16" style={{ justifyContent: 'space-between' }}>
        <button className="btn quiet sm" onClick={() => setModo(modo === 'crear' ? 'entrar' : 'crear')}>
          {modo === 'crear' ? 'Ya tengo cuenta' : 'Crear una cuenta'}
        </button>
        {modo !== 'olvide' && (
          <button className="btn quiet sm" onClick={() => setModo('olvide')}>Olvidé la contraseña</button>
        )}
      </div>
    </div>
  );
}
