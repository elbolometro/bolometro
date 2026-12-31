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
from src.source_reader import read_text

ROOT = Path(__file__).resolve().parent.parent
KIT = ROOT / "rrss" / "bolazo" / "rumores"
PROPS = ("carta casete vinilo trofeo sotano altavoz micro guitarra furgoneta libreta reloj bocadillo hoja tele corona "
         "maleta candado corazon telefono dinero").split()
GESTURES = "miedo sorpresa risa pena guino sospecha grito serio feliz".split()
PAGE_CHARS = 24_000
CLAUDE_TIMEOUT = 420
SENSITIVE = re.compile(r"\b(muert[eoa]s?|murio|fallec\w+|suicid\w+|asesin\w+|carcel|prision|preso|condena\w*|detenid\w+|drogas?|"
                       r"cocaina|heroina|cancer|enfermedad\w*|abus\w+|agresi\w+|violaci\w+|divorci\w+)\b")
COUNTER = re.compile(r"^\d (?:COSAS|DATOS|HISTORIAS|DE \d)\b")  # "3 COSAS DE...", "1 DE 3": not a claim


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


def _texts(script):
    """[(where, text)] of everything that is read on screen or below the video."""
    out = [("tira", x) for x in script["tira"]]
    for n, scene in enumerate(script["escenas"], 1):
        out += [(f"escena {n}", x) for x in (*scene["lineas"], scene.get("remate"), scene.get("rotulo")) if x]
        if scene.get("etiqueta") and not COUNTER.match(scene["etiqueta"]):
            out.append((f"escena {n}", scene["etiqueta"]))
        if scene.get("cifra"):
            out.append((f"escena {n}", f"{scene['cifra']['valor']} {scene['cifra']['unidad']}"))
        if scene.get("fecha"):
            out.append((f"escena {n}", " ".join(str(v) for v in scene["fecha"].values())))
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
    scenes, facts, strip = script.get("escenas"), script.get("hechos"), script.get("tira")
    if not isinstance(scenes, list) or not isinstance(facts, list) or not all(isinstance(x, dict) for x in scenes + facts):
        return ["faltan «escenas» o «hechos»"]
    kinds = [s.get("tipo") for s in scenes]
    if not 5 <= len(kinds) <= 7 or kinds != ["gancho", *["dato"] * (len(kinds) - 3), "noticia", "cierre"]:
        errors.append("las escenas deben ser gancho, de 2 a 4 dato, noticia y cierre")
    if not isinstance(strip, list) or not 2 <= len(strip) <= 4:
        errors.append("«tira» debe tener de 2 a 4 textos")
    else:
        for text in strip:
            _str(text, 40, "tira", "texto", errors, True)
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
    for n, scene in enumerate(scenes, 1):
        where, lines = f"escena {n}", scene.get("lineas")
        if not isinstance(lines, list) or not 1 <= len(lines) <= 2:
            errors.append(f"{where}: «lineas» debe tener 1 o 2 textos")
            continue
        for line in lines:
            _str(line, 22, where, "lineas", errors, True)
        if not re.fullmatch(r"[^*]*\*[^*]+\*[^*]*", " ".join(map(str, lines))) or any(str(x).count("*") % 2 for x in lines):
            errors.append(f"{where}: marca una sola palabra o expresi\u00f3n entre asteriscos")
        _str(scene.get("remate"), 20, where, "remate", errors)
        _str(scene.get("etiqueta"), 24, where, "etiqueta", errors)
        _str(scene.get("rotulo"), 18, where, "rotulo", errors)
        if scene.get("tipo") in ("gancho", "dato"):
            if scene.get("objeto") not in PROPS:
                errors.append(f"{where}: objeto desconocido ({scene.get('objeto')})")
            gesture = scene.get("gesto")
            if not isinstance(gesture, list) or len(gesture) != 2 or any(x not in GESTURES for x in gesture):
                errors.append(f"{where}: «gesto» son dos caras de la lista")
        if scene.get("tipo") != "cierre":
            cited = scene.get("hechos")
            if not isinstance(cited, list) or not cited or any(c not in ids for c in cited):
                errors.append(f"{where}: cita al menos un hecho que exista")
        figure = scene.get("cifra")
        if figure is not None:
            if not isinstance(figure, dict) or type(figure.get("valor")) is not int or figure["valor"] < 0:
                errors.append(f"{where}: «cifra.valor» debe ser un entero")
            else:
                _str(figure.get("unidad"), 20, where, "cifra.unidad", errors, True)
        date = scene.get("fecha")
        if date is not None and (not isinstance(date, dict) or set(date) != {"dia", "mes", "anio"}
                                 or str(date["mes"]).lower() not in _MONTHS):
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
    scene = script["escenas"][-2]
    if not any(f["id"] in scene["hechos"] for f in news):
        errors.append("la escena de la noticia no cita ning\u00fan hecho de tipo noticia")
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


