"""Bolazo production package, dry run through the ARQ social module.

The engine does not live in this repo: pass the path to its `rrss.py` with --modulo
or the ARQ_RRSS_MODULE variable. No network, no credentials, never publishes.
"""
import argparse
import importlib.util
import json
import os
import sys
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent


def load_module(path):
    if not path:
        raise ValueError("ARQ social module missing: use --modulo or set ARQ_RRSS_MODULE")
    path = Path(path).expanduser()
    if not path.is_file():
        raise ValueError(f"ARQ social module not found at {path}")
    spec = importlib.util.spec_from_file_location("arq_rrss", path)
    if spec is None or spec.loader is None:
        raise ValueError(f"ARQ social module must be a .py file: {path}")
    module = importlib.util.module_from_spec(spec)
    sys.dont_write_bytecode = True  # leave no __pycache__ in the ARQ repo
    spec.loader.exec_module(module)
    missing = [n for n in ("preparar", "entregar", "escribir_paquete") if not hasattr(module, n)]
    if missing:
        raise ValueError("ARQ social module breaks the contract, missing: " + ", ".join(missing))
    return module


class NoPublisher:
    def publicar(self, borrador, *, idempotency_key):
        raise RuntimeError("This launcher never publishes")


def generate(module, start, out=None):
    """Validate everything before writing; return (folder, dry-run result)."""
    profile = json.loads((HERE / "perfil.json").read_text(encoding="utf-8"))
    item = json.loads((HERE / "cola.json").read_text(encoding="utf-8"))
    files = module.preparar(profile, item, start)
    result = module.entregar(json.loads(files["buffer.json"]),
                             json.loads(files["metadata.json"]),
                             NoPublisher(), dry_run=True)
    out = Path(out) if out else HERE / "salida" / "arq" / f"{item['id']}-{start}"
    return module.escribir_paquete(files, out), result


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--start", required=True, type=date.fromisoformat)
    parser.add_argument("--modulo", default=os.environ.get("ARQ_RRSS_MODULE"),
                        help="path to scripts/rrss.py in ARQ")
    parser.add_argument("--out", type=Path, help="new folder (default: salida/arq/)")
    args = parser.parse_args(argv)
    try:
        folder, result = generate(load_module(args.modulo), args.start, args.out)
    except (OSError, ValueError) as error:  # ErrorRRSS subclasses ValueError
        parser.error(str(error))
    print(json.dumps({**result, "folder": str(folder)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
