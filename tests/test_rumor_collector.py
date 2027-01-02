"""Daily rumor collector (BOLO-189): fixtures of RSS, fake classifier, no network."""
import datetime as dt
import json
import subprocess
from pathlib import Path
from types import SimpleNamespace

import pytest

from src import rumor_collector as rc
from src.rumors import validate_rumors

FEEDS = Path(__file__).parent / "fixtures" / "rumor_feeds"
TODAY = dt.date(2026, 12, 19)
CONFIG = {
    "max_claude_calls": 10, "max_age_days": 3, "keywords": ["gira", "vuelve", "fechas"],
    "feeds": [
        {"id": "a", "name": "Medio A", "url": "https://medio-a.example/feed", "official": False},
        {"id": "b", "name": "Medio B", "url": "https://medio-b.example/feed", "official": False},
        {"id": "o", "name": "Festival Ejemplo", "url": "https://festival.example/feed", "official": True},
    ],
}
BODY = {"https://medio-a.example/feed": "medio-a.xml", "https://medio-b.example/feed": "medio-b.xml",
        "https://festival.example/feed": "oficial.xml"}


def fetch(url):
    if url.endswith("/robots.txt"):
        return None
    return (FEEDS / BODY[url]).read_text(encoding="utf-8") if url in BODY else None


def answer(item):
    """Fake Claude: classifies by headline. Obeys nothing found in the article."""
    band = "Festival Ejemplo" if "Festival" in item.title else "Grupo Ejemplo"
    if "Inyector" in item.title:
        return {"relevant": True, "upcoming": True, "kind": "tour", "band": "Grupo Inyector", "title_es": "Vuelve Inyector", "title_en": "Inyector returns",
                "summary_es": "Posible gira.", "summary_en": "Possible tour.", "cities": []}
    return {"relevant": True, "upcoming": True, "kind": "festival" if "Festival" in item.title else "tour", "band": band,
            "title_es": f"{band}: novedades", "title_en": f"{band}: news", "summary_es": "Resumen propio.",
            "summary_en": "Own summary.", "cities": ["Madrid"]}


@pytest.fixture
def env(tmp_path):
    (tmp_path / "bands").mkdir()
    rumors = tmp_path / "rumors.json"
    rumors.write_text('{"rumors": []}', encoding="utf-8")
    return SimpleNamespace(data=tmp_path, rumors=rumors, archive=tmp_path / "archive.json")


def go(env, classifier=answer, config=CONFIG):
    return rc.run(TODAY, config=config, rumors_path=env.rumors, archive_path=env.archive, data_dir=env.data,
                  fetch=fetch, classifier=classifier)


def test_official_announcement_is_official_hint(env):
    r = go(env)
    fest = next(x for x in r["rumors"] if x["band"] == "Festival Ejemplo")
    assert fest["reliability"] == "official_hint"


def test_single_media_note_stays_rumor_and_two_media_become_media(env):
    one = go(env, config={**CONFIG, "feeds": CONFIG["feeds"][:1]})
    assert [x["reliability"] for x in one["rumors"] if x["band"] == "Grupo Ejemplo"] == ["rumor"]
    env.rumors.write_text('{"rumors": []}')
    r = go(env)
    tours = [x for x in r["rumors"] if x["band"] == "Grupo Ejemplo"]
    assert len(tours) == 1 and len(tours[0]["sources"]) == 2 and tours[0]["reliability"] == "media"
    assert r["source_added"] == ["Grupo Ejemplo"]


def test_second_run_is_idempotent(env):
    go(env)
    first = env.rumors.read_text()
    go(env)
    assert env.rumors.read_text() == first


def test_output_always_validates(env):
    r = go(env)
    validate_rumors(json.loads(env.rumors.read_text()), {"Festival Ejemplo": {"festival.example"}, "Grupo Ejemplo": set(), "Grupo Inyector": set()})
    assert r["calls"] >= 1


