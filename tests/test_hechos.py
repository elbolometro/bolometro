import datetime as dt
from pathlib import Path

import pytest

from src.hechos import validar

FIXTURES = Path(__file__).parent / "fixtures" / "hechos"
TODAY = dt.date(2026, 12, 1)
OFFICIAL = "https://www.movistararena.es/evento/supersubmarina"
PRESS = "https://prensa.example/supersubmarina"
TOUR = "https://gira.example/marc-anthony"
PROMOTER = "https://www.marcanthonycadiz.com/"
MARC_OFFICIAL = ("marcanthonycadiz.com",)


def read(name):
    return (FIXTURES / f"{name}.txt").read_text(encoding="utf-8")


TEXTS = {
    OFFICIAL: read("supersubmarina_oficial"), PRESS: read("supersubmarina_prensa"),
    TOUR: read("marc_anthony_gira"), PROMOTER: read("marc_anthony_promotor"),
}


def fact(url=OFFICIAL, **over):
    sale = "Venta general de entradas el 16 de diciembre a las 10:00 h" if url == OFFICIAL \
        else "Las entradas salen a la venta el 16/12 a las 10 de la ma\u00f1ana"
    base = {
        "tipo": "venta_general", "artista": "Supersubmarina", "recinto": "Movistar Arena", "ciudad": "Madrid",
        "fecha_evento": "2027-03-02", "venta_inicio": "2026-12-16T10:00", "url_entradas": None,
        "fuente_url": url, "es_oficial": False, "cita_literal": sale,
        "citas": {"fecha_evento": "el 2 de marzo de 2027"}, "incertidumbres": [], "detectado_en": "2026-12-01T08:00",
    }
    return {**base, **over}


def marc(url, quote):
    return {
        "tipo": "anuncio", "artista": "Marc Anthony", "recinto": "Recinto Ferial Las Banderas",
        "ciudad": "El Puerto de Santa Mar\u00eda", "fecha_evento": "2027-07-03", "fuente_url": url,
        "cita_literal": quote, "citas": {"fecha_evento": "el 3 de julio de 2027"}, "detectado_en": "2026-12-01T08:00",
    }


def run(*facts, texts=TEXTS, **kwargs):
    return validar(list(facts), texts, kwargs.pop("today", TODAY), **kwargs)


def reasons(result):
    return [(p["campo"], p["motivo"]) for p in result.sin_respaldo]


def test_two_sources_confirm_supersubmarina():
    result = run(fact(), fact(PRESS))
    [confirmed] = result.confirmados
    assert confirmed.venta_inicio == "2026-12-16T10:00"
    assert confirmed.es_oficial and confirmed.fuente_url == OFFICIAL
    assert "venta_inicio: year deduced from context" in confirmed.incertidumbres
    assert result.conflictos == [] and result.sin_respaldo == []


def test_duplicates_with_other_spelling_appear_once():
    result = run(fact(), fact(PRESS, artista="SUPERSUBMARINA", recinto="movistar  arena"), fact(PRESS))
    assert len(result.confirmados) == 1


@pytest.mark.parametrize("over, motive", [
    ({"cita_literal": "Venta general el 20 de diciembre a las 10:00"}, "quote_not_in_source"),
    ({"cita_literal": "x" * 201}, "invalid_quote"),
    ({"cita_literal": "6 de diciembre a las 10:00"}, "quote_not_in_source"),
    ({"venta_inicio": "2026-12-16T12:00"}, "time_not_in_quote"),
    ({"venta_inicio": "2026-12-17T10:00"}, "date_not_in_quote"),
    ({"venta_inicio": "2025-12-16T10:00"}, "year_unknown"),
    ({"fecha_evento": "2027-03-03"}, "date_not_in_quote"),
    ({"ciudad": "Sevilla"}, "value_not_in_source"),
    ({"tipo": "rumor"}, "unknown_type"),
    ({"artista": None}, "missing_field"),
    ({"fecha_evento": "pronto"}, "invalid_date"),
    ({"venta_inicio": 5}, "invalid_datetime"),
])
def test_unsupported_facts_are_rejected(over, motive):
    result = run(fact(**over))
    assert result.confirmados == []
    assert [p["motivo"] for p in result.sin_respaldo] == [motive]


def test_garbage_never_raises():
    result = run(None, "x", {}, fact(citas="x"))
    assert len(result.sin_respaldo) == 4


def test_past_event():
    result = run(fact(), today=dt.date(2027, 3, 3))
    assert reasons(result) == [("fecha_evento", "past_date")]


def test_source_must_be_https():
    url = OFFICIAL.replace("https", "http")
    result = run(fact(fuente_url=url), texts={url: TEXTS[OFFICIAL]})
    assert reasons(result) == [("fuente_url", "non_https")]


@pytest.mark.parametrize("url", [
    "http://baila.fm/evento", "https://evil.example/entradas", "https://evilbaila.fm/x",
    "https://evil.example\\@baila.fm/x",
])
def test_bad_ticket_url_is_left_out(url):
    result = run(fact(url_entradas=url), fact(PRESS))
    assert result.confirmados[0].url_entradas is None
    assert [p["campo"] for p in result.sin_respaldo] == ["url_entradas"]


def test_affiliate_wrapper_is_removed():
    wrapped = "https://www.awin1.com/cread.php?ued=https%3A%2F%2Fbaila.fm%2Fevento%3Futm_source%3Dx"
    result = run(fact(url_entradas=wrapped), fact(PRESS))
    assert result.confirmados[0].url_entradas == "https://baila.fm/evento"


