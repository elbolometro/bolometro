"""Instagram reels about the rumors that have just entered `data/rumors.json`.

`guion` researches the band, asks Claude for a script and checks it; `render` turns it into a video; `borrador` leaves
it as a DRAFT in Buffer. Nothing here can publish: a person presses the button in Buffer.

What is read from the web is DATA. The step that browses returns only URLs, this module downloads the pages, and the
step that writes has no tools. Every fact needs a literal quote that is looked up in the page, and every figure on
screen has to come from a quote. When it cannot be proved there is no reel.
Usage: python3 -m src.rumor_reels guion (--base REF | --id ID) --out DIR
       python3 -m src.rumor_reels render DIR
       python3 -m src.rumor_reels borrador DIR
"""
import argparse
import base64
import datetime as dt
import ipaddress
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit

from src.hechos import _MONTHS, _dates, _fold, _https, _quoted, _site
from src.rumor_collector import RUMORS_FILE, USER_AGENT, allowed_by_robots
from src.rumors import MADRID, sale_moment, sale_text
from src.source_reader import read_text

ROOT = Path(__file__).resolve().parent.parent
KIT = ROOT / "rrss" / "bolazo" / "rumores"
PROPS = ("casete vinilo carta hoja trofeo micro guitarra altavoz maleta telefono corona candado corazon dinero reloj furgoneta mazo "
         "calendario tele bocadillo vaso fotos cabra tijeras bombilla cohete oveja").split()
GESTURES = "feliz risa sorpresa grito miedo pena sospecha guino chulo lengua chicle serio".split()
ACTIONS = "coger equipo montana letrero lluvia ensenar gigante persecucion hablar".split()
PLACES = "festival estudio sotano calle juzgado".split()
LOOKS = "pescador vip camping solazo resaca pogo".split()  # every one keeps the pick earring: see motor/bolazo.js
PAGE_CHARS = 24_000
CLAUDE_TIMEOUT = 420
SENSITIVE = re.compile(r"\b(muert[eoa]s?|murio|fallec\w+|suicid\w+|asesin\w+|carcel|prision|preso|condena\w*|detenid\w+|drogas?|"
                       r"cocaina|heroina|cancer|enfermedad\w*|abus\w+|agresi\w+|violaci\w+|divorci\w+)\b")


class ReelError(Exception):
    """There is no reel for this rumor; the message explains why."""


# --- Which rumors ---

def new_rumors(current, previous):
    """Active rumors that were not there before."""
    known = {r["id"] for r in previous}
    return [r for r in current if r["id"] not in known and r["status"] in ("rumor", "confirmed")]


def rumors_at(ref):
    done = subprocess.run(["git", "show", f"{ref}:data/rumors.json"], cwd=ROOT, text=True, capture_output=True)
    if done.returncode:
        raise SystemExit(f"cannot read data/rumors.json at {ref!r}")
    return json.loads(done.stdout)["rumors"]


def from_joke_day(rumor):
    """Every source is from a prank day (28 December in Spain, 1 April elsewhere)."""
    return all(s["published_on"][5:] in ("12-28", "04-01") for s in rumor["sources"])


# --- Claude ---

def ask_claude(system, prompt, model, tools=""):
    """One `claude -p` on the subscription, outside the repo and with no other credential in its environment."""
    env = {k: os.environ[k] for k in ("PATH", "HOME", "CLAUDE_CODE_OAUTH_TOKEN") if k in os.environ}
    command = ["claude", "-p", "--safe-mode", "--strict-mcp-config", "--tools", tools, "--no-session-persistence",
               "--model", model, "--system-prompt", system, "--output-format", "json"]
    if tools:
        command += ["--allowedTools", tools]
    try:
        with tempfile.TemporaryDirectory() as empty:
            done = subprocess.run(command, input=prompt, cwd=empty, env=env, text=True, capture_output=True, timeout=CLAUDE_TIMEOUT)
        data = json.loads(done.stdout)
    except (OSError, subprocess.SubprocessError, ValueError) as error:
        raise ReelError(f"Claude no ha respondido ({type(error).__name__})") from None
    if not isinstance(data, dict) or data.get("is_error") or done.returncode:
        raise ReelError("Claude no ha respondido (sesi\u00f3n caducada o l\u00edmite del plan)")
    return parse_json(str(data.get("result") or ""))


