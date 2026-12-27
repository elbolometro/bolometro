"""Verifiable facts of the radar and their validators (BOLO-247).

Pure module: no network, no files. "Today", the text of every source and the official hosts are
parameters. When in doubt nothing is confirmed, and two sources that disagree are reported as a
conflict: no value is ever chosen.
"""
import datetime as dt
import re
import unicodedata
from dataclasses import dataclass, field
from typing import Optional
from urllib.parse import urlsplit

from src.radar import MADRID_TM_HOSTS, OFFICIAL_HOSTS, host, norm
from src.radar_ticketmaster import MADRID
from src.source_reader import sanitize
from src.ticketing import PROVIDER_HOSTS, unwrap_affiliate

TIPOS = ("anuncio", "nueva_fecha", "preventa", "venta_general", "agotado", "cancelacion")
REQUIRED = ("tipo", "artista", "recinto", "ciudad", "fecha_evento", "fuente_url", "cita_literal", "detectado_en")
TICKET_HOSTS = frozenset(PROVIDER_HOSTS) | frozenset(OFFICIAL_HOSTS) | frozenset(MADRID_TM_HOSTS) | {"baila.fm"}
QUOTE_MAX = 200
# Places whose mention ties a sentence to them; the cities of the batch and `ciudades` are added
CITIES = frozenset((
    "madrid barcelona valencia sevilla zaragoza malaga murcia palma bilbao alicante cordoba valladolid vigo "
    "gijon granada vitoria oviedo santander pamplona almeria burgos albacete salamanca logrono badajoz huelva "
    "lleida tarragona girona leon cadiz jaen ourense lugo caceres toledo cuenca guadalajara segovia avila "
    "soria teruel huesca zamora palencia pontevedra santiago marbella benidorm fuengirola"
).split()) | {"a coruna", "san sebastian", "las palmas", "santa cruz de tenerife", "ciudad real",
              "castellon", "jerez", "el puerto de santa maria"}


@dataclass
class Hecho:
    tipo: str
    artista: str
    recinto: str
    ciudad: str
    fecha_evento: str  # YYYY-MM-DD
    venta_inicio: Optional[str]  # YYYY-MM-DDTHH:MM, Europe/Madrid
    url_entradas: Optional[str]
    fuente_url: str
    es_oficial: bool
    cita_literal: str
    detectado_en: str
    incertidumbres: list = field(default_factory=list)
    citas: dict = field(default_factory=dict)  # extra quote per field


@dataclass
class Resultado:
    confirmados: list = field(default_factory=list)  # Hecho
    conflictos: list = field(default_factory=list)  # {clave, campo, valores: [{valor, cita, fuente_url, es_oficial}]}
    sin_respaldo: list = field(default_factory=list)  # {clave, campo, motivo, fuente_url}


class _Rejected(ValueError):
    def __init__(self, campo, motivo):
        super().__init__(motivo)
        self.campo, self.motivo = campo, motivo


# --- Text, dates and times ---

def _fold(text):
    """Lowercase without accents, single spaces; punctuation is kept."""
    text = unicodedata.normalize("NFKD", text.replace("º", " ").replace("ª", " "))
    text = "".join(c for c in text if not unicodedata.combining(c))
    return " ".join(text.lower().split())


def _quoted(quote, text):
    """The quote is in the text as written, not cut in the middle of a word or a number."""
    needle = _fold(quote)
    if not needle:
        return False
    before = r"(?<![\w])(?<!\d[.,:/])" if needle[0].isalnum() else ""
    after = r"(?![\w])(?![.,:/]\d)" if needle[-1].isalnum() else ""
    return re.search(before + re.escape(needle) + after, text) is not None


_MONTHS = ("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre",
           "octubre", "noviembre", "diciembre")
_MONTH = "|".join(_MONTHS) + "|setiembre"
_WORDY_DATE = re.compile(
    r"(?<![\d:/.])((?:\d{1,2}\s*(?:,|y|e)\s*)*\d{1,2})\s+de\s+(" + _MONTH + r")\b(?:\s+(?:de\s+|del\s+)?(20\d\d))?")
