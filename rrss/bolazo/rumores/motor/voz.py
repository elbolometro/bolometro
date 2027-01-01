"""Locución con Supertonic 3 (voz sintética con acento de España; se ejecuta aquí, sin servicios externos).
Uso: python3 voz.py <guion.json> <carpeta de trabajo>  (escribe voz/N.wav y voz.json)
El modelo se busca en la carpeta BOLAZO_VOZ (los archivos de sherpa-onnx-supertonic-3-tts-int8-2026-05-11)."""
import json, os, re, sys, wave
from pathlib import Path

import espeakng_loader
import numpy as np
import sherpa_onnx as so
from phonemizer.backend import EspeakBackend
from phonemizer.backend.espeak.wrapper import EspeakWrapper

# Siempre la misma voz: también es identidad. La 5 y la 6 pronuncian la «z» de España; otras sesean.
VOZ, RITMO, PASOS = 5, 1.1, 24


def cargar(modelo):
    m = {k: str(modelo / f) for k, f in {"duration_predictor": "duration_predictor.int8.onnx", "text_encoder": "text_encoder.int8.onnx",
         "vector_estimator": "vector_estimator.int8.onnx", "vocoder": "vocoder.int8.onnx", "tts_json": "tts.json",
         "unicode_indexer": "unicode_indexer.bin", "voice_style": "voice.bin"}.items()}
    return so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(
        supertonic=so.OfflineTtsSupertonicModelConfig(**m), num_threads=os.cpu_count() or 2)))


def decir(voz, texto):
    g = so.GenerationConfig()
    g.sid, g.speed, g.num_steps, g.extra = VOZ, RITMO, PASOS, {"lang": "es"}
    audio = voz.generate(texto, g)
    return np.array(audio.samples, dtype="float32"), audio.sample_rate


def sonidos():
    """Cuenta los sonidos de una palabra («22» cuenta como «veintidós»)."""
    EspeakWrapper.set_library(espeakng_loader.get_library_path())
    EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
    espeak = EspeakBackend("es")
    return lambda palabra: len(espeak.phonemize([palabra], strip=True)[0])


def pronunciar(texto, cambios):
    """Los nombres extranjeros se escriben como suenan solo para la voz; el subtítulo no cambia."""
    for nombre in sorted(cambios, key=len, reverse=True):
        texto = re.sub(rf"(?<!\w){re.escape(nombre)}(?!\w)", cambios[nombre], texto)
    return texto


def recortar(x, sr):
    """Sin silencio al principio ni al final: el ritmo lo ponen los planos."""
    con = np.flatnonzero(np.abs(x) > .015)
    return x[max(0, con[0] - sr // 100):con[-1] + sr // 12] if len(con) else x


def abrir_boca(x, sr, fps=30):
    """Cuánto se abre la boca en cada fotograma (0 a 1), según el volumen de la voz."""
    paso = sr // fps
    v = np.array([np.sqrt(np.mean(x[i:i + paso] ** 2)) for i in range(0, len(x), paso)])
    v = np.clip(v / max(1e-6, np.percentile(v, 92)), 0, 1) ** .8
    return [round(float(n), 2) for n in v]


def main(guion, trabajo):
    reel, modelo = json.loads(Path(guion).read_text(encoding="utf-8")), Path(os.environ["BOLAZO_VOZ"])
    voz, contar = cargar(modelo), sonidos()
    carpeta, datos = Path(trabajo) / "voz", []
    carpeta.mkdir(parents=True, exist_ok=True)
    cambios = reel.get("pronuncia", {})
    for i, plano in enumerate(reel["planos"]):
        frase = plano["frase"].replace("*", "")
        x, sr = decir(voz, pronunciar(frase, cambios).strip("…"))
        x = recortar(x, sr)
        if not len(x):  # un plano mudo no debe llegar al borrador
            raise SystemExit(f"la frase {i + 1} se ha quedado sin voz")
        with wave.open(str(carpeta / f"{i}.wav"), "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((x.clip(-1, 1) * 32767).astype("<i2").tobytes())
        # Lo que pesa cada palabra: sus sonidos, más la pausa de su puntuación
        pesos = [contar(pronunciar(p, cambios)) + 1 + (4 if re.search(r"[,;:]$", p) else 9 if re.search(r"[.?!…]$", p) else 0)
                 for p in frase.split()]
        datos.append({"dur": len(x) / sr, "pesos": pesos, "boca": abrir_boca(x, sr)})
    (Path(trabajo) / "voz.json").write_text(json.dumps(datos), encoding="utf-8")


main(*sys.argv[1:3])