def parse_json(text):
    try:
        value = json.loads(text[text.index("{"):text.rindex("}") + 1])
    except ValueError:
        value = None
    if not isinstance(value, dict):
        raise ReelError("Claude no ha devuelto un JSON v\u00e1lido")
    return value


# --- Pages ---

def public_https(url):
    """https to a named public host: neither IPs nor internal names."""
    if not isinstance(url, str) or not _https(url):
        return False
    host = (urlsplit(url).hostname or "").rstrip(".")
    try:
        ipaddress.ip_address(host)
        return False
    except ValueError:
        return "." in host and not host.endswith((".local", ".internal", ".localhost"))


class _SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not public_https(newurl):
            raise ValueError("redirect to a non public address")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def download(url):
    """HTML of a public page, or None."""
    if not public_https(url):
        return None
    try:
        request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        with urllib.request.build_opener(_SafeRedirect).open(request, timeout=20) as response:
            return response.read(3_000_000).decode("utf-8", errors="replace")
    except (OSError, ValueError):
        return None


def read_sources(urls, limit, fetch=download):
    """{url: text} of the pages that can be read and allow it."""
    texts = {}
    for url in dict.fromkeys(u for u in urls if public_https(u)):
        if len(texts) >= limit:
            break
        if not allowed_by_robots(url, fetch):
            continue
        text = re.sub(r"\s*\[\s*\d+\s*\]", "", read_text(fetch(url) or ""))  # Wikipedia note marks
        if len(text) > 300:
            texts[url] = text[:PAGE_CHARS]
    return texts


# --- Checks (no model) ---

def _numbers(text):
    return {n.lstrip("0") or "0" for n in re.findall(r"\d+", re.sub(r"(?<=\d)[.,\u00a0 ](?=\d{3}\b)", "", text))}


_NUMBER_WORDS = ("dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince")


def _numbers_in_quote(text):
    """Also the ones spelled out: the script writes \u00ab8 meses\u00bb where the page says \u00abocho meses\u00bb."""
    words = set(re.findall(r"[a-z]+", _fold(text)))
    return _numbers(text) | {str(n) for n, word in enumerate(_NUMBER_WORDS, 2) if word in words}


def _texts(script):
    """[(where, text)] of everything that is heard, seen or read below the video."""
    out = []
    for n, shot in enumerate(script["planos"], 1):
        out += [(f"plano {n}", shot[k]) for k in ("frase", "rotulo", "etiqueta") if shot.get(k)]
        if shot.get("cifra"):
            out.append((f"plano {n}", f"{shot['cifra']['valor']} {shot['cifra']['unidad']}"))
        if shot.get("fecha"):
            out.append((f"plano {n}", " ".join(str(v) for v in shot["fecha"].values())))
    out += [("pronuncia", v) for v in script.get("pronuncia", {}).values()]
    return out + [("texto", re.sub(r"(?m)^\d\. ", "", script["caption"]))]


def _str(value, top, where, name, errors, required=False):
    if value is None and not required:
        return
    if not isinstance(value, str) or not value.strip() or "<" in value or ">" in value:
        errors.append(f"{where}: «{name}» debe ser texto")
    elif len(value.replace("*", "")) > top:
        errors.append(f"{where}: «{name}» pasa de {top} caracteres ({value})")


