# BRD v1 — Delta Review

**Documento:** Revisión retroactiva de auditoría
**BRD auditado:** `docs/BRD.md` — App de Gestión de Arriendos v1.0
**Fecha del BRD original:** 2026-04-29
**Fecha de esta revisión:** 2026-05-01
**Skill de referencia:** `business-analyst-vibecoding` (versión actualizada)
**Propósito:** Documentar solo el delta entre el análisis original y lo que produciría la skill actualizada. No reemplaza ni modifica el BRD original.

> ⚠️ Este documento es de auditoría retroactiva. No es un BRD nuevo. No modifica ni invalida `BRD.md`.
>
> 📌 **Snapshot histórico (mayo 2026).** Refleja el BRD **v1.0** (RN-001..RN-014). El proyecto
> evolucionó: hoy el negocio va de **RN-001 a RN-018** (ver `docs/BRD.md` §5) y hay
> comportamientos nuevos en `docs/decisiones_negocio.md`. Su afirmación de "14 reglas inamovibles,
> ni en v2" es de esa foto, no del estado actual. No usar este delta como estado vigente.

---

## 1. Resumen ejecutivo

El BRD original es **sólido en su núcleo de negocio**: las reglas, los criterios de aceptación, los casos borde y el alcance están correctamente definidos y son trazables. El análisis fue conducido con rigor y sin invención de requisitos.

Sin embargo, la skill actualizada introduce tres cambios de comportamiento y diez mejoras estructurales de plantilla que **no estaban presentes en el momento del análisis**. Estos cambios habrían enriquecido el documento sin alterar su contenido de fondo.

**Resumen de hallazgos:**

| Categoría | Cantidad | Impacto en contenido |
|-----------|----------|----------------------|
| Diferencias estructurales (plantilla) | 10 (D-001 a D-010) | Enriquecen formato, no alteran requisitos |
| Diferencias de comportamiento FASE 0 | 2 (B-001 a B-002) | Habrían generado una sección nueva (modelo de negocio) |
| Diferencias de comportamiento tutor | 1 (T-001) | Habrían formalizado la intención comercial del usuario |
| Elementos sin cambio | 14 reglas + 6 CA + 8 CB + alcance completo | Baseline inamovible |

---

## 2. Veredicto de validez

| Sección BRD | ¿Sigue válida? | Observación |
|-------------|---------------|-------------|
| §1 Objetivo de negocio | ✅ Válida | Bien redactado, verificable |
| §2 Alcance | ✅ Válida | Dentro/fuera claramente definido |
| §3 Actores | ✅ Válida con nota | Faltan responsabilidades (D-003) |
| §4 Procesos | ✅ Válida | Flujos principales y alternativos completos |
| §5 Reglas de negocio | ✅ Válida | 14 reglas sólidas, sin contradicciones |
| §6 Datos | ⚠️ Parcial | Faltan origen, destino y tipo por dato (D-005) |
| §7 Casos borde | ✅ Válida con nota | Faltan columnas de impacto (D-006) |
| §8 Criterios de éxito | ⚠️ Parcial | Faltan métodos de medición (D-007) |
| §9 MoSCoW | ✅ Válida | Decisión del usuario, no de la skill |
| §10 Restricciones | ✅ Válida | Bien definidas |
| §11 Supuestos | ⚠️ Parcial | Faltan responsable de validación y efecto-si-falso (D-009) |
| §12 Riesgos | ⚠️ Parcial | Faltan columnas probabilidad × impacto (D-008) |
| §13 Pendientes | ✅ Válida | Ninguno pendiente al cierre |
| §14 Criterios de aceptación | ✅ Válida | Formato Dado/Cuando/Entonces correcto |
| §15 Trazabilidad | ✅ Válida | Matriz funcional |
| — Modelo de negocio | 🔴 Ausente | Sección no generada (D-002, B-002, T-001) |

---

## 3. Supuestos que hoy revisarías de otra manera

