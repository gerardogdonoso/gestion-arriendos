#!/usr/bin/env python3
# docs-check.py - Verificador determinista de la suite (crea-suite)
# Port canonico multiplataforma del docs-check.ps1 original (Windows/macOS/Linux).
# Es el primer control NO-LLM del sistema: comprueba mecanicamente que
#   (1) todo ID citado ([RN-001], [CA-003], DT-001, B-001...) este DEFINIDO en su
#       fuente (docs/BRD.md, DECISION-LEDGER, BUG-LEDGER),
#   (2) no haya IDs definidos en duplicado,
#   (3) toda ruta citada entre backticks (docs/x.md, tools/x.py) exista,
#   (4) y lista los [A CALIBRAR] pendientes.
# Exit 0 = verde. Exit 1 = errores (la puerta NO se pasa).
# Uso: python tools/docs-check.py [--root <raiz del proyecto>]
# Contrato de salida (identico al .ps1): lineas "  ERROR  ..." / "  AVISO  ...".

import argparse
import re
import sys
from pathlib import Path


def leer_lineas(p: Path):
    if not p.is_file():
        return []
    return p.read_text(encoding="utf-8", errors="replace").splitlines()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", "-Root", dest="root", default=".")
    args = ap.parse_args()
    root = Path(args.root).resolve()

    errores: list[str] = []
    avisos: list[str] = []

    # --- 1. Archivos a escanear (donde viven las citas) ---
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
        print(f"docs-check: no hay CLAUDE.md/TASKS.md/docs/ que verificar en {root}")
        return 0

    # --- 2. Definiciones de IDs ---
    # Prefijos del BRD (brd-business-analyst secc. 10) + ledgers de crea-suite.
    id_brd = (
        r"(?:OB|AL(?:-F)?|AC(?:-ECO|-REG)?|PR(?:-ALT|-EXC)?|RN|DA(?:-IN|-OUT|-CON)?"
        r"|CB|CE|RE|SA|RG|PE|BN|CA|INV|PZ)-\d{2,4}(?:-ALT-[A-Z])?"
    )
    defs: dict[str, str] = {}
    fuentes: dict[str, bool] = {}

    def add_def(id_: str, archivo: str, linea: int):
        if id_ in defs:
            errores.append(
                f"ID duplicado: [{id_}] definido en {defs[id_]} y en {archivo}:{linea}"
            )
        else:
            defs[id_] = f"{archivo}:{linea}"

    brd = root / "docs" / "BRD.md"
    if brd.is_file():
        fuentes["BRD"] = True
        for n, line in enumerate(leer_lineas(brd), 1):
            # Adaptado a este proyecto (DT-002): el BRD define IDs como "- `[RN-001]`"
            # (vineta + backtick), no "[RN-001]" a inicio de linea. Se aceptan ambos.
            m = re.match(rf"^\s*(?:[-*+]\s*)?`?\[({id_brd})\]", line)
            if m:
                add_def(m.group(1), "docs/BRD.md", n)

    ledgers = (
        ("docs/DECISION-LEDGER.md", "DT", r"^\|\s*(DT-\d{2,4})\s*\|"),
        ("docs/BUG-LEDGER.md", "B", r"^\|\s*(B-\d{2,4})\s*\|"),
    )
    for rel, pre, rx in ledgers:
        p = root / rel
        if p.is_file():
            fuentes[pre] = True
            for n, line in enumerate(leer_lineas(p), 1):
                m = re.match(rx, line)
                if m:
                    add_def(m.group(1), rel, n)

    # --- 3. Citas de IDs: toda cita debe tener definicion ---
    # Fail-loud: si se citan IDs cuya fuente no existe, este control queda ciego. Antes se
    # callaba y salia VERDE (fallo-abierto): una puerta que se apaga sola es peor que ninguna.
    cita_rx = re.compile(rf"\b(?:{id_brd}|DT-\d{{2,4}}|B-\d{{2,4}})\b")
    sin_fuente: dict[str, bool] = {}
    for f in scan_files:
        rel = f.relative_to(root).as_posix()
        for n, line in enumerate(leer_lineas(f), 1):
            for m in cita_rx.finditer(line):
                id_ = m.group(0)
                base = id_.split("-")[0]
                if base in ("DT", "B"):
                    if base not in fuentes:
                        fsrc = (
                            "docs/DECISION-LEDGER.md" if base == "DT" else "docs/BUG-LEDGER.md"
                        )
                        sin_fuente[fsrc] = True
                        continue
                elif "BRD" not in fuentes:
                    sin_fuente["docs/BRD.md"] = True
                    continue
                if id_ in defs:
                    continue  # definido: OK
                if rel == "docs/BRD.md" and re.match(r"^\s*(?:[-*+]\s*)?`?\[", line):
                    continue  # linea de definicion (formato "- `[ID]`" o "[ID]", DT-002)
                errores.append(f"ID citado sin definicion: {id_} en {rel}:{n}")

    # --- 4. Rutas citadas entre backticks deben existir ---
    ruta_rx = re.compile(r"`([\w][\w ./-]*\.(?:md|ps1|sh|py|js|ts|json|ya?ml|txt))`")
    for f in scan_files:
        rel = f.relative_to(root).as_posix()
        for n, line in enumerate(leer_lineas(f), 1):
            for m in ruta_rx.finditer(line):
                ruta = m.group(1)
                if "/" not in ruta:
                    continue  # solo rutas con carpeta
                if not (root / ruta).exists():
                    errores.append(f"Ruta citada inexistente: {ruta} en {rel}:{n}")

    # --- 4b. Fuentes ausentes: se citan IDs que nadie puede validar ---
    for fsrc in sin_fuente:
        avisos.append(
            f"Se citan IDs de {fsrc} pero ese archivo no existe: esas citas NO se estan validando"
        )

    # --- 5. [A CALIBRAR] pendientes (aviso, no error) ---
    for f in scan_files:
        rel = f.relative_to(root).as_posix()
        for n, line in enumerate(leer_lineas(f), 1):
            if "[A CALIBRAR]" in line:
                avisos.append(f"[A CALIBRAR] pendiente en {rel}:{n}")

    # --- Resumen ---
    print(f"docs-check: {len(scan_files)} archivo(s) escaneado(s), {len(defs)} ID(s) definidos")
    for e in errores:
        print(f"  ERROR  {e}")
    for a in avisos:
        print(f"  AVISO  {a}")
    if errores:
        print(f"docs-check: ROJO - {len(errores)} error(es). La puerta no se pasa.")
        return 1
    print(f"docs-check: VERDE ({len(avisos)} aviso(s) de calibracion pendiente)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