def scene_date(scene):
    d = scene["fecha"]
    try:
        return dt.date(int(d["anio"]), _MONTHS.index(str(d["mes"]).lower()) + 1, int(d["dia"]))
    except (ValueError, TypeError):
        return None


def claims_without_backing(script, backing):
    """Checks shared by the automatic scripts and the ones written by hand."""
    errors, allowed = [], set().union(*(_numbers(b) for b in backing))
    for where, text in _texts(script):
        extra = _numbers(text) - allowed
        if extra:
            errors.append(f"{where}: cifras sin respaldo en las citas: {', '.join(sorted(extra))}")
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
    scene_keys = ("tipo", "lineas", "objeto", "rotulo", "gesto", "etiqueta", "remate", "cifra", "tono", "plano", "confeti", "fecha", "hechos")
    upper = {"lineas", "rotulo", "etiqueta", "remate"}

    def clean(key, value):
        if key not in upper:
            return value
        return [x.upper() for x in value] if isinstance(value, list) else value.upper()
    scenes = [{k: clean(k, s[k]) for k in scene_keys if s.get(k) is not None} for s in script["escenas"]]
    for s in scenes:
        if "cifra" in s:
            s["cifra"] = {"valor": s["cifra"]["valor"], "unidad": s["cifra"]["unidad"].upper()}
        if "fecha" in s:
            s["fecha"] = {k: str(s["fecha"][k]).upper() for k in ("dia", "mes", "anio")}
    return {"id": rumor["id"], "banda": rumor["band"], "certeza": certainty(script), "tira": [x.upper() for x in script["tira"]],
            "hechos": [{k: f[k] for k in ("id", "tipo", "dato", "cita", "url")} for f in script["hechos"]],
            "escenas": scenes, "caption": script["caption"].strip()}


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
    errors, previous = [], None
    for _ in range(config["max_intentos"]):
        retry = "" if not errors else ("\n\nTU VERSI\u00d3N ANTERIOR:\n" + json.dumps(previous, ensure_ascii=False)
                                       + "\n\nCORRIGE ESTO Y DEVUELVE EL JSON ENTERO:\n- " + "\n- ".join(errors))
        previous = ask(prompt("editor.md"), base + retry, config["modelo"])
        if previous.get("descartar"):
            raise ReelError(f"el guionista lo descarta: {str(previous['descartar'])[:200]}")
        errors = check_shape(previous) or check_facts(previous, rumor, texts, today)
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
    out = [f"### {line(script['banda'])}: {'anunciado' if script['certeza'] == 'anunciado' else 'se rumorea'}", "", "**En pantalla**", ""]
    out += [f"{n}. {line(' '.join(s['lineas']).replace('*', ''))}" + (f" → {line(s['remate'])}" if s.get("remate") else "")
            + (f" → {s['cifra']['valor']} {line(s['cifra']['unidad'])}" if s.get("cifra") else "") for n, s in enumerate(script["escenas"], 1)]
    out += ["", "**Datos y fuentes**", ""]
    for f in script["hechos"]:
        doubt = " ⚠️ una sola fuente" if len(by_fact["" if f["tipo"] == "noticia" else f["dato"]]) < 2 else ""
        quote = f" «{line(f['cita'])}»" if f.get("cita") else ""
        out.append(f"- {line(f['dato'])}{doubt}.{quote} ([{_site(f['url'])}]({f['url']}))")
    out += ["", "**Texto de la publicaci\u00f3n**", "", *(f"> {line(x)}" for x in script["caption"].splitlines())]
    return "\n".join(out) + "\n"


