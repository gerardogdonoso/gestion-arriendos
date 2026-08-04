# catalogo-reglas.md â€” CatÃ¡logo portable de reglas por ID

> Contenido: Anti-alucinaciÃ³n G-1..G-3, G-5, M-1 (Siempre) Â· Anti-pÃ©rdida-de-contexto
> C-1..C-8, S-1 (Siempre) Â· Anti-cÃ³digo-basura G-4, G-6..G-11 (Siempre) Â· Recursos
> R-1/R-2 (eje larga-vida) Â· Despliegue D-1 (si hay release) Â· Briefing A-1 (si hay
> subagentes) Â· Test anti-ceremonia (Â§final)
>
> QuÃ© se verifica SOLO (sin depender de que nadie lo recuerde): C-5, C-6, C-7, S-1,
> G-10 y el techo del CLAUDE.md los comprueban `tools/docs-check.py` y
> `tools/docs-fresh.py`, cableados al hook `Stop` y al `pre-commit` (ver
> los gatillos instalados). Toda regla nueva deberÃ­a nacer preguntÃ¡ndose si puede
> verificarse asÃ­ en vez de quedarse en prosa.

> El CLAUDE.md de cada proyecto incluye SOLO el subconjunto que activÃ³ su perfil de
> riesgo. Las marcadas **(Siempre)** van en todo proyecto, incluido MINI. Cada regla se
> gana su lugar: si propones una nueva, debe pasar el test anti-ceremonia (Â§final).

## Anti-alucinaciÃ³n (Siempre)

- **G-1 Ediciones quirÃºrgicas.** Nunca reescribir un archivo entero; editar trozos
  concretos. Reescribir a mano introduce errores.
- **G-2 Leer antes de cambiar.** Antes de tocar una funciÃ³n, lÃ©ela Y busca quiÃ©n la llama
  y de dÃ³nde sale cada valor (grep). El estado compartido muerde.
- **G-3 No inventar.** Si no sabes quÃ© hace algo, LÃ‰ELO en el cÃ³digo. No supongas nombres
  de funciones, IDs ni claves: **cita lÃ­nea + extracto**.
- **G-5 Verificar contra la fuente de verdad, NUNCA la UI.** El resultado se comprueba
  contra la base de datos / endpoint de versiÃ³n / archivo generado, no contra la
  pantalla, que puede estar cacheada.
- **M-1 DesconfÃ­a del "lÃ­mite fundamental".** Si tu diagnÃ³stico dice "esto no se puede",
  primero revisa que tus datos de entrada no estÃ©n cacheados o contaminados.

## Anti-pÃ©rdida-de-contexto (Siempre)

- **C-1 Estado vivo.** Un solo lugar (secciÃ³n Estado de TASKS.md) dice en quÃ© punto estÃ¡
  el proyecto y quÃ© flags siguen vivos. Se actualiza al cerrar cada tarea. CLAUDE.md solo
  apunta ahÃ­: el archivo-ley no se reescribe por tarea.
- **C-2 Ledger de decisiones.** Antes de proponer un paso, lee `docs/DECISION-LEDGER.md`
  para no repetir ideas descartadas; escribe tu fila (decisiÃ³n, alternativas, evidencia)
  antes de proponer el siguiente. Ciclo de vida ADR: `vigente` / `superada-por-DT-X`.
- **C-3 Registrar cambio + evidencia.** Cada cambio â†’ fila en CHANGELOG (quÃ©, por quÃ©,
  cÃ³mo se verificÃ³). Cada prueba â†’ fila en TEST-LOG; antes de testear, revisa si ya se
  probÃ³ y sigue vÃ¡lido.
- **C-4 Fechas absolutas.** Nunca "ayer"/"la semana pasada" en docs: fecha concreta.
- **C-5 Bucle de bugs (bug cerrado = prevenciÃ³n).** Un bug NO estÃ¡ cerrado hasta que:
  (1) tiene fila en `docs/BUG-LEDGER.md` con sÃ­ntoma â†’ causa(s) raÃ­z + factores
  contribuyentes â†’ arreglo â†’ prevenciÃ³n (si la investigaciÃ³n tocÃ³ mÃ¡s de un factor, se
  listan TODOS; una causa Ãºnica y limpia es sospechosa â€” M-1 aplica al diagnÃ³stico);
  (2) la prevenciÃ³n EXISTE como **test en la capa MÃS BAJA que reproduzca el bug** (unit
  si es lÃ³gica pura; integraciÃ³n/contrato si es una frontera con terceros; el smoke test
  es la Ãºltima capa, no la primera) o regla en CLAUDE.md si no es testeable â€” y el test
  nuevo debe FALLAR antes del arreglo y pasar despuÃ©s; (3) la fila enlaza el commit y
  lleva **dueÃ±o y fechas detectado/resuelto** (acciones sin dueÃ±o/fecha = recurrencia
  probable â€” Google SRE); (4) **barrido de clase**: antes de cerrar, buscar dÃ³nde MÃS
  vive esa misma clase de error (mismo patrÃ³n en otros mÃ³dulos/pantallas/entradas) y
  anotar en la fila dÃ³nde se buscÃ³ y quÃ© se encontrÃ³ â€” corregir el caso sin buscar sus
  gemelos es correcciÃ³n, no prevenciÃ³n; (5) **la segunda vez es fallo del sistema**: si
  el bug o su clase reaparece, el arreglo puntual estÃ¡ PROHIBIDO â€” se para, se anota
  como recurrencia citando el B-XXX anterior, y la tarea siguiente es eliminar la causa
  comÃºn (andon, igual que el presupuesto de incidentes de R-1). La regla es el gatillo;
  el test es la memoria.
