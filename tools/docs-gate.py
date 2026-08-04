#!/usr/bin/env python3
# docs-gate.py - Puerta determinista para los hooks de Claude Code (crea-suite)
# Port canonico multiplataforma del docs-gate.ps1 original.
# PROBLEMA QUE RESUELVE: docs-check.py sale con exit 1 en ROJO, y para un hook el
# exit 1 es "error NO bloqueante: la accion procede". SOLO el exit 2 bloquea, y con
# exit 2 el hook IGNORA stdout: el detalle tiene que viajar por STDERR para que Claude
# lo reciba como feedback accionable. Este script es ese traductor.
# Modos:
#   --mode gate     (default) corre tools/docs-check.py + tools/docs-fresh.py.
#                   ROJO => lineas ERROR a STDERR y exit 2 (bloquea). VERDE => exit 0.
#   --mode session  imprime el JSON de SessionStart con additionalContext. NUNCA bloquea.
# Cortacircuitos (a proposito, no son adorno):
#   - Camino rapido: si ningun archivo vigilado cambio desde la ultima pasada VERDE,
#     sale 0 sin lanzar nada (un Stop hook corre en CADA turno, incluidos los de charla).
#   - Tregua: el contador de bloqueos es MONOTONICO por turno y solo se reinicia al
#     pasar a VERDE. Al llegar a --max-bloqueos deja de bloquear y lo dice POR STDERR
#     con exit 1, que el transcript si muestra.
# Uso: python tools/docs-gate.py [--root <raiz>] [--mode gate|session]

import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path


def leer_lineas(p: Path):
    if not p.is_file():
        return []
    return p.read_text(encoding="utf-8", errors="replace").splitlines()


COD_RX = re.compile(
    r"`([\w][\w ./-]*\.(?:md|ps1|sh|py|js|jsx|ts|tsx|json|ya?ml|sql|css|html|txt))`"
)


def archivos_vigilados(root: Path) -> list[Path]:
    """Docs Y el codigo que los docs citan entre backticks (mismo criterio que el .ps1)."""
    lista: set[Path] = set()
    docs: list[Path] = []
    for f in ("CLAUDE.md", "AGENTS.md", "TASKS.md"):
        p = root / f
        if p.is_file():
            docs.append(p)
    docs_dir = root / "docs"
    if docs_dir.is_dir():
        for p in sorted(docs_dir.rglob("*.md")):
            if "archive" in p.relative_to(root).parts:
                continue
            docs.append(p)
    for p in docs:
        lista.add(p)
        for linea in leer_lineas(p):
            for m in COD_RX.finditer(linea):
                ruta = m.group(1)
                if "/" not in ruta:
                    continue
                abs_p = root / ruta
                if abs_p.exists():
                    lista.add(abs_p.resolve())
    return sorted(lista)


def firma(root: Path) -> str:
    sb = []
    for p in archivos_vigilados(root):
        try:
            sb.append(f"{p}|{p.stat().st_mtime_ns};")
        except OSError:
            pass
    return hashlib.sha1("".join(sb).encode("utf-8")).hexdigest().upper()


def leer_sello(sello: Path) -> dict:
    if not sello.is_file():
        return {"firma": "", "estado": "", "bloqueos": 0}
    l = leer_lineas(sello)
    f = l[0].strip() if len(l) >= 1 else ""
    e = l[1].strip() if len(l) >= 2 else ""
    b = int(l[2].strip()) if len(l) >= 3 and l[2].strip().isdigit() else 0
    return {"firma": f, "estado": e, "bloqueos": b}


def escribir_sello(sello: Path, firma_: str, estado: str, bloqueos: int):
    try:
        sello.write_text(f"{firma_}\n{estado}\n{bloqueos}\n", encoding="ascii")
    except OSError:
        pass


