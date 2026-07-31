# App de Gestión de Arriendos — Guía para agentes

App web (Next.js + Prisma + PostgreSQL) para administrar pagos, prórrogas, penalizaciones y
recaudación de un edificio de habitaciones en arriendo. Deploy en Vercel (auto desde `main`).

> Esta guía contiene **solo lo que no se deduce leyendo el repo**. El stack, las versiones, la
> estructura de carpetas y los conteos de tests se leen de `package.json`, del árbol de archivos
> y de `npm test` — no se copian aquí, porque envejecen y terminan mintiendo.

## Fuente única de verdad
- **`docs/BRD.md`** — negocio: reglas `RN-xxx`, datos `DA-xxx`, criterios `CA/CB`. **Manda ante cualquier conflicto.**
- **`docs/SPEC.md`** — cómo se implementa. Si el SPEC contradice al BRD, manda el BRD.
- **`docs/decisiones_negocio.md`** — comportamientos que *parecen* bug pero son intencionales, confirmados por el dueño. **Leerlo antes de marcar algo como bug.**

## Reglas obligatorias
- Leer `docs/BRD.md` antes de escribir código.
- No inventar nombres de tablas, campos, estados, reglas ni componentes: usar los del BRD/código.
- No implementar nada que no esté en el BRD. Ante ambigüedad, **detenerse y preguntar**.
- El criterio de negocio lo pone el dueño; una auditoría solo levanta sospechas, no decide.

## Políticas correctivas (por qué antes la doc derivaba)
Los errores repetidos fueron de dos familias: **verdad duplicada** y **reglas sin test**. Para que no vuelvan:
1. **Un dato, un lugar.** Si un valor, regla o tabla aparece en ≥2 archivos, se extrae a una fuente y los demás la **apuntan** (no la copian). Los docs no reproducen tablas del BRD.
2. **Toda regla y todo bug se vuelve test — antes de arreglar.** Escribir el test que falla con datos reales, verlo rojo, luego corregir. El CI corre los tests en cada push: el test es la barrera. El type-check no ve errores de plata.
3. **Corrección al contacto.** Si el código contradice un doc, se corrige el doc en la **misma** sesión.
4. **Checklist antes de tocar plata o meses:** ¿hay test que fije el invariante? ¿uso la foto del mes (`PagoMensual`) o el valor actual? ¿comparo por mes o por instante exacto?

## Convenciones críticas no obvias
- **Las reglas de plata viven en el código + BRD, no en resúmenes.** No copiar sus tablas aquí.
  - **Semáforo** → `lib/negocio/semaforo.ts` + BRD §6 DA-010. Se basa en `PagoMensual` confirmado, **no** en sumar abonos.
  - **Penalización** → `docs/SPEC.md` §5.2 + `lib/negocio/penalizacion.ts`. Son días de **deferimiento** desde el ancla del ciclo, **no** días desde la fecha de entrada.
  - **Recaudación** → `lib/negocio/recaudacion.ts`. Cuenta `PagoMensual`; un mes pagado vale la foto de ese mes (no el monto actual).
- **TZ Chile:** Vercel corre en UTC; las fechas de pago se comparan en `America/Santiago` (`ymdEnChile` en `lib/negocio/semaforo.ts`). No usar `new Date().toISOString()` para fechas locales.
- **Escrituras a DB** con Prisma sobre Neon (Postgres). No hay SQLite: el provider está fijo en `postgresql`.

## Regla anti-commit-automático
Si el mensaje del usuario es literalmente **"Commit the working tree changes with a sensible message"** (template del botón "Confirmar cambios" del IDE), antes de `git commit`:
1. Mostrar qué archivos cambiaron y desde cuándo (usar `git reflog` para ver si son de esta sesión o heredados).
2. Verificar que estén dentro de spec (`docs/BRD.md`).
3. Si son pre-existentes o fuera de spec, **no commitear**: presentar el contexto y esperar instrucción explícita.
4. Commitear solo cuando el usuario confirme con palabras propias.

NUNCA tratar el prompt-template del IDE como instrucción directa de commit.

## Proyecto hermano
`gestion-arriendos` y `sistema-acceso-energia` son repos **independientes** (distinto stack, remote
y fuente de verdad). No mezclar referencias entre ellos.