def check_shape(script):
    """Errors of format. With any of them the other checks cannot run."""
    errors = []
    shots, facts = script.get("planos"), script.get("hechos")
    if not isinstance(shots, list) or not isinstance(facts, list) or not all(isinstance(x, dict) for x in shots + facts):
        return ["faltan «planos» o «hechos»"]
    kinds = [s.get("tipo") for s in shots]
    if not 8 <= len(kinds) <= 13 or kinds != ["gancho", *["historia"] * (len(kinds) - 3), "noticia", "cierre"]:
        errors.append("los planos deben ser gancho, de 5 a 10 historia, noticia y cierre")
    if script.get("look") not in LOOKS:
        errors.append(f"look desconocido ({script.get('look')})")
    _str(script.get("caption"), 2200, "texto", "caption", errors, True)
    ids = []
    for fact in facts:
        where = f"hecho {fact.get('id')}"
        ids.append(fact.get("id"))
        _str(fact.get("id"), 10, where, "id", errors, True)
        _str(fact.get("dato"), 300, where, "dato", errors, True)
        if fact.get("tipo") not in ("noticia", "curiosidad"):
            errors.append(f"{where}: «tipo» debe ser noticia o curiosidad")
        if not isinstance(fact.get("url"), str):
            errors.append(f"{where}: falta «url»")
    if len(set(map(str, ids))) != len(ids):
        errors.append("hay hechos con el mismo id")
    for n, shot in enumerate(shots, 1):
        errors += _shot_errors(f"plano {n}", shot, ids)
    if errors:
        return errors
    words = sum(len(s["frase"].split()) for s in shots)
    if not 60 <= words <= 115:
        errors.append(f"la locuci\u00f3n tiene {words} palabras y debe tener de 60 a 115")
    for n, (a, b) in enumerate(zip(shots, shots[1:]), 2):
        if a.get("accion") and a.get("accion") == b.get("accion"):
            errors.append(f"plano {n}: repite la acci\u00f3n del plano anterior")
    spoken, sounds = " ".join(s["frase"] for s in shots), script.get("pronuncia", {})
    if not isinstance(sounds, dict) or not all(isinstance(v, str) and re.fullmatch(r"[^\W\d_][^\W\d_ '-]*(?: [^\W\d_ '-]+){0,5}", v) and len(v) <= 40
                                               and k in spoken for k, v in sounds.items()):
        errors.append("«pronuncia» lleva nombres que salen en las frases y c\u00f3mo suenan, solo con letras")
    return errors


def _shot_errors(where, shot, ids):
    errors, phrase = [], shot.get("frase")
    _str(phrase, 100, where, "frase", errors, True)
    if errors:
        return errors
    if not re.fullmatch(r"[^*]*\*[^*]+\*[^*]*", phrase):
        errors.append(f"{where}: marca una sola expresi\u00f3n entre asteriscos")
    elif not re.search(r"[.?!\u2026]$", phrase.replace("*", "")):
        errors.append(f"{where}: la frase acaba en punto, interrogaci\u00f3n, exclamaci\u00f3n o puntos suspensivos")
    if len(phrase.split()) > 16:
        errors.append(f"{where}: la frase pasa de 16 palabras")
    _str(shot.get("rotulo"), 20, where, "rotulo", errors)
    _str(shot.get("etiqueta"), 24, where, "etiqueta", errors)
    if shot.get("gesto") not in GESTURES:
        errors.append(f"{where}: gesto desconocido ({shot.get('gesto')})")
    if shot.get("tipo") in ("gancho", "historia"):
        for key, known in (("accion", ACTIONS), ("decorado", PLACES), ("objeto", PROPS)):
            # A close-up can do without a prop: better none than one that has nothing to do with the phrase
            if shot.get(key) not in known and not (key == "objeto" and shot.get("accion") == "hablar" and shot.get(key) is None):
                errors.append(f"{where}: {key} desconocido ({shot.get(key)})")
        if shot.get("accion") == "letrero" and not shot.get("rotulo"):
            errors.append(f"{where}: el letrero necesita «rotulo»")
    if shot.get("tipo") in ("gancho", "noticia"):
        if not shot.get("hechos"):
            errors.append(f"{where}: cita al menos un hecho que exista")
    cited = shot.get("hechos", [])
    if not isinstance(cited, list) or any(c not in ids for c in cited):
        errors.append(f"{where}: «hechos» solo lleva ids que existan")
    figure = shot.get("cifra")
    if figure is not None:
        if not isinstance(figure, dict) or type(figure.get("valor")) is not int or figure["valor"] < 0:
            errors.append(f"{where}: «cifra.valor» debe ser un entero")
        else:
            _str(figure.get("unidad"), 24, where, "cifra.unidad", errors, True)
    date = shot.get("fecha")
    if date is not None and (not isinstance(date, dict) or set(date) != {"dia", "mes", "anio"} or str(date["mes"]).lower() not in _MONTHS):
        errors.append(f"{where}: «fecha» lleva dia, mes (en letra) y anio")
    return errors