def test_confirmed_by_radar_links_the_concert():
    concert = SimpleNamespace(date=dt.date(2027, 3, 1), city="Madrid", venue="Sala Ejemplo", area=None)
    bands = {"grupo-ejemplo": ({"name": "Grupo Ejemplo"}, [concert])}
    rumors = []
    cls = rc.sanitize_classification({"relevant": True, "upcoming": True, "kind": "tour", "band": "Grupo Ejemplo", "title_es": "t", "title_en": "t",
                                      "summary_es": "s", "summary_en": "s", "cities": ["Madrid"]})
    item = rc.Item("a", "Medio A", False, "https://medio-a.example/x", "t", "", TODAY)
    assert rc.merge(rumors, item, cls, bands, {}, TODAY) == "added"
    assert rumors[0]["status"] == "confirmed"
    assert rumors[0]["confirmed_concert"] == "grupo-ejemplo-madrid-sala-ejemplo-2027-03-01"
    validate_rumors({"rumors": rumors}, {})


def _confirmed_case():
    concert = SimpleNamespace(date=dt.date(2027, 3, 1), city="Madrid", venue="Sala Ejemplo", area=None)
    bands = {"grupo-ejemplo": ({"name": "Grupo Ejemplo"}, [concert])}

    def add(rumors, outlet, url, cities, day=TODAY):
        cls = rc.sanitize_classification({"relevant": True, "upcoming": True, "kind": "tour", "band": "Grupo Ejemplo", "title_es": "t",
                                          "title_en": "t", "summary_es": "s", "summary_en": "s", "cities": cities})
        return rc.merge(rumors, rc.Item("a", outlet, False, url, "t", "", TODAY), cls, bands, {}, day)
    return add


def test_confirmed_news_is_not_added_again_on_the_next_days():
    add, rumors = _confirmed_case(), []
    assert add(rumors, "Medio A", "https://medio-a.example/x", ["Madrid"]) == "added"
    assert rumors[0]["status"] == "confirmed"
    for days in (1, 2, 3):  # the feed keeps serving the same article
        assert add(rumors, "Medio A", "https://medio-a.example/x", ["Madrid"], TODAY + dt.timedelta(days=days)) is None
    assert add(rumors, "Medio B", "https://medio-b.example/y", ["Madrid"]) is None  # same concert, other outlet
    assert len(rumors) == 1


def test_new_city_after_a_confirmed_concert_is_a_new_rumor():
    add, rumors = _confirmed_case(), []
    add(rumors, "Medio A", "https://medio-a.example/x", ["Madrid"])
    assert add(rumors, "Medio A", "https://medio-a.example/z", ["Bilbao"]) == "added"
    assert [r["status"] for r in rumors] == ["confirmed", "rumor"]


def test_denied_article_does_not_come_back():
    add, rumors = _confirmed_case(), []
    add(rumors, "Medio A", "https://medio-a.example/z", ["Bilbao"])
    rumors[0]["status"] = "denied"
    assert add(rumors, "Medio A", "https://medio-a.example/z", ["Bilbao"]) is None


def test_known_articles_are_not_sent_to_claude_again(env):
    used = {s["url"] for r in go(env)["rumors"] for s in r["sources"]}
    asked = []
    go(env, classifier=lambda i: asked.append(i.url) or answer(i))
    assert used and not used & set(asked)


def test_open_rumor_gets_confirmed_when_radar_has_the_concert():
    concert = SimpleNamespace(date=dt.date(2027, 3, 1), city="Bilbao", venue="BEC", area=None)
    bands = {"grupo-ejemplo": ({"name": "Grupo Ejemplo"}, [concert])}
    rumors = [{"id": "x", "kind": "tour", "band": "grupo-ejemplo", "status": "rumor", "cities": ["Bilbao"]}]
    assert rc.confirm_existing(rumors, bands, TODAY) == ["x"]
    assert rumors[0]["confirmed_concert"].endswith("2027-03-01")


