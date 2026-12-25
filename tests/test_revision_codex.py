"""Verifica la puerta del PR y ejecuta el paso Codex con GitHub simulado."""
import json
import os
import re
import subprocess
from pathlib import Path

import pytest

WORKFLOW = Path(__file__).resolve().parents[1] / ".github/workflows/revision-claude.yml"
HEAD = "a" * 40
BASE = "b" * 40
ACTOR = 123456


def _jobs():
    contenido = WORKFLOW.read_text(encoding="utf-8").split("\njobs:\n", 1)[1]
    partes = re.split(r"^  (\w+):\n", contenido, flags=re.MULTILINE)
    return dict(zip(partes[1::2], partes[2::2]))


def test_la_puerta_conserva_el_check_y_separa_la_revision_claude():
    jobs = _jobs()
    assert "name: revision-claude" in jobs["revisar"]
    assert "needs: [claude, codex]" in jobs["revisar"]
    assert "needs.codex.result" in jobs["revisar"]
    assert "needs.claude.result" in jobs["revisar"]
    assert "anthropics/claude-code-action" in jobs["claude"]
    assert "!endsWith(github.event.pull_request.head.ref, '-factoria-codex')" in jobs["claude"]
    assert "endsWith(github.event.pull_request.head.ref, '-factoria-codex')" in jobs["codex"]
    assert "github.event.pull_request.head.repo.full_name == github.repository" in jobs["codex"]
    assert not re.search(r"^\s*-?\s*uses:", jobs["codex"], re.MULTILINE)
    assert "CLAUDE_CODE_OAUTH_TOKEN" not in jobs["codex"]
    assert "\n    permissions:\n      statuses: read\n    steps:" in jobs["codex"]


def _comprobar(tmp_path, respuestas, *, base_ref="main", actor=str(ACTOR), head=HEAD):
    script = _jobs()["codex"].split("        run: |\n", 1)[1]
    gh = tmp_path / "gh"
    gh.write_text(
        '#!/bin/sh\n'
        'printf "%s\\n" "$*" >> "$TEST_LOG"\n'
        'n="$(wc -l < "$TEST_LOG" | tr -d " ")"\n'
        'cat "$TEST_DATA/$n.json"\n',
        encoding="utf-8",
    )
    gh.chmod(0o755)
    sleep = tmp_path / "sleep"
    sleep.write_text("#!/bin/sh\nexit 0\n", encoding="utf-8")
    sleep.chmod(0o755)
    for n, respuesta in enumerate(respuestas, 1):
        (tmp_path / f"{n}.json").write_text(json.dumps(respuesta), encoding="utf-8")
    log = tmp_path / "comandos"
    env = {
        **os.environ,
        "PATH": f"{tmp_path}:{os.environ['PATH']}",
        "GITHUB_REPOSITORY": "example/project",
        "GITHUB_STEP_SUMMARY": str(tmp_path / "summary"),
        "SHA_HEAD": head,
        "SHA_BASE": BASE,
        "RAMA_BASE": base_ref,
        "FACTORIA_CODEX_ACTOR_ID": actor,
        "TEST_LOG": str(log),
        "TEST_DATA": str(tmp_path),
    }
    resultado = subprocess.run(
        ["bash", "-e", "-o", "pipefail"],
        input=script, text=True, capture_output=True, env=env, timeout=10,
    )
    comandos = log.read_text(encoding="utf-8").splitlines() if log.exists() else []
    return resultado, comandos


def _estado(*, estado="success", actor=ACTOR, base=BASE, contexto="factoria/revision-codex"):
    return {
        "context": contexto, "state": estado, "creator": {"id": actor},
        "description": f"base:{base}",
    }


def test_acepta_el_veredicto_del_sha_y_cuenta_exactos(tmp_path):
    resultado, comandos = _comprobar(tmp_path, [[_estado()]])
    assert resultado.returncode == 0, resultado.stderr
    assert len(comandos) == 1
    assert f"/commits/{HEAD}/statuses" in comandos[0]


def test_espera_veredicto_despues_de_sincronizar(tmp_path):
    resultado, comandos = _comprobar(tmp_path, [[], [_estado()]])
    assert resultado.returncode == 0, resultado.stderr
    assert len(comandos) == 2


@pytest.mark.parametrize("estado", ["failure", "pending", "error"])
def test_un_rechazo_reciente_no_se_sustituye_por_aprobacion_anterior(tmp_path, estado):
    resultado, comandos = _comprobar(tmp_path, [[_estado(estado=estado), _estado()]])
    assert resultado.returncode != 0
    assert len(comandos) == 1


def test_la_base_debe_ser_la_revisada(tmp_path):
    resultado, _ = _comprobar(tmp_path, [[_estado(base="c" * 40), _estado()]])
    assert resultado.returncode != 0


@pytest.mark.parametrize("estados", [[], [_estado(actor=1)], [_estado(contexto="otro")]])
def test_agota_espera_si_no_hay_evidencia_de_la_cuenta_configurada(tmp_path, estados):
    resultado, comandos = _comprobar(tmp_path, [estados] * 10)
    assert resultado.returncode != 0
    assert 1 < len(comandos) <= 10


@pytest.mark.parametrize("opciones", [{"base_ref": "dev"}, {"actor": ""}, {"actor": "0"}, {"head": "main"}])
def test_rechaza_configuracion_invalida_sin_consultar_github(tmp_path, opciones):
    resultado, comandos = _comprobar(tmp_path, [], **opciones)
    assert resultado.returncode != 0
    assert comandos == []


@pytest.mark.parametrize(
    ("ruta_codex", "resultado_claude", "resultado_codex", "esperado"),
    [
        ("true", "skipped", "success", 0),
        ("true", "success", "failure", 1),
        ("true", "success", "skipped", 1),
        ("false", "success", "skipped", 0),
        ("false", "failure", "success", 1),
        ("false", "cancelled", "skipped", 1),
    ],
)
def test_la_puerta_exige_exito_solo_del_motor_seleccionado(
    ruta_codex, resultado_claude, resultado_codex, esperado,
):
    script = _jobs()["revisar"].split("        run: |\n", 1)[1]
    resultado = subprocess.run(
        ["bash", "-e", "-o", "pipefail"],
        input=script, text=True, capture_output=True, timeout=10,
        env={
            **os.environ,
            "RUTA_CODEX": ruta_codex,
            "CLAUDE_RESULT": resultado_claude,
            "CODEX_RESULT": resultado_codex,
        },
    )
    assert resultado.returncode == esperado