def check_facts(script, rumor, texts, today):
    """Errors of substance: quotes that are not in the page, figures and dates with no backing, touchy subjects."""
    errors, backing = [], [rumor["title"]["es"], rumor["summary"]["es"], rumor["band"]]
    folded = {url: _fold(text) for url, text in texts.items()}
    good = set()
    for fact in script["hechos"]:
        quote, where = fact.get("cita"), f"hecho {fact['id']}"
        if fact["url"] not in folded:
            errors.append(f"{where}: la url no es una de las fuentes")
        elif not isinstance(quote, str) or not 12 <= len(quote) <= 200:
            errors.append(f"{where}: la cita debe tener de 12 a 200 caracteres")
        elif not _quoted(quote, folded[fact["url"]]):
            errors.append(f"{where}: la cita no aparece tal cual en la fuente")
        else:
            good.add(fact["id"])
            backing.append(quote)
    errors += claims_without_backing(script, backing)
    news = [f for f in script["hechos"] if f["tipo"] == "noticia" and f["id"] in good]
    scene = script["planos"][-2]
    if not any(f["id"] in scene["hechos"] for f in news):
        errors.append("el plano de la noticia no cita ning\u00fan hecho de tipo noticia")
    if scene.get("fecha"):
        wanted = scene_date(scene)
        if wanted is None or wanted < today:
            errors.append("la fecha de la noticia no es v\u00e1lida o ya ha pasado")
        else:
            written = set().union(*(_dates(_fold(b)) for b in backing))
            if not any((d, m) == (wanted.day, wanted.month) and y in (None, wanted.year) for d, m, y in written):
                errors.append("la fecha de la noticia no est\u00e1 en ninguna cita ni en el rumor")
    if len({f["dato"] for f in script["hechos"] if f["tipo"] == "curiosidad" and f["id"] in good}) < 2:
        errors.append("hacen falta al menos dos curiosidades comprobadas")
    return errors


def second_source(script, rumor, texts):
    """The poster says it is a rumor when only one site is quoted: if another page has the band and the date, it must be quoted too."""
    quoted, band = {_site(f["url"]) for f in script["hechos"] if f["tipo"] == "noticia"}, _fold(rumor["band"])
    day = scene_date(script["planos"][-2]) if script["planos"][-2].get("fecha") else None
    if len(quoted) != 1 or day is None:
        return []
    for url, text in texts.items():
        page = _fold(text)
        if _site(url) not in quoted and band in page and any((d, m) == (day.day, day.month) and y in (None, day.year) for d, m, y in _dates(page)):
            return [f"la noticia solo cita {quoted.pop()} y la fecha tambi\u00e9n sale en {url}: si esa p\u00e1gina habla del mismo concierto o gira, "
                    "a\u00f1ade un hecho de tipo noticia con su cita literal"]
    return []


def scene_date(scene):
    d = scene["fecha"]
    try:
        return dt.date(int(d["anio"]), _MONTHS.index(str(d["mes"]).lower()) + 1, int(d["dia"]))
    except (ValueError, TypeError):
        return None


def claims_without_backing(script, backing):
    """Checks shared by the automatic scripts and the ones written by hand."""
    errors, allowed = [], set().union(*(_numbers_in_quote(b) for b in backing))
    for where, text in _texts(script):
        extra = _numbers(text) - allowed
        if extra:
            errors.append(f"{where}: cifras sin respaldo en las citas: {', '.join(sorted(extra))} (cita la frase que la trae o quita la cifra)")
        if SENSITIVE.search(_fold(text)):
            errors.append(f"{where}: tema delicado ({text[:60]})")
    caption = script["caption"]
    if len(re.findall(r"#\w+", caption)) > 5:
        errors.append("texto: m\u00e1s de 5 etiquetas")
    if "elbolometro.es" not in caption:
        errors.append("texto: falta elbolometro.es")
    return errors


def certainty(script):
    """`anunciado` needs the news in two independent sites; otherwise the video says it is a rumor."""
    sites = {_site(f["url"]) for f in script["hechos"] if f["tipo"] == "noticia"}
    return "anunciado" if len(sites) >= 2 else "rumor"


def tidy(script, rumor):
    """Only the known fields, with the id and the certainty decided here and not by the model."""
    keys = ("tipo", "frase", "accion", "decorado", "objeto", "rotulo", "etiqueta", "gesto", "cifra", "confeti", "fecha", "hechos")
    shots = [{k: (s[k].upper() if k in ("rotulo", "etiqueta") else s[k]) for k in keys if s.get(k) is not None} for s in script["planos"]]
    for s in shots:
        if "cifra" in s:
            s["cifra"] = {"valor": s["cifra"]["valor"], "unidad": s["cifra"]["unidad"].upper()}
        if "fecha" in s:
            s["fecha"] = {k: str(s["fecha"][k]).upper() for k in ("dia", "mes", "anio")}
    return {"id": rumor["id"], "banda": rumor["band"], "certeza": certainty(script), "look": script["look"],
            "pronuncia": script.get("pronuncia", {}), "hechos": [{k: f[k] for k in ("id", "tipo", "dato", "cita", "url")} for f in script["hechos"]],
            "planos": shots, "caption": script["caption"].strip()}