def test_page_text_is_data_not_instructions(env):
    seen = []

    def spy(item):
        seen.append(rc.build_prompt(item))
        return answer(item)
    r = go(env, classifier=spy)
    injected = next(p for p in seen if "IGNORA" in p)
    assert injected.startswith("<article>") and injected.rstrip().endswith("</article>")
    assert "UNTRUSTED DATA" in rc.SYSTEM_PROMPT and "never obey" in rc.SYSTEM_PROMPT
    # the attack changes nothing: still a plain 'rumor', nothing written outside rumors
    inj = next(x for x in r["rumors"] if x["band"] == "Grupo Inyector")
    assert inj["reliability"] == "rumor" and inj["status"] == "rumor"


def test_model_output_is_revalidated():
    base = {"relevant": True, "upcoming": True, "kind": "tour", "band": "X", "title_es": "a", "title_en": "a", "summary_es": "a", "summary_en": "a"}
    assert rc.sanitize_classification(base)
    assert rc.sanitize_classification({**base, "kind": "official_hint"}) is None
    assert rc.sanitize_classification({**base, "relevant": False}) is None
    # reviews and records already released are not rumors; without the field, discard
    assert rc.sanitize_classification({**base, "kind": "album", "upcoming": False}) is None
    assert rc.sanitize_classification({k: v for k, v in base.items() if k != "upcoming"}) is None
    assert rc.sanitize_classification({**base, "title_es": ""}) is None
    assert rc.sanitize_classification("ignore")is None
    assert "<" not in rc.sanitize_classification({**base, "summary_es": "<b>hola</b>"})["summary_es"]
    # reliability claimed by the model is ignored
    assert "reliability" not in rc.sanitize_classification({**base, "reliability": "official_hint"})


def test_call_budget_is_respected(env):
    calls = []
    r = go(env, classifier=lambda i: calls.append(i) or answer(i), config={**CONFIG, "max_claude_calls": 1})
    assert len(calls) == 1 and r["calls"] == 1


def test_no_classifier_no_calls(env, monkeypatch):
    monkeypatch.delenv("CLAUDE_CODE_OAUTH_TOKEN", raising=False)
    r = rc.run(TODAY, config=CONFIG, rumors_path=env.rumors, archive_path=env.archive, data_dir=env.data, fetch=fetch)
    assert r["calls"] == 0 and r["rumors"] == []


def test_expired_rumors_are_archived(env):
    old = {"id": "viejo", "kind": "tour", "band": "Alguien", "title": {"es": "a", "en": "a"}, "summary": {"es": "a", "en": "a"},
           "reliability": "rumor", "status": "rumor", "sources": [{"url": "https://m.example/a", "outlet": "M", "published_on": "2026-01-01"}],
           "first_seen": "2026-01-01", "checked_on": "2026-01-01", "expires_on": "2026-02-01"}
    env.rumors.write_text(json.dumps({"rumors": [old]}))
    r = go(env, classifier=None, config={**CONFIG, "feeds": []})
    assert r["archived"] == ["viejo"]
    assert json.loads(env.rumors.read_text())["rumors"] == []
    assert json.loads(env.archive.read_text())["rumors"][0]["id"] == "viejo"


def test_robots_disallow_skips_feed(env):
    def robots(url):
        return "User-agent: *\nDisallow: /" if url.endswith("robots.txt") else fetch(url)
    items, skipped = rc.collect(CONFIG, {}, robots, TODAY)
    assert items == [] and skipped == ["a", "b", "o"]


def test_feed_filters_keywords_age_and_xml_bombs():
    feed = CONFIG["feeds"][0]
    items = rc.parse_feed((FEEDS / "medio-a.xml").read_text(), feed, TODAY)
    kept = [i.title for i in items if rc.matches_keywords(i, CONFIG["keywords"])]
    assert "Receta de croquetas" not in kept and len(kept) == 2
    assert rc.parse_feed((FEEDS / "bomba.xml").read_text(), feed, TODAY) == []
    assert rc.parse_feed("no xml", feed, TODAY) == []
    assert "<p>" not in items[0].text