_SLASH_DATE = re.compile(r"(?<![\d/])(\d{1,2})/(\d{1,2})(?:/(20\d\d|\d\d))?(?![\d/])")
_ISO_DATE = re.compile(r"(?<!\d)(20\d\d)-(\d\d)-(\d\d)(?!\d)")


def _dates(text):
    """{(day, month, year or None)} written in a folded text."""
    found = set()
    for days, month, year in _WORDY_DATE.findall(text):
        number = 9 if month == "setiembre" else _MONTHS.index(month) + 1
        found |= {(int(d), number, int(year) if year else None) for d in re.findall(r"\d+", days)}
    for day, month, year in _SLASH_DATE.findall(text):
        if 1 <= int(month) <= 12 and 1 <= int(day) <= 31:
            found.add((int(day), int(month), int(year) % 100 + 2000 if year else None))
    found |= {(int(d), int(m), int(y)) for y, m, d in _ISO_DATE.findall(text)}
    return found


_TIME = re.compile(
    r"(?<![\d:.,/])(\d{1,2})"
    r"(?:(?::(\d\d)(?:\s*(?:horas|h\b))?)|(?:\.(\d\d)\s*(?:horas|h\b))|(?=\s*(?:horas\b|h\b|de la (?:manana|tarde|noche))))"
    r"(?:\s*de la (manana|tarde|noche))?")


def _times(text):
    """{(hour, minute)} written in a folded text. Ambiguous forms (12 at night) are ignored."""
    found = set()
    for hour, colon, dot, part in _TIME.findall(text):
        hour, minute = int(hour), int(colon or dot or 0)
        if part in ("tarde", "noche") and hour < 12:
            hour += 12
        elif (part == "noche" and (hour == 12 or hour < 7)) or (part == "manana" and hour > 12):
            continue
        if hour < 24 and minute < 60:
            found.add((hour, minute))
    return found


def _check_date(campo, wanted, quote_dates, source_text, event=None):
    """The date is in the quote. A missing year is only accepted when the context gives it.

    Returns True when the year had to be deduced.
    """
    years = {y for d, m, y in quote_dates if (d, m) == (wanted.day, wanted.month)}
    if not years:
        raise _Rejected(campo, "date_not_in_quote")
    if wanted.year in years:
        return False
    if None not in years:
        raise _Rejected(campo, "quote_has_other_year")
    same_day = {y for d, m, y in _dates(source_text) if (d, m) == (wanted.day, wanted.month) and y}
    if same_day:
        if same_day == {wanted.year}:
            return True
    elif {int(y) for y in re.findall(r"(?<![\d.,])20\d\d(?![\d.,]\d)", source_text)} == {wanted.year}:
        return True
    elif event is not None and wanted <= event:
        # A sale comes before its concert: the last such day before the event
        try:
            next_one = wanted.replace(year=wanted.year + 1)
        except ValueError:
            next_one = None
        if next_one and next_one > event:
            return True
    raise _Rejected(campo, "year_unknown")


# --- URLs ---

def _https(url):
    if not isinstance(url, str) or re.search(r"[\s\\]", url):
        return False
    try:
        parts = urlsplit(url)
        return parts.scheme == "https" and bool(parts.hostname) and "@" not in parts.netloc
    except ValueError:
        return False


def _in_hosts(hostname, hosts):
    return any(hostname == h or hostname.endswith("." + h) for h in hosts)


def _site(url):
    """Independence is by site: two subdomains of the same domain count as one."""
    return ".".join(host(url).rstrip(".").split(".")[-2:])


def _corroborated(facts):
    """One official source plus a second, independent host."""
    official = {_site(f.fuente_url) for f in facts if f.es_oficial}
    return bool(official) and len({_site(f.fuente_url) for f in facts}) >= 2


