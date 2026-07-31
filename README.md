# Mango

Gastos compartidos para dos, en tiempo real. Android, iPhone y web con un solo código.

Inspirado en [Ivy Wallet](https://github.com/Ivy-Apps/ivy-wallet) (mismo modelo de datos: cuentas,
categorías, movimientos y moneda base), con dos cosas que Ivy no tiene:

1. **Espacios compartidos** — dos o más personas anotando en el mismo libro, sincronizado al instante.
2. **Presupuestos por categoría** — mensuales y anuales, con marca de ritmo ("¿vamos rápido para el día que es?").

---

## Por qué no es un fork de Ivy Wallet

Vale la pena decirlo antes de que pierdas un fin de semana:

- Ivy Wallet es **100% Kotlin + Jetpack Compose, solo Android**. No hay capa multiplataforma para
  reutilizar: portarlo a iOS es reescribir la UI entera.
- Está **archivado** (sin mantenimiento desde noviembre de 2024, repo de solo lectura desde abril de 2026).
- Es **local-first con Room/SQLite y sin servidor**. No tiene modelo de usuarios ni de permisos:
  agregarle "cuenta compartida en tiempo real" es agregarle un backend entero, no una feature.

Así que tomé prestado lo bueno —el modelo de datos, que es simple y elegante— y lo construí de nuevo
sobre una base que sí llega a los tres lados.

### Por qué PWA y no una app nativa

Este es el punto que más plata y tiempo te ahorra: **para instalar una app nativa en el iPhone de tu
pareja necesitás una cuenta de Apple Developer (USD 99 por año)**, o sideloading que caduca cada 7 días
y hay que re-firmar. Para una app que van a usar dos personas, eso es absurdo.

Una PWA se instala desde el navegador en los dos teléfonos, se actualiza sola cuando hacés deploy,
y la versión web de los reportes es la misma app. Sin tiendas, sin revisiones, sin cuotas anuales.

---

## Levantarlo

### 1. Base de datos (Supabase, gratis)