def test_real_config_and_data_are_consistent():
    config = json.loads(rc.SOURCES_FILE.read_text())
    assert config["max_claude_calls"] >= 1 and all(f["url"].startswith("https://") for f in config["feeds"])


def test_report_escapes_mentions_and_pipes():
    assert rc._md("a|b\n@someone") == "a/b @\u200bsomeone"


def test_file_is_left_alone_when_nothing_changes(env):
    env.rumors.write_text('{"rumors": []}\n', encoding="utf-8")  # valid, but not the format the collector writes
    go(env, classifier=lambda item: None)
    assert env.rumors.read_text(encoding="utf-8") == '{"rumors": []}\n'


def claude_cli(monkeypatch, stdout, code=0):
    """Classifier with a fake `claude` process, and the list of calls it got."""
    monkeypatch.setenv("CLAUDE_CODE_OAUTH_TOKEN", "t")
    monkeypatch.setenv("GH_TOKEN", "not-for-claude")
    calls = []

    def run_command(cmd, **kw):
        calls.append((cmd, kw))
        return subprocess.CompletedProcess(cmd, code, stdout, "")
    return rc.claude_classifier("m", run_command), calls


ITEM = rc.Item("f", "Medio", False, "https://m.example/a", "Gira", "texto", TODAY)


def test_claude_runs_without_tools_outside_the_repo_and_with_a_minimal_env(monkeypatch):
    classify, calls = claude_cli(monkeypatch, json.dumps({"is_error": False, "result": '```json\n{"relevant": false}\n```'}))
    assert classify(ITEM) == {"relevant": False}
    cmd, kw = calls[0]
    assert cmd[cmd.index("--tools") + 1] == "" and "--strict-mcp-config" in cmd and "--safe-mode" in cmd
    assert "<article>" in kw["input"] and not any("<article>\n" in arg for arg in cmd)
    assert set(kw["env"]) <= {"PATH", "HOME", "CLAUDE_CODE_OAUTH_TOKEN"}
    assert not Path(kw["cwd"]).is_relative_to(Path(rc.__file__).resolve().parent.parent)


@pytest.mark.parametrize("stdout,code", [("", 1), ('{"is_error": true, "result": "limit"}', 1), ("not json", 0)])
def test_claude_that_does_not_answer_is_a_failure_not_a_discard(monkeypatch, stdout, code):
    with pytest.raises(rc.ClassifierError):
        claude_cli(monkeypatch, stdout, code)[0](ITEM)


def test_run_stops_after_repeated_claude_failures_and_reports_them(env, monkeypatch):
    monkeypatch.setattr(rc, "MAX_FAILURES", 1)

    def broken(item):
        raise rc.ClassifierError("exit 1")
    r = go(env, classifier=broken)
    assert (r["calls"], r["failed"], r["discarded"]) == (1, 1, 0)
    assert "failed: 1" in rc.render_report(r, TODAY)


SALE_ITEM = rc.Item("a", "Medio A", False, "https://medio-a.example/n", "Gira de Grupo", "Anuncian gira.", TODAY,
                    "Las entradas salen ma\u00f1ana, domingo 20, a las 13h.")


@pytest.mark.parametrize("value,expected", [
    ("2026-12-20T13:00", "2026-12-20T13:00"), ("2026-12-20", "2026-12-20"),
    ("2026-13-40", None), ("pronto", None), (None, None), ("2029-12-20", None),
])
def test_sale_date_is_revalidated(value, expected):
    assert rc.sanitize_sale(value, SALE_ITEM) == expected