def make_scripts(rumors, out, config, today, write=write_script):
    """One folder per reel (guion.json, ficha.md) and informe.md with everything, also what was left out."""
    out.mkdir(parents=True, exist_ok=True)
    report = []
    for rumor in rumors[:config["max_reels"]]:
        try:
            script = write(rumor, config, today)
        except ReelError as error:
            report.append(f"### {rumor['band']}: sin reel\n\n{error}\n".replace("@", "@\u200b"))
            continue
        folder = out / script["id"]
        folder.mkdir(exist_ok=True)
        (folder / "guion.json").write_text(json.dumps(script, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        report.append(review_sheet(script))
    report += [f"### {r['band']}: sin reel\n\nYa hay {config['max_reels']} en esta tanda. Se puede lanzar a mano con el id `{r['id']}`.\n"
               for r in rumors[config["max_reels"]:]]
    (out / "informe.md").write_text("\n".join(report), encoding="utf-8")


# --- Video ---

def render(folder, wait_minutes=0, run=subprocess.run):
    script, engine = json.loads((folder / "guion.json").read_text(encoding="utf-8")), KIT / "motor"
    video, shot = folder / f"{script['id']}.mp4", folder / "web.jpg"
    with tempfile.TemporaryDirectory() as work:
        try:  # the web shot is a garnish: the reel does not depend on it
            run(["node", engine / "capturar.mjs", shot, script["banda"], str(wait_minutes)], check=True, timeout=wait_minutes * 60 + 180)
        except (OSError, subprocess.SubprocessError):
            print("::warning::no se ha podido capturar la web; el \u00faltimo plano sale sin captura")
        for command in (["node", engine / "montar.mjs", folder / "guion.json", work, shot],
                        [sys.executable, engine / "audio.py", work],
                        ["node", engine / "render.mjs", work, video]):
            run(command, check=True, timeout=900)
    check_video(video)
    return video


def check_video(video, run=subprocess.run):
    done = run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height:format=duration", "-of", "json", str(video)],
               capture_output=True, text=True, check=True)
    data = json.loads(done.stdout)
    picture = next(s for s in data["streams"] if s["codec_type"] == "video")
    length = float(data["format"]["duration"])
    if (picture["width"], picture["height"]) != (1080, 1920) or not 10 <= length <= 35:
        raise SystemExit(f"{video.name}: formato inesperado ({picture['width']}x{picture['height']}, {length:.1f} s)")
    if not any(s["codec_type"] == "audio" for s in data["streams"]):
        raise SystemExit(f"{video.name}: sin sonido")


# --- Buffer: drafts only ---

def _post(url, data, headers):
    request = urllib.request.Request(url, data=data, headers=headers, method="POST")
    with urllib.request.urlopen(request, timeout=180) as response:
        return json.loads(response.read())


def draft_input(channel, asset, caption):
    """Always a draft: there is no parameter, variable or flag to publish."""
    return {"channelId": channel, "text": caption, "schedulingType": "automatic", "mode": "addToQueue", "saveToDraft": True,
            "needsApproval": False, "aiAssisted": True, "assets": [{"video": {"id": asset}}],
            "metadata": {"instagram": {"type": "reel", "shouldShareToFeed": True}}}


def save_draft(video, caption, key, organization, channel, post=_post):
    """Uploads the video and creates the draft. Not retried: a doubtful answer could leave it twice."""
    auth, content = {"Authorization": f"Bearer {key}"}, video.read_bytes()
    b64 = lambda s: base64.b64encode(s.encode()).decode()  # noqa: E731
    try:
        asset = post("https://uploads.buffer.com/uploads", content, {
            **auth, "Tus-Resumable": "1.0.0", "Content-Type": "application/offset+octet-stream", "Upload-Length": str(len(content)),
            "Upload-Metadata": f"filename {b64(video.name)},organizationId {b64(organization)}"})
        query = ("mutation($i: CreatePostInput!){createPost(input:$i){... on PostActionSuccess{post{id}} "
                 "... on MutationError{message}}}")
        answer = post("https://api.buffer.com", json.dumps({"query": query, "variables": {"i": draft_input(channel, asset["id"], caption)}}).encode(),
                      {**auth, "Content-Type": "application/json"})
    except (OSError, ValueError, KeyError) as error:
        raise ReelError(f"Buffer no ha aceptado el borrador ({getattr(error, 'code', type(error).__name__)})") from None
    result = (answer.get("data") or {}).get("createPost") or {}
    if not result.get("post"):
        raise ReelError("Buffer no ha aceptado el borrador: " + str(result.get("message") or answer.get("errors"))[:200])
    return result["post"]["id"]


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
    env = [os.environ.get(k) for k in ("BUFFER_API_KEY", "BUFFER_ORG_ID", "BUFFER_CHANNEL_ID")]
    if not all(env):
        print("::notice::Sin credenciales de Buffer: el v\u00eddeo se queda en los artefactos de la ejecuci\u00f3n")
        return 0
    failed = False
    for folder in folders(args.out):
        script = json.loads((folder / "guion.json").read_text(encoding="utf-8"))
        try:
            save_draft(folder / f"{script['id']}.mp4", script["caption"], *env)
            line = f"\nBorrador de {script['banda']} guardado en Buffer, sin publicar.\n"
        except ReelError as error:
            failed, line = True, f"\n{script['banda']}: {error}. El v\u00eddeo est\u00e1 en los artefactos.\n"
        with (args.out / "informe.md").open("a", encoding="utf-8") as report:
            report.write(line)
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