1. Creá un proyecto en [supabase.com](https://supabase.com). Elegí la región **South America (São Paulo)**:
   es la más cercana a Tucumán y se nota en la latencia del tiempo real.
2. Andá a **SQL Editor** → New query.
3. Pegá **todo** el contenido de `supabase/schema.sql` y dale Run.
4. En **Authentication → Providers**, dejá Email habilitado.
   - Para probar rápido, en **Authentication → Sign In / Providers → Email** podés desactivar
     "Confirm email" y entrar sin pasar por el correo.
5. En **Project Settings → API** copiá el `Project URL` y la clave `anon public`.

El script es idempotente: si lo corrés dos veces no rompe nada.

### 2. La app

```bash
npm install
cp .env.example .env     # y pegá adentro la URL y la anon key
npm run dev
```

Abrí http://localhost:5173.

Hay una prueba de humo que renderiza todas las pantallas con datos falsos y verifica los cálculos
(saldos, patrimonio, presupuestos, parser de montos, CSV):

```bash
npm test
```

### 3. Primer uso

1. Creá tu cuenta.
2. Creá el espacio (ej. "Casa") y elegí ARS como moneda de los totales.
3. En **Ajustes → Invitar a alguien** sale un código de 8 caracteres.
4. Tu pareja se registra en la misma URL, elige "Tengo un código" y lo pega. Listo, mismo cuaderno.

---

## Publicarlo

Cualquier hosting de estáticos sirve. Con Vercel:

```bash
npm i -g vercel
vercel
```

Cargá `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` como variables de entorno del proyecto
(Settings → Environment Variables) y redeploy. Netlify es igual: build `npm run build`, output `dist`.

> La `anon key` es pública por diseño, va en el bundle del navegador. Lo que protege los datos son
> las políticas de RLS del schema, no la clave. **No pongas nunca la `service_role` key en el frontend.**

### Instalarlo en los teléfonos

Necesita HTTPS, así que hacelo con la URL ya publicada (no con localhost).

- **Android (Chrome):** aparece solo el cartelito "Instalar app". Si no, menú ⋮ → *Instalar aplicación*.
- **iPhone (Safari, sí o sí Safari):** botón Compartir → *Agregar a pantalla de inicio*.
  Queda con ícono propio, sin barra del navegador.

Cada deploy actualiza las dos instalaciones sin que nadie toque nada.

---

## Cómo funciona por dentro

### Las piezas

```
src/
  lib/supabase.js   cliente
  lib/money.js      formato es-AR, conversión de monedas, saldos, presupuestos, CSV
  store.jsx         sesión + datos del espacio + tiempo real + todas las acciones
  App.jsx           ruteo por hash y navegación
  screens/          Inicio, Movimientos, Presupuestos, Reportes, Ajustes
  components/       Acceso, Empezar, MovimientoHoja, ui (renglón, barra, hoja modal)
supabase/schema.sql  tablas, RLS, funciones y realtime
```

### El modelo de datos

Cuatro piezas, como en Ivy, más la capa compartida:

| Tabla | Qué es |
|---|---|
| `spaces` | El libro compartido. Tiene la moneda base y las cotizaciones. |
| `space_members` | Quién entra a cada libro, con su color de lapicera. |
| `accounts` | Dónde está la plata. Cada una con su propia moneda. |
| `categories` | Para qué se fue. De gasto o de ingreso. |
| `transactions` | El movimiento: `expense`, `income` o `transfer`. |
| `budgets` | Tope por categoría, mensual o anual. |
| `invites` | Códigos de un solo uso, vencen a los 14 días. |

Los saldos **no se guardan**: se calculan sumando los movimientos sobre el saldo inicial de cada cuenta
(`saldosPorCuenta` en `lib/money.js`). Un solo lugar de verdad, imposible que se desincronicen.

### Quién ve qué

Todo pasa por Row Level Security en Postgres. La regla es una sola:

```sql
create policy ... using (public.is_member(space_id))
```

`is_member()` es una función `security definer`, lo cual evita la recursión infinita clásica
(la política de `space_members` necesitaría leer `space_members`). Como la seguridad vive en la base
y no en el frontend, no hay forma de leer el espacio de otro aunque alguien juegue con la consola.

Crear un espacio y unirse a uno pasan por funciones RPC (`create_space`, `join_space`), así que
nadie puede insertarse a mano en un espacio ajeno.

### Tiempo real

`store.jsx` abre un canal de Supabase Realtime filtrado por `space_id` y escucha los cambios de las
cuatro tablas. Cuando tu pareja anota un gasto desde el iPhone, te llega el evento y la lista se
actualiza sin recargar. Los cambios propios se aplican al toque (optimista) y el eco del servidor se
descarta por `id`, así que no se duplica nada.

Además revalida al volver a la app (`visibilitychange`) y al recuperar conexión, que es cuando el
websocket se suele haber caído: si estuviste sin señal, al abrir el teléfono ya está todo al día.

### Monedas

Cada cuenta tiene su moneda. El espacio tiene una moneda base y un `jsonb` con las cotizaciones,
que **las cargás vos a mano** en Ajustes. Fue a propósito: acá no hay una "cotización oficial" que
sirva, y una API te daría el oficial cuando vos mirás la plata al blue o al MEP. Ponés el número que
tenga sentido para ustedes y lo cambiás cuando quieras. Los históricos se recalculan con la cotización
actual, que para "cuánto valen nuestros ahorros hoy" es lo que querés.

### Presupuestos

`estadoPresupuestos()` toma el tope, suma lo gastado de esa categoría en el período (mes o año) ya
convertido a la moneda base, y devuelve cuánto queda. La barra tiene una marquita gris: es la
proporción del período que ya pasó. Si la barra negra va más adelante que la marca, están gastando
más rápido de lo que da el mes. Cuando se pasan, la barra se raya en rojo en vez de solo llenarse.

### Reportes

Todo el cálculo es en el cliente sobre los movimientos ya cargados (hasta 5000, de sobra para años de
uso de dos personas), así que cambiar de mes o de año es instantáneo, sin ida y vuelta al servidor.
Torta por categoría, columnas mes a mes, aporte de cada uno, y exportación a CSV con `;` y coma decimal
para que entre derecho en Excel y en Google Sheets en español.

### El detalle de las lapiceras

Cada persona tiene un color, azul o rojo, como el cuaderno de la cocina donde cada uno escribe con su
birome. Cada movimiento lleva una rayita de ese color a la izquierda. De un vistazo sabés quién anotó
qué, sin leer nombres. Los montos **no** usan color para distinguir ingreso de gasto (eso lo hace el
signo `+` / `−`), justamente para que el color quede libre para las personas.

---

## Cosas que se pueden agregar

- **Saldar entre ustedes**: hoy los reportes muestran cuánto puso cada uno; falta el "me debés X".
  El dato ya está (`created_by` en cada movimiento), es solo la pantalla.
- **Pagos planificados recurrentes**: el campo `due_at` y el flag `paid` ya existen y la UI deja
  marcar "todavía no se pagó", pero no hay generador de recurrencias.
- **Importar CSV** desde Ivy Wallet u otra app.
- **Notificaciones push** cuando el otro carga un gasto grande (Web Push anda en Android; en iOS
  requiere que la PWA esté instalada, iOS 16.4+).
- **Adjuntar la foto del ticket** con Supabase Storage.

---

## Licencia

Tuyo, hacé lo que quieras. El schema y el código son originales; de Ivy Wallet (GPL-3.0) se tomaron
ideas de producto y el modelo conceptual, no código.
