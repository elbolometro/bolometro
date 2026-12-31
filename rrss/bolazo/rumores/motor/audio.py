"""Banda sonora original para piezas «pro»: música por tramos y un efecto por cada acción. Todo sintetizado, sin derechos de terceros.
Uso: python3 motor/pro/audio.py <carpeta>"""
import json, sys, wave
import numpy as np
from scipy.signal import butter, sosfilt
dest = sys.argv[1]; T = json.load(open(f"{dest}/tiempos.json")); B, SR = T["B"], 48000
N = int(T["fin"] * SR); rng = np.random.default_rng(5)
mus, efe = np.zeros((N + 3 * SR, 2)), np.zeros((N + 3 * SR, 2)); duck = np.ones(N + 3 * SR)
tt = lambda d: np.arange(int(d * SR)) / SR
ruido = lambda d: rng.standard_normal(int(d * SR))
def fil(x, f, tipo="low", o=2): return sosfilt(butter(o, np.array(f) / (SR / 2), tipo, output="sos"), x)
def pon(bus, s, t, v=1.0, pan=0.0):
    i = int(t * SR); s = s[: len(bus) - i]
    bus[i:i + len(s), 0] += s * v * np.sqrt((1 - pan) / 2) * 1.41; bus[i:i + len(s), 1] += s * v * np.sqrt((1 + pan) / 2) * 1.41
def nota(m): return 440 * 2 ** ((m - 69) / 12)
def tono(f0, f1, d, forma=np.sin):
    t = tt(d); f = f0 * (f1 / f0) ** (t / d); return forma(2 * np.pi * np.cumsum(f) / SR)
sierra = lambda p: 2 * ((p / (2 * np.pi)) % 1) - 1
cuadrada = lambda p: np.sign(np.sin(p))
# --- instrumentos ---
def bombo():
    t = tt(.32); return np.tanh(2.2 * np.sin(2 * np.pi * (46 * t + 5.5 * (1 - np.exp(-t * 38)))) * np.exp(-t * 11)) + fil(ruido(.32), 4000, "high") * np.exp(-t * 300) * .3
def palma():
    t = tt(.24); e = sum(np.exp(-np.maximum(0, t - d) * 60) * (t >= d) for d in (0, .011, .023)) * .4 + np.exp(-t * 16) * .6; return fil(ruido(.24), [900, 5200], "band") * e * 1.3
def charles(d=.05): t = tt(d); return fil(ruido(d), 7500, "high") * np.exp(-t * 4 / d) * .8
def bajo(m, d):
    t = tt(d); p = 2 * np.pi * nota(m) * t; x = fil(sierra(p) + .6 * cuadrada(p), 620) + np.sin(p) * .8; return np.tanh(x) * np.minimum(1, t * 200) * np.minimum(1, (d - t) * 60) * np.exp(-t * 2)
def acorde(ms, d):
    t = tt(d); x = sum(sierra(2 * np.pi * nota(m) * (1 + dd) * t) for m in ms for dd in (-.004, .004)); return fil(x / len(ms), [250, 3600], "band") * np.exp(-t * 9) * np.minimum(1, t * 500)
def pluck(m, d=.22): t = tt(d); p = 2 * np.pi * nota(m) * t; return (np.sin(p) + .35 * np.sin(2 * p) + .2 * np.sin(4.01 * p)) * np.exp(-t * 16)
# Voz sin palabras de Bolazo: sierra con dos formantes móviles
def voz(f0, f1, d, v0, v1, vib=0):
    t = tt(d); f = f0 * (f1 / f0) ** (t / d) * (1 + vib * np.sin(2 * np.pi * 7 * t)); x = sierra(2 * np.pi * np.cumsum(f) / SR); k = t / d
    a = sum(fil(x, [c * .82, c * 1.2], "band") for c in v0); b = sum(fil(x, [c * .82, c * 1.2], "band") for c in v1)
    return (a * (1 - k) + b * k) * np.minimum(1, t * 60) * np.minimum(1, (d - t) * 25) * 1.4
