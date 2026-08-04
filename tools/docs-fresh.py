#!/usr/bin/env python3
# docs-fresh.py - Verificador de FRESCURA y DERIVA de la suite (crea-suite)
# Port canonico multiplataforma del docs-fresh.ps1 original.
# Complementa a docs-check.py: aquel mira coherencia INTERNA (IDs, rutas, duplicados);
# este mira lo que se pudre con el tiempo. Mismo contrato de salida:
# lineas "  ERROR  ..." / "  AVISO  ...", exit 0 = verde, exit 1 = rojo (puerta no pasa).
#   F1 CLAUDE.md por encima del techo P-2 (~150 lineas)                 AVISO siempre
#   F2 C-5 mecanizada: bug resuelto sin prevencion / dueno / commit     ERROR
#   F3 recurrencia probable: sintoma casi identico a otro ya cerrado    AVISO
#   F4 C-7: ledger por encima de ~30 filas                              AVISO
#   F5 deriva doc<->codigo: archivo citado mas nuevo que el doc (S-1)   AVISO
#   F6 placeholder [archivo: al implementar TASK-X] con TASK ya cerrada ERROR
#   F7 comandos de AGENTS.md que ya no aparecen en CLAUDE.md (P-3)      AVISO
#   F8 CLAUDE.md / reglas sin revision de poda desde hace N dias        AVISO
#   F9 G-10: flags sin dueno o sin condicion de retiro, o ya vencidos   AVISO
# CRITERIO DE BLOQUEO (deliberado): solo son ERROR los docs que MIENTEN (afirman algo
# falso: un test que no existe, un placeholder de una tarea ya cerrada, un bug cerrado
# sin la prevencion que C-5 exige). Lo que solo esta GORDO o VIEJO es AVISO: podar exige
# una decision humana que no cabe dentro del turno bloqueado, y una puerta que se agota
# (Claude Code anula el Stop hook a los 8 bloqueos) ensena a ignorarla.
# Uso: python tools/docs-fresh.py [--root <raiz>] [--no-git]

import argparse
import re
import subprocess
import sys
from datetime import datetime, timedelta
from pathlib import Path


def leer_lineas(p: Path):
    if not p.is_file():
        return []
    return p.read_text(encoding="utf-8", errors="replace").splitlines()


def split_fila(linea: str):
    t = linea.strip()
    if t.startswith("|"):
        t = t[1:]
    if t.endswith("|"):
        t = t[:-1]
    if not t:
        return []
    return [c.strip() for c in t.split("|")]


def get_tabla(p: Path, clave_cab: str):
    """Primera tabla markdown cuyo encabezado case con clave_cab ('' = la primera)."""
    res = {"cab": {}, "filas": []}
    lineas = leer_lineas(p)
    cab_idx = -1
    for i, l in enumerate(lineas):
        if not re.match(r"^\s*\|", l):
            continue
        if i + 1 >= len(lineas):
            continue
        if not re.match(r"^\s*\|[\s\-:|]+\|\s*$", lineas[i + 1]):
            continue
        if clave_cab and not re.search(clave_cab, l):
            continue
        cab_idx = i
        break
    if cab_idx < 0:
        return res
    for k, c in enumerate(split_fila(lineas[cab_idx])):
        res["cab"][c.upper()] = k
    for i in range(cab_idx + 2, len(lineas)):
        l = lineas[i]
        if not re.match(r"^\s*\|", l):
            break
        if re.match(r"^\s*\|[\s\-:|]+\|\s*$", l):
            continue
        res["filas"].append({"n": i + 1, "celdas": split_fila(l), "texto": l})
    return res


def get_col(cab: dict, clave: str) -> int:
    for k, v in cab.items():
        if k == clave:
            return v
    for k, v in cab.items():
        if clave in k:
            return v
    return -1


def celda(fila: dict, i: int) -> str:
    if i < 0 or i >= len(fila["celdas"]):
        return ""
    return str(fila["celdas"][i])


def es_plantilla(fila: dict) -> bool:
    return any(re.match(r"^<.*>$", c) for c in fila["celdas"])