### SA-001
**Original:** "El administrador tiene hosting propio compatible con la app a construir"
**Problema detectado:** La skill actualizada pide que los supuestos incluyan **quién valida** el supuesto y **qué pasa si es falso**. Este supuesto no tiene responsable de validación ni consecuencia documentada.
**Cómo lo trataría la skill hoy:**

| Campo | Contenido sugerido |
|-------|--------------------|
| Supuesto | El administrador tiene hosting propio compatible |
| Responsable de validar | Administrador + equipo técnico (antes de iniciar desarrollo) |
| Efecto si es falso | Requiere contratar hosting externo; afecta RE-001 y el cronograma |

**Referencia:** `brd-template.md` §12 — columnas "Responsable de validación" e "Impacto si es falso"

---

### SA-002
**Original:** "La web app V1 valida el producto antes de invertir en una versión comercial distribuible"
**Problema detectado:** Es un supuesto estratégico sin criterio de validación definido. La skill actual lo habría vinculado a un criterio medible: ¿qué indica que la validación fue exitosa?
**Cómo lo trataría la skill hoy:**

| Campo | Contenido sugerido |
|-------|--------------------|
| Supuesto | V1 web app valida interés comercial antes de invertir en app nativa |
| Responsable de validar | Administrador (publicación de video + evaluación de interés) |
| Efecto si es falso | El producto queda como herramienta personal; no escala a versión comercial |

---

### SA-003
**Original:** "El cliente objetivo futuro son administradores de hostales y propiedades de arriendo con los mismos problemas"
**Problema detectado:** Hipótesis de mercado no validada. La skill actual la habría marcado explícitamente como `[SUPUESTO DE MERCADO]` y solicitado al menos una acción de validación antes de invertir en la versión comercial.
**Cómo lo trataría la skill hoy:** Igual en contenido, pero con etiqueta `[SUPUESTO DE MERCADO — no validado]` y acción de validación: "publicar video y medir respuesta de administradores externos."

---

## 4. Preguntas que la skill actual habría hecho distinto

### FASE 0 — Clasificación de necesidad (B-001)

**Lo que ocurrió:** La skill infirió que era un sistema nuevo a partir del contexto. No preguntó explícitamente.

**Lo que haría hoy:** Primera pregunta de FASE 0:
> "¿Esto es un sistema nuevo desde cero, una mejora a algo que ya existe, o la corrección de un error?"

**Impacto:** Hubiera clasificado el BRD como `Tipo de necesidad: Sistema nuevo` desde el inicio, activando automáticamente las preguntas de modelo de negocio en FASE 1.

**Referencia:** `skill.md` §4 — Flujo de trabajo, `domain-questions.md` FASE 0 — Clasificación

---

### FASE 1 — Modelo de negocio (B-002, T-001)

**Lo que ocurrió:** El usuario mencionó espontáneamente en FASE 5 que quería vender la app. La skill lo registró como supuesto estratégico pero no abrió una sección formal de modelo de negocio.

**Lo que haría hoy:** Al clasificar como "sistema nuevo" en FASE 0, la skill activaría en FASE 1 las preguntas condicionales de modelo de negocio:
> - "¿Este sistema tiene un modelo de negocio asociado? ¿Genera ingresos directos o es una herramienta interna?"
> - "¿Quién paga por este sistema? ¿El mismo usuario que lo usa, una empresa, un cliente final?"
> - "¿Hay un precio pensado? ¿Pago único, suscripción, freemium?"

**Impacto:** Habría generado una §3 Modelo de negocio formal en el BRD con la intención comercial documentada como requisito, no como supuesto de cierre.

**Referencia:** `domain-questions.md` FASE 1 — Preguntas de modelo de negocio (condicionales)

---

### FASE 4 — Criterios de éxito con método de medición (D-007)

**Lo que ocurrió:** Los CE quedaron como enunciados verificables pero sin método de medición explícito.