A, O, I, U = (850, 1450, 2700), (500, 950, 2500), (320, 2300, 3000), (340, 800, 2300)
def barrido(d, sube=True):
    t = tt(d); r = ruido(d); k = np.sin(np.pi * t / d) ** 2; lo, hi = fil(r, [300, 1500], "band"), fil(r, [1800, 7000], "band"); q = t / d if sube else 1 - t / d; return (lo * (1 - q) + hi * q) * k * 1.6
FX = {
    "tic": lambda: fil(ruido(.03), [2500, 5000], "band") * np.exp(-tt(.03) * 160) * 2.2, "tac": lambda: fil(ruido(.03), [1300, 2600], "band") * np.exp(-tt(.03) * 160) * 2.2,
    "baja": lambda: tono(980, 760, .09) * np.exp(-tt(.09) * 30), "clic": lambda: np.concatenate([ruido(.012) * np.exp(-tt(.012) * 300), np.zeros(int(.05 * SR)), ruido(.012) * np.exp(-tt(.012) * 400) * .6]) * .8,
    "subida": lambda: (fil(ruido(2.1), [900, 6000], "band") * .5 + tono(180, 1100, 2.1, sierra) * .16) * (tt(2.1) / 2.1) ** 2.4,
    "golpe": lambda: np.tanh(3 * tono(120, 28, .9)) * np.exp(-tt(.9) * 4.5) + fil(ruido(.9), 3000) * np.exp(-tt(.9) * 12) * .8,
    "error": lambda: np.concatenate([tono(196, 185, .14, cuadrada), np.zeros(int(.04 * SR)), tono(147, 131, .34, cuadrada) * np.exp(-tt(.34) * 5)]) * .28,
    "pop": lambda: tono(420, 1150, .07) * np.exp(-tt(.07) * 26), "flip": lambda: np.tile(fil(ruido(.035), [1200, 6000], "band") * np.exp(-tt(.035) * 120), 3) * 1.6,
    "exito": lambda: sum(np.pad(pluck(m, .5) * .5, (int(i * .07 * SR), int((3 - i) * .07 * SR))) for i, m in enumerate((76, 80, 83, 88))),
    "rebobina": lambda: (tono(300, 2600, .4, sierra) * (.5 + .5 * np.sin(2 * np.pi * 38 * tt(.4))) * .35 + fil(ruido(.4), 3000, "high") * .3),
    "cinta": lambda: tono(2000, 500, .4, sierra) * (.5 + .5 * np.sin(2 * np.pi * 30 * tt(.4))) * .28, "barrido": lambda: barrido(.36), "barrido2": lambda: barrido(.6, False),
    "pasos": lambda: np.concatenate([np.pad(tono(210, 120, .04) * np.exp(-tt(.04) * 40), (0, int(.025 * SR))) for _ in range(6)]) * 1.2,
    "msj": lambda: np.concatenate([pluck(84, .07), pluck(91, .2)]) * .8, "msj2": lambda: tono(700, 1300, .1) * np.exp(-tt(.1) * 18),
    "teclas": lambda: np.concatenate([np.pad(ruido(.01) * np.exp(-tt(.01) * 350), (0, int(.055 * SR))) for _ in range(7)]),
    "grito": lambda: voz(430, 620, .75, A, A, .035), "pena": lambda: np.concatenate([voz(330, 300, .2, O, U), voz(270, 170, .42, O, U)]), "yuju": lambda: np.concatenate([voz(330, 420, .14, I, U), voz(430, 700, .32, U, U, .02)]),
    "sintonia": lambda: sum(np.pad(acorde(a, .5) * 1.2 + pluck(m, .5) * .5, (int(i * .1 * SR), int((9 - i) * .1 * SR))) for i, a, m in ((0, (64, 67, 71), 88), (1, (64, 67, 71), 88), (2, (64, 67, 71), 88), (4, (67, 71, 76), 91), (6, (71, 76, 79), 95))),
    "coro": lambda: sum(voz(nota(m), nota(m), 2.2, A, A, .008) for m in (60, 64, 67, 72)) * .3 * np.sin(np.pi * tt(2.2) / 2.2) ** .6,
    "puerta": lambda: tono(240, 520, .5, sierra) * (.5 + .5 * np.sin(2 * np.pi * 24 * tt(.5))) * .22,
    "grillos": lambda: np.sin(2 * np.pi * 4300 * tt(1.1)) * (np.sin(2 * np.pi * 28 * tt(1.1)) > 0) * ((tt(1.1) % .55) < .26) * .3,
    "risa": lambda: np.concatenate([np.pad(voz(520 - 22 * i, 400 - 18 * i, .12, A, A), (0, int(.05 * SR))) for i in range(8)]),
    "moscas": lambda: tono(210, 235, .95, sierra) * (.6 + .4 * np.sin(2 * np.pi * 5 * tt(.95))) * .2,
}
for t, n, v in T["fx"]:
    s = FX[n](); pon(efe, s, t, v * .5, {"msj": -.35, "msj2": .35, "tic": -.2, "tac": .2}.get(n, 0))
    if n in ("golpe", "exito", "grito", "error"): i, m = int(t * SR), int(.35 * SR); duck[i:i + m] = np.minimum(duck[i:i + m], np.linspace(.45, 1, m))
