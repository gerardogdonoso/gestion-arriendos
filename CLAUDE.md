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

## Stack
- **Framework:** Next.js 14+ con App Router
- **Base de datos:** SQLite + Prisma ORM
- **Estilos:** Tailwind CSS
- **Componentes:** shadcn/ui
- **Alertas:** WhatsApp Meta API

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

## Semáforo de pagos (DA-010)
- 🟢 Verde = pagado completo
- 🟡 Amarillo = abono parcial (pago incompleto)
- 🔴 Rojo = impago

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