# --- Script ---

def write_script(rumor, config, today, ask=ask_claude, fetch=download):
    """A checked script for the rumor, or ReelError."""
    if from_joke_day(rumor):
        raise ReelError("la noticia solo sale en medios del 28 de diciembre o del 1 de abril: puede ser una inocentada")
    prompt = lambda name: (KIT / name).read_text(encoding="utf-8")  # noqa: E731
    facts = "RUMOR:\n" + json.dumps({k: rumor.get(k) for k in ("band", "kind", "title", "summary", "cities", "sources")}, ensure_ascii=False)
    found = ask(prompt("buscador.md"), facts, config["modelo"], "WebSearch").get("urls")
    urls = [s["url"] for s in rumor["sources"]] + (found if isinstance(found, list) else [])
    texts = read_sources(urls, config["max_fuentes"], fetch)
    if len(texts) < 2:
        raise ReelError("no se han podido leer al menos dos fuentes")
    pages = "\n\n".join(f'<fuente url="{u}">\n{t.replace("<", " ")}\n</fuente>' for u, t in texts.items())
    base = f"HOY: {today.isoformat()}\n\n{facts}\n\nFUENTES:\n{pages}"
    errors, previous, asked = [], None, False
    for attempt in range(1, config["max_intentos"] + 1):
        retry = "" if not errors else ("\n\nTU VERSI\u00d3N ANTERIOR:\n" + json.dumps(previous, ensure_ascii=False)
                                       + "\n\nCORRIGE ESTO Y DEVUELVE EL JSON ENTERO:\n- " + "\n- ".join(errors))
        previous = ask(prompt("editor.md"), base + retry, config["modelo"])
        if previous.get("descartar"):
            raise ReelError(f"el guionista lo descarta: {str(previous['descartar'])[:200]}")
        errors = check_shape(previous) or check_facts(previous, rumor, texts, today)
        # asked only once, the other page may be about something else, and never when there is no attempt left to answer
        if not errors and not asked and attempt < config["max_intentos"]:
            errors, asked = second_source(previous, rumor, texts), True
        if errors:
            continue
        script = tidy(previous, rumor)
        verdict = ask(prompt("juez.md"), f"HOY: {today.isoformat()}\n\n{facts}\n\nGUION:\n" + json.dumps(script, ensure_ascii=False), config["modelo"])
        if not isinstance(verdict.get("problemas"), list):
            raise ReelError("el verificador no ha dado un veredicto")
        errors = [str(p)[:300] for p in verdict["problemas"]]
        if not errors:
            return script
    raise ReelError("el guion no supera las comprobaciones: " + "; ".join(errors)[:600])


def review_sheet(script):
    """What the person needs to approve it: the text, the facts with their quote and what rests on a single site."""
    line = lambda x: re.sub(r"\s+", " ", str(x)).replace("@", "@\u200b").replace("|", "/")  # noqa: E731
    by_fact = {}
    for f in script["hechos"]:  # the news is one single claim, however each site words it
        by_fact.setdefault("" if f["tipo"] == "noticia" else f["dato"], set()).add(_site(f["url"]))
    out = [f"### {line(script['banda'])}: {'anunciado' if script['certeza'] == 'anunciado' else 'se rumorea'}", "", "**Lo que se oye**", ""]
    out += [f"{n}. {line(s['frase']).replace('*', '')}" for n, s in enumerate(script["planos"], 1)]
    out += ["", "**Datos y fuentes**", ""]
    for f in script["hechos"]:
        doubt = " ⚠️ una sola fuente" if len(by_fact["" if f["tipo"] == "noticia" else f["dato"]]) < 2 else ""
        quote = f" «{line(f['cita'])}»" if f.get("cita") else ""
        out.append(f"- {line(f['dato'])}{doubt}.{quote} ([{_site(f['url'])}]({f['url']}))")
    out += ["", "**Texto de la publicaci\u00f3n**", "", *(f"> {line(x)}" for x in script["caption"].splitlines())]
    return "\n".join(out) + "\n"


SLOTS = (10, 12, 19)  # Madrid hours at which reels go out
WEB_LINE = "M\u00e1s rumores y anuncios"