**Lo que haría hoy:** Para cada CE, la skill habría preguntado:
> "¿Cómo sabrás que este criterio se cumple? ¿Qué verías o medirías?"

**Ejemplo:**
- CE-002 original: "Las alertas de cobro llegan... sin acción manual."
- CE-002 con método: "Verificado si, al llegar la fecha D-1, el administrador y el arrendatario reciben el mensaje WhatsApp sin haber presionado ningún botón en la app."

**Referencia:** `brd-template.md` §10 — columna "Método de medición"

---

## 5. Clasificación de hallazgos

| Hallazgo | Categoría según skill actualizada | Justificación |
|----------|----------------------------------|---------------|
| Sección modelo de negocio ausente | **Sistema nuevo con modelo de negocio** | La skill activa §3 para todo sistema nuevo; el usuario confirmó intención comercial |
| Tipo de necesidad no declarado | **Gap de clasificación** | Campo obligatorio en template, no preguntado en FASE 0 |
| Datos sin origen/destino/tipo | **Enriquecimiento de plantilla** | No altera los requisitos, mejora trazabilidad técnica |
| Supuestos sin responsable/efecto-si-falso | **Enriquecimiento de plantilla** | No cambia los supuestos, mejora su operacionalización |
| Riesgos sin probabilidad × impacto | **Enriquecimiento de plantilla** | No cambia los riesgos, mejora su priorización |
| Respuestas incoherentes o dudosas | **Ninguna detectada** | Todas las respuestas del usuario fueron consistentes y trazables |

---

## 6. Ajustes potenciales por fase

### FASE 0

**Cambio:** La skill ahora abre con una pregunta de clasificación antes de cualquier otra:
> "¿Esto es un sistema nuevo, una mejora a algo existente, o la corrección de un error?"

**Efecto en este BRD:** Habría añadido `Tipo de necesidad: Sistema nuevo` al header y activado el flujo condicional de modelo de negocio. El resto de FASE 0 habría sido idéntico — el contexto era suficientemente claro para no activar Modo Aterrizaje.

---

### FASE 1

**Cambio:** Al detectar "sistema nuevo", la skill activa preguntas de modelo de negocio en FASE 1 (no solo al final del análisis).

**Efecto en este BRD:** La intención comercial del usuario (vender la app a otros administradores) habría quedado capturada en §3 como sección formal, con al menos estos campos:
- Tipo de modelo: pago único / suscripción (en evaluación)
- Cliente pagador: administradores de hostales y propiedades
- Propuesta de valor: reemplazar Excel con alertas automáticas y visibilidad de pagos
- Estado: hipótesis de mercado, a validar con V1

---

### Comportamiento tutor

**Cambio:** La skill actualizada distingue explícitamente entre preguntas de negocio puras y preguntas que rozan decisiones técnicas. Cuando el usuario preguntó "¿me recomiendas ir directo por una app descargable?", la skill respondió correctamente que no elige stack, pero hoy lo vincularía más claramente a la decisión de modelo de negocio:
> "Eso depende de si quieres validar primero el interés del mercado o ir directo al producto comercial — ¿cuál es tu hipótesis?"

**Efecto en este BRD:** La decisión "web app primero, luego app nativa" habría quedado en §3 como decisión de go-to-market, no solo como SA-002.

---

### Validación de cierre (FASE 6)

**Cambio:** La skill actualizada incluye una verificación de consistencia interna antes de cerrar: revisa que no haya reglas de negocio contradictorias y que los criterios de aceptación cubran los casos borde críticos.

**Efecto en este BRD:** La verificación habría pasado sin observaciones — no hay contradicciones entre reglas y los CA cubren los CB más críticos (CB-002, CB-005, CB-007 están cubiertos por CA-001 a CA-006). El cierre habría sido idéntico.

---

## 7. Delta estructural completo

Todas las diferencias entre el BRD producido y el template actual de la skill:

