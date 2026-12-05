# CLAUDE.md — Reglas del proyecto "Gestión de Arriendos"

> Claude lo lee al inicio de cada sesión. FUENTE DE VERDAD sobre cómo trabajar sin romper el
> proyecto. Este archivo es LEY; `docs/handoff.md` es solo memoria.
> Techo: ~150 líneas — un CLAUDE.md inflado hace que el agente ignore justo las reglas
> inviolables. Criterio de permanencia de cada línea: si la quito, ¿el modelo de HOY se
> equivoca? Si no, se va. Lo que se deduce leyendo el código no se escribe aquí.
> **Revisado: 2026-08-03**

## 1. Qué es este proyecto
App web (Next.js 16 + React 19 + Prisma + PostgreSQL/Neon) para administrar pagos, prórrogas,
penalizaciones y recaudación de un hostal de arriendo de habitaciones, con un solo admin.
Deploy en Vercel (auto desde `main`). Correr en local: `npm run dev`.

| Doc | Leer cuando |
|-----|-------------|
| `docs/BRD.md` | Negocio: reglas RN, datos DA, criterios CA/CB. Manda ante cualquier conflicto. |
| `docs/SPEC.md` | Cómo se implementa una pantalla o endpoint. Si contradice al BRD, manda el BRD. |
| `docs/decisiones_negocio.md` | ANTES de marcar algo como bug: comportamientos que parecen bug pero son intencionales. |
| `docs/DECISION-LEDGER.md` · `docs/BUG-LEDGER.md` | ANTES de proponer un cambio: no repetir descartadas ni bugs ya aprendidos. |
| `TASKS.md` | Estado vivo del proyecto y qué sigue. |

## 2. Reglas de negocio inviolables
- **Recaudación = `PagoMensual` confirmados, NO suma de abonos** (duplicaría el dinero). Un mes
  pagado vale la foto de ese mes, no el monto actual (RN-008). Vive en `lib/negocio/recaudacion.ts`.
- **Semáforo** por `PagoMensual` + proximidad al vencimiento; 4 estados (pagado/al_dia/pendiente/
  vencido). NO existe "parcial". Vive en `lib/negocio/semaforo.ts` + BRD §6 DA-010.
- **Penalización de prórroga permanente** = días de *deferimiento* desde el vencimiento del ciclo,
  NO desde la fecha de entrada. Vive en `lib/negocio/penalizacion.ts` + `docs/SPEC.md` §5.2.
- **`Arrendatario.monto`** es el precio declarado; JAMÁS calcula la plata de un mes (usar la foto
  del mes; a futuro `montoVigenteEn` — DT-004).
- **RN-006:** penalización y pago mensual son independientes. **RN-013:** un abono se edita o borra
  (corrección); un `PagoMensual` no se borra.
- **Crédito de abonos:** `creditoDisponible` (`lib/negocio/abonos.ts`) es la única fuente de «plata
  recibida y aún no usada»: lo que sobra al pagar un mes sigue como crédito del mes siguiente (D-11,
  B-008). Todo código que cree un `PagoMensual` (hoy: el alta, el cierre por baja y
  `POST /api/pagos-mensuales`) lo fecha con el instante de la operación —en el alta, el MISMO del
  abono inicial—, nunca con la fecha de entrada o de pago: si no, el abono ya gastado reaparece
  como disponible y se gasta dos veces (B-006 → B-007). Detalle: `docs/decisiones_negocio.md` D-06, D-11.
- **Historial de abonos (CE-005):** la ficha y «+ Abono» muestran TODOS los abonos registrados, nunca
  solo los del ciclo (B-009).

## 3. Anti-fantasmas (capas de caché — diagnóstico por síntoma)
- "Los cambios no llegan a producción" = **caché del navegador / URL vieja de deploy** → recarga
  dura (Ctrl+Shift+R) y confirma que la URL es el alias de producción, no un hash de deploy viejo.
  (Nos pasó con la habitación 19: estaba desplegada, era la pestaña cacheada.)