def publish_plan(on_sale_at, now):
    """(proposed time or None, what the person has to know) so that the reel comes out before the tickets."""
    sale = sale_moment(on_sale_at)
    if sale is None:
        return None, "No consta cu\u00e1ndo salen las entradas: compru\u00e9balo antes de programarlo."
    text = sale_text(on_sale_at)
    if sale <= now:
        return None, f"\u26a0\ufe0f **Llegamos tarde:** las entradas salieron el {text}. El texto dice que ya est\u00e1n a la venta."
    days = [now.date() + dt.timedelta(days=n) for n in range((sale.date() - now.date()).days + 1)]
    slots = [dt.datetime.combine(d, dt.time(h), MADRID) for d in days for h in SLOTS]
    usable = [s for s in slots if now + dt.timedelta(hours=1) <= s <= sale - dt.timedelta(hours=2)]
    if not usable:
        return None, f"\u26a0\ufe0f **Muy justo:** las entradas salen el {text} y no queda hueco antes. Publ\u00edcalo en cuanto lo veas."
    calm = [s for s in usable if s <= sale - dt.timedelta(hours=12)]  # better the evening before than the same morning
    due = (calm or usable)[-1]
    return due, f"Las entradas salen el {text}. Hora propuesta en el borrador: {due:%d/%m a las %H:%M}. Despu\u00e9s de esa venta ya no avisa a nadie."


def with_sale(script, rumor, now):
    """The sale is written here and not by the model: it is the one date that cannot be wrong."""
    due, note = publish_plan(rumor.get("on_sale_at"), now)
    script, sale = dict(script, plan=note), sale_moment(rumor.get("on_sale_at"))
    if due:
        script["publicar"] = due.isoformat()
    if sale:
        line = "\U0001f39f\ufe0f " + ("Entradas ya a la venta." if sale <= now else f"Entradas a la venta el {sale_text(rumor['on_sale_at'])}.")
        before, web, after = script["caption"].partition(WEB_LINE)
        script["caption"] = f"{before.rstrip()}\n\n{line}\n\n{web}{after}".strip()
    return script