# --- One fact ---

def _madrid_minute(value):
    if not isinstance(value, str) or not re.match(r"\d{4}-\d\d-\d\d[T ]\d\d:\d\d", value):
        raise _Rejected("venta_inicio", "invalid_datetime")
    try:
        moment = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
        if moment.tzinfo:
            moment = moment.astimezone(MADRID)
    except (ValueError, OverflowError):
        raise _Rejected("venta_inicio", "invalid_datetime") from None
    return moment.replace(tzinfo=None)


def _mentions(text, names):
    words = f" {norm(text)} "
    return any(name and f" {name} " in words for name in names)


def _parse(raw, textos, hoy, official, ticket_hosts, cities, problems):
    """A Hecho backed by its own source, or _Rejected. Dropped URLs are added to `problems`."""
    if not isinstance(raw, dict):
        raise _Rejected("hecho", "not_an_object")
    for name in REQUIRED:
        if not isinstance(raw.get(name), str) or not raw[name].strip():
            raise _Rejected(name, "missing_field")
    if raw["tipo"] not in TIPOS:
        raise _Rejected("tipo", "unknown_type")
    url = raw["fuente_url"]
    if not _https(url):
        raise _Rejected("fuente_url", "non_https")
    try:
        event = dt.date.fromisoformat(raw["fecha_evento"]) if len(raw["fecha_evento"]) == 10 else None
    except ValueError:
        event = None
    if event is None:
        raise _Rejected("fecha_evento", "invalid_date")
    if event < hoy:
        raise _Rejected("fecha_evento", "past_date")

    text = textos.get(url)
    if not isinstance(text, str) or not text.strip():
        raise _Rejected("fuente_url", "no_source_text")
    text = _fold(sanitize(text, len(text)))
    extra = raw.get("citas") or {}
    if not isinstance(extra, dict):
        raise _Rejected("citas", "citas not_an_object")
    for campo, quote in [("cita_literal", raw["cita_literal"]), *extra.items()]:
        if not isinstance(quote, str) or len(quote) > QUOTE_MAX:
            raise _Rejected(campo, "invalid_quote")
        if not _quoted(quote, text):
            raise _Rejected(campo, "quote_not_in_source")
    # Nothing is inherited between cities: a sentence about another place does not back this fact
    own = (norm(raw["ciudad"]), norm(raw["recinto"]))
    others = {c for c in cities if f" {c} " not in f" {own[0]} " and f" {c} " not in f" {own[1]} "}
    for campo, quote in [("cita_literal", raw["cita_literal"]), *extra.items()]:
        if _mentions(quote, others) and not _mentions(quote, own):
            raise _Rejected(campo, "quote_about_other_city")
    for name in ("artista", "recinto", "ciudad"):
        if not norm(raw[name]) or f" {norm(raw[name])} " not in f" {norm(text)} ":
            raise _Rejected(name, "value_not_in_source")

    notes = raw.get("incertidumbres")
    notes = [n for n in notes if isinstance(n, str)] if isinstance(notes, list) else []
    quote = _fold(extra.get("fecha_evento") or raw["cita_literal"])
    if _check_date("fecha_evento", event, _dates(quote), text):
        notes.append("fecha_evento: year deduced from context")

    sale = None
    if raw.get("venta_inicio") is not None:
        moment = _madrid_minute(raw["venta_inicio"])
        quote = _fold(extra.get("venta_inicio") or raw["cita_literal"])
        if not re.search(r"\b(?:pre)?venta\b", quote):
            raise _Rejected("venta_inicio", "quote_not_about_sale")
        # The source names several places: the sale sentence has to say which one it is about
        if _mentions(text, others) and not _mentions(quote, own):
            raise _Rejected("venta_inicio", "quote_does_not_name_the_city")
        dates, times = _dates(quote), _times(quote)
        # Several dates or times in the quote: it is not clear which one opens the sale
        if len({(d, m) for d, m, _ in dates}) > 1 or len(times) > 1:
            raise _Rejected("venta_inicio", "ambiguous_quote")
        if (moment.hour, moment.minute) not in times:
            raise _Rejected("venta_inicio", "time_not_in_quote")
        # A time on the day of the concert cannot be told apart from the time of the concert
        if moment.date() >= event:
            raise _Rejected("venta_inicio", "sale_not_before_event")
        if _check_date("venta_inicio", moment.date(), dates, text, event):
            notes.append("venta_inicio: year deduced from context")
        sale = moment.strftime("%Y-%m-%dT%H:%M")

    hecho = Hecho(raw["tipo"], raw["artista"].strip(), raw["recinto"].strip(), raw["ciudad"].strip(),
                  event.isoformat(), sale, None, url, _in_hosts(host(url), official), raw["cita_literal"],
                  raw["detectado_en"], notes, dict(extra))
    tickets = raw.get("url_entradas")
    if tickets is not None:
        clean = unwrap_affiliate(tickets)
        if not _https(clean):
            problems.append(_problem(_key(hecho), "url_entradas", "non_https", url))
        elif not _in_hosts(host(clean), ticket_hosts):
            problems.append(_problem(_key(hecho), "url_entradas", "host_not_allowed", url))
        else:
            hecho.url_entradas = clean
    return hecho