# --- música: mi menor, cuatro compases ---
raices, acs = [40, 36, 43, 38], [(64, 67, 71), (60, 64, 67), (62, 67, 71), (62, 66, 69)]; mel = [76, 0, 79, 76, 83, 0, 81, 79]
for a, z, modo in T["musica"]:
    for i in range(a, z):
        t, c = i * B, (i // 4) % 4; q = raices[c]; ult = i == z - 1
        if modo == "tension":
            pon(mus, bajo(40, B * .45), t, .28 + .03 * i); pon(mus, bajo(40, B * .45), t + B / 2, .2 + .03 * i)
            if i % 2 == 0: pon(mus, bombo(), t, .55)
            continue
        if modo == "nada": continue
        if modo == "chat":
            pon(mus, bajo(q, B * .8), t, .3); pon(mus, charles(), t + B / 2, .22); pon(mus, pluck(acs[c][i % 3] + 12), t + B / 2, .12, .3)
            if i % 2 == 0: pon(mus, bombo(), t, .6)
            continue
        if modo == "roto": pon(mus, bombo(), t, .8); pon(mus, bajo(q, B * .4), t, .3); continue
        pon(mus, bombo(), t, .85); duck_i = int(t * SR); pon(mus, charles(.04), t, .16, -.3); pon(mus, charles(.09), t + B / 2, .3, .2); pon(mus, charles(.03), t + B * .75, .14, .3)
        if i % 2: pon(mus, palma(), t, .55)
        for h, dd in ((0, 0), (.5, 12), (.75, 0)): pon(mus, bajo(q + dd, B * .24 if h else B * .42), t + h * B, .36)
        pon(mus, acorde(acs[c], .26), t + B / 2, .3, -.25)
        if modo == "lleno":
            for h in (0, .5):
                m = mel[(2 * i + int(h * 2)) % 8]
                if m: pon(mus, pluck(m), t + h * B, .2, .25); pon(mus, pluck(m), t + h * B + .3, .07, -.5)
        if ult: [pon(mus, palma(), t + h * B, .25 + .3 * h) for h in (.5, .75)]
mix = mus * duck[:, None] * .9 + efe * 1.15
# El eco que sobra al final entra al principio: el bucle no se corta
cola = mix[N:N + SR // 2]; mix = mix[:N]; mix[: len(cola)] += cola * .6
mix = np.tanh(mix * 1.1); mix *= .56 / np.abs(mix).max()
with wave.open(f"{dest}/audio.wav", "wb") as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype("<i2").tobytes())
print(f"audio {N / SR:.1f} s, {len(T['fx'])} efectos")
