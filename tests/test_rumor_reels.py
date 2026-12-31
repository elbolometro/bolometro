"""Reels of the new rumors: nothing invented reaches the screen and nothing is ever published."""
import copy
import datetime as dt
import json
import re
from pathlib import Path

import pytest

from src import rumor_reels as rr

KIT = rr.KIT
TODAY = dt.date(2026, 12, 31)
CONFIG = {"modelo": "m", "max_reels": 2, "max_intentos": 2, "max_fuentes": 5}
A, B = "https://uno.example/entrevista", "https://dos.example/noticia"
RUMOR = {"id": "los-ficticios-tour-202612", "kind": "tour", "band": "Los Ficticios", "status": "rumor",
         "title": {"es": "Los Ficticios anuncian gira"}, "summary": {"es": "Empiezan en Burgos."}, "cities": ["Burgos"],
         "sources": [{"url": B, "outlet": "Dos", "published_on": "2026-12-30"}]}
FILLER = "Texto de relleno para que sea una fuente con contenido suficiente. " * 5
PAGES = {A: f"<p>Ensayaron 9 meses en un garaje sin luz. La gira empieza el 3 de abril de 2027 en Burgos. {FILLER}</p>",
         B: f"<p>El disco lo pagaron vendiendo una furgoneta. Arrancan el 3 de abril de 2027 en Burgos. {FILLER}</p>"}
SCRIPT = {
    "tira": ["LOS FICTICIOS DE GIRA", "3 DE ABRIL, BURGOS"],
    "hechos": [
        {"id": "c1", "tipo": "curiosidad", "dato": "Ensayaron a oscuras", "cita": "Ensayaron 9 meses en un garaje sin luz", "url": A},
        {"id": "c2", "tipo": "curiosidad", "dato": "Vendieron la furgoneta", "cita": "El disco lo pagaron vendiendo una furgoneta", "url": B},
        {"id": "n1", "tipo": "noticia", "dato": "Gira", "cita": "La gira empieza el 3 de abril de 2027 en Burgos", "url": A},
        {"id": "n2", "tipo": "noticia", "dato": "Arranque", "cita": "Arrancan el 3 de abril de 2027 en Burgos", "url": B}],
    "escenas": [
        {"tipo": "gancho", "lineas": ["ensayaron", "*a oscuras*"], "objeto": "sotano", "gesto": ["miedo", "grito"], "hechos": ["c1"]},
        {"tipo": "dato", "lineas": ["UN GARAJE", "*SIN LUZ*"], "objeto": "reloj", "rotulo": "9 MESES", "gesto": ["serio", "pena"], "hechos": ["c1"], "etiqueta": "1 DE 2"},
        {"tipo": "dato", "lineas": ["\u00bfEL DISCO?", "*VENDIERON*"], "objeto": "furgoneta", "gesto": ["serio", "risa"], "remate": "LA FURGONETA", "hechos": ["c2"]},
        {"tipo": "noticia", "lineas": ["Y AHORA,", "*GIRA*"], "fecha": {"dia": "3", "mes": "abril", "anio": "2027"}, "hechos": ["n1", "n2"]},
        {"tipo": "cierre", "lineas": ["\u00bfLUZ", "*O NO?*"]}],
    "caption": "Ensayaron 9 meses sin luz.\n\nM\u00e1s en elbolometro.es\n\n#Bolazo"}


def fetch(url):
    return PAGES.get(url)


def errors(change=None):
    script = copy.deepcopy(SCRIPT)
    if change:
        change(script)
    texts = rr.read_sources(PAGES, 5, fetch)
    return rr.check_shape(script) or rr.check_facts(script, RUMOR, texts, TODAY)


def fake_claude(scripts, verdicts=()):
    """Plays the three roles in order and keeps what it was asked."""
    scripts, verdicts, calls = list(scripts), list(verdicts), []

    def ask(system, prompt, model, tools=""):
        calls.append((system, prompt, tools))
        if tools:
            return {"urls": [A, B]}
        if "verificador" in system:
            return {"problemas": verdicts.pop(0) if verdicts else []}
        return copy.deepcopy(scripts.pop(0))
    ask.calls = calls
    return ask


def test_a_backed_script_has_no_errors():
    assert errors() == []