- Fecha de pago que "vence" a deshora = **TZ**: Vercel corre en UTC; comparar en `America/Santiago`
  (`ymdEnChile` en `lib/negocio/semaforo.ts`). No usar `new Date().toISOString()` para fechas locales.
- Fecha que se ve **un día antes** en Chile = fecha guardada a medianoche UTC (p. ej. `fechaAbono`)
  pintada en hora local → mostrarla con `timeZone: "UTC"` (B-009).

## 4. Reglas operativas
- Tras desplegar: verificar contra la **fuente de verdad** (deploy Ready en Vercel + la DB), nunca
  contra la pantalla, que puede estar cacheada.
- Antes de depurar "no funciona": confirmar qué commit está corriendo en producción.
- Las migraciones de Prisma corren en el build de Vercel: tocar `schema.prisma` toca la DB de
  producción (Neon) al desplegar.

## 5. Regla de promoción
Toda lección que costó >1h se escribe AQUÍ como regla EN LA MISMA SESIÓN. CLAUDE.md es LEY; el
handoff es memoria. Sacar una regla: solo con evidencia y prueba de ablación (C-8).

## 6. Catálogo activo (texto completo en `docs/catalogo-reglas.md`)
- **C-5** — Bug cerrado = fila en BUG-LEDGER + test en la capa más baja (o regla), con dueño, fecha y commit.
- **C-6** — Toda tarea de `TASKS.md` cita los IDs del BRD que implementa.
- **S-1** — Al cerrar una tarea, si el doc del módulo tocado quedó falso, se corrige en el MISMO commit.
- **G-11** — Seguridad mínima (ver §9); secretos jamás en el repo.
- **C-1/C-2/C-3** — Estado vivo en `TASKS.md`; ledger de decisiones antes de proponer; cada cambio → fila en CHANGELOG/TEST-LOG.
- **G-1/G-3/G-5** — Ediciones quirúrgicas; no inventar (citar línea); verificar contra la fuente de verdad, no la UI.

## 8. Cómo ejecutar y probar
- Correr: `npm run dev` · Build: `npm run build` · Tipos: `npm run typecheck` · Tests: `npm test`.
- Tras un cambio de lógica de negocio: `npx vitest run` en verde y `npx tsc --noEmit`.
- Puerta de documentación (antes de commitear): `python tools/docs-gate.py --root .` en VERDE.

## 9. Seguridad mínima (G-11)
- **Datos sensibles:** nombre, RUT/identificación, teléfono, dirección, contacto de emergencia y
  montos de los arrendatarios. **Auth:** contraseña única de admin + cookie httpOnly firmada
  (HMAC-SHA256, Edge). **Secretos:** los archivos de entorno viven en `.gitignore` (solo el ejemplo
  `env.example`, sin secretos, va versionado); nunca credenciales en el código.
- Threat modeling (OWASP, 4 preguntas): ¿en qué trabajamos? (pagos de un hostal) · ¿qué puede salir
  mal? (deuda mal calculada, fuga de datos personales, acceso sin auth) · ¿qué hacemos? (lógica de
  plata con tests; validar en la frontera de cada API; sin credenciales hardcodeadas) · ¿lo hicimos
  bien? (CI + puerta de docs + revisión).

## 10. Estado y flags
El estado vivo y los flags viven en `TASKS.md` §Estado (C-1) — aquí solo el puntero; el archivo-ley
no se reescribe por tarea.

## Regla anti-commit-automático
Si el mensaje del usuario es literalmente **"Commit the working tree changes with a sensible message"**
(template del botón del IDE): (1) mostrar qué archivos cambiaron y desde cuándo (`git reflog`);
(2) verificar que estén dentro de spec (`docs/BRD.md`); (3) si son pre-existentes o fuera de spec,
NO commitear — presentar el contexto y esperar; (4) commitear solo con confirmación en palabras
propias. NUNCA tratar el template del IDE como instrucción directa de commit.

## Proyecto hermano
`gestion-arriendos` y `sistema-acceso-energia` son repos independientes (distinto stack, remote y
fuente de verdad). No mezclar referencias.