def correr(root: Path, script: str, extra: list[str]) -> dict:
    """Lanza un verificador como proceso hijo. FAIL-CLOSED si falta."""
    p = root / "tools" / script
    if not p.is_file():
        return {
            "code": 2,
            "salida": [
                f"  ERROR  Falta tools/{script} : ese control NO se ejecuto. La suite NO "
                f"esta verificada (reinstala con el paso 0.6 de crea-suite)"
            ],
        }
    try:
        r = subprocess.run(
            [sys.executable, str(p), "--root", str(root), *extra],
            capture_output=True, text=True, timeout=120,
        )
        txt = (r.stdout or "").splitlines() + (r.stderr or "").splitlines()
        return {"code": r.returncode, "salida": txt}
    except Exception as ex:
        return {"code": 2, "salida": [f"  ERROR  tools/{script} no se pudo ejecutar: {ex}"]}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", "-Root", dest="root", default=".")
    ap.add_argument("--mode", "-Mode", dest="mode", choices=["gate", "session"], default="gate")
    ap.add_argument("--etiqueta", "-Etiqueta", dest="etiqueta", default="gate")
    ap.add_argument("--max-bloqueos", "-MaxBloqueos", dest="max_bloqueos", type=int, default=3)
    args = ap.parse_args()
    root = Path(args.root).resolve()

    # El sello vive en .git (git lo ignora solo) o, si no hay repo, en TEMP.
    sello_dir = root / ".git"
    if not sello_dir.is_dir():
        sello_dir = Path(tempfile.gettempdir())
    sello = sello_dir / f"docs-gate.{args.etiqueta}.stamp"

    firma_ = firma(root)
    prev = leer_sello(sello)
    mismo_estado = prev["firma"] == firma_ and firma_ != ""

    # ---------- modo session: inyectar contexto, jamas bloquear ----------
    if args.mode == "session":
        lineas: list[str] = []
        if mismo_estado and prev["estado"] == "verde":
            lineas.append(
                "Suite: docs-check y docs-fresh en VERDE (sin cambios desde la ultima "
                "verificacion)."
            )
        else:
            rc = correr(root, "docs-check.py", [])
            rf = correr(root, "docs-fresh.py", ["--no-git"])
            errs, avs = [], []
            for l in rc["salida"] + rf["salida"]:
                m = re.match(r"^\s*ERROR\s+(.+)$", l)
                if m:
                    errs.append(m.group(1).strip())
                    continue
                m = re.match(r"^\s*AVISO\s+(.+)$", l)
                if m:
                    avs.append(m.group(1).strip())
            estado = "ROJO" if (rc["code"] != 0 or rf["code"] != 0) else "VERDE"
            lineas.append(
                f"Suite: {estado} - {len(errs)} error(es), {len(avs)} aviso(s). "
                f"Verificado por tools/docs-gate.py."
            )
            for e in errs[:5]:
                lineas.append(f"  ERROR {e}")
            if len(errs) > 5:
                lineas.append(f"  ... y {len(errs) - 5} error(es) mas: corre tools/docs-gate.py")
            for a in avs[:3]:
                lineas.append(f"  AVISO {a}")
            if len(avs) > 3:
                lineas.append(f"  ... y {len(avs) - 3} aviso(s) mas")
            if estado == "ROJO":
                lineas.append(
                    "Arreglalo ANTES de abrir trabajo nuevo: el Stop hook bloqueara el "
                    "cierre del turno."
                )
        # Estado vivo del proyecto (C-1): TASKS.md manda, no la memoria del modelo.
        tasks_lin = leer_lineas(root / "TASKS.md")
        for i, l in enumerate(tasks_lin):
            if not re.match(r"(?i)^#{1,3}\s*.*estado", l):
                continue
            tomados = 0
            for j in range(i + 1, len(tasks_lin)):
                if tomados >= 3 or re.match(r"^#{1,3}\s", tasks_lin[j]):
                    break
                if not tasks_lin[j].strip():
                    continue
                lineas.append(f"  {tasks_lin[j].strip()}")
                tomados += 1
            break
        ctx = "\n".join(lineas)
        if len(ctx) > 1800:
            ctx = ctx[:1800] + " [...]"
        print(json.dumps({
            "hookSpecificOutput": {"hookEventName": "SessionStart", "additionalContext": ctx}
        }, separators=(",", ":")))
        return 0

    # ---------- modo gate ----------
    # Camino rapido solo si la ultima pasada fue VERDE. En tregua NO se ataja: se vuelve a
    # comprobar por si ya se arreglo (y si sigue rojo, se avisa sin bloquear).
    if mismo_estado and prev["estado"] == "verde":
        return 0

    rc = correr(root, "docs-check.py", [])
    rf = correr(root, "docs-fresh.py", [])
    rojo = rc["code"] != 0 or rf["code"] != 0

    if not rojo:
        escribir_sello(sello, firma_, "verde", 0)
        print("docs-gate: VERDE (docs-check + docs-fresh).")
        return 0

    # Contador MONOTONICO: cuenta turnos bloqueados, no estados de archivo. Solo VERDE lo
    # reinicia. Sin esto la tregua no acota nada.
    bloqueos = prev["bloqueos"] + 1

    detalle = [l.strip() for l in rc["salida"] + rf["salida"] if re.match(r"^\s*ERROR\s", l)]
    if not detalle:
        detalle = [
            "docs-check/docs-fresh devolvieron ROJO sin lineas ERROR: corre "
            "tools/docs-gate.py a mano."
        ]

    if bloqueos >= args.max_bloqueos:
        # Rendirse EN VOZ ALTA: exit 1 muestra en el transcript un aviso de hook.
        # Rendirse en silencio (exit 0) es indistinguible del verde.
        escribir_sello(sello, firma_, "tregua", bloqueos)
        print(
            f"docs-gate: TREGUA tras {bloqueos} turno(s) bloqueado(s). Dejo pasar para no "
            f"colgar la sesion, pero la suite SIGUE DESINCRONIZADA:",
            file=sys.stderr,
        )
        for e in detalle:
            print(f"  {e}", file=sys.stderr)
        return 1

    escribir_sello(sello, firma_, "rojo", bloqueos)
    print("docs-gate: ROJO. La suite quedaria desincronizada. Corrige esto antes de cerrar:", file=sys.stderr)
    for e in detalle:
        print(f"  {e}", file=sys.stderr)
    print(
        "Reglas en juego: C-5 (bug cerrado = prevencion con dueno y commit), S-1 (doc del "
        "modulo tocado se actualiza en el MISMO commit), C-6 (toda tarea cita sus IDs).",
        file=sys.stderr,
    )
    return 2


if __name__ == "__main__":
    sys.exit(main())
