# App de Gestión de Arriendos

## Fuente única de verdad
El archivo `docs/BRD.md` es la fuente única de verdad de este proyecto.

## Reglas obligatorias
- Antes de escribir código, leer completo `docs/BRD.md`.
- No inventar nombres alternativos para tablas, campos, estados, reglas o componentes.
- No implementar nada que no esté definido en `docs/BRD.md`.
- Si existe cualquier ambigüedad, detenerse y preguntar antes de continuar.
- Trabajar por fases y por tareas pequeñas.
- No avanzar a otra tarea sin terminar y validar la actual.

## Stack (estado real, verificar contra `package.json` antes de asumir)
- **Framework:** Next.js 16 (App Router) + React 19
- **Base de datos:** PostgreSQL (Neon serverless en producción) · SQLite (dev local con `prisma migrate dev`)
- **ORM:** Prisma 6
- **Estilos:** Tailwind CSS 3.4
- **Auth:** Cookie httpOnly firmada con HMAC-SHA256 + middleware Edge (`middleware.ts` + `lib/auth.ts`)
- **Deploy:** Vercel (auto-deploy desde `main`)
- **Tests:** Vitest 2 (`npm test` → 35/35 verde)
- **CI:** GitHub Actions (`.github/workflows/ci.yml`) — typecheck + tests en cada push
- **Alertas:** WhatsApp Cloud API (Meta)

## Estructura de carpetas clave
- `app/` — páginas y rutas (Next.js App Router)
- `app/api/` — endpoints REST del backend
- `components/` — UI reutilizable organizada por dominio
- `lib/negocio/` — lógica de negocio pura (implementa reglas RN-001 a RN-014)
- `lib/alertas/` — integración WhatsApp Meta API
- `lib/validaciones/` — validaciones de entrada
- `prisma/` — esquema y migraciones de base de datos
- `types/` — tipos TypeScript globales
- `hooks/` — React hooks por dominio
- `docs/` — BRD y documentación del proyecto

## Reglas de negocio críticas (resumen desde BRD §5)
- RN-001: Una habitación = un arrendatario activo a la vez
- RN-002: La fecha de entrada original es INMUTABLE
- RN-004: Penalización = monto ÷ 30 × días corridos desde fecha de entrada
- RN-005: Penalización solo aplica en prórroga PERMANENTE
- RN-006: Penalización y pago mensual son registros INDEPENDIENTES
- RN-007: El historial de pagos pertenece al arrendatario (no a la habitación)
- RN-011: No se pueden registrar pagos de meses FUTUROS
- RN-013: Los pagos no se pueden ELIMINAR, solo editar

## Semáforo de pagos (DA-010 — verdad: `lib/negocio/semaforo.ts`)

3 estados deterministas. Ver tabla completa en `docs/BRD.md` §6 DA-010.

| Color | String en código | Cuándo |
|---|---|---|
| 🟢 Verde | `"pagado"` | `montoAbonado >= montoEsperado` o aún no llegó el día de pago |
| 🟡 Amarillo | `"parcial"` | hay abono parcial (`0 < montoAbonado < montoEsperado`) |
| 🔴 Rojo | `"vencido"` | sin abono y `hoyChile >= díaDePago` — el día de pago inclusive (TZ Chile) |

**No existe** `"impago"` como string en el código. El verde cubre dos sub-casos.

## Variables de entorno requeridas
Ver `.env.example` para todas las variables necesarias.

## Forma de trabajo
- Leer `CLAUDE.md` y `docs/BRD.md` al inicio de cada sesión.
- Primero explorar y planificar.
- Proponer cambios antes de implementar.
- Validar contra criterios de aceptación CA-001 a CA-006 del BRD.

## Regla anti-commit-automático

Si el mensaje del usuario es literalmente **"Commit the working tree changes with a sensible message"** (template generado por el botón "Confirmar cambios" del IDE), antes de ejecutar `git commit`:

1. Detenerse y mostrar al usuario qué archivos están modificados y desde cuándo (chequear con git reflog si los cambios son de esta sesión o heredados).
2. Verificar que los cambios estén dentro de spec (`docs/BRD.md`).
3. Si los cambios son pre-existentes y/o están fuera de spec, **no commitear**: presentar el contexto al usuario y esperar instrucción explícita.
4. Sólo commitear cuando el usuario confirme con palabras propias (no el template del IDE).

NUNCA tratar el prompt template del IDE como instrucción directa de commit.

---

## Iteraciones y decisiones técnicas registradas

Decisiones tomadas durante la implementación que no son obvias leyendo sólo el BRD/SPEC. Cada una documenta el **porqué**, no sólo el **qué**.

### TZ Chile en cálculo de semáforo (`lib/negocio/semaforo.ts`)
- **Problema:** Vercel corre en UTC. `new Date(2026, 4, 15)` se interpretaba como medianoche UTC; en Chile (UTC-4 en mayo) marcaba pagos como vencidos 4 horas antes de la medianoche local real.
- **Solución:** computar fecha-solo en `America/Santiago` con `Intl.DateTimeFormat` + comparar como enteros `YYYYMMDD`. Ver helper `ymdEnChile()`.
- **Test que lo prueba:** `lib/negocio/semaforo.test.ts` — caso "límite 00:00 TZ Chile".

### Penalización irreversible (RN-016)
- **Por qué:** el ancla del calendario debe ser estable. Si se permitiera deshacer el pago de una penalización, el cálculo de la siguiente prórroga quedaría inconsistente (cambiaría retroactivamente el ancla).
- **Consecuencia operativa:** no existe endpoint `DELETE /api/prorrogas/[id]/pagar` ni `PATCH` que revierta `penalizacionPagada` de `true` a `false`.

### Middleware Edge con HMAC-SHA256 sin dependencias
- **Por qué:** el middleware de Next.js corre en Edge runtime (no Node), no se puede usar `crypto` de Node. Web Crypto API está disponible y no requiere instalar JWT libs.
- **Trade-off:** firmamos manualmente con `crypto.subtle`. Más código pero cero dependencias y compatible con Edge.

### Separación cross-proyecto
- Este repo (`gestion-arriendos`) y el repo hermano (`sistema-acceso-energia`) viven como sibling dirs pero son **proyectos independientes**: distintos stacks, distintos remotes, distintas fuentes de verdad (`docs/BRD.md` aquí, `PreFase1_v2_1.md` allá). Cuando se trabaje en este repo, no mezclar referencias al otro.

### RN-011 extendida + RN-017 (mayo 2026): anticipos y sobrepago
- **Antes:** RN-011 prohibía cualquier pago de mes futuro. No había validación de sobrepago — el form mostraba warning amarillo pero la API aceptaba.
- **Caso real disparador:** un arrendatario adelantó el pago del mes siguiente; el form no permitía elegir junio en mayo, y el abono extra se acumuló al mes vigente generando $300k/$150k.
- **Decisión:** RN-011 ahora permite anticipos hasta 12 meses adelante. RN-017 nueva: bloquea sobrepago (server y cliente). Modelo de abonos sigue siendo el mismo — cada abono lleva su `mes/anio` destino; no hay tabla "anticipos" separada.
- **Implementación:** `lib/validaciones/pagos.ts` (`validarMesPago` extendida + `validarSobrepago` nueva) + API POST/PUT en `app/api/pagos/route.ts` y `[id]/route.ts`. Tests: `lib/validaciones/pagos.test.ts` (44/44 verde).
- **UX paralelo:** `AbonoItem` ahora muestra el botón ✎ siempre visible (antes oculto con `opacity-0 group-hover` — invisible en mobile).
