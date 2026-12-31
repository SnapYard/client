"""Tileable detail maps: the fine wear that makes plastic read as plastic, water ripples, and the grain of sandstone."""
import os
import bpy
import numpy as np

N = 512
rng = np.random.default_rng(3)
fx, fy = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N); F = np.hypot(fx, fy)
def noise(lo, hi, p=1.0):
    s = np.fft.fft2(rng.standard_normal((N, N))); f = np.where((F >= lo) & (F <= hi), 1 / np.maximum(F, 1) ** p, 0)
    v = np.real(np.fft.ifft2(s * f)); return v / v.std()
def normal(h, strength):
    dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    l = np.sqrt(dx ** 2 + dy ** 2 + 1); return -dx / l * .5 + .5, -dy / l * .5 + .5
def save(out, name, r, g, b, quality=100):
    im = bpy.data.images.new(name, N, N, alpha=False, float_buffer=False); im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.stack([r, g, b, np.ones_like(r)], -1).clip(0, 1).astype(np.float32).ravel())
    s = bpy.context.scene.render.image_settings
    s.file_format = 'WEBP'; s.color_mode = 'RGB'; s.quality = quality
    im.save_render(os.path.join(out, name + '.webp'))
def build(out):
    scratch = np.zeros((N, N))
    for _ in range(150):
        x, y, a, l, c = rng.random() * N, rng.random() * N, rng.random() * np.pi, 15 + rng.random() * 110, (rng.random() - .5) * .012
        s = np.arange(0, l, .5); ang = a + c * s; px, py = (x + np.cumsum(np.cos(ang)) * .5).astype(int) % N, (y + np.cumsum(np.sin(ang)) * .5).astype(int) % N
        scratch[py, px] = np.maximum(scratch[py, px], (.3 + .7 * rng.random()) * np.sin(np.pi * s / l))
    smudge = np.clip(noise(2, 14, 1.4) * .5, -1, 1.4); grain = noise(60, 250, .6)
    nx, ny = normal(noise(3, 10, 1.5) * .9 + grain * .012 - scratch * .35, .11)
    save(out, 'plastic', nx, ny, .5 + smudge * .16 + scratch * .3 + grain * .03)
    h = noise(3, 60, 1.75); nx, ny = normal(h, .9); save(out, 'water', nx, ny, .5 + h * .16)
    stone(out)


def stone(out):
    """Sandstone from arm's length, some two meters of it: flakes that have come off, sand, pits, stains, a few seams where one layer lies on
    the next, and hairline cracks. No fine lines side by side: those are what tells timber. Up in the picture is up in the rock. Red and
    green are which way it leans, blue is how light it is."""
    global rng
    rng = np.random.default_rng(11)
    y, x = np.mgrid[0:N, 0:N].astype(float)
    swell, sand, fleck, stain = noise(2, 6, 1.2), noise(40, 200, .3), noise(12, 40, .7), noise(2, 11, .9)
    # Flakes: each a face of its own, that leans a little its own way. They are wider than high, for the stone parts along its layers.
    u, v = x + 9 * noise(3, 20, 1), y + 7 * noise(3, 20, 1); near, second, flake = np.full((N, N), 1e9), np.full((N, N), 1e9), np.zeros((N, N))
    for _ in range(74):
        dx, dy = (u - rng.random() * N + N / 2) % N - N / 2, (v - rng.random() * N + N / 2) % N - N / 2; d = np.hypot(dx / 1.6, dy)
        own = rng.normal() * .55 + (dx * rng.normal() / 1.6 + dy * rng.normal()) * .021
        second = np.where(d < near, near, np.minimum(second, d)); flake = np.where(d < near, own, flake); near = np.minimum(near, d)
    chip = np.exp(-((second - near) / 2.2) ** 2) * np.clip(noise(2, 9, 1) * .8, 0, 1)
    pits = np.zeros((N, N))
    for _ in range(420):
        r = 1.1 + 4.4 * rng.random() ** 4; dx, dy = ((x - rng.random() * N + N / 2) % N - N / 2) / 1.3, (y - rng.random() * N + N / 2) % N - N / 2
        pits = np.maximum(pits, (.35 + .65 * rng.random()) * np.exp(-((dx * dx + dy * dy) / (r * r)) ** 1.5))
    seam = np.zeros((N, N))
    for at, off in ((.13, 0), (.46, 3), (.71, 1)):
        there = np.clip(np.roll(stain, off * 97, 1) * 1.3 - .1, 0, 1); d = (y - at * N + 3.5 * np.roll(swell, off * 61, 1) + 1.2 * fleck) / (1.5 + .8 * np.roll(swell, 40, 1).clip(0))
        seam = np.maximum(seam, there * np.exp(-d * d))
    crack = np.zeros((N, N))
    for _ in range(9):
        a, px, py = (rng.random() - .5) * 1.1 + (np.pi / 2 if rng.random() < .6 else 0), rng.random() * N, rng.random() * N
        long = int(60 + 130 * rng.random())
        for k in range(long):
            a += rng.normal() * .2; px += np.cos(a); py += np.sin(a)
            crack[int(py) % N, int(px) % N] = np.sin(np.pi * k / long) ** .5
    crack = np.maximum(crack, .45 * np.maximum(np.roll(crack, 1, 1), np.roll(crack, 1, 0)))
    nx, ny = normal(1.5 * swell + 1.5 * flake + .28 * fleck + .2 * sand - 1.6 * pits - 1.3 * seam - .5 * crack - .5 * chip, .55)
    save(out, 'stone', nx, ny, .5 + .06 * stain + .05 * flake + .045 * fleck + .07 * sand - .24 * pits - .16 * seam - .12 * crack - .06 * chip, 93)