def tokens(s: str) -> set:
    t = re.sub(r"[^a-z0-9 ]", " ", s.lower())
    return {w for w in t.split() if len(w) >= 4}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", "-Root", dest="root", default=".")
    ap.add_argument("--techo-aviso", dest="techo", type=int, default=150)
    ap.add_argument("--max-filas-ledger", dest="max_filas", type=int, default=30)
    ap.add_argument("--dias-revision", dest="dias_rev", type=int, default=180)
    ap.add_argument("--dias-deriva", dest="dias_der", type=int, default=14)
    ap.add_argument("--sim-recurrencia", dest="sim_rec", type=float, default=0.5)
    ap.add_argument("--no-git", "-NoGit", dest="no_git", action="store_true")
    args = ap.parse_args()
    root = Path(args.root).resolve()
    hoy = datetime.now()

    errores: list[str] = []
    avisos: list[str] = []

    # ---------- fechas: max(fecha del ultimo commit, mtime) ----------
    # El maximo evita falsos positivos por checkout (todos los mtime iguales) y ve las
    # ediciones aun sin commitear.
    usar_git = False
    if not args.no_git:
        try:
            r = subprocess.run(
                ["git", "-C", str(root), "rev-parse", "--is-inside-work-tree"],
                capture_output=True, timeout=10,
            )
            usar_git = r.returncode == 0
        except Exception:
            usar_git = False

    cache_fecha: dict[str, datetime | None] = {}

    def ultimo_cambio(abs_p: Path):
        key = str(abs_p)
        if key in cache_fecha:
            return cache_fecha[key]
        f = None
        if abs_p.exists():
            f = datetime.fromtimestamp(abs_p.stat().st_mtime)
        if usar_git:
            rel = abs_p.relative_to(root).as_posix()
            try:
                r = subprocess.run(
                    ["git", "-C", str(root), "log", "-1", "--format=%cI", "--", rel],
                    capture_output=True, text=True, timeout=10,
                )
                txt = (r.stdout or "").strip().splitlines()
                if txt and txt[0].strip():
                    g = datetime.fromisoformat(txt[0].strip()).replace(tzinfo=None)
                    if f is None or g > f:
                        f = g
            except Exception:
                pass
        cache_fecha[key] = f
        return f

    # ---------- archivos escaneados (mismo criterio que docs-check.py) ----------
    scan_files: list[Path] = []
    for f in ("CLAUDE.md", "AGENTS.md", "TASKS.md"):
        p = root / f
        if p.is_file():
            scan_files.append(p)
    docs_dir = root / "docs"
    if docs_dir.is_dir():
        for p in sorted(docs_dir.rglob("*.md")):
            if "archive" in p.relative_to(root).parts:
                continue
            scan_files.append(p)
    if not scan_files:
        print(f"docs-fresh: no hay CLAUDE.md/TASKS.md/docs/ que verificar en {root}")
        return 0

    claude_lin = leer_lineas(root / "CLAUDE.md")
    tasks_lin = leer_lineas(root / "TASKS.md")

    # ---------- F1. Techo de CLAUDE.md (P-2: ~150 lineas) ----------
    # SIEMPRE aviso, nunca error: un CLAUDE.md gordo no miente, necesita una decision de
    # poda (humana, con tools/docs-review.py).
    if claude_lin:
        lc = sum(1 for l in claude_lin if l.strip())
        if lc > args.techo:
            avisos.append(
                f"CLAUDE.md tiene {lc} lineas no vacias (techo P-2 ~{args.techo}): regla de "
                f"canje - para meter una regla nueva, sale otra. Corre tools/docs-review.py "
                f"para decidir cual"
            )

    # ---------- F2/F3. BUG-LEDGER: C-5 mecanizada + recurrencia ----------
    bug_path = root / "docs" / "BUG-LEDGER.md"
    t_bug = get_tabla(bug_path, "")
    c_id = get_col(t_bug["cab"], "ID")
    c_res = get_col(t_bug["cab"], "RESUELTO")
    # Cabeceras con acento se buscan por su trozo ASCII, mismo criterio que el .ps1
    # ('NTOMA' por 'Sintoma', 'DUE' por 'Dueno', 'PREVENC' por 'PREVENCION') para que el
    # resultado no dependa de como se escribio el acento en el doc.
    c_sin = get_col(t_bug["cab"], "NTOMA")
    c_arr = get_col(t_bug["cab"], "ARREGLO")
    c_pre = get_col(t_bug["cab"], "PREVENC")
    c_due = get_col(t_bug["cab"], "DUE")
    c_rec = get_col(t_bug["cab"], "RECURR")

    # Fail-loud: si el ledger existe pero no tiene las columnas que C-5 exige, este control
    # no puede verificar nada. Decirlo, nunca callarlo.
    if bug_path.is_file() and t_bug["filas"] and (c_pre < 0 or c_res < 0):
        avisos.append(
            "docs/BUG-LEDGER.md no tiene las columnas PREVENCION y/o Resuelto de la "
            "plantilla P-5: C-5 no se puede verificar mecanicamente en este proyecto"
        )

    cerrados = []
    for fila in t_bug["filas"]:
        id_ = celda(fila, c_id)
        if not re.match(r"^B-\d{2,4}$", id_):
            continue
        if es_plantilla(fila):
            continue
        res = celda(fila, c_res)
        if re.match(r"^[-\s]*$", res):
            continue  # bug abierto: C-5 no aplica todavia
        pre = celda(fila, c_pre)
        arr = celda(fila, c_arr)
        due = celda(fila, c_due)
        if not re.match(r"(?i)^\s*(test|regla)\s*:\s*\S", pre):
            errores.append(
                f"C-5: {id_} figura resuelto sin PREVENCION valida (se espera 'test: <ruta>' "
                f"o 'regla: <ID>') en docs/BUG-LEDGER.md:{fila['n']}"
            )
        else:
            m = re.match(r"(?i)^\s*test\s*:\s*`?([\w][\w ./\\-]*\.[a-z0-9]{1,5})", pre)
            if m:
                ruta = m.group(1).strip().replace("\\", "/")
                if not (root / ruta).exists():
                    errores.append(
                        f"C-5: {id_} cita como prevencion un test que NO existe: {ruta} "
                        f"(docs/BUG-LEDGER.md:{fila['n']})"
                    )
        if re.match(r"^[-\s]*$", arr):
            errores.append(
                f"C-5: {id_} resuelto sin commit en la columna Arreglo "
                f"(docs/BUG-LEDGER.md:{fila['n']})"
            )
        if re.match(r"^[-\s]*$", due):
            errores.append(
                f"C-5: {id_} resuelto sin dueno (accion sin dueno = recurrencia probable) "
                f"en docs/BUG-LEDGER.md:{fila['n']}"
            )
        cerrados.append({
            "id": id_, "n": fila["n"],
            "tok": tokens(celda(fila, c_sin) + " " + celda(fila, c_sin + 1)),
            "rec": celda(fila, c_rec), "texto": fila["texto"],
        })

    for i in range(len(cerrados)):
        for j in range(i + 1, len(cerrados)):
            a, b = cerrados[i], cerrados[j]
            if len(a["tok"]) < 4 or len(b["tok"]) < 4:
                continue
            inter = len(a["tok"] & b["tok"])
            union = len(a["tok"]) + len(b["tok"]) - inter
            if union <= 0:
                continue
            sim = inter / union
            if sim < args.sim_rec:
                continue
            if re.search(r"(?i)recurren|B-\d", b["rec"]):
                continue  # ya declarada
            if re.search(re.escape(a["id"]), b["texto"]):
                continue  # ya cita al hermano
            pc = int(sim * 100)
            avisos.append(
                f"Recurrencia probable: {b['id']} comparte el {pc}% del sintoma/causa con "
                f"{a['id']} y no la declara (docs/BUG-LEDGER.md:{b['n']}). C-5 paso 5: la "
                f"2a vez el arreglo puntual no basta"
            )

    # ---------- F4. C-7: ledgers por encima del umbral de compactacion ----------
    for rel, rx in (
        ("docs/DECISION-LEDGER.md", r"^\|\s*DT-\d{2,4}\s*\|"),
        ("docs/BUG-LEDGER.md", r"^\|\s*B-\d{2,4}\s*\|"),
    ):
        p = root / rel
        if not p.is_file():
            continue
        filas = [l for l in leer_lineas(p) if re.match(rx, l)]
        if len(filas) > args.max_filas:
            avisos.append(
                f"C-7: {rel} tiene {len(filas)} filas (umbral ~{args.max_filas}): mover lo "
                f"superado / ya prevenido a docs/archive/"
            )

    # ---------- F5. Deriva doc<->codigo (S-1) ----------
    # Proxy honesto, no semantico. Margen alto a proposito: un chequeo que grita siempre
    # no dice nada. CONDICION DE RETIRO (G-10): si en dos revisiones seguidas no acerto
    # ni una, se sube el margen o se retira. Se ignoran los .md (docs-check ya los cubre).
    cod_rx = re.compile(r"`([\w][\w ./-]*\.(?:ps1|sh|py|js|jsx|ts|tsx|json|ya?ml|sql|css|html))`")
    for f in scan_files:
        rel = f.relative_to(root).as_posix()
        f_doc = ultimo_cambio(f)
        if not f_doc:
            continue
        vistos = set()
        for n, linea in enumerate(leer_lineas(f), 1):
            for m in cod_rx.finditer(linea):
                ruta = m.group(1)
                if "/" not in ruta or ruta in vistos:
                    continue
                vistos.add(ruta)
                abs_p = root / ruta
                if not abs_p.exists():
                    continue
                f_cod = ultimo_cambio(abs_p.resolve())
                if not f_cod:
                    continue
                if f_cod > f_doc + timedelta(days=args.dias_der):
                    avisos.append(
                        f"Deriva posible (S-1): {ruta} cambio el {f_cod:%Y-%m-%d} y {rel} no "
                        f"se toca desde {f_doc:%Y-%m-%d} - citado en {rel}:{n}"
                    )

    # ---------- F6. Placeholders de CLAUDE.md ya vencidos ----------
    ph_pend = 0
    ph_total = 0
    for n, linea in enumerate(claude_lin, 1):
        for m in re.finditer(r"\[archivo:\s*al implementar\s+(TASK-[A-Za-z0-9._-]+)\]", linea):
            ph_total += 1
            tid = m.group(1)
            cerrada = any(
                re.match(r"(?i)^\s*[-*]\s*\[x\]", tl) and re.search(re.escape(tid), tl)
                for tl in tasks_lin
            )
            if cerrada:
                errores.append(
                    f"Placeholder vencido: CLAUDE.md:{n} sigue diciendo 'al implementar "
                    f"{tid}' y {tid} ya esta cerrada en TASKS.md"
                )
            else:
                ph_pend += 1
    if ph_pend > 0:
        avisos.append(
            f"{ph_pend} placeholder(s) 'al implementar TASK-X' pendientes en CLAUDE.md "
            f"(se rellenan al cerrar su tarea)"
        )
    if ph_total > 0 and not any(
        re.match(r"(?i)^\s*[-*]\s*\[[ x]\].*TASK-", tl) for tl in tasks_lin
    ):
        avisos.append(
            "CLAUDE.md cita placeholders 'al implementar TASK-X' pero TASKS.md no usa IDs "
            "'TASK-N' en sus checkboxes (plantilla P-11): F6 no puede detectar placeholders "
            "vencidos"
        )

    # ---------- F7. AGENTS.md vs CLAUDE.md (P-3 dice 'actualizar juntos') ----------
    agents_path = root / "AGENTS.md"
    if agents_path.is_file() and claude_lin:
        claude_txt = "\n".join(claude_lin)
        for n, linea in enumerate(leer_lineas(agents_path), 1):
            if not re.search(r"(?i)comandos?\s*:", linea):
                continue
            for m in re.finditer(r"`([^`]+)`", linea):
                cmd = m.group(1).strip()
                if len(cmd) < 3 or re.match(r"^<.*>$", cmd):
                    continue
                if not re.search(re.escape(cmd), claude_txt):
                    avisos.append(
                        f"Deriva AGENTS/CLAUDE: el comando '{cmd}' de AGENTS.md:{n} no "
                        f"aparece en CLAUDE.md (P-3: se actualizan juntos)"
                    )

    # ---------- F8. Revision de poda y edad de las reglas ----------
    revisado = None
    for linea in claude_lin:
        m = re.search(r"(?i)revisado\s*:\s*\**\s*(\d{4}-\d{2}-\d{2})", linea)
        if m:
            try:
                revisado = datetime.strptime(m.group(1), "%Y-%m-%d")
            except ValueError:
                pass
            break
    if claude_lin:
        if not revisado:
            avisos.append(
                "CLAUDE.md sin campo 'Revisado: YYYY-MM-DD' en su cabecera (P-2): sin el "
                "no se puede saber cuando toca podar"
            )
        else:
            dias = (hoy - revisado).days
            if dias > args.dias_rev:
                avisos.append(
                    f"C-8: CLAUDE.md sin revision de poda desde {revisado:%Y-%m-%d} ({dias} "
                    f"dias): corre 'tools/docs-review.py --con-skills' (revisa reglas, docs, "
                    f"skills y hooks) y decide que se retira con la prueba de ablacion"
                )
    viejas = []
    for linea in claude_lin:
        m = re.search(r"\b((?:G|C|S|M|R|D|A)-\d{1,2})\b[^\r\n]*\(desde\s+(\d{4}-\d{2}-\d{2})", linea)
        if m:
            try:
                fr = datetime.strptime(m.group(2), "%Y-%m-%d")
                if (hoy - fr).days > args.dias_rev:
                    viejas.append(m.group(1))
            except ValueError:
                pass
    if viejas:
        lista = ", ".join(sorted(set(viejas)))
        avisos.append(
            f"{len(viejas)} regla(s) activas llevan mas de {args.dias_rev} dias sin "
            f"reevaluar: {lista} (ablacion: quitala, corre su caso original, mira si el "
            f"modelo falla igual)"
        )

    # ---------- F9. G-10: flags vivos ----------
    t_flags = get_tabla(root / "TASKS.md", r"(?i)flag")
    if t_flags["filas"]:
        f_flag = get_col(t_flags["cab"], "FLAG")
        f_due = get_col(t_flags["cab"], "DUE")
        f_ret = get_col(t_flags["cab"], "RETIR")
        if f_ret < 0:
            f_ret = get_col(t_flags["cab"], "CONDIC")
        if f_flag < 0 or f_due < 0 or f_ret < 0:
            avisos.append(
                "La tabla de flags de TASKS.md no tiene las columnas Flag/Dueno/Condicion "
                "de retiro (plantilla P-11): G-10 no se puede verificar mecanicamente"
            )
        for fila in t_flags["filas"]:
            if es_plantilla(fila):
                continue
            flag = celda(fila, f_flag)
            if re.match(r"^[-\s]*$", flag):
                continue
            if re.match(r"^[-\s]*$", celda(fila, f_due)):
                avisos.append(f"G-10: el flag '{flag}' no tiene dueno (TASKS.md:{fila['n']})")
            ret = celda(fila, f_ret)
            if re.match(r"^[-\s]*$", ret):
                avisos.append(
                    f"G-10: el flag '{flag}' no tiene condicion de retiro escrita "
                    f"(TASKS.md:{fila['n']})"
                )
            else:
                m = re.search(r"(\d{4}-\d{2}-\d{2})", ret)
                if m:
                    try:
                        fv = datetime.strptime(m.group(1), "%Y-%m-%d")
                        if fv < hoy:
                            avisos.append(
                                f"G-10: el flag '{flag}' vencio el {fv:%Y-%m-%d} y sigue en "
                                f"la tabla (TASKS.md:{fila['n']})"
                            )
                    except ValueError:
                        pass

    # ---------- Resumen (mismo formato que docs-check.py) ----------
    print(f"docs-fresh: {len(scan_files)} archivo(s) escaneado(s), {len(cerrados)} bug(s) cerrado(s) verificado(s)")
    for e in errores:
        print(f"  ERROR  {e}")
    for a in avisos:
        print(f"  AVISO  {a}")
    if errores:
        print(f"docs-fresh: ROJO - {len(errores)} error(es). La puerta no se pasa.")
        return 1
    print(f"docs-fresh: VERDE ({len(avisos)} aviso(s))")
    return 0


if __name__ == "__main__":
    sys.exit(main())
