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
def shot(phrase, action, fact="c1", kind="historia", **more):
    return {"tipo": kind, "frase": phrase, "accion": action, "decorado": "festival", "objeto": "furgoneta", "gesto": "chulo", "hechos": [fact], **more}


SCRIPT = {
    "look": "pescador", "pronuncia": {"Ficticios": "Fict\u00edsios"},
    "hechos": [
        {"id": "c1", "tipo": "curiosidad", "dato": "Ensayaron a oscuras", "cita": "Ensayaron 9 meses en un garaje sin luz", "url": A},
        {"id": "c2", "tipo": "curiosidad", "dato": "Vendieron la furgoneta", "cita": "El disco lo pagaron vendiendo una furgoneta", "url": B},
        {"id": "n1", "tipo": "noticia", "dato": "Gira", "cita": "La gira empieza el 3 de abril de 2027 en Burgos", "url": A},
        {"id": "n2", "tipo": "noticia", "dato": "Arranque", "cita": "Arrancan el 3 de abril de 2027 en Burgos", "url": B}],
    "planos": [
        shot("Ensayas *a oscuras* en un garaje que da un poco de miedo.", "coger", kind="gancho"),
        shot("No una tarde ni dos: te tiras *9 meses* sin ver ni la guitarra.", "montana", rotulo="9 meses", cifra={"valor": 9, "unidad": "meses"}),
        shot("Pero para grabar el disco hace falta *dinero*.", "hablar"),
        shot("Y *no tienes* ni para un bocadillo de los de gasolinera.", "lluvia"),
        shot("As\u00ed que miras *la furgoneta* con cari\u00f1o.", "gigante", "c2"),
        shot("Y la vendes. *Adi\u00f3s*, preciosa.", "persecucion", "c2"),
        {"tipo": "noticia", "frase": "Esto les pas\u00f3 a Los *Ficticios*, y arrancan gira el 3 de abril en Burgos.", "gesto": "feliz",
         "fecha": {"dia": "3", "mes": "abril", "anio": "2027"}, "hechos": ["n1", "n2"]},
        {"tipo": "cierre", "frase": "*M\u00e1ndaselo* a quien tenga una furgoneta en venta.", "gesto": "guino"}],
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
    (lambda s: s["planos"][1].update(rotulo="12 MESES"), "cifras sin respaldo"),
    (lambda s: s["planos"][1].update(frase="Te tiras *12 meses* sin ver ni la guitarra ni a tus colegas."), "cifras sin respaldo"),
    (lambda s: s["planos"][1].update(cifra={"valor": 90, "unidad": "meses"}), "cifras sin respaldo"),
    (lambda s: s.update(caption=s["caption"] + " 40.000 personas"), "cifras sin respaldo"),
    (lambda s: s["planos"][6]["fecha"].update(dia="4"), "la fecha de la noticia no est\u00e1"),
    (lambda s: s["planos"][6]["fecha"].update(anio="2026"), "ya ha pasado"),
    (lambda s: s["planos"][6].update(hechos=["c1"]), "no cita ning\u00fan hecho de tipo noticia"),
    (lambda s: s["planos"][5].update(frase="Y acabas en *prisi\u00f3n* sin furgoneta."), "tema delicado"),
    (lambda s: s["planos"][2].update(objeto="dragon"), "objeto desconocido"),
    (lambda s: s["planos"][2].update(accion="volar"), "accion desconocido"),
    (lambda s: s["planos"][2].update(accion="montana"), "repite la acci\u00f3n"),
    (lambda s: s["planos"][2].update(accion="letrero"), "necesita \u00abrotulo\u00bb"),
    (lambda s: s["planos"][2].update(frase="<script> *X*."), "debe ser texto"),
    (lambda s: s["planos"][2].update(frase="Sin nada marcado y sin final"), "entre asteriscos"),
    (lambda s: s["planos"][2].update(frase="Sin *final*"), "acaba en punto"),
    (lambda s: s["planos"][2].update(frase="*Una* " + "a " * 16 + "b."), "pasa de 16 palabras"),
    (lambda s: s["planos"].pop(1), "de 5 a 10 historia"),
    (lambda s: [p.update(frase="*Nada*.") for p in s["planos"][2:6]], "de 60 a 115"),
    (lambda s: s.update(look="traje"), "look desconocido"),
    (lambda s: s.update(pronuncia={"Ficticios": "40 personas"}), "solo con letras"),
    (lambda s: s.update(pronuncia={"Otro Grupo": "Otro"}), "que salen en las frases"),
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
    assert clean["planos"][1]["rotulo"] == "9 MESES" and clean["planos"][6]["fecha"]["mes"] == "ABRIL"


def test_it_retries_with_the_errors_and_the_verdict():
    bad = copy.deepcopy(SCRIPT)
    bad["planos"][1]["rotulo"] = "12 MESES"
    ask = fake_claude([bad, SCRIPT])
    assert rr.write_script(RUMOR, CONFIG, TODAY, ask, fetch)["banda"] == "Los Ficticios"
    assert "cifras sin respaldo" in ask.calls[2][1]
    with pytest.raises(rr.ReelError, match="plano 2: exagera"):
        rr.write_script(RUMOR, CONFIG, TODAY, fake_claude([SCRIPT, SCRIPT], [["plano 2: exagera"]] * 2), fetch)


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
    assert rr.save_draft(video, "texto", "k", "org", "canal", post, cover=1500) == "p1"
    body = json.loads(sent[1][1])["variables"]["i"]
    assert body["saveToDraft"] is True and body["assets"] == [{"video": {"id": "asset", "metadata": {"thumbnailOffset": 1500}}}]
    source = Path(rr.__file__).read_text(encoding="utf-8")
    assert "shareNow" not in source and '"saveToDraft": False' not in source
    with pytest.raises(rr.ReelError, match="no"):
        rr.save_draft(video, "t", "k", "o", "c",
                      lambda url, *_: {"id": "a"} if "uploads" in url else {"data": {"createPost": {"message": "no"}}})


def test_the_prompt_the_checks_and_the_drawings_share_the_same_pieces():
    prompt = (KIT / "editor.md").read_text(encoding="utf-8")

    def drawn(file, start, pattern):
        return set(re.findall(pattern, (KIT / "motor" / file).read_text(encoding="utf-8").split(start)[1].split("\n};")[0], re.M))
    for known, found in ((rr.PROPS, drawn("objetos.js", "OBJETOS = {", r"^  (\w+)\(g")),
                         (rr.ACTIONS + ["concierto", "movil"], drawn("planos.js", "PLANOS = {", r"^  (\w+)\(\{")),
                         (rr.PLACES + ["escenario"], drawn("decorados.js", "DECORADOS = {", r"^  (\w+)\(g\)")),
                         (rr.GESTURES, drawn("bolazo.js", "GESTOS = {", r"^  (\w+): \(\)")),
                         (rr.LOOKS, drawn("bolazo.js", "LOOKS = {", r"^  (\w+): \(\)"))):
        assert set(known) == found
        fixed = {"concierto", "movil", "escenario"}  # not for the model to choose
        assert all(re.search(rf"\b{name}\b", prompt) for name in set(known) - fixed)


def test_timeline_follows_the_voice():
    voice = [{"dur": 2.0, "pesos": [1] * len(s["frase"].split())} for s in SCRIPT["planos"]]
    reel = rr.timeline(rr.tidy(SCRIPT, RUMOR), voice)
    end = 0
    for shot_, said in zip(reel["planos"], voice):
        assert shot_["ini"] == pytest.approx(end, abs=.01)
        end = shot_["ini"] + shot_["dur"]
        assert shot_["voz"] + said["dur"] < end and shot_["ini"] < shot_["golpe"] < end
        starts = [w["ini"] for w in shot_["palabras"]]
        assert starts == sorted(starts) and starts[0] == shot_["voz"] and not any("*" in w["t"] for w in shot_["palabras"])
        assert " ".join(w["t"] for w in shot_["palabras"]) == shot_["frase"].replace("*", "")
    marked = [[w["t"] for w in s["palabras"] if w["clave"]] for s in reel["planos"]]
    assert marked[:3] == [["a", "oscuras"], ["9", "meses"], ["dinero."]] and marked[-1] == ["M\u00e1ndaselo"]
    assert reel["vuelta"] == pytest.approx(end, abs=.01) and reel["fin"] > reel["vuelta"]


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


def test_a_rumor_without_reel_is_visible_in_the_run(tmp_path, capsys):
    def refuse(*_):
        raise rr.ReelError("no vale")

    rr.make_scripts([{"id": "x", "band": "Grupo"}], tmp_path, CONFIG, TODAY, write=refuse)
    assert "::warning::Grupo: sin reel" in capsys.readouterr().out
    assert "no vale" in (tmp_path / "informe.md").read_text(encoding="utf-8")


def test_missing_buffer_settings_are_named(tmp_path, capsys, monkeypatch):
    monkeypatch.setenv("BUFFER_API_KEY", "k")
    monkeypatch.delenv("BUFFER_ORG_ID", raising=False)
    monkeypatch.delenv("BUFFER_CHANNEL_ID", raising=False)
    assert rr.main(["borrador", str(tmp_path)]) == 0
    assert "::warning::Falta BUFFER_ORG_ID, BUFFER_CHANNEL_ID" in capsys.readouterr().out


def test_a_second_page_with_the_news_is_asked_for_only_once():
    pages = {A: PAGES[A], B: PAGES[B].replace("Arrancan", "Los Ficticios arrancan")}
    single = copy.deepcopy(SCRIPT)
    single["hechos"] = single["hechos"][:3]
    single["planos"][-2]["hechos"] = ["n1"]
    texts = rr.read_sources(pages, 5, pages.get)
    assert B in rr.second_source(single, RUMOR, texts)[0]
    assert rr.second_source(SCRIPT, RUMOR, texts) == []
    assert rr.second_source(single, dict(RUMOR, band="Otro Grupo"), texts) == []
    ask = fake_claude([single, single])
    assert rr.write_script(RUMOR, CONFIG, TODAY, ask, pages.get)["certeza"] == "rumor"  # insisting does not leave the rumor without reel
    assert "cita literal" in ask.calls[2][1]


def test_the_second_source_is_not_asked_for_in_the_last_attempt():
    pages = {A: PAGES[A], B: PAGES[B].replace("Arrancan", "Los Ficticios arrancan")}
    single = copy.deepcopy(SCRIPT)
    single["hechos"] = single["hechos"][:3]
    single["planos"][-2]["hechos"] = ["n1"]
    ask = fake_claude([single])
    assert rr.write_script(RUMOR, dict(CONFIG, max_intentos=1), TODAY, ask, pages.get)["certeza"] == "rumor"


def test_a_number_spelled_out_in_the_quote_backs_the_figure():
    script = {"planos": [{"frase": "Te tiras *8 meses* encerrado."}], "caption": ""}
    backing = lambda quote: [e for e in rr.claims_without_backing(script, [quote]) if "cifras" in e]  # noqa: E731
    assert backing("Estuvimos Ocho meses encerrados") == []
    assert backing("Estuvimos dieciocho meses encerrados") != []
    assert backing("Estuvimos unos meses encerrados") != []


def test_only_a_close_up_can_go_without_prop():
    assert errors(lambda s: s["planos"][2].pop("objeto")) == []
    assert "objeto desconocido" in " ".join(errors(lambda s: s["planos"][3].pop("objeto")))


def test_the_mouth_follows_the_voice():
    voice = [{"dur": 2.0, "pesos": [1] * len(s["frase"].split()), "boca": [0, .5, 1]} for s in SCRIPT["planos"]]
    assert rr.timeline(rr.tidy(SCRIPT, RUMOR), voice)["planos"][0]["boca"] == [0, .5, 1]


def test_the_cover_shows_the_whole_hook():
    voice = [{"dur": 2.0, "pesos": [1] * len(s["frase"].split())} for s in SCRIPT["planos"]]
    reel = rr.timeline(rr.tidy(SCRIPT, RUMOR), voice)
    hook = reel["planos"][0]
    assert max(hook["golpe"], hook["palabras"][-1]["ini"]) < rr.cover_ms(reel) / 1000 < hook["dur"]


def test_a_missing_or_broken_cover_does_not_lose_the_drafts(tmp_path, monkeypatch):
    for name, cover in (("r1", None), ("r2", "nada"), ("r3", "1500")):
        (tmp_path / name).mkdir()
        (tmp_path / name / "guion.json").write_text(json.dumps({"id": name, "banda": name, "caption": "c"}), encoding="utf-8")
        if cover:
            (tmp_path / name / "portada.txt").write_text(cover, encoding="utf-8")
    for key in ("BUFFER_API_KEY", "BUFFER_ORG_ID", "BUFFER_CHANNEL_ID"):
        monkeypatch.setenv(key, "x")
    covers = []
    monkeypatch.setattr(rr, "save_draft", lambda *_, cover, due: covers.append(cover))
    assert rr.main(["borrador", str(tmp_path)]) == 0
    assert covers == [0, 0, 1500]


NOW = dt.datetime(2026, 12, 29, 20, tzinfo=rr.MADRID)


@pytest.mark.parametrize("sale,now,due,note", [
    ("2026-12-30T13:00", NOW.replace(day=27), "2026-12-29T19:00", "Hora propuesta"),
    ("2026-12-30T13:00", NOW, "2026-12-30T10:00", "Hora propuesta"),
    ("2026-12-30T13:00", NOW.replace(day=30, hour=10), None, "Muy justo"),
    ("2026-12-30T13:00", NOW.replace(day=30, hour=15), None, "Llegamos tarde"),
    ("2026-12-31", NOW, "2026-12-30T19:00", "31/12. Hora"),
    (None, NOW, None, "No consta"),
])
def test_the_reel_is_proposed_before_the_tickets(sale, now, due, note):
    when, text = rr.publish_plan(sale, now)
    assert (when and when.strftime("%Y-%m-%dT%H:%M")) == due and note in text


def test_the_caption_says_when_the_tickets_go_on_sale():
    script = {"caption": "Gancho.\n\nM\u00e1s rumores y anuncios en elbolometro.es (enlace en la bio).\n\n#A"}
    out = rr.with_sale(script, {"on_sale_at": "2026-12-30T13:00"}, NOW)
    assert "Entradas a la venta el 30/12 a las 13:00.\n\nM\u00e1s rumores" in out["caption"] and out["publicar"].startswith("2026-12-30T10:00")
    assert "ya a la venta" in rr.with_sale(script, {"on_sale_at": "2026-12-29"}, NOW)["caption"]
    assert rr.with_sale(script, {}, NOW)["caption"] == script["caption"]


def test_the_most_urgent_rumor_goes_first(tmp_path):
    order = []

    def write(rumor, *_):
        order.append(rumor["id"])
        raise rr.ReelError("x")
    rumors = [{"id": "a", "band": "A"}, {"id": "b", "band": "B", "on_sale_at": "2026-12-31"}, {"id": "c", "band": "C", "on_sale_at": "2026-12-30T13:00"}]
    rr.make_scripts(rumors, tmp_path, CONFIG, TODAY, write=write, now=NOW)
    assert order == ["c", "b"]


def test_a_proposed_time_is_still_a_draft_and_can_be_refused_by_buffer(tmp_path):
    due, sent = "2026-12-30T10:00:00+01:00", []
    (tmp_path / "v.mp4").write_bytes(b"x")

    def post(url, data, headers):
        if "uploads" in url:
            return {"id": "asset"}
        sent.append(json.loads(data)["variables"]["i"])
        return {"data": {"createPost": {"message": "no"} if "dueAt" in sent[-1] else {"post": {"id": "p"}}}}
    assert rr.save_draft(tmp_path / "v.mp4", "t", "k", "o", "c", post, due=due) == "p"
    assert [s.get("dueAt") for s in sent] == [due, None] and all(s["saveToDraft"] is True for s in sent)
    assert rr.still_ahead(due, NOW) == due and rr.still_ahead(due, NOW.replace(year=2027)) is None