# --- Crossing sources ---

def _key(h):
    return f"{norm(h.artista)}|{norm(h.recinto)}|{h.fecha_evento}"


def _problem(clave, campo, motivo, fuente_url):
    return {"clave": clave, "campo": campo, "motivo": motivo, "fuente_url": fuente_url}


def _claim(value, quote, hecho_url, official):
    return {"valor": value, "cita": quote, "fuente_url": hecho_url, "es_oficial": official}


_NUMBERS = {"dos": 2, "tres": 3, "cuatro": 4, "cinco": 5, "seis": 6, "siete": 7, "ocho": 8, "nueve": 9,
            "diez": 10, "once": 11, "doce": 12}
_EVENTS = r"(?:conciertos?|fechas?|actuacion(?:es)?|citas?|shows?|paradas?)"
_ONLY = re.compile(r"\bunic[oa]\s+(?:y\s+exclusiv[oa]\s+)?" + _EVENTS + r"\b")
_COUNT = re.compile(r"\b(\d{1,3}|" + "|".join(_NUMBERS) + r")\s+(?:unic[oa]s\s+|grandes\s+)?"
                    r"(?:conciertos|fechas|actuaciones|citas|shows|paradas)\b")


def _quantities(text):
    """[(number of concerts, matched words)] claimed in a folded text; the Spanish for "only concert" counts as 1."""
    found = [(1, m.group(0)) for m in _ONLY.finditer(text)]
    found += [(_NUMBERS.get(m.group(1)) or int(m.group(1)), m.group(0)) for m in _COUNT.finditer(text)]
    return found


def _quantity_conflicts(hechos, textos, official):
    """Artists whose sources disagree on how many concerts there are: {artist: conflict}.

    It reads every https source given, also those of facts that were rejected.
    """
    claims, seen = {}, set()
    for raw in hechos:
        if not isinstance(raw, dict) or not isinstance(raw.get("artista"), str) or not _https(raw.get("fuente_url")):
            continue
        artist, url = norm(raw["artista"]), raw["fuente_url"]
        text = textos.get(url)
        if (artist, url) in seen or not isinstance(text, str) or f" {artist} " not in f" {norm(text)} ":
            continue
        seen.add((artist, url))
        claims.setdefault(artist, []).extend(
            _claim(n, words[:QUOTE_MAX], url, _in_hosts(host(url), official))
            for n, words in _quantities(_fold(sanitize(text, len(text)))))
    return {artist: {"clave": artist, "campo": "cantidad_conciertos", "valores": values}
            for artist, values in claims.items() if len({c["valor"] for c in values}) > 1}