@pytest.mark.parametrize("change, expected", [
    (lambda s: s["hechos"][0].update(cita="Ensayaron 12 meses en un garaje sin luz"), "no aparece tal cual"),
    (lambda s: s["hechos"][0].update(url="https://tres.example/x"), "no es una de las fuentes"),
    (lambda s: s["escenas"][1].update(rotulo="12 MESES"), "cifras sin respaldo"),
    (lambda s: s["escenas"][1].update(cifra={"valor": 90, "unidad": "meses"}), "cifras sin respaldo"),
    (lambda s: s.update(caption=s["caption"] + " 40.000 personas"), "cifras sin respaldo"),
    (lambda s: s["escenas"][3]["fecha"].update(dia="4"), "la fecha de la noticia no est\u00e1"),
    (lambda s: s["escenas"][3]["fecha"].update(anio="2026"), "ya ha pasado"),
    (lambda s: s["escenas"][3].update(hechos=["c1"]), "no cita ning\u00fan hecho de tipo noticia"),
    (lambda s: s["escenas"][2].update(remate="Y FUERON A PRISI\u00d3N"), "tema delicado"),
    (lambda s: s["escenas"][2].update(lineas=["UNA L\u00cdNEA DEMASIADO LARGA PARA LEERSE", "*YA*"]), "pasa de 22"),
    (lambda s: s["escenas"][2].update(objeto="dragon"), "objeto desconocido"),
    (lambda s: s["escenas"][2].update(lineas=["<script>", "*X*"]), "debe ser texto"),
    (lambda s: s["escenas"].pop(1), "de 2 a 4 dato"),
    (lambda s: s.update(caption="sin web 9"), "falta elbolometro.es"),
])
def test_what_cannot_be_proved_is_rejected(change, expected):
    assert any(expected in e for e in errors(change)), errors(change)


def test_announced_needs_the_news_in_two_sites():
    assert rr.certainty(SCRIPT) == "anunciado"
    one = copy.deepcopy(SCRIPT)
    one["hechos"][3]["url"] = "https://www.uno.example/otra"  # same site, another page
    assert rr.certainty(one) == "rumor"


def test_the_model_does_not_choose_id_nor_certainty_nor_extra_fields():
    script = copy.deepcopy(SCRIPT) | {"id": "../../x", "certeza": "anunciado", "comprobado": "hoy"}
    script["hechos"] = script["hechos"][:3]
    clean = rr.tidy(script, RUMOR)
    assert clean["id"] == RUMOR["id"] and clean["certeza"] == "rumor" and "comprobado" not in clean
    assert clean["escenas"][0]["lineas"] == ["ENSAYARON", "*A OSCURAS*"]


def test_it_retries_with_the_errors_and_the_verdict():
    bad = copy.deepcopy(SCRIPT)
    bad["escenas"][1]["rotulo"] = "12 MESES"
    ask = fake_claude([bad, SCRIPT])
    assert rr.write_script(RUMOR, CONFIG, TODAY, ask, fetch)["banda"] == "Los Ficticios"
    assert "cifras sin respaldo" in ask.calls[2][1]
    with pytest.raises(rr.ReelError, match="escena 2: exagera"):
        rr.write_script(RUMOR, CONFIG, TODAY, fake_claude([SCRIPT, SCRIPT], [["escena 2: exagera"]] * 2), fetch)


def test_only_the_search_step_has_tools():
    ask = fake_claude([SCRIPT])
    rr.write_script(RUMOR, CONFIG, TODAY, ask, fetch)
    assert [tools for *_, tools in ask.calls] == ["WebSearch", "", ""]


def test_prank_days_few_sources_and_discards_give_no_reel():
    prank = copy.deepcopy(RUMOR)
    prank["sources"][0]["published_on"] = "2026-12-28"
    with pytest.raises(rr.ReelError, match="inocentada"):
        rr.write_script(prank, CONFIG, TODAY, fake_claude([]), fetch)
    with pytest.raises(rr.ReelError, match="dos fuentes"):
        rr.write_script(RUMOR, CONFIG, TODAY, fake_claude([]), lambda url: PAGES[A] if url == A else None)
    with pytest.raises(rr.ReelError, match="descarta"):
        rr.write_script(RUMOR, CONFIG, TODAY, fake_claude([{"descartar": "sin chispa"}]), fetch)


def test_pages_only_from_public_https_hosts_and_respecting_robots():
    for url in ("http://uno.example/a", "https://127.0.0.1/a", "https://[::1]/a", "https://localhost/a", "https://x.internal/a",
                "file:///etc/passwd", None):
        assert not rr.public_https(url)
    blocked = {"https://uno.example/robots.txt": "User-agent: *\nDisallow: /"} | PAGES
    assert list(rr.read_sources([A, B], 5, blocked.get)) == [B]