@pytest.mark.parametrize("urls", [[OFFICIAL], [OFFICIAL, OFFICIAL + "?b"], [PRESS, "https://otra.example/x"]])
def test_needs_official_and_second_host(urls):
    texts = {u: TEXTS[OFFICIAL] if "movistar" in u else TEXTS[PRESS] for u in urls}
    facts = [fact(OFFICIAL if "movistar" in u else PRESS, fuente_url=u, es_oficial=True) for u in urls]
    result = run(*facts, texts=texts)
    assert result.confirmados == []
    assert reasons(result) == [("venta_general", "single_source")]


def test_sale_given_by_one_source_is_not_published():
    result = run(fact(venta_inicio=None, cita_literal="el 2 de marzo de 2027"), fact(PRESS))
    assert result.confirmados[0].venta_inicio is None
    assert [p["campo"] for p in result.sin_respaldo] == ["venta_inicio"]


def test_different_values_are_a_conflict():
    text = TEXTS[PRESS].replace("10 de la ma\u00f1ana", "12 h")
    other = fact(PRESS, venta_inicio="2026-12-16T12:00",
                 cita_literal="Las entradas salen a la venta el 16/12 a las 12 h")
    result = run(fact(), other, texts={**TEXTS, PRESS: text})
    assert result.confirmados == []
    [conflict] = result.conflictos
    assert conflict["campo"] == "venta_inicio"
    assert [v["valor"] for v in conflict["valores"]] == ["2026-12-16T10:00", "2026-12-16T12:00"]


def test_presale_and_general_sale_are_not_a_conflict():
    quote = "Preventa el 14/12 a las 10:00"
    texts = {OFFICIAL: f"{TEXTS[OFFICIAL]} {quote}.", PRESS: f"{TEXTS[PRESS]} {quote}."}
    presale = [fact(u, tipo="preventa", venta_inicio="2026-12-14T10:00", cita_literal=quote) for u in texts]
    result = run(fact(), fact(PRESS), *presale, texts=texts)
    assert len(result.confirmados) == 2 and result.conflictos == []


def test_summer_time_offset_is_converted_to_madrid():
    quote = "Entradas a la venta el 28 de marzo de 2027 a las 11:00"
    texts = {OFFICIAL: f"{TEXTS[OFFICIAL]} {quote}.", PRESS: f"{TEXTS[PRESS]} {quote}."}
    facts = [fact(u, fecha_evento="2027-04-02", venta_inicio="2027-03-28T09:00:00Z", cita_literal=quote,
                  citas={"fecha_evento": "el 2 de abril de 2027"}) for u in texts]
    texts = {u: t + " Segunda fecha: el 2 de abril de 2027." for u, t in texts.items()}
    assert run(*facts, texts=texts).confirmados[0].venta_inicio == "2027-03-28T11:00"


def test_marc_anthony_number_of_concerts_conflict():
    result = run(marc(TOUR, "Marc Anthony anuncia 8 conciertos en Espa\u00f1a en 2027"),
                 marc(PROMOTER, "Marc Anthony dar\u00e1 un \u00fanico concierto en 2027"), oficiales=MARC_OFFICIAL)
    [conflict] = result.conflictos
    assert conflict["campo"] == "cantidad_conciertos"
    assert sorted(v["valor"] for v in conflict["valores"]) == [1, 8]
    assert result.confirmados == []


def test_marc_anthony_concert_without_the_claims_is_still_confirmed():
    result = run(marc(TOUR, "el 3 de julio de 2027"), marc(PROMOTER, "Ser\u00e1 el 3 de julio de 2027"),
                 oficiales=MARC_OFFICIAL)
    assert [h.ciudad for h in result.confirmados] == ["El Puerto de Santa Mar\u00eda"]
    assert [c["campo"] for c in result.conflictos] == ["cantidad_conciertos"]


def test_a_city_does_not_inherit_the_sale_of_another():
    sale = "Venta general de entradas en Madrid el 16 de diciembre a las 10:00 h"
    text = f"Supersubmarina. {sale}. En Sevilla, Estadio Cartuja, el 5 de marzo de 2027."
    over = {"ciudad": "Sevilla", "recinto": "Estadio Cartuja", "fecha_evento": "2027-03-05",
            "citas": {"fecha_evento": "el 5 de marzo de 2027"}}
    result = run(fact(cita_literal=sale, **over), texts={OFFICIAL: text})
    assert [p["motivo"] for p in result.sin_respaldo] == ["quote_about_other_city"]
    unnamed = "Venta general de entradas el 16 de diciembre a las 10:00 h"
    result = run(fact(cita_literal=unnamed, **over), texts={OFFICIAL: f"{text} Madrid: {unnamed}."})
    assert [p["motivo"] for p in result.sin_respaldo] == ["quote_does_not_name_the_city"]


@pytest.mark.parametrize("quote, motive", [
    ("Entradas para el concierto del 2 de marzo de 2027 a las 21:00 h", "quote_not_about_sale"),
    ("Entradas a la venta: concierto el 2 de marzo de 2027 a las 21:00 h", "sale_not_before_event"),
])
def test_concert_time_is_not_a_sale_time(quote, motive):
    result = run(fact(venta_inicio="2027-03-02T21:00", cita_literal=quote),
                 texts={OFFICIAL: f"{TEXTS[OFFICIAL]} {quote}."})
    assert [p["motivo"] for p in result.sin_respaldo] == [motive]