| ID | Sección | Elemento faltante | Fuente en skill | Severidad | ¿Bloquea desarrollo? |
|----|---------|------------------|-----------------|-----------|----------------------|
| D-001 | Header | `Tipo de necesidad` | `brd-template.md` §1 | Media | No |
| D-002 | §3 (nueva) | Sección completa de Modelo de negocio | `brd-template.md` §3, `skill.md` §4, `domain-questions.md` FASE 1 | Alta | No para V1 personal; Sí para versión comercial |
| D-003 | §3 Actores | Columna "Responsabilidades" por actor | `brd-template.md` §5 | Baja | No |
| D-004 | §5 Reglas | Columna "Contexto" por regla | `brd-template.md` §7 | Baja | No |
| D-005 | §6 Datos | Columnas Origen / Destino / Tipo | `brd-template.md` §8 | Media | No para análisis; Útil para arquitectura |
| D-006 | §7 Casos borde | Columna "Impacto" por caso | `brd-template.md` §9 | Baja | No |
| D-007 | §8 Criterios de éxito | Columna "Método de medición" | `brd-template.md` §10 | Media | No para desarrollo; Necesario para QA |
| D-008 | §12 Riesgos | Columnas Probabilidad e Impacto | `brd-template.md` §14 | Media | No |
| D-009 | §11 Supuestos | Columnas Responsable de validación e Impacto si es falso | `brd-template.md` §13 | Media | No |
| D-010 | Final | Sección de Handoff para siguiente fase | `brd-template.md` §18 | Baja | No |

---

## 8. Conclusión

### ¿El BRD original sigue siendo válido?

**Sí.** El BRD v1.0 es un documento válido, aprobado y listo para ser entregado a un equipo técnico. Su núcleo de negocio — reglas, alcance, criterios de aceptación, casos borde — está correctamente definido, es trazable y no contiene contradicciones.

---

### ¿Qué partes son baseline inamovible?

Estas secciones no requieren revisión bajo ninguna circunstancia, ni siquiera en una v2:

| Sección | Por qué es baseline |
|---------|---------------------|
| §5 Reglas de negocio (RN-001 a RN-014) | Todas confirmadas por el usuario, sin ambigüedad |
| §14 Criterios de aceptación (CA-001 a CA-006) | Formato correcto, verificables, cubren los CB críticos |
| §7 Casos borde (CB-001 a CB-008) | Completos y relevantes |
| §2 Alcance dentro/fuera | Decisiones explícitas del usuario |
| §9 MoSCoW | Decisión del usuario, no de la skill |

---

### ¿Qué partes convendría revisar solo si se hace una v2?

Solo si el usuario decide hacer una nueva versión del BRD (por ejemplo, antes de la versión comercial), estas secciones merecen revisión:

| Prioridad | Sección | Qué revisar | Delta asociado |
|-----------|---------|-------------|----------------|
| Alta | §3 (nueva) | Crear sección formal de Modelo de negocio | D-002, B-002, T-001 |
| Media | §6 Datos | Añadir origen, destino y tipo por dato | D-005 |
| Media | §8 Criterios de éxito | Añadir método de medición por criterio | D-007 |
| Media | §11 Supuestos | Añadir responsable de validación e impacto si es falso | D-009 |
| Media | §12 Riesgos | Añadir probabilidad e impacto en matriz | D-008 |
| Baja | Header | Añadir `Tipo de necesidad: Sistema nuevo` | D-001 |
| Baja | §3 Actores | Añadir responsabilidades por actor | D-003 |
| Baja | §5 Reglas | Añadir columna de contexto por regla | D-004 |
| Baja | §7 Casos borde | Añadir columna de impacto por caso | D-006 |
| Baja | Final | Añadir sección de Handoff | D-010 |

> **Nota:** Ninguno de estos cambios altera los requisitos de negocio ya definidos. Son enriquecimientos de plantilla y formalización de intenciones que el usuario ya expresó durante el análisis.