- **S-1 Anti spec-drift.** Al cerrar cada tarea, verifica si el spec/doc del mÃ³dulo
  tocado sigue siendo cierto; si no, actualÃ­zalo **en el mismo commit**. Un doc que
  miente es peor que no tenerlo (Air Canada 2024: condenada porque su chatbot contradecÃ­a
  su propia web; Lethbridge 2003: 68% percibe los docs siempre desactualizados).
- **C-6 Trazabilidad tareaâ†’requisito.** Toda tarea de TASKS.md cita los IDs del BRD/spec
  que implementa (`Implementa: [RN-001, CA-003]`). En la puerta de cierre: todo requisito
  priorizado tiene una tarea que lo cita, o se declara fuera de alcance por escrito. Sin
  esto hay requisitos huÃ©rfanos y el agente debe cargar el BRD entero en vez de solo sus
  IDs (40-50% del esfuerzo tÃ­pico es retrabajo evitable â€” Boehm & Basili 2001).
- **C-8 Poda con evidencia (la Ãºnica salida del CLAUDE.md).** La regla de promociÃ³n solo
  mete reglas; esta es la Ãºnica que saca. Disparadores concretos, ninguno es "cada cierto
  tiempo": (a) `docs-fresh.py` avisa de que pasaron 180 dÃ­as desde el campo `Revisado:`;
  (b) el CLAUDE.md supera su techo â€” para meter una regla nueva, sale otra; (c) cambio de
  modelo. Se corre `tools/docs-review.py -ConSkills`, que inventarÃ­a reglas, docs,
  **skills y hooks instalados** con su antigÃ¼edad y su uso real. Nada se retira por
  intuiciÃ³n: se aplica la **prueba de ablaciÃ³n** â€” quitar UNA candidata, correr su caso
  original (columna Origen, fila B-XXX), y si el modelo de hoy se comporta igual de bien
  sin ella, era ceremonia sobrevenida y se va; si falla, se queda con fecha nueva.
  Retirar sin evidencia es tan malo como aÃ±adir sin evidencia. Criterio de permanencia:
  lo que el modelo deduce leyendo el cÃ³digo no se escribe.
- **C-7 Ledgers vivos, no infinitos.** Al superar ~30 filas: las decisiones
  `superada-por-DT-X` y los bugs con prevenciÃ³n ya en tests se mueven a `docs/archive/`;
  el ledger vivo conserva solo lo vigente. Los encargos pueden recuperar selectivamente
  (grep por mÃ³dulo) en vez de leer el archivo entero (la fiabilidad de los LLM cae al
  crecer el input â€” Chroma, Context Rot 2025).

## Anti-cÃ³digo-basura (Siempre)

- **G-4 Un cambio a la vez, verificable.** Cambio pequeÃ±o â†’ probar â†’ confirmar â†’
  siguiente. Nada de "refactor grande de golpe".
- **G-6 Revertir, no parchear a ciegas.** Si un cambio rompe algo, vuelve al punto limpio
  (git) y rediagnostica. No acumules parches sobre un sÃ­ntoma.
- **G-7 Sin basura ni duplicados.** Antes de una funciÃ³n nueva, comprueba si ya existe
  (CODE-MAP/grep). Reutiliza o extiende. Al reemplazar, borra lo viejo. Cero cÃ³digo
  muerto, `console.log` de depuraciÃ³n, stubs. Temporales de prueba se borran al terminar,
  en el mismo acto en que se escribe su fila en el TEST-LOG (la conclusiÃ³n sobrevive, el
  script no). Un script/herramienta se conserva SOLO si un doc explica para quÃ© sirve
  (cabecera P-1 o secciÃ³n "CÃ³mo ejecutar" del CLAUDE.md); sin doc, es temporal: se borra.
- **G-8 Sin dependencias nuevas sin avisar.** Una lib o un build nuevo se decide, no se
  cuela.