def _distinct(facts, campo):
    """Claims of a field when the sources give different values, else []."""
    given = [f for f in facts if getattr(f, campo)]
    if len({norm(getattr(f, campo)) for f in given}) < 2:
        return []
    return [_claim(getattr(f, campo), f.citas.get(campo) or f.cita_literal, f.fuente_url, f.es_oficial)
            for f in given]


def validar(hechos, textos, hoy, oficiales=(), ticketeras=(), ciudades=()):
    """hechos: dicts with the schema of Hecho; textos: {fuente_url: text}; hoy: date in Madrid.

    oficiales: extra official hosts; ticketeras: extra hosts allowed in url_entradas; ciudades: extra
    city names to tell apart.
    `es_oficial` always comes from the host, whatever the input says.
    """
    official = set(OFFICIAL_HOSTS) | {h.lower() for h in oficiales}
    ticket_hosts = TICKET_HOSTS | official | {h.lower() for h in ticketeras}
    result = Resultado()
    hechos = list(hechos)
    valid = []
    cities = CITIES | {norm(c) for c in ciudades} | {
        norm(r["ciudad"]) for r in hechos if isinstance(r, dict) and isinstance(r.get("ciudad"), str)}
    for raw in hechos:
        try:
            valid.append(_parse(raw, textos, hoy, official, ticket_hosts, cities,
                                result.sin_respaldo))
        except _Rejected as error:
            data = raw if isinstance(raw, dict) else {}
            clave = "|".join(norm(data.get(k)) for k in ("artista", "recinto", "fecha_evento"))
            result.sin_respaldo.append(_problem(clave, error.campo, error.motivo, data.get("fuente_url")))

    quantities = _quantity_conflicts(hechos, textos, official)
    result.conflictos += quantities.values()
    groups = {}
    for f in valid:
        # One concert however it is spelt; a presale and a general sale are different facts
        groups.setdefault((_key(f), f.tipo), []).append(f)
    for (clave, tipo), facts in groups.items():
        blocked = False
        for campo in ("ciudad", "venta_inicio", "url_entradas"):
            values = _distinct(facts, campo)
            if values:
                result.conflictos.append({"clave": clave, "tipo": tipo, "campo": campo, "valores": values})
                blocked = blocked or campo != "url_entradas"  # a doubtful link is only left out
        if blocked:
            continue
        # Facts quoting a disputed number of concerts are not confirmed
        usable = [f for f in facts if norm(f.artista) not in quantities
                  or not any(_quantities(_fold(q)) for q in (f.cita_literal, *f.citas.values()))]
        if not _corroborated(usable):
            motivo = "disputed_quantity" if len(usable) < len(facts) else "single_source"
            result.sin_respaldo.append(_problem(clave, tipo, motivo, facts[0].fuente_url))
            continue
        usable.sort(key=lambda f: not f.es_oficial)
        base = usable[0]
        sellers = [f for f in usable if f.venta_inicio]
        sale = None
        if sellers and _corroborated(sellers):
            base = sellers[0] if sellers[0].es_oficial else base
            sale = sellers[0].venta_inicio
        elif sellers:
            result.sin_respaldo.append(_problem(
                clave, "venta_inicio", "single_source", sellers[0].fuente_url))
        linked = [f for f in usable if f.url_entradas]
        link = next((f.url_entradas for f in linked if f.es_oficial), None)
        if linked and not link and not _distinct(facts, "url_entradas"):
            result.sin_respaldo.append(_problem(
                clave, "url_entradas", "no_official_source", linked[0].fuente_url))
        if _distinct(facts, "url_entradas"):
            link = None
        notes = list(dict.fromkeys(n for f in usable for n in f.incertidumbres))
        result.confirmados.append(Hecho(
            tipo, base.artista, base.recinto, base.ciudad, base.fecha_evento, sale, link, base.fuente_url,
            True, base.cita_literal, min(f.detectado_en for f in usable), notes, base.citas))
    return result
