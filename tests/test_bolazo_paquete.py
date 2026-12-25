"""BOLO-227: Bolazo identity kept apart from the ARQ social engine."""
import csv
import json
import os
import re
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
BOLAZO = ROOT / "rrss/bolazo"
LAUNCHER = BOLAZO / "paquete.py"
REELS = ROOT / "plugins/rrss-autopiloto/reels.py"
START = "2026-12-16"

# Minimal double of the ARQ contract: CI does not have the real module.
FAKE = '''
import json
def preparar(perfil, pieza, fecha):
    return {"buffer.json": json.dumps({"status": "draft"}),
            "metadata.json": json.dumps({"approval_required": True, "sources": pieza["sources"]})}
def entregar(borrador, metadata, publicador, *, dry_run=True):
    assert dry_run is True
    return {"status": "dry_run", "published": False}
def escribir_paquete(archivos, destino):
    destino.mkdir(parents=True)
    for nombre, texto in archivos.items():
        (destino / nombre).write_text(texto, encoding="utf-8")
    return destino
'''


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def launch(out, *extra):
    env = {k: v for k, v in os.environ.items() if k != "ARQ_RRSS_MODULE"}
    return subprocess.run([sys.executable, str(LAUNCHER), "--start", START, "--out", str(out), *extra],
                          capture_output=True, text=True, env=env)


def test_sources_declared_and_documented():
    perfil, pieza = load(BOLAZO / "perfil.json"), load(BOLAZO / "cola.json")
    contexto = (BOLAZO / "contexto.md").read_text(encoding="utf-8")
    assert pieza["sources"] and set(pieza["sources"]) <= set(perfil["sources"])
    assert all(s.startswith("https://") and f"({s})" in contexto for s in perfil["sources"])


def test_dry_run_through_contract(tmp_path):
    modulo = tmp_path / "rrss.py"
    modulo.write_text(FAKE, encoding="utf-8")
    done = launch(tmp_path / "out", "--modulo", str(modulo))
    assert done.returncode == 0, done.stderr
    assert json.loads(done.stdout)["published"] is False
    metadata = load(tmp_path / "out/metadata.json")
    assert metadata["sources"] == load(BOLAZO / "cola.json")["sources"]


@pytest.mark.parametrize("extra", [(), ("--modulo", "no-existe/rrss.py")])
def test_missing_module_fails_without_writing(tmp_path, extra):
    done = launch(tmp_path / "out", *extra)
    assert done.returncode == 2
    assert "ARQ social module" in done.stderr
    assert not (tmp_path / "out").exists()


def test_product_does_not_depend_on_module():
    patron = re.compile(r"rrss/bolazo|ARQ_RRSS|rrss\.py|rrss-autopiloto")
    rutas = [p for d in ("web", "worker", "src") for p in (ROOT / d).rglob("*")
             if p.suffix in {".js", ".ts", ".py", ".html", ".json"} and "node_modules" not in p.parts]
    rutas += list((ROOT / "scripts").glob("build-*.mjs")) + [ROOT / "package.json"]
    assert not [str(p) for p in rutas if patron.search(p.read_text(encoding="utf-8"))]


@pytest.mark.skipif(not os.environ.get("ARQ_RRSS_MODULE"), reason="needs the ARQ module")
def test_parity_with_reels(tmp_path):
    done = subprocess.run([sys.executable, str(LAUNCHER), "--start", START, "--out",
                            str(tmp_path / "arq")], capture_output=True, text=True)
    assert done.returncode == 0, done.stderr
    subprocess.run([sys.executable, str(REELS), str(BOLAZO / "perfil.json"), str(BOLAZO / "cola.json"),
                    str(tmp_path / "reels"), "--start", START], check=True)
    for nombre in ("prompts.md", "subtitulos.srt", "buffer.json"):
        assert (tmp_path / "arq" / nombre).read_bytes() == (tmp_path / "reels" / nombre).read_bytes()

    def rows(folder):
        with (tmp_path / folder / "calendario.csv").open(encoding="utf-8") as f:
            return [(r["fecha"], r["pilar"]) for r in csv.DictReader(f)]

    assert rows("arq") == rows("reels")
    assert load(tmp_path / "arq/metadata.json")["approval_required"] is True
