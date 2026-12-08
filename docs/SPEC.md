# SPEC técnico — App de Gestión de Arriendos v1.0

**Fecha original:** 2026-05-16
**Última actualización:** 2026-12-05
**Estado:** Actualizado — refleja la implementación desplegada en producción (el aviso de compromiso de pago, TASK-6, se desplegó el 2026-12-05; la vigencia, el historial y la anulación de prórrogas, TASK-7, se subió el 2026-12-08: §2.1, §2.6, §3.2, §4.7.ter, §5.7b y §5.7c)
**Fuente de verdad:** `docs/BRD.md`
**Stack:** Next.js 16 (App Router) · TypeScript · Prisma · PostgreSQL (Neon) · Tailwind CSS

> Este documento describe **cómo se construye** lo que el BRD dice **qué debe hacer**.
> Nada aquí contradice ni extiende el BRD — solo lo traduce a decisiones técnicas.

---

## Índice

1. [Arquitectura general](#1-arquitectura-general)
2. [Pantallas y rutas](#2-pantallas-y-rutas)
3. [Componentes UI](#3-componentes-ui)
4. [API endpoints](#4-api-endpoints)
5. [Lógica de negocio (lib/)](#5-lógica-de-negocio-lib)
6. [Cron de alertas](#6-cron-de-alertas)
7. [Flujos completos](#7-flujos-completos)
8. [Estados de UI y errores](#8-estados-de-ui-y-errores)
9. [Orden de implementación](#9-orden-de-implementación)

---

## 1. Arquitectura general

```
Navegador (mobile-first)
    │
    ▼
Next.js App Router (Vercel)
    ├── /app/(pages)        ← Pantallas React (Server + Client Components)
    ├── /app/api/           ← Route Handlers (backend REST)
    └── /lib/               ← Lógica de negocio pura (sin Next.js)
         ├── negocio/       ← Reglas RN-001 a RN-014
         ├── alertas/       ← WhatsApp Meta API
         ├── push/          ← Avisos push al celular (Web Push + VAPID)
         └── validaciones/  ← Guards de entrada
    │
    ▼
Prisma ORM → PostgreSQL (Neon)
```

**Decisiones de arquitectura:**
- Autenticación por contraseña única (admin) — `app/(auth)/login` + `middleware.ts` con session cookie
- Sin estado global (Zustand/Redux) — fetch directo en cada página
- Sin shadcn/ui — Tailwind puro para mantener simplicidad
- Colores semáforo: `verde = #16a34a`, `amarillo = #d97706`, `rojo = #dc2626`
- Viewport: `maximumScale=1, userScalable=false` en `app/layout.tsx` — previene zoom-on-focus en iOS
- Fechas locales: usar siempre `fechaHoyLocal()` de `lib/negocio/formato.ts` (no `new Date().toISOString()` que da UTC)

---

## 2. Pantallas y rutas

### 2.1 `/` — Dashboard (grilla de habitaciones)

**BRD:** PR-007, CE-001, AL-008

**Descripción:** Vista principal. Grilla de habitaciones **agrupadas por piso** (hoy 2 pisos: 19 habitaciones en el piso 1 + 5 en el piso 2 = 24). La estructura física es la fuente única `lib/negocio/habitaciones.ts` (`PISOS`). Cada tarjeta muestra número, nombre del arrendatario (si hay uno), y semáforo de estado de pago del mes actual.

**Datos que necesita:**
```ts
// Calculado en el servidor por <HabitacionGrid> (lee Prisma directo y agrupa por piso).
// Forma real: { piso: number; habitaciones: HabitacionVista[] }[]
type HabitacionVista = {
  piso: number
  numero: number           // 1..total del piso (según PISOS)
  estado: 'libre' | 'activo'
  arrendatario?: {
    id: number
    nombre: string
    estadoPago: 'pagado' | 'al_dia' | 'pendiente' | 'vencido'
    diasRestantes: number  // días hasta fecha de pago vigente (negativo = vencido)
    prorroga: { tipo: string; dia: number; mes: number } | null  // prórroga vigente (RN-023): su día y mes en hora de Chile
  }
}
```

**Layout:**
- Header: título "Gestión de Arriendos" + mes/año actual + botón "Nuevo arrendatario"
- Grid: `grid-cols-4` en móvil, `grid-cols-5` en tablet+
- Cada tarjeta: número habitación (grande), nombre (truncado a 12 chars), badge semáforo
- Leyenda, en este orden: 🟢 Al día / 🟡 Por vencer / 🔴 Vencido / 🟣 Prórroga (punto violeta de 12 px, SIN número: cada prórroga tiene su propio día, que muestra el círculo de la habitación, RN-023). Sin «Libre»: la tarjeta libre ya dice «Libre». Espacio `gap-3`: a 375 px de ancho las 4 entradas caben en una línea (336 de 343 px). Pedido del dueño el 2026-12-08.
- Tap en habitación ocupada → navega a `/arrendatarios/[id]`
- Tap en habitación libre → navega a `/arrendatarios/nuevo?habitacion=[n]`
- Nav inferior: **Recaudación · Boletas · Prórrogas · Avisos · Salir** (el botón "Pagos" fue eliminado en v1.1; nav en `app/(dashboard)/page.tsx`)

**Componentes usados:** `<HabitacionGrid>`, `<HabitacionCard>`, `<SemaforoEstado>`

---

### 2.2 `/arrendatarios/nuevo` — Registrar arrendatario

**BRD:** PR-001, RN-001, RN-002, CB-007

**Descripción:** Formulario para ingresar un nuevo arrendatario.

**Campos del formulario:**
| Campo | Tipo | Validación |
|-------|------|-----------|
| Nombre completo | text | requerido, min 2 chars |
| Teléfono WhatsApp | text | requerido, solo dígitos, 9-12 chars |
| Piso + Habitación | 2 selects | requerido; se elige piso y luego una habitación libre de ese piso |
| Fecha de entrada | date | requerido, permite fechas futuras (arrendatario que aún no llega) |
| Día de pago | solo lectura (derivado) | No se ingresa: se deriva del día de la fecha de entrada y se muestra como texto. El backend exige que coincida con el día de entrada (límite 1-31) |
| Monto mensual | number | requerido, > 0 |
| Estado del primer mes | radio + monto | requerido: «Pago completo recibido» (default) o «Abono parcial recibido» con el campo «Monto recibido» (0 < recibido < monto; `validarPrimerPago`, mismo mensaje que el API). En registro histórico (D-01) la opción parcial se deshabilita |

**Comportamiento:**
- Si viene con `?habitacion=N` en la URL → el campo habitación se pre-llena y deshabilita
- Al enviar: `POST /api/arrendatarios`
- Error si habitación ocupada (RN-001, CB-007): mostrar mensaje "Habitación ocupada. Da de baja al arrendatario actual primero."
- Éxito: pago completo → redirigir a `/`; abono parcial → redirigir a `/arrendatarios/[id]` (ahí se ve «$100.000 / $150.000» y «+ Abono»)

**Componentes usados:** `<ArrendatarioForm>`

---

### 2.3 `/arrendatarios/[id]` — Detalle arrendatario

**BRD:** PR-008, CE-005, AL-006

**Descripción:** Vista completa de un arrendatario. Es la pantalla que el admin muestra al arrendatario cuando pide información.

**Secciones:**

**A — Cabecera**
- Nombre, habitación, estado (activo/baja), badge semáforo mes actual

**B — Datos de pago**
- Fecha de entrada original (editable **solo para corregir** un error de registro, con advertencia — RN-002 / decisiones D-07)
- Fecha de pago vigente (resaltado si hay prórroga activa)
- Monto mensual actual
- Días restantes / días vencido

**C — Estado penalización** (solo si existe)
- Monto deuda penalización
- Estado: pagada / pendiente
- Botón "Registrar pago penalización"

**D — Pagos y abonos**
- «Abonos recibidos» (dentro de datos de pago): crédito disponible (`creditoDisponible`) / cupo.
- «Pagos confirmados»: cada mes pagado con su monto («Ver más» para el resto).
- «Abonos registrados»: TODOS los registros de dinero, del más reciente al más antiguo, con fecha y
  monto (sin hora), editar y eliminar (CE-005, B-009). `fechaAbono` se guarda como fecha a medianoche
  UTC, así que se muestra con `timeZone: "UTC"` (en hora de Chile se vería un día antes).
- Botón «+ Abono» → pantalla de registro (`<PagoForm>` y la misma lista de abonos).

**E — Prórrogas activas** (si hay)
- Tipo, nueva fecha, mes afectado (si temporal)

**F — Acciones**
- Botón "Registrar prórroga" → abre modal `<ProrrogaForm>`
- Botón "Cambiar habitación" → abre modal `<CambioHabitacionForm>`
- Botón "Dar de baja" → confirmación → `PUT /api/arrendatarios/[id]` con `estado: 'baja'`

**Datos que necesita:**
```ts
// GET /api/arrendatarios/[id] → ArrendatarioDetalle
// ⚠️ Estructura de nivel superior DESACTUALIZADA (drift fuera del alcance de la pasada de
//    contratos): la respuesta real NO agrupa en `pagosPorMes`; devuelve `abonos[]` +
//    `pagosMensuales[]` planos, y agrega `fechaPagoVigHoy` y `abonosDisponibles`.
//    Fuente real: app/api/arrendatarios/[id]/route.ts:98-137.
type ArrendatarioDetalle = {
  id: number
  nombre: string
  telefono: string
  habitacion: number
  fechaEntrada: string      // ISO date
  fechaPagoOrig: number     // día original
  fechaPagoVig: number      // día vigente
  monto: number
  estado: 'activo' | 'baja'
  estadoPagoMesActual: 'pagado' | 'al_dia' | 'pendiente' | 'vencido'
  diasRestantes: number
  pagosPorMes: {
    mes: number
    anio: number
    abonos: { id: number; monto: number; fechaAbono: string }[]
    totalAbonado: number
    estadoPago: 'pagado' | 'al_dia' | 'pendiente' | 'vencido'
  }[]
  prorrogaActiva?: {
    tipo: 'temporal' | 'permanente'
    id: number
    nuevaFechaPago: string   // ISO (campo DateTime serializado), NO un día 1-28
    mes: number | null
    anio: number | null
  }
  deudaPenalizacion?: {
    monto: number
    pagada: boolean
  }
}
```

**Componentes usados:** `<ArrendatarioDetalle>`, `<SemaforoEstado>`, `<PagoForm>` (modal), `<ProrrogaForm>` (modal), `<CambioHabitacionForm>` (modal)

---

### 2.4 `/arrendatarios/[id]/editar` — Editar arrendatario

**BRD:** PR-ALT-004, RN-008, RN-010

**Descripción:** Formulario de edición. Solo algunos campos son editables.

**Campos editables:**
| Campo | Editable | Restricción |
|-------|---------|-------------|
| Nombre | ✅ | — |
| Teléfono | ✅ | — |
| Habitación | ✅ | Solo libres disponibles (RN-010) |
| Monto mensual | ✅ | Aplica desde mes actual (RN-008) |
| Fecha de entrada | ⚠️ | Editable **solo para corregir** un error de registro, con advertencia (RN-002 / decisiones D-07) |
| Día de pago original | ⚠️ | Se deriva del día de la fecha de entrada; cambia si se corrige la entrada |

- Monto: mostrar nota "El nuevo monto aplica desde este mes. El historial previo conserva los montos originales."
- Habitación: si cambia → validar que destino esté libre (CB-007)
- Al guardar: `PUT /api/arrendatarios/[id]`

---

### 2.5 `/pagos` — Lista rápida de abonos

> ⚠️ Esta ruta existe pero **no tiene acceso desde el menú principal desde v1.1** (botón "Pagos" eliminado del nav inferior).

**BRD:** PR-002, PR-ALT-001, RN-011, RN-012

**Descripción:** Lista de todos los arrendatarios activos ordenados por último abono, con acceso directo a `+Abono` de cada uno. Muestra estado del ciclo (Pagado / Xd restantes / Xd vencido).

**Layout:**
- Lista de arrendatarios activos, ordenados por `fechaAbono` más reciente desc
- Cada fila: semáforo · nombre · habitación · estado ciclo (`"Pagado"` si mes confirmado, o días restantes/vencidos)
- Tap → navega a `/arrendatarios/[id]/pago`

**Componentes usados:** `<SemaforoEstado>` (server component)

---

### 2.6 `/prorrogas` — Gestión de prórrogas

**BRD:** PR-003, PR-012, PR-ALT-002, PR-ALT-003, RN-004, RN-005, RN-006, RN-022, RN-023, CB-016, CB-017, CB-018

**Descripción:** las prórrogas vigentes y el historial de todas las demás. El estado de cada una lo calcula `estadoProrroga` (§5.7c) con TODAS las prórrogas de la persona y sus meses pagados.

**Layout:**
- Total de multas pendientes (permanentes con `penalizacionPagada = false`), solo si hay.
- **Vigentes (n)**, ordenadas por fecha. Cada fila: círculo violeta (28 px) con el día, nombre, «Hab. piso-n» y «Paga el DD-MM-AAAA · faltan N días» (temporal) o «Permanente: paga el día N de cada mes» con la multa. Tocar la fila abre la ficha. Las temporales llevan «Anular» (`<AnularProrrogaButton>`: pide confirmación y llama `PATCH /api/prorrogas/[id]/anular`, §4.7.ter).
- **Historial (n)**, plegado (`<details>`), la más reciente primero. Cada fila: nombre, habitación, «Prometió pagar el DD-MM-AAAA» (o el día de la permanente) y el motivo: «Mes pagado · registrado el …», «No pagó en la fecha» (con «nueva prórroga al …» si se registró otra), «Cambió la fecha al …», «Reemplazada por una prórroga permanente», «Anulada el …», «Multa pagada» o «Dado de baja antes de resolverla».
- Una prórroga se registra desde la ficha (`/arrendatarios/[id]/prorroga`, `<ProrrogaForm>`), no desde esta página.

---

### 2.7 `/recaudacion` — Dashboard financiero

**BRD:** PR-006, CE-004, DA-014, DA-015, DA-016, CA-006

**Descripción:** Resumen financiero del año y desglose por mes.

**Layout:**

**A — Resumen anual** (tarjetas grandes)
- Total recaudado en el año actual: `$X.XXX.XXX`
- Pendiente por recaudar este mes: `$XXX.XXX`

**B — Desglose mensual** (tabla o cards por mes)
| Mes | Recaudado | Pendiente | % |
|-----|---------|----------|---|
| Enero | $1.200.000 | $0 | 🟢 100% |
| Mayo | $900.000 | $300.000 | 🟡 75% |

- Solo muestra meses desde enero del año actual hasta el mes vigente
- Clic en mes → expande detalle por arrendatario

**Datos que necesita:**
```ts
// GET /api/recaudacion?anio=2026 → ResumenRecaudacion
type ResumenRecaudacion = {
  anio: number
  totalAnual: number
  meses: {
    mes: number          // 1-12
    recaudado: number
    pendiente: number
    porcentaje: number   // 0-100
    detalle: {
      arrendatarioId: number
      nombre: string
      piso: number
      habitacion: number
      monto: number       // esperado de ese arrendatario ese mes (baja: lo recibido)
      pagado: boolean     // true si el mes está confirmado (PagoMensual)
      estado: 'pagado' | 'pendiente' | 'vencido'
    }[]
  }[]
}
```

**Componentes usados:** `<RecaudacionDashboard>`, `<MesCard>`, `<SemaforoEstado>`

---

### 2.8 `/avisos` — Avisos push al celular

**BRD:** AL-009, AL-010, PR-010, CE-006, CE-007

**Descripción:** Server Component (`force-dynamic`). Explica en dos frases qué se avisa (plazo vencido y compromiso de pago), muestra `<ActivarAvisos>` (§3.10) y los **últimos 5 avisos enviados**, de las dos tablas mezcladas por fecha de envío (`AvisoVencimiento`: «Plazo de <mes>»; `AvisoCompromiso`: «Compromiso de pago del <día> de <mes>»; en ambos nombre, habitación y fecha y hora en Chile; cada fila lleva a la ficha del arrendatario). Cada tabla se lee por separado: si falla una, se muestra la otra con la nota «No se pudo cargar una parte del historial»; si fallan las dos, muestra «No se pudo cargar el historial de avisos» sin romper la pantalla. Se llega desde el ítem 🔔 «Avisos» de la navegación inferior de `/`.

---

## 3. Componentes UI

### 3.1 `<HabitacionGrid>`

```ts
// components/habitaciones/HabitacionGrid.tsx
// Async Server Component — NO recibe props: lee Prisma directamente y agrupa por piso.
export default async function HabitacionGrid(): Promise<JSX.Element>
```
- Server Component — hace su propia consulta (no consume `GET /api/habitaciones`)
- Recorre `PISOS` y renderiza una sección por piso, con sus `<HabitacionCard>` en grid

---

### 3.2 `<HabitacionCard>`

```ts
// components/habitaciones/HabitacionCard.tsx
type Props = {
  habitacion: HabitacionVista
}
```
- Client Component (necesita `onClick` para navegación)
- Altura fija: `h-24` en móvil
- Fondo según estado: verde/amarillo/rojo/gris (libre)
- Muestra: número (grande, bold), nombre (truncado), badge días
- Prórroga vigente (`arrendatario.prorroga`, RN-023): círculo violeta (`bg-violet-600 rounded-full`, texto blanco, 24×24 px) arriba a la derecha con el día prometido; `title` y `aria-label` con la fecha completa. Reemplaza el punto amarillo, que se confundía con el amarillo «Por vencer» del semáforo. Medido el 2026-12-05 a 375 px de ancho: no toca el número de la habitación (7 px de separación en el peor caso, «19» con «28»); contraste 5,7:1. El dueño pidió el círculo el 2026-12-08 (antes era un cuadrado de esquinas redondeadas); medido ese día a 375 px: el «28» cabe con 4 px libres a cada lado.

---

### 3.3 `<SemaforoEstado>`

```ts
// components/pagos/SemaforoEstado.tsx
type Props = {
  estado: 'pagado' | 'al_dia' | 'pendiente' | 'vencido' | 'libre'  // 'libre' = habitación sin arrendatario
  size?: 'sm' | 'md' | 'lg'   // default: 'md'
  showLabel?: boolean          // default: false
}
```
- Colores: verde/amarillo/rojo/gris
- Variante `size='sm'`: solo círculo de color (para tabla)
- Variante `size='lg'`: círculo + texto descriptivo

---

### 3.4 `<ArrendatarioForm>`

```ts
// components/arrendatarios/ArrendatarioForm.tsx
type Props = {
  habitacionesLibres: { piso: number; habitacion: number }[]
  habitacionPreseleccionada?: number
  pisoPreseleccionado?: number
}
```
- Client Component; errores inline (no toast)
- Primer mes (RN-015): radio `primerPagoEstado` («completo» | «parcial»). Con «parcial» aparece el campo «Monto recibido» con su propia etiqueta (fuera de la opción, para que no pase desapercibido) y un aviso en vivo: «de $150.000 → quedarán pendientes $50.000», o el error en rojo. Valida con `validarPrimerPago` (`lib/validaciones/alta.ts`), la misma función que usa el API. En registro histórico (`mesesBackfill(...) > 0`, D-01) la opción parcial se deshabilita y, si cambia la fecha de entrada, el estado vuelve a «completo».
- Envía `primerPagoEstado` y `primerPagoMonto`; tras un abono parcial navega a la ficha del arrendatario.

---

### 3.5 `<PagoForm>`

```ts
// components/pagos/PagoForm.tsx
type Props = {
  arrendatarioId: number
  monto?: number            // monto mensual (para mostrar barra de progreso)
  abonosDisponibles?: number  // creditoCiclo actual (para la barra)
  onSuccess?: () => void
  onCancel?: () => void
}
```
**Campos:**
- Monto del abono (number, > 0) — sin mes destino (RN-011)
- Fecha del abono (date, permite retroactiva — RN-012, default: `fechaHoyLocal()`)

**Validaciones (backend):**
- `creditoCiclo + montoNuevo > cupo` (cupo = monto × max(1, mesesImpagos)) → 422 con mensaje de cap (RN-017)
- Si ya hay abonos que cubren el mes → "Ya hay $X disponibles. Confirma el mes primero."

**Post-submit:** reset de campos (monto vacío, fecha = hoy)

### 3.5b `<PagarMesButton>`

```ts
// components/pagos/PagarMesButton.tsx
type Props = {
  arrendatarioId: number
  mesActual: number
  anioActual: number
  mesYaPagado: boolean
  esAlDia: boolean
  totalAbonos: number   // creditoCiclo
  monto: number
}
```
- Si `mesYaPagado`: muestra `"✓ Mes pagado"` (gris, disabled)
- Si `esAlDia` (`al_dia` o `pendiente`: aún no vence): muestra `"Al día"` (gris, disabled)
- Si hay abonos (`totalAbonos > 0`) pero `totalAbonos < monto`: muestra `"Pagar con abono"` (gris,
  disabled; el mes está abonado, no pagado — D-09)
- Si `totalAbonos >= monto`: muestra `"Pagar con abono"` (verde) → `POST /api/pagos-mensuales`
- Si no hay abonos: muestra `"Confirmar pago"` (verde) → mismo endpoint

### 3.5c `<PagosConfirmadosLista>`

```ts
// components/pagos/PagosConfirmadosLista.tsx
type PagoConfirmado = { id: number; mes: number; anio: number; monto: number; fechaPago: string }
```
- Muestra pagos mensuales confirmados (2 por defecto, "Ver más" para el resto)
- `fechaPago` = `Date.UTC(anio, mes-1, fechaPagoVig, 12)` — día de pago del mes, no `confirmadoEn`

### 3.5d `<EditarAbonoForm>`

```ts
// components/pagos/EditarAbonoForm.tsx
type Props = {
  abono: { id: number; monto: number; fechaAbono: string }
  onCancel: () => void
  onSuccess: () => void
}
```
- Edición inline del monto y fecha de un abono existente (RN-013)
- `PUT /api/abonos/[id]`

---

### 3.6 `<ProrrogaForm>`

```ts
// components/prorrogas/ProrrogaForm.tsx
type Props = {
  arrendatarioId: number
  arrendatario: {
    nombre: string
    fechaEntrada: string
    fechaPagoOrig: number
    monto: number
  }
  fechaAnclaISO: string       // ancla del calendario (RN-004), "YYYY-MM-DD"
  onSuccess?: () => void
  onCancel?: () => void
}
```
**Campos:**
- Tipo: radio "Temporal (solo un mes)" / "Permanente (nueva fecha estable)"
- Nueva fecha de pago: `input type="date"` (`YYYY-MM-DD`, `min` = hoy) — **fecha completa, no un día 1-28**
- No hay campo de mes/año: cuando es temporal, el mes/año afectado se derivan de la fecha elegida

**Lógica de penalización (solo permanente):**
- Calcular automáticamente: `monto ÷ 30 × días de deferimiento` (cuánto se corre la fecha respecto al vencimiento del ciclo actual; ver §5.2). **No** son días desde la fecha de entrada.
- Mostrar preview: "Penalización calculada: $12.500 (10 días × $1.250/día)"
- El campo es de solo lectura (calculado en frontend, confirmado en backend)

**POST /api/prorrogas** (contrato canónico en §4.8):
```ts
{
  arrendatarioId: number
  tipo: 'temporal' | 'permanente'
  nuevaFechaPago: string   // "YYYY-MM-DD" — el backend deriva mes/año de esta fecha
}
```
Backend calcula y persiste `deudaPenalizacion`.

---

### 3.7 `<CambioHabitacionForm>`

```ts
// components/arrendatarios/CambioHabitacionForm.tsx
type Props = {
  arrendatarioId: number
  pisoActual: number
  habitacionActual: number
  montoActual: number
  habitacionesLibres: { piso: number; habitacion: number }[]
  onCancel: () => void
  onSuccess: () => void
}
```
**Campos:**
- Nueva habitación (select de habitaciones libres por piso; el `value` es `"piso-habitacion"` — RN-010)
- Nuevo monto mensual (aplica desde este mes — RN-008)

**No existe una ruta `/habitacion` dedicada.** El form reutiliza el endpoint de edición `PUT /api/arrendatarios/[id]`:
```ts
{ piso: number; habitacion: number; monto: number }
```

---

### 3.8 `<Modal>`

```ts
// components/ui/Modal.tsx
type Props = {
  isOpen: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
}
```
- Overlay oscuro, cierra con Esc y click fuera
- Animación: `transition-opacity`

---

### 3.9 `<Toast>`

```ts
// components/ui/Toast.tsx
type Props = {
  message: string
  type: 'success' | 'error' | 'warning'
  duration?: number  // ms, default: 3000
}
```
- Posición: bottom-center en móvil
- Auto-desaparece

---

### 3.10 `<ActivarAvisos>`

**BRD:** AL-009, PR-010 · Client Component (`components/avisos/ActivarAvisos.tsx`)

**Estados:** `cargando` · `falta_instalar` (iPhone/iPad con la app abierta desde Safari: muestra los 3 pasos de «Agregar a pantalla de inicio») · `no_soportado` · `sin_configurar` (el servidor no tiene las claves: `GET /api/push/clave` responde 503) · `denegado` (indica Ajustes → Notificaciones → «Arriendos») · `inactivo` (botón «Activar avisos») · `activo` (botones «Enviar aviso de prueba» y «Desactivar avisos»).

**Flujo:** al montar registra `/sw.js`, espera `serviceWorker.ready` y pide la clave pública; si el permiso ya estaba dado y existe la suscripción, la vuelve a registrar en el servidor (idempotente). Al tocar «Activar avisos» pide el permiso (`Notification.requestPermission`) y luego `pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })`. El registro del service worker y la clave se cargan **antes** del toque, porque Apple exige pedir el permiso desde un gesto del usuario. Solo funciona en iPhone con iOS 16.4 o superior y la app instalada en la pantalla de inicio.

---

## 4. API endpoints

### Convención de respuestas

```ts
// Éxito
{ data: T }

// Error
{ error: string; code?: string }
```

Códigos HTTP: `200 OK`, `201 Created`, `400 Bad Request`, `404 Not Found`, `409 Conflict` (habitación ocupada), `422 Unprocessable Entity` (validación negocio)

---

### 4.1 `GET /api/habitaciones`

**BRD:** PR-007

> ⚠️ **Endpoint huérfano.** Ningún cliente lo consume: la grilla del dashboard usa el Server
> Component `<HabitacionGrid>` (§3.1), que lee Prisma directo. Además quedó desactualizado —
> `TOTAL_HABITACIONES = 20` fijo y **sin `piso`**, mientras el modelo real son 24 habitaciones en
> 2 pisos (`PISOS` en `lib/negocio/habitaciones.ts`). Hay una tarea aparte para borrarlo.

```ts
// Response: { data: HabitacionVista[] }   (plano, sin piso — stale)
// Lógica:
// 1. Buscar arrendatarios activos
// 2. Para cada habitación 1-20 (constante TOTAL_HABITACIONES):
//    - Si hay arrendatario activo: calcular estadoPago del mes actual
//    - Si no hay arrendatario: { numero, estado: 'libre' }
// 3. Siempre retorna array de 20 items
```

---

### 4.2 `GET /api/arrendatarios`

Lista arrendatarios activos (para selects y listas).

```ts
// Query params: ?estado=activo|baja|all (default: activo)
// Response: { id, nombre, habitacion, fechaPagoVig, estadoPago }[]
```

---

### 4.3 `POST /api/arrendatarios`

**BRD:** PR-001, RN-001, RN-015

```ts
// Body
{
  nombre: string
  telefono: string
  piso: number
  habitacion: number
  fechaEntrada: string         // ISO date
  fechaPagoOrig: number        // día 1-31; debe coincidir con el día de fechaEntrada
  monto: number
  primerPagoEstado: "completo" | "parcial"  // RN-015 (obligatorio; sin él → 400)
  primerPagoMonto?: number     // recibido al entrar; con "completo" puede omitirse (= monto)
  // + identidad/contacto (ver route.ts:43-60): tipoIdentificacion (requerido);
  //   identificacion y direccion (obligatorias si tipoIdentificacion === "rut");
  //   nombreEmergencia, telefonoEmergencia (opcionales)
}
// Validaciones:
// - piso+habitacion no ocupada (RN-001) → 409 si ocupada
// - fechaPagoOrig entre 1 y 31 (LIMITES.DIA_PAGO_MAX) y === día de fechaEntrada → 400 si no
// - tipoIdentificacion requerido; si "rut": identificacion válida + direccion → 400 si falta
// - (NO valida que fechaEntrada no sea futura; el formulario las permite)
// - primerPagoEstado/primerPagoMonto (RN-015, lib/validaciones/alta.ts:validarPrimerPago):
//   "completo" → el abono es el monto; "parcial" → 0 < recibido < monto y sin meses de
//   backfill (D-09). Si no cumple → 400 con el mensaje de la regla.
// Nota: fechaPagoVig = fechaPagoOrig al crear
// Efectos (lib/negocio/alta.ts:planAlta, en UNA transacción): siempre un Abono por lo
//   recibido (fechaAbono = fechaEntrada a las 12:00Z). "completo": además PagoMensual del
//   mes de entrada por el arriendo + backfill D-01. "parcial": NINGÚN PagoMensual — el mes
//   queda sin confirmar (D-09, CA-008).
// Response: { data: { id } }
```

---

### 4.4 `GET /api/arrendatarios/[id]`

**BRD:** PR-008

Retorna `ArrendatarioDetalle` completo (ver sección 2.3).

```ts
// Lógica:
// 1. Fetch arrendatario + pagos + prorrogas
// 2. Agrupar pagos por mes/año
// 3. Calcular estadoPago por mes (lib/negocio/semaforo.ts)
// 4. Calcular diasRestantes (lib/negocio/semaforo.ts)
// 5. Detectar prorrogaActiva del mes actual
// 6. Detectar deudaPenalizacion no pagada
```

---

### 4.5 `PUT /api/arrendatarios/[id]`

**BRD:** PR-004, PR-ALT-004, RN-008, RN-010

```ts
// Body (todos opcionales, solo lo que cambia)
{
  nombre?: string
  telefono?: string
  piso?: number          // cambia junto con habitacion (RN-010)
  habitacion?: number    // validar libre (RN-010)
  monto?: number         // aplica desde este mes (RN-008)
  fechaEntrada?: string  // ISO date — corrección de registro (RN-002 / D-07)
  fechaPagoOrig?: number // 1-31; al cambiarlo también se reajusta fechaPagoVig
  estado?: 'baja'        // dar de baja
  // + identidad/contacto: tipoIdentificacion, identificacion, direccion,
  //   nombreEmergencia, telefonoEmergencia (ver route.ts:150-164)
}
// Si cambia piso/habitacion → verificar que destino esté libre (409 si ocupada)
// Si estado='baja' → habitacion queda disponible; además se cierra por FIFO el mes
//   impago más antiguo con lo realmente abonado del ciclo (ver §5.4)
// Response: { data: { id } }
```

---

### 4.6 `POST /api/abonos`

**BRD:** PR-002, RN-011, RN-012, RN-017, RN-018

```ts
// Body
{
  arrendatarioId: number
  monto: number
  fechaAbono: string   // ISO date (permite retroactiva)
}
// Validaciones:
// - monto > 0 y <= LIMITES.MONTO_MAX
// - creditoCiclo + monto > cupo dinámico (monto × max(1, mesesImpagos)) → 422 (RN-017)
//   Mensaje 1: "Ya hay $X disponibles. No puedes agregar más hasta confirmar el mes."
//   Mensaje 2: "El abono excede el cupo. Máximo: $espacio"
// Response: { data: { id } }
// Nota: sin campo mes/anio — el abono no tiene mes destino (RN-011)
```

---

### 4.6b `PUT /api/abonos/[id]` · `DELETE /api/abonos/[id]`

**BRD:** RN-013 (un abono se corrige: editar o eliminar)

```ts
// PUT — Body
{
  monto?: number       // revalida el cupo del ciclo excluyendo el monto actual
  fechaAbono?: string  // no puede ser futura
}
// DELETE — sin body. Elimina un abono mal ingresado (mecanismo de corrección).
// Lo que NO tiene endpoint de borrado es PagoMensual (confirmación de mes) — ver CB-006.
```

---

### 4.6c `POST /api/pagos-mensuales`

**BRD:** RN-018 — confirmación del mes (cierra el ciclo de abonos)

```ts
// Body
{
  arrendatarioId: number
  mes: number          // mes/anio "de referencia": tope hasta el que se consideran vencidos
  anio: number         // (NO es necesariamente el mes que se confirma — ver lógica)
}
// Lógica (FIFO — confirma el/los mes(es) impago(s) más antiguo(s), no el del body):
// - Calcula el crédito disponible (creditoDisponible: incluye lo que sobró de pagos anteriores, D-11)
//   y la lista de meses impagos YA VENCIDOS
//   (soloVencidos, comparado en TZ Chile).
// - Sin abonos: confirma el mes vencido más antiguo (1 mes).
// - Con abonos suficientes: confirma, del más antiguo al más nuevo, tantos meses vencidos
//   como alcance a cubrir el crédito (puede confirmar VARIOS meses).
// - Cada mes se upsertea como PagoMensual { arrendatarioId, mes, anio, monto, confirmadoEn }.
// - uniqueConstraint: (arrendatarioId, mes, anio). Si no hay meses vencidos → 409.
// Response: { data: { ids: number[]; mesesPagados: { mes: number; anio: number }[] } }
```

---

### 4.7.bis `PATCH /api/prorrogas/[id]/pagar`

**BRD:** RN-004 actualizada, RN-016 | SPEC §3.x

Marca la penalización de una prórroga permanente como pagada. Irreversible.

```ts
// Sin body
// Validaciones:
// - prórroga existe → 404 si no
// - prorroga.tipo === "permanente" → 400 si no
// - prorroga.penalizacionPagada === false → 409 si ya pagada (RN-016)
// Actualiza: prorroga.penalizacionPagada = true
// Response: { data: { id } }
```

### 4.7.ter `PATCH /api/prorrogas/[id]/anular`

**BRD:** RN-023, CB-018 | SPEC §2.6

Anula una prórroga temporal. No se deshace.

```ts
// Sin body
// Validaciones:
// - id entero positivo → 400 si no (sin consultar la base)
// - prórroga existe → 404 si no
// - prorroga.tipo === "temporal" → 400 si no (la permanente cambió el día de pago y tiene multa)
// - prorroga.anuladaEn === null → 409 si ya estaba anulada
// Actualiza solo anuladaEn = ahora, con updateMany({ where: { id, anuladaEn: null } }): si llegan dos pedidos a la vez,
// uno anula y el otro recibe 409. No borra nada.
// Response: { data: { id } }
```

### 4.8 `POST /api/prorrogas`

**BRD:** PR-003, RN-004, RN-005, PR-ALT-002, PR-ALT-003

```ts
// Body
{
  arrendatarioId: number
  tipo: 'temporal' | 'permanente'
  nuevaFechaPago: string   // "YYYY-MM-DD" (fecha completa, NO un día 1-28); no anterior a hoy → 400
}
// mes/año NO vienen en el body: el backend los deriva de nuevaFechaPago.
// Lógica backend:
// 1. Si permanente:
//    a. Calcular penalización: lib/negocio/penalizacion.ts (días de deferimiento)
//    b. Persistir deudaPenalizacion en Prorroga
//    c. Actualizar fechaPagoVig en Arrendatario (= día de nuevaFechaPago)
// 2. Si temporal:
//    a. No actualiza fechaPagoVig
//    b. Solo registra la prórroga (mes/año derivados de la fecha)
// Response: { data: { id, deudaPenalizacion: number | null } }
```

---

### 4.9 `GET /api/recaudacion`

**BRD:** PR-006, DA-014, DA-015, DA-016

```ts
// Query: ?anio=2026 (default: año actual)
// Response: ResumenRecaudacion (ver sección 2.7)
// Lógica (lib/negocio/recaudacion.ts:computarRecaudacion — PagoMensual, NO suma de abonos):
// 1. Para cada mes (1 a mes actual):
//    a. Incluir a cada arrendatario cuyo mes de entrada ya llegó.
//    b. Recaudado = suma de los PagoMensual CONFIRMADOS de ese mes.
//       NO se suman abonos: el abono se consume al confirmar el mes; sumarlo
//       además contaría el mismo dinero dos veces.
//    c. Esperado = monto acordado de cada arrendatario incluido.
//    d. Pendiente = max(0, esperado − recaudado).
// 2. Total anual = suma de lo recaudado de todos los meses.
// Reglas de BAJA (ver §5.4 y docs/decisiones_negocio.md):
//    - Un mes ya confirmado (con PagoMensual) siempre cuenta, aunque esté de baja.
//    - Un mes cerrado de una baja vale lo REALMENTE recibido (cierre por lo
//      abonado), no el monto teórico.
//    - Un mes SIN pago de una baja no se espera, sea anterior o posterior a su salida
//      (se dio de baja a quien dejó de pagar: esa plata no vuelve).
```

---

### 4.10 `POST /api/alertas` (manual) — ❌ NO EXISTE

**BRD:** AL-005

No hay endpoint de alerta manual. El **único** endpoint de alertas es el cron
`GET /api/alertas/cron` (§4.11); el envío por WhatsApp (`lib/alertas/whatsapp.ts`) solo se
dispara desde ese cron. Si a futuro se agrega disparo manual, documentar aquí el contrato real.

---

### 4.11 `GET /api/alertas/cron`

**BRD:** PR-005, RN-009, CA-001, CB-003

Endpoint que ejecuta Vercel Cron diariamente a las 9:00 AM.

```ts
// Sin body. Requiere Authorization: `Bearer ${CRON_SECRET}` → 401 si falta o no coincide.
// Lógica:
// 1. Obtener fecha de mañana
// 2. Buscar arrendatarios con fechaPagoVig = día de mañana
// 3. Para cada uno: enviar alerta a arrendatario + admin (RN-014: por separado)
// 4. Detectar fin de mes sin pago (CB-003):
//    - Si hoy es último día del mes
//    - y hay arrendatarios sin pago ni prórroga registrada
//    - → alerta al admin
// Response: { data: { fecha: string,                  // ISO
//                     alertasCobroEnviadas: number,
//                     alertasFinMesEnviadas: number,
//                     errores: string[] } }
```

**Configuración Vercel Cron** (`vercel.json`):
```json
{
  "crons": [{
    "path": "/api/alertas/cron",
    "schedule": "0 12 * * *"
  }]
}
```
*(12:00 UTC = 9:00 AM Chile hora de invierno)*

---

### 4.12 `GET /api/push/clave`

**BRD:** AL-009, PR-010 · Requiere sesión de admin.

```ts
// Response 200: { data: { clavePublica: string } }   ← clave pública VAPID (no es secreta)
// Response 503: { error }                              ← faltan las variables VAPID en el servidor
```

### 4.13 `POST /api/push/suscripcion` · `DELETE /api/push/suscripcion`

**BRD:** AL-009, PR-010, DA-017 · Requiere sesión de admin.

```ts
// POST body = PushSubscription.toJSON(): { endpoint: string, keys: { p256dh: string, auth: string } }
//   Valida (lib/validaciones/push.ts): endpoint https público (no localhost ni IP, ≤ 1000 caracteres);
//   p256dh y auth en base64url. Guarda con upsert por `endpoint` (idempotente: el mismo dispositivo no se duplica).
//   Response 201: { data: { registrado: true } } · 400: { error } si la validación falla.
// DELETE body: { endpoint: string }
//   Response 200: { data: { eliminado: true } }  (quitar un dispositivo que no estaba registrado no es error)
```

### 4.14 `POST /api/push/prueba`

**BRD:** AL-009, PR-010 · Requiere sesión de admin. `maxDuration = 30`.

```ts
// Body opcional: { endpoint } → la prueba va solo a ese dispositivo; sin body, a todos.
// Responde de inmediato { data: { segundos: 12, dispositivos: n } } y envía el aviso "Aviso de prueba"
// 12 segundos después (`after()` de Next), para que el administrador alcance a cerrar la app o bloquear el teléfono
// y compruebe que el aviso llega igual.
// 404 si el dispositivo no está registrado · 503 si faltan las claves VAPID · 400 si el endpoint es inválido.
```

### 4.15 `GET /api/push/cron`

**BRD:** AL-009, AL-010, PR-009, PR-011, RN-019, RN-020, RN-022, CA-007, CA-009

```ts
// Vercel Cron, una vez al día (`vercel.json`: "0 12 * * *"). Ruta pública para el middleware; requiere
// Authorization: `Bearer ${CRON_SECRET}` → 401 si falta o no coincide. 500 si faltan las claves VAPID.
// Lógica:
// 1. Lee los dispositivos registrados. Si no hay ninguno →
//    { data: { fecha, dispositivos: 0, plazos: 0, compromisos: { detectados: 0 } } } (CB-010).
// 2. Lee los arrendatarios activos y los avisos ya enviados; plazosVencidosRecientes() (§5.7b) decide qué plazos avisar.
// 3. enviarAvisosDeVencimiento() (§5.8): reserva cada plazo en AvisoVencimiento (única por arrendatario+mes+año),
//    envía a cada dispositivo y borra los que respondan 404/410 (CB-009). Si ningún dispositivo lo recibió,
//    libera la reserva para reintentar en la próxima corrida (CB-011).
// 4. DESPUÉS (un fallo aquí nunca frena el paso 3): vuelve a leer los dispositivos (el paso 3 pudo borrar alguno),
//    lee los arrendatarios activos con una prórroga temporal cuya fecha cae en la ventana [hoy-3, hoy+1] (filtro grueso;
//    incluye TODAS sus prórrogas) y los AvisoCompromiso ya enviados; compromisosDePagoRecientes() (§5.7b) decide
//    cuáles avisar; enviarAvisosDeCompromiso() (§5.8) reserva cada prórroga en AvisoCompromiso (única por
//    prórroga), envía y libera igual que el paso 3 (RN-022, CB-015).
// Response: { data: { fecha, dispositivos, plazos, avisados, sinEntregar, yaAvisadosPorOtraCorrida,
//                     entregas, suscripcionesEliminadas, errores: string[],
//                     compromisos: { detectados, avisados, sinEntregar, yaAvisadosPorOtraCorrida,
//                                    entregas, suscripcionesEliminadas, errores: string[] } } }
// Si el paso 4 lanza una excepción: 500 { error, data: <resumen del paso 3> } (el paso 3 ya salió y es idempotente).
// Si el paso 3 lanza una excepción, el paso 4 NO corre ese día (500); se reintenta en la corrida siguiente, dentro del
// margen de 2 días (RN-020, RN-022).
```

**Configuración Vercel Cron** (`vercel.json`, segundo cron):
```json
{ "path": "/api/push/cron", "schedule": "0 12 * * *" }
```

---

## 5. Lógica de negocio (lib/)

### 5.1 `lib/negocio/semaforo.ts`

```ts
// BRD: DA-010, RN-009

// Determina el estado semáforo — basado en PagoMensual, no en suma de abonos
calcularEstadoPago(
  fechaPagoVig: number,  // día del mes (1-31)
  hoy: Date,
  mes: number,           // 1-12
  anio: number,
  pagoConfirmado: boolean, // true si existe PagoMensual para ese mes
  deudaVencida: boolean    // true si hay algún mes anterior impago ya vencido
): 'pagado' | 'al_dia' | 'pendiente' | 'vencido'
// Lógica (4 estados — BRD §6 DA-010):
// - 'pagado':   pagoConfirmado === true
// - 'vencido':  !pagoConfirmado y (ya venció el día de pago en TZ Chile, o deudaVencida)
// - 'pendiente' (amarillo): !pagoConfirmado y faltan 2 días o menos para vencer
// - 'al_dia'   (verde):     !pagoConfirmado y faltan más de 2 días
//
// IMPORTANTE: el estado 'parcial' NO existe. Un abono parcial no cambia el semáforo;
// el progreso (barra $X/$Y) se muestra en el detalle del arrendatario.
// La comparación de fechas se hace en TZ America/Santiago (Vercel corre en UTC).

// Días restantes hasta la fecha de pago del mes actual (en TZ Chile)
calcularDiasRestantes(
  fechaPagoVig: number,
  hoy: Date
): number
// Positivo = días hasta el pago · Negativo = días de atraso

// Días hasta el PRÓXIMO pago (si el mes actual ya está pagado, apunta al siguiente mes)
calcularDiasParaProximoPago(
  fechaPagoVig: number,
  hoy: Date,
  mesActualPagado: boolean
): number
```

---

### 5.2 `lib/negocio/penalizacion.ts`

```ts
// BRD: RN-004, RN-005

// Calcula monto de penalización: monto/30 × días de atraso
calcularPenalizacion(montoMensual: number, diasAtraso: number): number

// Ancla del calendario actual (Date completo):
// - nuevaFechaPago de la última prórroga permanente pagada, o
// - primer vencimiento derivado de fechaEntrada + fechaPagoOrig.
// Las prórrogas temporales NO afectan el ancla.
obtenerFechaAncla(
  fechaEntrada: Date,
  fechaPagoOrig: number,
  prorrogas: Array<{
    tipo: string;
    penalizacionPagada: boolean;
    nuevaFechaPago: Date;
    createdAt: Date;
  }>
): Date

// Avanza el ancla mes a mes (ajustando fin de mes) hasta superar "hoy".
// (Solo para mostrar el "próximo pago esperado"; NO es la referencia de la multa.)
proximaFechaDePagoDesdeAncla(ancla: Date, hoy: Date): Date

// Proyecta el día-ancla al mes/año de "objetivo" (ajusta fin de mes: 31 → 28/30).
anclaEnMesDe(ancla: Date, objetivo: Date): Date

// Días de deferimiento = max(0, fechaNueva - vencimiento del ciclo actual),
// donde el vencimiento vigente = día-ancla proyectado al mes de HOY.
// Cuanto más lejos la nueva fecha, MÁS días (CA-003: día 5 → día 15 = 10 días).
// Independiente del estado de pago del mes (la deuda mensual es aparte, RN-006).
calcularDiasPenalizacion(ancla: Date, nuevaFechaPago: Date, hoy: Date): number

// Auxiliares: sumarUnMesAjustado(date), primerVencimientoDesde(fechaEntrada, dia)
```

---

### 5.3 `lib/negocio/prorroga.ts`

```ts
// BRD: RN-005, RN-009

// Retorna la fecha de pago vigente para un mes/año dado
// Considera si hay prórroga temporal activa ese mes
// nuevaFechaPago en Prorroga es Date completo; aquí se usa .getDate()
obtenerFechaPagoVigente(
  fechaPagoOrig: number,
  prorroga: { tipo: TipoProrroga; nuevaFechaPago: Date; mes?: number; anio?: number } | null,
  mesActual: number,
  anioActual: number
): number

// Verifica si un mes/año es futuro respecto a hoy
esMesFuturo(mes: number, anio: number, hoy?: Date): boolean
```

---

### 5.4 `lib/negocio/recaudacion.ts`

```ts
// BRD: DA-014, DA-015, DA-016

// Recaudación = PagosMensuales confirmados. NO es suma de abonos: los abonos se
// consumen al confirmar el mes; sumarlos además duplicaría el mismo dinero.

// Wrapper con DB: lee arrendatarios + pagosMensuales del año y delega en el cálculo puro.
calcularRecaudacion(anio: number): Promise<RecaudacionData>

// Cálculo puro y testeable (sin DB). "hoy" se inyecta para poder testear.
computarRecaudacion(
  arrendatarios: ArrendatarioRecaudacion[],
  anio: number,
  hoy: Date
): RecaudacionData
// Reglas de baja (tests en lib/negocio/recaudacion.test.ts):
// - Un mes ya confirmado (PagoMensual) siempre cuenta, aun estando de baja.
// - Un mes cerrado de una baja vale lo REALMENTE recibido (cierre por lo abonado).
// - Un mes SIN pago de una baja no se espera, sea anterior o posterior a su salida:
//   se dio de baja a quien dejó de pagar y esa plata no vuelve (B-004). El cálculo no
//   mira la fecha de la baja (ni fechaBaja ni updatedAt), así el día del clic en
//   "dar de baja" no altera la contabilidad (B-001).
```

---

### 5.5 `lib/alertas/whatsapp.ts`

```ts
// BRD: AL-005, RN-009, RN-014

// Envía mensaje WhatsApp vía Meta API
enviarAlertaWhatsApp(
  telefono: string,
  mensaje: string
): Promise<{ success: boolean; error?: string }>

// Genera texto de alerta de cobro para el arrendatario
generarMensajeAlerta(
  nombreArrendatario: string,
  habitacion: number,
  monto: number,
  fechaPago: number
): string
// Ejemplo: "Hola Pedro, te recordamos que mañana (día 15) corresponde el pago de arriendo
//           de la habitación 7 por $150.000. ¡Gracias!"

// Genera texto de alerta para administrador
generarMensajeAdmin(
  nombreArrendatario: string,
  habitacion: number,
  monto: number,
  telefono: string
): string
// Ejemplo: "📋 Cobro mañana: Pedro Soto (Hab. 7) — $150.000 | 56912345678"
```

---

### 5.6 `lib/db.ts`

```ts
// Singleton Prisma Client (evitar múltiples instancias en dev)
import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient }
export const prisma = globalForPrisma.prisma ?? new PrismaClient()
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma
```

---

### 5.6b `lib/negocio/abonos.ts` *(nuevo en v1.1)*

```ts
// BRD: RN-017, RN-018

// Abonos del ciclo actual: los registrados DESPUÉS del último PagoMensual.confirmadoEn.
// Si no hay PagoMensual → todos los abonos son del ciclo.
// Confirmar el mes reinicia el ciclo (los abonos anteriores al corte no cuentan).
// El corte es ESTRICTO (createdAt > max(confirmadoEn)): un abono registrado en el MISMO
// instante que la confirmación queda fuera. El alta completa lo aprovecha: abono inicial y
// PagoMensual del mes de entrada con un mismo `ahora` (B-006, DT-006). Jamás fechar
// confirmadoEn hacia atrás. Tests: lib/negocio/abonos.test.ts.
// REGLA para TODO código que cree un PagoMensual (hoy: el alta en lib/negocio/alta.ts, el cierre
// por baja en PUT /api/arrendatarios/[id] y POST /api/pagos-mensuales): fechar `confirmadoEn` con el
// instante de la operación, tomado DESPUÉS de leer los abonos, nunca con la fecha de entrada o de
// pago. Si no, el abono ya gastado reaparece como disponible y se gasta dos veces (B-006 → B-007).
export function abonosDelCiclo<T extends { createdAt: Date }>(
  abonos: T[],
  pagosMensuales: { confirmadoEn: Date }[]
): T[]

// D-11 / B-008: crédito disponible = lo que sobró de pagos anteriores + abonos posteriores al último pago.
// Recorre abonos (createdAt) y pagos de mes (confirmadoEn, agrupados por instante) en orden; un pago
// hecho con crédito descuenta su monto y lo que sobra SIGUE. Empate: el abono va antes que el pago.
// Lo usan las 6 partes que antes sumaban abonosDelCiclo: ficha, «+ Abono», registrar y editar abono,
// pagar mes y cierre por baja. Tests: lib/negocio/abonos.test.ts («creditoDisponible»).
export function creditoDisponible(
  abonos: { monto: number; createdAt: Date }[],
  pagosMensuales: { monto: number; confirmadoEn: Date }[]
): number
```

---

### 5.6c `lib/negocio/formato.ts` — helpers de formato

```ts
// Fecha de HOY en zona local como "YYYY-MM-DD".
// Usar SIEMPRE en vez de new Date().toISOString().split("T")[0]
// que da UTC y puede adelantar un día en Chile (UTC-4/-3).
export function fechaHoyLocal(): string

// Formato CLP con puntos: 150000 → "150.000"
export function formatearMonto(value: string | number): string

// Parsea string CLP a number: "150.000" → 150000
export function parseMonto(value: string): number
```

---

### 5.7 `lib/validaciones/*` — Validadores deterministas

Funciones puras testeables. Cada una es input → `{ valido: boolean; error?: string }` (sin side-effects, sin lectura a DB). Hoy: `lib/validaciones/pagos.ts` (`validarHabitacionDisponible`, RN-001), `lib/validaciones/push.ts` (`validarSuscripcion`, DA-017) y `lib/validaciones/alta.ts` (`validarPrimerPago`, RN-015); tests en `lib/validaciones/*.test.ts`.

```ts
// RN-011 / RN-012: los abonos NO tienen mes de destino y admiten fecha retroactiva.
// NO existe validarMesPago ni "anticipos hasta 12 meses" — eso era un diseño previo
// que no se implementó. La confirmación de un mes (POST /api/pagos-mensuales) solo
// admite meses YA VENCIDOS (filtro `soloVencidos`), nunca futuros. El mes al que
// "pertenece" un abono lo decide el ciclo (abonosDelCiclo), no una validación de mes.

// RN-017: Cap de ciclo — implementado en app/api/abonos/route.ts usando
// abonosDelCiclo() de lib/negocio/abonos.ts. El cupo es DINÁMICO (no un solo mes):
//   cupo         = arrendatario.monto * Math.max(1, mesesImpagos)
//   creditoCiclo = abonosDelCiclo(abonos, pagosMensuales).reduce((s,a) => s+a.monto, 0)
//   si creditoCiclo + montoNuevo > cupo → 422   (ver docs/decisiones_negocio.md D-08)
// No existe validarSobrepago como ruta de validación.

// RN-001: Una habitación = un arrendatario activo a la vez.
// CB-007: El sistema bloquea la asignación si la habitación está ocupada.
// Implementación: lib/validaciones/pagos.ts
validarHabitacionDisponible(
  piso: number,
  habitacion: number,
  ocupadas: { piso: number; habitacion: number }[]
): { valido: boolean; error?: string }
// Pseudocódigo:
//   si existe (p, h) en ocupadas con p==piso && h==habitacion → ocupada
//   error debe contener "ocupada" y "RN-001" para trazabilidad
```

```ts
// RN-015: primer mes al dar de alta. Se usa en el formulario y en POST /api/arrendatarios.
// Implementación: lib/validaciones/alta.ts
validarPrimerPago(input: {
  estado: unknown;            // "completo" | "parcial" (cualquier otra cosa → inválido)
  primerPagoMonto: unknown;   // recibido; con "completo" puede venir vacío (= monto)
  monto: number;              // arriendo ya validado contra LIMITES
  mesesPorBackfill: number;   // meses que D-01 confirmaría (mesesBackfill(...).length)
}): { valido: true; datos: { estado; monto } } | { valido: false; error: string }
// Reglas: completo → monto del abono = arriendo; parcial → 0 < recibido < arriendo y
//   mesesPorBackfill === 0 (D-09). Todo error cita RN-015 (y D-01 cuando aplica).
```

**Patrón obligatorio para nuevos validadores**:
1. Función pura, sin DB, sin `Date.now()` no parametrizable.
2. Retorna `{ valido: boolean; error?: string }`.
3. El error cita el ID de la regla (`RN-XXX` o `CB-XXX`) para trazabilidad.
4. Test asociado en `lib/validaciones/*.test.ts` con casos límite explícitos.

---

### 5.7b `lib/negocio/avisos.ts` *(nuevo en v1.2)*

**BRD:** AL-009, AL-010, RN-019, RN-020, RN-021, RN-022 · Puro, sin DB; tests en `lib/negocio/avisos.test.ts`.

```ts
plazosVencidosRecientes(arrendatarios, hoy, yaAvisados, margenDias = 2): PlazoVencido[]
// Cada elemento es UN aviso por enviar. Reglas:
// - Solo arrendatarios `activo`.
// - "Vence" = mismo criterio que el rojo de la grilla (DA-010): el primer día en rojo del mes M es
//   min(día de pago vigente de M, día 1 del mes M+1) (un día 29-31 en un mes corto vence el día 1 del siguiente).
//   Usa `fechaPagoVig`; la prórroga temporal NO mueve el rojo, igual que <HabitacionGrid>.
// - Solo si ese día cayó hoy o hasta `margenDias` días atrás (RN-020), no antes de que la persona entrara,
//   sin PagoMensual de ese mes y sin aviso previo (RN-019).
// - Todo en fecha de Chile (`ymdEnChile`); se evalúan el mes actual y el anterior.

construirAviso(plazo): { titulo, cuerpo, url, tag }
// titulo "Venció el plazo de pago"; cuerpo "<nombre> · Hab. <n> (piso <p>). Sin pago confirmado de <mes>.";
// url "/arrendatarios/<id>"; tag "vencido-<id>-<año>-<mes>". Sin montos ni teléfono (RN-021).

compromisosDePagoRecientes(arrendatarios, hoy, yaAvisados: { prorrogaId }[], margenDias = 2): CompromisoDePago[]
// AL-010, RN-022. Cada elemento es UN aviso por enviar. `arrendatarios[].prorrogas` trae TODAS sus prórrogas
// ({ id, tipo, nuevaFechaPago, createdAt, anuladaEn }). Reglas:
// - Solo arrendatarios `activo` y prórrogas `temporal` (el compromiso de un día); la permanente no avisa.
// - La fecha comprometida (`nuevaFechaPago`, en hora de Chile) cayó hoy o hasta `margenDias` días atrás (RN-020).
// - El mes de esa fecha sigue sin PagoMensual (si pagó antes, no se avisa).
// - Una sola vez por prórroga (`yaAvisados`).
// - Una prórroga REEMPLAZADA no avisa: la pisa otra posterior (más `createdAt`; con empate, mayor id) que sea
//   permanente, o temporal del mismo mes de esa fecha. Es la regla de "prórroga vigente" del cron de WhatsApp.
// - Una prórroga ANULADA (RN-023) no avisa y no reemplaza a ninguna otra. La regla de reemplazo vive en
//   `prorrogaQueLaReemplaza` (§5.7c): la misma para el aviso y para la página de prórrogas.
// - No mueve el rojo ni el aviso de vencimiento: es independiente de plazosVencidosRecientes.

ventanaDeCompromisos(hoy, margenDias = 2): { desde: Date, hasta: Date }
// Filtro GRUESO que usa la ruta para leer prórrogas de la base: nuevaFechaPago en [hoy-margen-1, hoy+2) en días UTC (un
// día de holgura a cada lado; `hasta` excluido). Nunca deja fuera algo que compromisosDePagoRecientes incluiría (lo fija
// un test de propiedad); si lo dejara, esa prórroga no se evaluaría y su aviso se perdería.

construirAvisoCompromiso(c): { titulo, cuerpo, url, tag }
// titulo "Compromiso de pago"; cuerpo "<nombre> · Hab. <n> (piso <p>). Se comprometió a pagar el <día> de <mes> y
// aún no hay pago confirmado."; url "/arrendatarios/<id>"; tag "compromiso-<prorrogaId>" (distinto de "vencido-…").
// Sin montos ni teléfono (RN-021).
```

### 5.7c `lib/negocio/estado-prorroga.ts` *(nuevo en v1.5)*

**BRD:** RN-022, RN-023, CB-013, CB-016, CB-017, CB-018 · Puro, sin DB; tests en `lib/negocio/estado-prorroga.test.ts`.

```ts
estadoProrroga(p, todas, pagos, hoy, activo = true): EstadoProrroga
// vigente | anulada { el } | reemplazada { por } | no_pago { por | null } | pagada { registradoEl } | multa_pagada | baja
// En este orden, todo como día calendario de Chile:
// 1. anuladaEn → anulada.
// 2. Otra posterior NO anulada la reemplaza (prorrogaQueLaReemplaza): si p es permanente → reemplazada; si p es temporal →
//    reemplazada cuando la otra se registró hasta el día de la fecha de p, no_pago cuando se registró después.
// 3. Permanente sin reemplazo: vigente con la multa sin pagar; multa_pagada con la multa pagada.
// 4. Temporal: pagada si el mes de SU FECHA tiene PagoMensual (CB-016; registradoEl = confirmadoEn de ese mes);
//    no_pago si la fecha ya pasó; si no, vigente.
// 5. Si quedó vigente y la persona está de baja (activo = false) → baja.

prorrogaQueLaReemplaza(p, todas): T | null
// La PRIMERA posterior (más createdAt; con empate, mayor id) no anulada que sea permanente, o temporal con fecha en el
// mismo mes que la de p (esto último solo si p es temporal). La usa también compromisosDePagoRecientes (§5.7b).

prorrogaVigente(todas, pagos, hoy): T | null
// La vigente que marca la grilla (§3.2); con una temporal y una permanente vigentes, la temporal.
```

### 5.8 `lib/push/*` y `lib/auth-cron.ts` *(nuevo en v1.2)*

**BRD:** AL-009, AL-010, RN-022, CB-009, CB-010, CB-011, CB-015

```ts
// lib/push/enviar.ts — envío a UN dispositivo con `web-push` (VAPID). Nunca lanza.
enviarPush(sub: { endpoint, p256dh, auth }, aviso):
  Promise<{ estado: 'aceptada' } | { estado: 'expirada', codigo } | { estado: 'error', codigo?, detalle }>
// TTL 12 h, urgency "high". 404/410 → 'expirada' (el dispositivo ya no existe). vapidConfigurado() y clavePublicaVapid()
// leen VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY y VAPID_SUBJECT; si falta VAPID_SUBJECT usa https://<VERCEL_PROJECT_PRODUCTION_URL>
// (nunca un correo personal).

// lib/push/cron.ts — reparto puro: la DB y el envío entran como dependencias, así se prueba sin DB.
repartirAvisos(items: { clave, aviso, etiqueta }[], { suscripciones, reservar, liberar, eliminarSuscripcion, enviar }): Promise<ResumenReparto>
// Núcleo compartido (no exportado). Reserva ANTES de enviar (RN-019, RN-022); sin dispositivos no reserva nada (CB-010);
// si ninguno lo recibe, libera (CB-011). ResumenReparto = { detectados, avisados, sinEntregar, yaAvisadosPorOtraCorrida,
// entregas, suscripcionesEliminadas, errores }. Que un dispositivo falle no puede dejar el aviso reservado sin enviar:
// una excepción de `enviar` cuenta como falla de ESE dispositivo, y borrar un dispositivo caducado es limpieza
// "mejor esfuerzo" (si falla se registra en `errores` y se sigue con los demás; mañana se reintenta).
enviarAvisosDeVencimiento(plazos, deps): Promise<ResumenAvisos>      // clave { arrendatarioId, mes, anio }; devuelve `plazos` en vez de `detectados`
enviarAvisosDeCompromiso(compromisos, deps): Promise<ResumenReparto> // clave { prorrogaId } (tabla AvisoCompromiso)

// lib/validaciones/push.ts — validarSuscripcion(body): { valido, datos | error } y errorDeEndpoint(valor): string | null.
// Siguen el patrón de §5.7 (función pura, `valido`, el error cita la regla: DA-017).

// lib/auth-cron.ts — esCronAutorizado(request): exige Bearer CRON_SECRET (comparación en tiempo constante);
// sin CRON_SECRET el endpoint queda CERRADO.

// public/sw.js — service worker: solo maneja `push` y `notificationclick`. NO tiene handler `fetch` (no hay caché:
// evita las "capas de caché" de CLAUDE.md §3). Muestra SIEMPRE una notificación al recibir un push, aun con datos
// dañados, porque Apple retira el permiso si un push no se muestra. En iPhone las notificaciones web NO admiten
// botones de acción (`Notification.actions` sin soporte en Safari iOS, MDN browser-compat-data): se descartan
// tocándolas (abren la ficha de la persona) o deslizándolas.
```

### 5.9 `lib/negocio/alta.ts` *(nuevo en v1.3)*

**BRD:** RN-015, RN-018, CA-002, CA-008 · decisiones D-01, D-09 · Puro, sin DB; tests en `lib/negocio/alta.test.ts`.

```ts
mesEntrada(fechaEntrada: Date): { mes, anio }                 // en fecha de Chile (la ruta guarda 12:00Z)
mesesBackfill(fechaEntrada: Date, diaPago: number, hoy: Date): { mes, anio }[]
// D-01: del mes siguiente a la entrada hasta el anterior a hoy, más el mes en curso si su
// día de pago ya llegó. `hoy` se lee con getters UTC (igual que el servidor de Vercel).

planAlta({ estado, primerPagoMonto, monto, fechaEntrada, diaPago, hoy, ahora }): PlanAlta
// PlanAlta = { abonoInicial: { monto, fechaAbono, createdAt },
//              confirmarMesEntrada: { mes, anio, monto, confirmadoEn } | null,
//              backfill: { mes, anio, monto, confirmadoEn }[] }
// completo → abono por el arriendo + mes de entrada confirmado + backfill.
// parcial  → SOLO el abono por lo recibido; confirmarMesEntrada = null (D-09).
// La ruta POST /api/arrendatarios valida con validarPrimerPago y ejecuta el plan en su transacción.
```

---

## 6. Cron de alertas

**BRD:** AL-005, PR-005, RN-009, CA-001, CB-003, CA-004

**Configuración:** Vercel Cron Job → `GET /api/alertas/cron` cada día a las 9:00 AM hora Chile.

**Flujo completo del cron:**

```
1. Obtener fecha de mañana (tomorrow)
2. Buscar arrendatarios activos con fechaPagoVig = tomorrow.getDate()
3. Para cada arrendatario encontrado:
   a. Verificar si tiene prórroga temporal activa este mes
      - Si sí: usar fecha de prórroga para el check
   b. Enviar WhatsApp al arrendatario (RN-014: individual)
   c. Enviar WhatsApp al admin (RN-014: individual)
4. Si hoy es último día del mes:
   a. Buscar arrendatarios activos sin pagos en el mes actual
   b. Buscar arrendatarios sin prórroga registrada en el mes actual
   c. Para cada uno: enviar alerta al admin (CB-003, CA-004)
5. Retornar { data: { fecha, alertasCobroEnviadas, alertasFinMesEnviadas, errores: string[] } }
```

**Requiere en `.env`:**
```
WHATSAPP_TOKEN=<token meta api>
WHATSAPP_PHONE_ID=<phone id>
ADMIN_PHONE=<número admin con código país, ej: 56912345678>
```

---

## 6b. Cron de avisos push

**BRD:** AL-009, AL-010, PR-009, PR-011, RN-019, RN-020, RN-022, CA-007, CA-009 · Detalle del endpoint en §4.15. El mismo cron diario manda los dos avisos (plazo vencido y compromiso de pago): la hora de llegada es la misma.

**Configuración:** segundo Vercel Cron Job (`vercel.json`) → `GET /api/push/cron` cada día a las 12:00 UTC (mañana en Chile). Es **independiente** del cron de WhatsApp (§6): no necesita `WHATSAPP_*` ni `ADMIN_PHONE`.

**Requiere en las variables de entorno de Vercel:**
```
CRON_SECRET=<secreto del cron>        # sin él, /api/push/cron responde 401
VAPID_PUBLIC_KEY=<clave pública>      # generar el par con: npx web-push generate-vapid-keys
VAPID_PRIVATE_KEY=<clave privada>     # SECRETA: solo en Vercel, nunca en el repo
VAPID_SUBJECT=<url https o mailto:>   # opcional; por defecto usa el dominio de producción de Vercel
```

**Plan gratuito de Vercel (Hobby):** el cron corre una vez al día y puede dispararse en cualquier minuto de la hora programada (documentación de Vercel, actualizada el 2026-07-15). Por eso el aviso llega en la mañana del día en que vence el plazo, no al segundo. Plan Pro permitiría revisar por minuto.

---

## 7. Flujos completos

### 7.1 Registrar arrendatario nuevo

```
Admin toca habitación libre en grilla
  → Navega a /arrendatarios/nuevo?habitacion=7
  → Formulario con habitación pre-llenada
  → Admin completa: nombre, teléfono, fecha entrada, monto (el día de pago se deriva)
  → Elige el estado del primer mes (RN-015): pago completo, o abono parcial + monto recibido
  → POST /api/arrendatarios
  → Backend: valida habitación libre y el primer mes (validarPrimerPago); planAlta decide
    los registros; en una transacción crea el arrendatario, el abono y las confirmaciones
  → Éxito: completo → redirect a / (habitación 7 en color según estado);
           parcial → redirect a la ficha (barra $recibido / $monto, «+ Abono»)
```

### 7.2 Registrar abono y confirmar mes

```
Admin toca habitación en grilla (🟡 pendiente o 🔴 vencido)
  → Navega a /arrendatarios/7
  → Ve abonos acumulados: $0 / $150.000 (barra vacía)
  → Toca "+ Abono" → navega a /arrendatarios/7/pago
  → Formulario: monto=150000, fecha=hoy
  → POST /api/abonos
  → Barra llena: $150.000 / $150.000 (verde)
  → Botón izquierdo cambia a "Pagar con abono"
  → Admin toca "Pagar con abono"
  → POST /api/pagos-mensuales { mes, anio }
  → Semáforo → 🟢, botón → "✓ Mes pagado"
  → Ciclo reinicia: creditoCiclo = $0
```

### 7.3 Prórroga permanente

```
Admin abre /arrendatarios/[id]
  → Toca "Registrar prórroga"
  → Modal <ProrrogaForm>
  → Selecciona "Permanente"
  → Ingresa nueva fecha: 15
  → Frontend muestra: "Penalización calculada: $8.333 (7 días × $1.190/día)"
  → Confirma
  → POST /api/prorrogas { tipo: 'permanente', nuevaFechaPago: 15 }
  → Backend: calcula penalización, actualiza fechaPagoVig, crea Prorroga
  → Detalle recarga: fecha vigente = 15, deuda = $8.333
```

### 7.4 Dar de baja

```
Admin abre /arrendatarios/[id]
  → Toca "Dar de baja"
  → Confirmación: "¿Confirmas que Pedro Soto se va? La habitación quedará disponible."
  → Confirma
  → PUT /api/arrendatarios/[id] { estado: 'baja' }
  → Redirect a /
  → Habitación aparece como libre (⚪)
```

---

## 8. Estados de UI y errores

### Estados de carga
- Skeleton loader en grilla de habitaciones (20 rectangulos grises pulsantes)
- Spinner en botones de formulario mientras se envía
- Deshabilitar botón submit durante envío (evitar doble submit)

### Mensajes de error por regla de negocio

| Regla | Mensaje al usuario |
|-------|-------------------|
| RN-001 / CB-007 | "La habitación N está ocupada. Da de baja al arrendatario actual primero." |
| RN-002 | Campo fecha de entrada deshabilitado + tooltip "La fecha de entrada no se puede modificar" |
| RN-011 / CB-002 | "No se pueden registrar pagos de meses futuros" |
| RN-013 / CB-006 | Un **pago mensual confirmado** no se elimina, solo se edita. Un **abono** sí se puede corregir (editar o eliminar). |
| CB-007 (cambio habitación) | "La habitación N está ocupada" |
| RN-015 (primer mes) | "Indica el monto recibido, mayor que $0 (RN-015)" · "El abono parcial debe ser menor que $150.000. Si recibiste el mes completo, elige \"Pago completo recibido\" (RN-015)" · "Con fecha de entrada en un mes anterior el primer mes se registra como pago completo: los meses siguientes se marcan pagados automáticamente (RN-015, D-01)" |

### Estados vacíos
- Grilla sin arrendatarios: "No hay arrendatarios registrados. Toca una habitación para agregar el primero."
- Historial sin pagos: "Sin pagos registrados este mes."

---

## 9. Orden de implementación

Orden recomendado para construir de adentro hacia afuera, validando en Vercel en cada paso:

| # | Tarea | BRD | Entregable verificable |
|---|-------|-----|----------------------|
| 1 | `lib/db.ts` + Prisma Client | — | `npx prisma studio` muestra tablas |
| 2 | `GET /api/habitaciones` | PR-007 | JSON con las habitaciones (hoy huérfano; la grilla usa `<HabitacionGrid>`) |
| 3 | `<HabitacionGrid>` + `<HabitacionCard>` + `/` | CE-001 | Grilla visible en browser |
| 4 | `POST /api/arrendatarios` + `<ArrendatarioForm>` + `/arrendatarios/nuevo` | PR-001 | Crear arrendatario, aparece en grilla |
| 5 | `GET /api/arrendatarios/[id]` + `/arrendatarios/[id]` | PR-008 | Ver detalle completo |
| 6 | `POST /api/pagos` + `<PagoForm>` | PR-002 | Registrar abono, semáforo cambia |
| 7 | `PUT /api/arrendatarios/[id]` (baja + editar) | PR-004 | Dar de baja, habitación queda libre |
| 8 | `POST /api/prorrogas` + `<ProrrogaForm>` | PR-003 | Prórroga temporal y permanente |
| 9 | `GET /api/recaudacion` + `/recaudacion` | PR-006 | Dashboard con totales |
| 10 | `vercel.json` cron + `GET /api/alertas/cron` | AL-005 | WhatsApp llega 1 día antes |
| 11 | `PUT /api/pagos/[id]` + editar pago en UI | RN-013 | Editar pago existente |
| 12 | `/arrendatarios/[id]/editar` + cambio habitación | PR-ALT-004 | Cambio habitación con historial |
| 13 | `/pagos` (página rápida) | PR-002 | Registro rápido multi-arrendatario |
| 14 | `/prorrogas` (lista) | PR-003 | Vista consolidada de prórrogas |
| 15 | `vercel.json` cron + `GET /api/push/cron` + `/avisos` + `public/sw.js` | AL-009 | El aviso de prueba de `/avisos` llega al iPhone con la app cerrada |
| 16 | `GET /api/push/cron` (segunda fase) + tabla `AvisoCompromiso` | AL-010 | Una prórroga temporal con la fecha de hoy genera UN aviso «Compromiso de pago» en el iPhone |

---

*Spec generado el 2026-05-16, actualizado el 2026-10-07. Toda implementación debe trazarse contra el BRD (`docs/BRD.md`). Ante contradicción entre este SPEC y el BRD, el BRD tiene precedencia.*
