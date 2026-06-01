# Gestión de Arriendos

App web para administrar pagos mensuales de un edificio de arriendo de habitaciones. Calcula semáforo de pagos por arrendatario, gestiona prórrogas con penalización automática (RN-004), y envía alertas vía WhatsApp Cloud API.

> 🔗 **Demo (privada):** acceso bajo solicitud — escribime y te invito al proyecto en Vercel.

---

## Stack

| Capa | Tecnología |
|---|---|
| Frontend | Next.js 16 (App Router) + React 19 + Tailwind CSS |
| Backend | Next.js API Routes |
| ORM | Prisma 6 |
| DB | PostgreSQL (Neon serverless en producción, SQLite local en dev) |
| Auth | Cookie httpOnly firmada con HMAC-SHA256 + middleware Edge |
| Deploy | Vercel (auto-deploy desde `main`) |
| Alertas | WhatsApp Cloud API |
| Tests | Vitest |
| CI | GitHub Actions (lint + typecheck + tests en cada push) |

## Arquitectura

```
Request
  → middleware.ts (verifica cookie session, redirect a /login si falta)
    → app/api/* (route handlers)
      → lib/validaciones/* (input validation, RN-001..RN-013)
        → lib/negocio/* (reglas de negocio puras, sin side-effects)
          → prisma → Neon Postgres
```

Decisiones clave (ver `docs/BRD.md` para spec completa):

- **Reglas de negocio aisladas** en `lib/negocio/` como funciones puras. Cada regla `RN-XXX` del BRD tiene su implementación testeable independiente.
- **TZ Chile consistente** en `lib/negocio/semaforo.ts`: Vercel corre en UTC y `new Date(y, m-1, d)` se interpretaba mal — se computa fecha-solo en `America/Santiago` para no marcar pagos como vencidos antes de tiempo.
- **Penalización irreversible** (RN-016): una vez marcada `penalizacionPagada = true`, la prórroga permanente actúa como **ancla** del calendario y no se puede revertir.
- **Auth Edge-runtime**: middleware HMAC sin dependencias externas (`Web Crypto API`), compatible con Edge functions de Vercel.

## Setup local

```bash
git clone https://github.com/gerardogdonoso/gestion-arriendos.git
cd gestion-arriendos
cp .env.example .env.local        # editar con DATABASE_URL y SESSION_SECRET
npm install
npx prisma migrate dev
npm run dev                       # http://localhost:3000
```

## Scripts

```bash
npm run dev        # Next.js dev server
npm run build      # prisma migrate deploy && next build
npm run start      # production server
npm run lint       # ESLint
npm test           # Vitest (unit tests de lib/negocio y lib/validaciones)
npm run typecheck  # tsc --noEmit
npm run db:studio  # Prisma Studio (GUI de la DB)
```

## Estructura

```
app/
  (auth)/login/         pantalla de login
  (dashboard)/          páginas autenticadas (grilla, pagos, prorrogas, recaudación)
  api/                  endpoints REST (arrendatarios, pagos, prorrogas, auth, alertas/cron)
components/
  arrendatarios/        UI por dominio
  pagos/                semáforo, abono, historial
  prorrogas/            registro y consulta
  recaudacion/          dashboard mensual
  auth/                 login + logout
lib/
  negocio/              reglas de negocio puras (RN-001..RN-016)
  validaciones/         validadores de input
  alertas/              integración WhatsApp Cloud API
  auth.ts               HMAC session signing/verify
  db.ts                 Prisma client singleton
prisma/
  schema.prisma         modelo de datos
  migrations/           migraciones SQL
docs/
  BRD.md                Business Requirements Document (fuente de verdad)
  SPEC.md               especificación técnica derivada del BRD
  BRD_v1_delta_review.md  auditoría retroactiva del BRD v1
```

## Reglas de negocio destacadas

Implementadas en `lib/negocio/` con tests en `*.test.ts` adyacentes:

- **RN-001** — Una habitación = un arrendatario activo a la vez.
- **RN-002** — `fechaEntrada` es **inmutable** una vez creado el arrendatario.
- **RN-004** — Penalización por prórroga permanente: `monto ÷ 30 × días de atraso`. Días de atraso = diferencia entre nueva fecha y próxima fecha esperada desde el ancla del calendario.
- **RN-005** — La penalización solo aplica en prórroga **permanente** (las temporales no penalizan).
- **RN-011** — No se pueden registrar pagos de meses futuros.
- **RN-013** — Los pagos no se pueden **eliminar**, solo **editar**.
- **RN-016** — Penalización pagada es **irreversible** (sirve como ancla para el cálculo siguiente).

## Semáforo de pagos (DA-010)

| Color | Estado | Condición |
|---|---|---|
| 🟢 Verde | Al día | Mes pagado, o faltan **más de 1 día** para el vencimiento |
| 🟡 Amarillo | Por vencer | Sin pagar y **falta 1 día o vence hoy** (alerta de proximidad) |
| 🔴 Rojo | Vencido | Sin pagar y **ya pasó** el día de pago |

> El amarillo es una alerta que se activa **solo el día previo** al vencimiento; antes de eso el arrendatario está al día (verde).

## Licencia

[MIT](LICENSE) © 2026 Gerardo Donoso Bravo