- **G-9 Characterization test (golden master).** Al refactorizar por limpieza, la salida
  debe seguir equivalente: captura una baseline (golden) antes y compÃ¡rala despuÃ©s; solo
  difieren los puntos intencionados. Es un puente temporal (Feathers): cuando el mÃ³dulo
  gane tests unitarios propios, el golden se retira.
- **G-10 Flags con fecha de muerte.** Todo flag â€” de debug (logging verboso, bypass de
  validaciÃ³n, datos de prueba) O de release/experimento â€” nace con dueÃ±o y condiciÃ³n de
  retiro escrita en UN Ãºnico registro: la tabla "Flags vivos" de la secciÃ³n Estado de
  TASKS.md (C-1). Los de debug se eliminan en el mismo commit que cierra su
  investigaciÃ³n; los de release, al completar el rollout. Un flag o default olvidado es
  cÃ³digo muerto que puede despertar (Knight Capital 2012: >$460M en 45 min por un flag
  reutilizado â€” orden SEC 34-70694; Google/UniSuper 2024: un default silencioso de 1 aÃ±o
  borrÃ³ una nube privada completa).
- **G-11 Seguridad mÃ­nima, en todo nivel.** Secretos JAMÃS en el repo: `.env` y
  credenciales en `.gitignore` desde el dÃ­a 0. Si el proyecto tiene auth, datos
  personales, pagos o superficie pÃºblica: el CLAUDE.md lleva secciÃ³n de seguridad (las 4
  preguntas de threat modeling de OWASP + inventario de datos sensibles) y el smoke test
  incluye los chequeos bÃ¡sicos: inputs validados en la frontera, sin credenciales
  hardcodeadas, dependencias verificadas como reales (el 45% del cÃ³digo generado por IA
  introduce vulnerabilidades OWASP Top 10 â€” Veracode 2025; los LLM alucinan paquetes
  inexistentes hasta en 21,7% de los casos â€” USENIX Security 2025).

## Presupuesto de recursos (solo eje proceso-de-larga-vida)

- **R-1 Presupuesto con nÃºmeros duros (SLOs).** Techo de cada recurso por escrito:
  memoria objetivo y umbral de alarma; prohibido modelo/proceso residente sin descarga
  por inactividad; lÃ­mite de hilos; piso de fps/latencia. Todo nÃºmero no medido va
  `[A CALIBRAR]` â€” nunca un invento con cara de dato. Toda alarma definida nace con su
  fila en el runbook del mÃ³dulo. Presupuesto de incidentes: â‰¥N violaciones de umbral en
  una ventana `[A CALIBRAR]` â‡’ se congelan features y la siguiente tarea es
  estabilizaciÃ³n (anÃ¡logo al error budget de SRE).
- **R-2 Medir antes y despuÃ©s (anti-regresiÃ³n).** Todo cambio en el pipeline declara su
  impacto esperado en memoria/CPU ANTES, mide el health real antes y despuÃ©s, y registra
  ambos nÃºmeros. Un arreglo que mejora X pero empeora la RAM ES una regresiÃ³n. Si empuja
  un recurso hacia su alarma â†’ parar y escalar la causa raÃ­z.

## Despliegue (solo si hay release a usuarios/producciÃ³n)

- **D-1 Despliegue gradual y rollback ensayado.** Nada se libera a todo el mundo a la
  vez: primero un subconjunto (canary/anillos) con verificaciÃ³n y tiempo de horneado,
  luego el resto. Todo despliegue tiene rollback ESCRITO Y PROBADO antes del primer
  release; una migraciÃ³n big-bang exige gate go/no-go con ensayo previo representativo.
  (CrowdStrike 2024: 8,5M de mÃ¡quinas caÃ­das por un push global simultÃ¡neo â€” su RCA
  exige "staged deployment"; TSB 2018: Â£48,65M de multa por migraciÃ³n big-bang.)

## Briefing de agentes (solo si se despliegan subagentes sobre el cÃ³digo)

- **A-1 Encargo blindado.** Todo encargo a un agente DEBE incluir: (a) el presupuesto y
  constraints que NO puede violar; (b) el protocolo medir-antes/despuÃ©s si aplica;
  (c) leer `DECISION-LEDGER` **y `BUG-LEDGER`** (no repetir ideas descartadas NI bugs ya
  aprendidos) y escribir su fila antes de proponer el siguiente paso; (d) verificar
  contra la fuente de verdad, nunca la UI. Plantilla en `plantillas.md`.

## Test anti-ceremonia (obligatorio para reglas nuevas)

Cuando propongas una regla nueva (tÃ­picamente tras un incidente), **pruÃ©bala contra un
caso real pasado**: relee el incidente (BUG-LEDGER/CHANGELOG) y confirma por escrito que
la regla lo habrÃ­a atrapado ANTES de desplegar. Si no lo habrÃ­a atrapado, es ceremonia:
rechÃ¡zala o reescrÃ­bela. Una regla se gana su lugar demostrando que habrÃ­a evitado un
dolor real.