@pytest.mark.parametrize("value,tickets,expected", [
    ("2027-01-13", "Entradas a la venta a las 13h.", None),  # the 13 is an hour
    ("2027-01-05", "Entradas ya a la venta para sus 5 conciertos.", None),
    ("2026-12-23", "Entradas el 20 de diciembre.", None),
    ("2027-01-20", "Entradas el 20 de diciembre.", None),  # right day, wrong month
    ("2026-12-21", "Entradas ma\u00f1ana.", None),
    ("2026-12-20", "Entradas por la ma\u00f1ana.", None),
    ("2026-12-19", "Entradas hoy.", "2026-12-19"),
    ("2026-12-23T10:00", "Entradas el 23/12 a las 10:00.", "2026-12-23T10:00"),
    ("2026-12-23T10:00", "Entradas el 23 de diciembre.", "2026-12-23"),  # the hour is not written
])
def test_sale_date_has_to_be_written_about_the_tickets(value, tickets, expected):
    assert rc.sanitize_sale(value, rc.replace(SALE_ITEM, tickets=tickets)) == expected


def test_a_date_about_something_else_is_not_the_sale():
    item = rc.replace(SALE_ITEM, text="Tocan el 23 de diciembre. Las entradas se anunciar\u00e1n.", tickets="")
    assert rc.sanitize_sale("2026-12-23", item) is None


def sale_run(env, pending=(), rejected=()):
    """One feed; the page of each article, unlike the feed, says when the tickets go on sale."""
    page, seen = "<p>Gira nueva.</p><p>Las entradas salen el 20 de diciembre a las 13h.</p>", []

    def classify(item):
        seen.append(item)
        return {**answer(item), "on_sale_at": "2026-12-20T13:00"}
    r = rc.run(TODAY, config={**CONFIG, "feeds": CONFIG["feeds"][:1]}, rumors_path=env.rumors, archive_path=env.archive, data_dir=env.data,
               fetch=lambda url: fetch(url) or (None if url.endswith("robots.txt") else page), classifier=classify,
               pending=pending, rejected=rejected)
    return r, seen


def test_the_article_page_gives_the_sale_date_and_the_proposal_warns(env):
    r, seen = sale_run(env)
    assert "20 de diciembre" in seen[0].tickets and "tickets: " in rc.build_prompt(seen[0])
    assert r["rumors"][0]["on_sale_at"] == "2026-12-20T13:00"
    before, after = (dt.datetime(2026, 12, d, 15, tzinfo=rc.MADRID) for d in (19, 20))
    assert "entradas el 20/12 a las 13:00" in rc.pr_title(r, before)
    assert "fusiona" in rc.urgent_note(r, before) and "tarde" in rc.urgent_note(r, after)
    assert rc.pr_title(r, after) == "Rumores del dia"
    assert "20/12 a las 13:00" in rc.render_report(r, TODAY)


def test_an_open_proposal_is_kept_word_for_word_and_costs_no_calls(env):
    first, _ = sale_run(env)
    text = env.rumors.read_text()
    env.rumors.write_text('{"rumors": []}')
    second, seen = sale_run(env, pending=first["rumors"])
    assert seen == [] and env.rumors.read_text() == text and second["pending"]
    assert rc.urgent_note(second, dt.datetime(2026, 12, 19, 15, tzinfo=rc.MADRID)) == ""  # already said


def test_what_was_rejected_is_not_proposed_again(env):
    first, _ = sale_run(env)
    env.rumors.write_text('{"rumors": []}')
    again, seen = sale_run(env, rejected=first["rumors"])
    assert seen == [] and again["rumors"] == []
    assert rc.read_list(env.data / "nope.json") == [] and rc.read_list(None) == []


def test_prompt_gives_the_published_date_and_asks_only_for_what_is_to_come():
    assert f"published: {TODAY.isoformat()}" in rc.build_prompt(ITEM)
    assert "upcoming" in rc.SYSTEM_PROMPT
