# PROJECT-PROFILE — perfil de riesgo y nivel de suite
> **Dueño:** orquestador (crea-suite) · **Actualizar cuando:** un paso contradiga el perfil (re-clasificar).
> **Generado:** 2026-08-03 sobre un proyecto YA construido y desplegado.

**Nivel: MINI-adaptado.** Dos ejes fuertes (backend + UI) apuntarían a MEDIA, pero los
documentos que MEDIA generaría (PRD/TRD/DESIGN) **ya existen** como `docs/BRD.md` +
`docs/SPEC.md` + `docs/decisiones_negocio.md` + `prisma/schema.prisma`. Regenerarlos
duplicaría la fuente única y crearía deriva. Por eso se genera solo la capa de disciplina
que faltaba + la sección de seguridad G-11 + las puertas automáticas.

| Eje | ¿Activo? | Evidencia del BRD | Qué enciende |
|-----|----------|-------------------|--------------|
| Backend / DB / estado persistente | **SÍ** | DA-001..DA-019; modelos Arrendatario/Abono/PagoMensual/Prorroga/PushSuscripcion/AvisoVencimiento/AvisoCompromiso (Prisma/Neon) | La verdad de cada dominio ya vive en `schema.prisma` + `lib/negocio/`; no se re-documenta |
| UI multipantalla | **SÍ** | AL-006, AL-008; grilla, detalle, formularios, recaudación, prórrogas, boletas | El diseño de pantallas ya vive en `docs/SPEC.md` §2-3 |
| Auth / datos personales | **SÍ (G-11, todo nivel)** | Login + cookie HMAC; RUT, teléfono, dirección, contacto de emergencia; montos | Sección "Seguridad mínima" en CLAUDE.md §9 |
| Componentes empíricos (ML/visión/hardware) | no | — | — |
| Proceso de larga vida | no | El cron de alertas es serverless (Vercel Cron), no un worker continuo | (sin presupuesto R-1/R-2) |
| Dominio regulado | no | — | — |

**Documentos que se generan** (capa de disciplina que faltaba): PROJECT-PROFILE,
DECISION-LEDGER, BUG-LEDGER, TASKS, CHANGELOG, TEST-LOG, AGENTS, handoff, SUITE-STATE,
`docs/catalogo-reglas.md`; + secciones nuevas en CLAUDE.md; + `tools/` y hooks.

**No se generan** (ya existen, evitar duplicación): PRD/TRD/DESIGN → `docs/BRD.md` +
`docs/SPEC.md`; especificaciones de módulo → `docs/SPEC.md`; comportamientos intencionales
→ `docs/decisiones_negocio.md`.