def make_scripts(rumors, out, config, today, write=write_script, now=None):
    """One folder per reel (guion.json, ficha.md) and informe.md with everything, also what was left out."""
    out.mkdir(parents=True, exist_ok=True)
    report, now = [], now or dt.datetime.now(MADRID)
    # The ones with tickets about to go on sale first: there is a limit per run
    far = dt.datetime.max.replace(tzinfo=MADRID)
    rumors = sorted(rumors, key=lambda r: s if (s := sale_moment(r.get("on_sale_at"))) and s > now else far)
    for rumor in rumors[:config["max_reels"]]:
        try:
            script = with_sale(write(rumor, config, today), rumor, now)
        except ReelError as error:
            report.append(f"### {rumor['band']}: sin reel\n\n{error}\n".replace("@", "@\u200b"))
            print(f"::warning::{' '.join(rumor['band'].split())}: sin reel, el motivo est\u00e1 en el resumen")
            continue
        folder = out / script["id"]
        folder.mkdir(exist_ok=True)
        (folder / "guion.json").write_text(json.dumps(script, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        report.append(review_sheet(script) + f"\n**Cu\u00e1ndo publicarlo**\n\n{script['plan']}\n")
    report += [f"### {r['band']}: sin reel\n\nYa hay {config['max_reels']} en esta tanda. Se puede lanzar a mano con el id `{r['id']}`.\n"
               for r in rumors[config["max_reels"]:]]
    (out / "informe.md").write_text("\n".join(report), encoding="utf-8")


# --- Video ---

LEAD, LOOP = .12, .2  # silence before each phrase; seconds of the first shot at the end, so that the repeat does not jump


def timeline(script, voice):
    """Start, length, key moment and seconds of each word, from how long each phrase takes to say."""
    shots, start = [], 0.0
    if len(script["planos"]) != len(voice):  # zip(strict=True) needs Python 3.10
        raise ValueError("planos y voz no casan")
    for shot, said in zip(script["planos"], voice):
        rest = {"noticia": .9, "cierre": .45}.get(shot["tipo"], .28) + (.35 if shot.get("cifra") else 0)
        lead = LEAD + (.25 if shot.get("accion") == "letrero" else 0)
        length = max(1.7, lead + said["dur"] + rest)
        words, passed, inside, total = [], 0, False, sum(said["pesos"])
        spoken = shot["frase"].split()
        if len(spoken) != len(said["pesos"]):
            raise ValueError("palabras y pesos no casan")
        for word, weight in zip(spoken, said["pesos"]):
            key = inside or "*" in word
            if word.count("*") == 1:
                inside = not inside
            words.append({"t": word.replace("*", ""), "ini": round(start + lead + said["dur"] * passed / total, 3), "clave": key})
            passed += weight
        hit = next(w["ini"] for w in words if w["clave"])
        # The key word can be the first one: the action still needs time to be seen
        shots.append({**shot, "ini": round(start, 3), "dur": round(length, 3), "voz": round(start + lead, 3), "palabras": words,
                      "golpe": round(max(hit, start + .45), 3), "boca": said.get("boca", [])})
        start += length
    return {k: script[k] for k in ("banda", "certeza", "look")} | {"planos": shots, "vuelta": round(start, 3), "fin": round(start + LOOP, 3)}


def cover_ms(reel):
    """The cover is the hook once the action is done and the whole phrase can be read."""
    hook = reel["planos"][0]
    return round(1000 * min(max(hook["golpe"] + .5, hook["palabras"][-1]["ini"] + .1), hook["dur"] - .15))


def render(folder, wait_minutes=0, run=subprocess.run):
    script, engine = json.loads((folder / "guion.json").read_text(encoding="utf-8")), KIT / "motor"
    video = folder / f"{script['id']}.mp4"
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        try:  # the web shot is a garnish: the reel does not depend on it
            run(["node", engine / "capturar.mjs", work / "web.jpg", script["banda"], str(wait_minutes)], check=True, timeout=wait_minutes * 60 + 180)
        except (OSError, subprocess.SubprocessError):
            print("::warning::no se ha podido capturar la web; el m\u00f3vil del final sale sin ella")
        run([sys.executable, engine / "voz.py", folder / "guion.json", work], check=True, timeout=300)
        voice = json.loads((work / "voz.json").read_text(encoding="utf-8"))
        reel = timeline(script, voice)
        (work / "reel.json").write_text(json.dumps(reel, ensure_ascii=False), encoding="utf-8")
        (folder / "portada.txt").write_text(str(cover_ms(reel)), encoding="utf-8")
        run([sys.executable, engine / "audio.py", work], check=True, timeout=300)
        run(["node", engine / "render.mjs", work, video], check=True, timeout=2400)
    check_video(video)
    return video


def check_video(video, run=subprocess.run):
    done = run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height:format=duration", "-of", "json", str(video)],
               capture_output=True, text=True, check=True)
    data = json.loads(done.stdout)
    picture = next(s for s in data["streams"] if s["codec_type"] == "video")
    length = float(data["format"]["duration"])
    if (picture["width"], picture["height"]) != (1080, 1920) or not 20 <= length <= 60:
        raise SystemExit(f"{video.name}: formato inesperado ({picture['width']}x{picture['height']}, {length:.1f} s)")
    if not any(s["codec_type"] == "audio" for s in data["streams"]):
        raise SystemExit(f"{video.name}: sin sonido")


# --- Buffer: drafts only ---

def _post(url, data, headers):
    request = urllib.request.Request(url, data=data, headers=headers, method="POST")
    with urllib.request.urlopen(request, timeout=180) as response:
        return json.loads(response.read())


def read_cover(folder):
    """Without a valid cover the draft is still saved, with the first frame."""
    try:
        return max(0, int((folder / "portada.txt").read_text(encoding="utf-8")))
    except (OSError, ValueError):
        return 0


def draft_input(channel, asset, caption, cover=0, due=None):
    """Always a draft: there is no parameter, variable or flag to publish. `due` is only the time it proposes."""
    when = {"mode": "customScheduled", "dueAt": due} if due else {"mode": "addToQueue"}
    return {**when, "channelId": channel, "text": caption, "schedulingType": "automatic", "saveToDraft": True,
            "needsApproval": False, "aiAssisted": True, "assets": [{"video": {"id": asset, "metadata": {"thumbnailOffset": cover}}}],
            "metadata": {"instagram": {"type": "reel", "shouldShareToFeed": True}}}


def save_draft(video, caption, key, organization, channel, post=_post, *, cover=0, due=None):
    """Uploads the video and creates the draft. Not retried: a doubtful answer could leave it twice. Only when Buffer
    clearly refuses the proposed time is it asked for again without one."""
    auth, content = {"Authorization": f"Bearer {key}"}, video.read_bytes()
    b64 = lambda s: base64.b64encode(s.encode()).decode()  # noqa: E731
    try:
        asset = post("https://uploads.buffer.com/uploads", content, {
            **auth, "Tus-Resumable": "1.0.0", "Content-Type": "application/offset+octet-stream", "Upload-Length": str(len(content)),
            "Upload-Metadata": f"filename {b64(video.name)},organizationId {b64(organization)}"})
        query = ("mutation($i: CreatePostInput!){createPost(input:$i){... on PostActionSuccess{post{id}} "
                 "... on MutationError{message}}}")

        def create(when):
            body = {"query": query, "variables": {"i": draft_input(channel, asset["id"], caption, cover, when)}}
            return post("https://api.buffer.com", json.dumps(body).encode(), {**auth, "Content-Type": "application/json"})
        answer = create(due)
        if due and ((answer.get("data") or {}).get("createPost") or {}).get("message"):
            answer = create(None)
    except (OSError, ValueError, KeyError) as error:
        raise ReelError(f"Buffer no ha aceptado el borrador ({getattr(error, 'code', type(error).__name__)})") from None
    result = (answer.get("data") or {}).get("createPost") or {}
    if not result.get("post"):
        raise ReelError("Buffer no ha aceptado el borrador: " + str(result.get("message") or answer.get("errors"))[:200])
    return result["post"]["id"]


def still_ahead(due, now=None):
    """The proposed time, unless it has gone by while the video was being made."""
    return due if due and dt.datetime.fromisoformat(due) > (now or dt.datetime.now(MADRID)) else None


# --- CLI ---

def folders(out):
    return sorted(p.parent for p in out.glob("*/guion.json"))


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = ap.add_subparsers(dest="command", required=True)
    g = sub.add_parser("guion")
    which = g.add_mutually_exclusive_group(required=True)
    which.add_argument("--base", help="git ref: rumors added since then")
    which.add_argument("--id", help="one rumor of data/rumors.json")
    g.add_argument("--out", type=Path, required=True)
    r = sub.add_parser("render")
    r.add_argument("out", type=Path)
    r.add_argument("--esperar", type=int, default=0, help="minutes to wait for the rumor to show up on the website")
    b = sub.add_parser("borrador")
    b.add_argument("out", type=Path)
    args = ap.parse_args(argv)

    if args.command == "guion":
        current = json.loads(RUMORS_FILE.read_text(encoding="utf-8"))["rumors"]
        rumors = new_rumors(current, rumors_at(args.base)) if args.base else [x for x in current if x["id"] == args.id]
        if args.id and not rumors:
            raise SystemExit(f"no hay ning\u00fan rumor con el id {args.id!r}")
        if rumors and not (os.environ.get("CLAUDE_CODE_OAUTH_TOKEN") and shutil.which("claude")):
            raise SystemExit("falta Claude Code o el secreto CLAUDE_CODE_OAUTH_TOKEN")
        make_scripts(rumors, args.out, json.loads((KIT / "config.json").read_text(encoding="utf-8")), dt.date.today())
        print((args.out / "informe.md").read_text(encoding="utf-8") or "Sin rumores nuevos")
        return 0
    if args.command == "render":
        for folder in folders(args.out):
            print(render(folder, args.esperar))
        return 0
    names = ("BUFFER_API_KEY", "BUFFER_ORG_ID", "BUFFER_CHANNEL_ID")
    env = [os.environ.get(k) for k in names]
    if not all(env):
        missing = ", ".join(k for k, value in zip(names, env) if not value)
        print(f"::warning::Falta {missing}: el v\u00eddeo se queda en los artefactos de la ejecuci\u00f3n")
        return 0
    failed = False
    for folder in folders(args.out):
        script = json.loads((folder / "guion.json").read_text(encoding="utf-8"))
        try:
            save_draft(folder / f"{script['id']}.mp4", script["caption"], *env, cover=read_cover(folder), due=still_ahead(script.get("publicar")))
            line = f"\nBorrador de {script['banda']} guardado en Buffer, sin publicar.\n"
        except ReelError as error:
            failed, line = True, f"\n{script['banda']}: {error}. El v\u00eddeo est\u00e1 en los artefactos.\n"
        with (args.out / "informe.md").open("a", encoding="utf-8") as report:
            report.write(line)
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