def test_new_rumors_limit_and_report(tmp_path):
    rumors = [dict(RUMOR, id=f"r{i}", band=f"Grupo {i}") for i in range(4)] + [dict(RUMOR, id="no", status="denied")]
    fresh = rr.new_rumors(rumors, rumors[:1])
    assert [r["id"] for r in fresh] == ["r1", "r2", "r3"]
    rr.make_scripts(fresh, tmp_path, CONFIG, TODAY, write=lambda r, *_: rr.tidy(SCRIPT, r))
    assert [f.name for f in rr.folders(tmp_path)] == ["r1", "r2"]
    report = (tmp_path / "informe.md").read_text(encoding="utf-8")
    assert "Grupo 3: sin reel" in report
    doubtful = [line for line in report.splitlines() if "una sola fuente" in line]
    assert len(doubtful) == 4 and not any("Gira" in x or "Arranque" in x for x in doubtful)  # the news has two sites


def test_buffer_only_gets_drafts(tmp_path):
    video, sent = tmp_path / "v.mp4", []
    video.write_bytes(b"video")

    def post(url, data, headers):
        sent.append((url, data, headers))
        return {"id": "asset"} if "uploads" in url else {"data": {"createPost": {"post": {"id": "p1"}}}}
    assert rr.save_draft(video, "texto", "k", "org", "canal", post) == "p1"
    body = json.loads(sent[1][1])["variables"]["i"]
    assert body["saveToDraft"] is True and body["assets"] == [{"video": {"id": "asset"}}]
    source = Path(rr.__file__).read_text(encoding="utf-8")
    assert "shareNow" not in source and '"saveToDraft": False' not in source
    with pytest.raises(rr.ReelError, match="no"):
        rr.save_draft(video, "t", "k", "o", "c",
                      lambda url, *_: {"id": "a"} if "uploads" in url else {"data": {"createPost": {"message": "no"}}})


def test_the_prompt_the_checks_and_the_drawings_share_props_and_gestures():
    drawn = re.findall(r"^  (\w+)\(u", (KIT / "motor/objetos.js").read_text(encoding="utf-8"), re.M)
    assert sorted(drawn) == sorted(rr.PROPS)
    faces = (KIT / "motor/escenas.js").read_text(encoding="utf-8").split("const GESTOS = {")[1].split("\n};")[0]
    assert sorted(re.findall(r"(\w+): \(u?\) =>", faces)) == sorted(rr.GESTURES)
    prompt = (KIT / "editor.md").read_text(encoding="utf-8")
    assert all(re.search(rf"\b{name}\b", prompt) for name in (*rr.PROPS, *rr.GESTURES))


@pytest.mark.parametrize("path", sorted((KIT / "guiones").glob("*.json")), ids=lambda p: p.stem)
def test_hand_written_scripts_follow_the_same_rules(path):
    script = json.loads(path.read_text(encoding="utf-8"))
    assert rr.check_shape(script) == []
    assert rr.claims_without_backing(script, [f["dato"] + " " + f.get("cita", "") for f in script["hechos"]]) == []
    assert script["certeza"] == rr.certainty(script) and script["id"] == path.stem


def test_workflow_drafts_after_the_merge_and_keeps_each_secret_in_its_step():
    text = (rr.ROOT / ".github/workflows/reels-rumores.yml").read_text(encoding="utf-8")
    code = "\n".join(line for line in text.splitlines() if not line.strip().startswith("#"))
    assert "branches: [main]" in code and "paths: [data/rumors.json]" in code and "pull_request:" not in code
    steps = re.split(r"^      - ", code, flags=re.M)
    for secret, command in (("CLAUDE_CODE_OAUTH_TOKEN", "rumor_reels guion"), ("BUFFER_API_KEY", "rumor_reels borrador"),
                            ("GH_TOKEN", "gh pr comment")):
        holders = [s for s in steps if secret in s]
        assert len(holders) == 1 and command in holders[0]
    assert "git push" not in code and "gh pr merge" not in code and "contents: write" not in code
    for line in (x for x in text.splitlines() if "uses:" in x):
        assert re.search(r"@[0-9a-f]{40} # v", line)
    for step in steps:  # no expression inside a shell
        assert "${{" not in step.split("run:", 1)[-1] or "run:" not in step
