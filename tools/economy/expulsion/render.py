"""Re-render the two silent, single-play prologue GIFs. See README.md."""
from functools import lru_cache
from math import cos, sin, pi
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.cluster.vq import kmeans2
from scipy.ndimage import map_coordinates

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[2] / "public/assets"
UI = ASSETS / "economy/ui"
HEROES = ASSETS / "heroes/lunar-v1"
SIZE = (480, 854)
FRAMES = 110
STEP = 80
GOLD = (255, 191, 64)
ICE = (77, 247, 241)


def load(path, size=None):
    with Image.open(path) as src:
        im = src.convert("RGBA")
        im.info.clear()
    return im.resize(size, Image.Resampling.LANCZOS) if size else im


HALL = load(HERE / "hall.webp", SIZE)
STEPS = load(UI / "guild-entry.webp", SIZE)
INSIDE = HALL.crop((151, 92, 329, 401)).resize((112, 161)).filter(ImageFilter.GaussianBlur(2.5))
SEAL = load(HERE / "badge.webp")
SEAL = SEAL.crop(SEAL.getbbox())
SHEET = load(HERE / "master.webp")
POSES = []
for x, width in ((0, 301), (320, 365), (702, 384)):
    # Keep each pose on its own transparent register, not its neighbour's hat.
    key = Image.new("RGBA", (384, 340))
    key.paste(SHEET.crop((x, 0, x + width, 340)), (0, 0))
    POSES.append(key)


def phase(i, start, end):
    return min(1., max(0., (i - start) / (end - start)))


def ease(i, start, end):
    x = phase(i, start, end)
    return x * x * (3 - 2 * x)


def stamp(frame, image, x, y):
    frame.alpha_composite(image, (round(x - image.width / 2), round(y - image.height / 2)))


def glow(frame, x, y, radius, color, strength=1., aspect=1.):
    if strength <= 0 or radius <= 0:
        return
    r = round(radius)
    q = max(1, round(r * aspect))
    yy, xx = np.ogrid[-q:q + 1, -r:r + 1]
    lum = np.maximum(0, 1 - np.sqrt((xx / r) ** 2 + (yy / q) ** 2)) ** 2
    mask = Image.fromarray((lum * min(strength, 1.) * 255).astype("uint8"))
    frame.paste((*color, 255), (round(x) - r, round(y) - q, round(x) + r + 1, round(y) + q + 1), mask)


def star(frame, x, y, size, color=GOLD):
    if size < 1:
        return
    glow(frame, x, y, size * 2, color, .86)
    pts = [(x + a * size, y + b * size) for a, b in
           [(0, -1), (.12, -.16), (.68, 0), (.12, .16), (0, 1), (-.12, .16), (-.68, 0), (-.12, -.16)]]
    ImageDraw.Draw(frame).polygon(pts, fill=(255, 255, 218))


def warp(image, y, x):
    # Premultiplied alpha prevents dark outlines around the moving hat.
    src = np.asarray(image.convert("RGBa"))
    rgba = [map_coordinates(plane, (y, x), order=1, mode="constant") for plane in src.transpose(2, 0, 1)]
    return Image.fromarray(np.stack(rgba, axis=2), "RGBa").convert("RGBA")


def master_pose(k, fraction):
    """Raise the right arm, then throw the left hand up and point to the exit."""
    if fraction <= 0:
        return POSES[k]
    if fraction >= 1:
        return POSES[k + 1]
    result = POSES[k].copy()
    arm = POSES[k + 1].copy()
    if k == 0:
        # Pivot the open hand at the shoulder; keep the coat below the cuff.
        arm.paste(0, (0, 0, 384, 194))
        arm.paste(0, (0, 0, 196, 340))
        arm = arm.rotate(-65 * (1 - fraction), Image.Resampling.BICUBIC, center=(211, 221))
        result.paste(0, (237, 229, 384, 340))
        arm.paste(0, (0, 0, 213, 340))
        result.alpha_composite(arm)
    else:
        # The palm enters from below the lectern. Follow with the opposite index.
        mask = Image.new("L", arm.size)
        ImageDraw.Draw(mask).polygon([(18, 163), (21, 160), (25, 161), (33, 164), (34, 178),
                                     (38, 169), (41, 167), (46, 169), (45, 193), (56, 178),
                                     (62, 176), (66, 180), (57, 204), (79, 221), (105, 225),
                                     (128, 267), (119, 340), (0, 340), (0, 219), (26, 202),
                                     (19, 185)], 255)
        forearm = Image.new("RGBA", arm.size)
        forearm.paste(arm, mask=mask)
        forearm = forearm.rotate(14 * (1 - fraction), Image.Resampling.BICUBIC, center=(47, 206))
        robe = Image.new("L", arm.size)
        ImageDraw.Draw(robe).ellipse((61, 269, 156, 365), 255)
        result.paste(arm, mask=robe.filter(ImageFilter.GaussianBlur(6)))
        result.alpha_composite(forearm, (round(45 * (1 - fraction)), round(127 * (1 - fraction))))
        if fraction > .4:
            result.paste(arm.crop((223, 195, 384, 340)), (223, 195))
    return result


@lru_cache(maxsize=FRAMES)
def tribunal(i):
    frame = HALL.copy()
    # Onlookers lean in, then recoil at the pronouncement.
    shift = ease(i, 18, 26) - 1.8 * ease(i, 46, 52) + .9 * ease(i, 54, 60)
    for x, y, side in [(41, 267, 1), (80, 246, 1), (104, 286, 1), (388, 245, -1), (436, 286, -1)]:
        region = HALL.crop((x - 37, y - 44, x + 37, y + 44))
        alpha = Image.new("L", region.size)
        ImageDraw.Draw(alpha).ellipse((5, 6, 69, 82), 255)
        alpha = alpha.filter(ImageFilter.GaussianBlur(6))
        region = region.rotate(-side * shift * 4, Image.Resampling.BICUBIC,
                               center=(37, 76), translate=(0, round(shift)))
        region.putalpha(alpha)
        stamp(frame, region, x, y)

    for k in range(25):
        x = 25 + ((k * 121) % 432) + 10 * sin(k + i / 13)
        y = 132 + (k * 77 - i * .87) % 365
        strength = max(0., sin(k * 13.5 + i / 7))
        glow(frame, x, y, 4, GOLD, .8 * strength)
        if strength > .85:
            star(frame, x, y, 1.3 + k % 3)
    for x in (24, 453):
        glow(frame, x, 172, 37, GOLD, .25 + .16 * sin(x + i * .46))

    pose = master_pose(0, ease(i, 17, 25)) if i < 45 else master_pose(1, ease(i, 45, 50))
    # Alternate mouth keys only during the two spoken lines.
    speech = 1 if i in (2, 3, 5, 6, 7, 11, 12, 14, 17, 18, 19, 20, 23, 24, 49, 50, 51, 53, 56, 57, 59, 60) else 0
    pose = pose.copy()
    pose.paste(POSES[2 if speech else 0].crop((147, 143, 191, 185)), (147, 143))
    pose = pose.resize((246, 218), Image.Resampling.LANCZOS)
    rise = round(2 * ease(i, 17, 25) + 3 * ease(i, 45, 50) - 2 * ease(i, 50, 57))
    # Hide the lower cloak behind the curved lip of the rostrum.
    top = 88 - rise
    frame.alpha_composite(pose, (136, top))
    edge = Image.new("L", frame.size)
    ImageDraw.Draw(edge).polygon([(129, 310), (154, 304), (203, 294), (278, 294),
                                  (324, 302), (350, 310), (407, 310), (407, 327), (117, 327)], 255)
    frame.paste(HALL, mask=edge)
    return frame


def hero_frames(hero):
    stem = "hero" if hero == "witch" else "warlock"
    result = {"mouth": 116 if hero == "witch" else 117}
    for direction in ("up", "side", "down"):
        sheet = load(HEROES / f"{stem}_walk_{direction}.png")
        result[direction] = [sheet.crop((x * 166, 0, x * 166 + 166, 240)) for x in range(8)]
        result[direction].append(load(HEROES / f"{stem}_{direction}.webp"))
    return result


def actor(frame, hero, view, step, x, y, h, bow=0., sorrow=0.):
    sprite = hero[view][step]
    if sorrow or bow:
        yy, xx = np.mgrid[:240, :166].astype(float)
        # Pitch the head and soften the smile during the exit, lifting it at the last spark.
        mx = xx - 84.5 - round(.66 * sin(step * pi / 4))
        yy -= bow * (7.5 - mx * .047) * np.clip((196 - yy) / 80, 0, 1)
        my = yy - hero["mouth"] + round(4 * abs(sin(step * pi / 4)))
        lips = np.clip(1 - (my / 4.5) ** 2, 0, 1) * np.clip(2 - (mx / 5.) ** 2, 0, 1)
        yy += sorrow * lips * (.85 - np.minimum(3.2, .12 * mx ** 2))
        sprite = warp(sprite, yy, xx)
    w = round(h * 166 / 240)
    h = round(h)
    glow(frame, x, y, w * .57, (30, 10, 23), .95, .18)
    sprite = sprite.resize((w, h), Image.Resampling.LANCZOS)
    frame.alpha_composite(sprite, (round(x - w / 2), round(y - h + h * .015)))


def badge_path(i, x, y):
    t = ease(i, 25, 39)
    return x + (339 - x) * t + 62 * sin(pi * t), y + (194 - y) * t - 40 * sin(pi * t)


def confiscate(frame, i, x, y, h):
    if i > 54:
        return
    y -= h * .25
    t = ease(i, 25, 39)
    u = ease(i, 44, 49)
    scale = h / 8 + 14 * t + 22 * sin(pi * t)
    cx, cy = badge_path(i, x, y)
    cy += 34 * u + 2 * sin(i * .6)
    if 25 < i < 44:
        for j in range(1, 21):
            tx, ty = badge_path(max(25, i - j / 3), x, y)
            star(frame, tx + sin(i + j * 2) * j * .6, ty + j, (1 - j / 21) * 5)
    glow(frame, cx, cy, 27 + 45 * t, GOLD, (.24 + .62 * ease(i, 20, 26)) * (1 - ease(i, 49, 54)))
    if u < 1:
        sh = max(1, round(scale * (1 - u)))
        sw = max(1, round(sh * SEAL.width / SEAL.height * (.32 + .68 * abs(cos(2 * pi * t)))))
        medal = SEAL.resize((sw, sh), Image.Resampling.LANCZOS)
        stamp(frame, medal.rotate(16 * sin(pi * 3 * t), Image.Resampling.BICUBIC, expand=True), cx, cy)
    star(frame, cx + 9 * (1 - u), cy - 9 * (1 - u),
         12 * sin(pi * phase(i, 20, 27)) + 21 * sin(pi * phase(i, 43, 52)))
    if 46 <= i <= 54:
        r = (i - 46) * 7
        for k in range(12):
            star(frame, cx + r * cos(k * 2.4), cy + r * sin(k * 2.4), 6 * (1 - r / 56))


def hearing(hero, i):
    frame = tribunal(i).copy()
    approach = .72 * phase(i, 0, 20) + .28 * ease(i, 0, 20)
    leave = phase(i, 67, 75)
    x, y, h = 244 - approach * 11 + 10 * leave, 649 - approach * 127 + leave * 84, 273 - 80 * approach + 48 * leave
    view = "up" if i < 64 else "side" if i < 68 else "down"
    step = (i + 4) % 8 if i < 20 or i > 63 else 8
    bow = ease(i, 48, 55) - ease(i, 61, 65) + .6 * leave
    actor(frame, hero, view, step, x, y, h, bow, float(i > 67))
    confiscate(frame, i, x, y, h)
    return frame


def doors(frame, i):
    # The leaf pair is hinged on the outer jambs. The hall is visible between them.
    open_amount = .85 * (1 - ease(i, 82, 91)) + .05 * sin(pi * phase(i, 91, 94))
    if open_amount > 0:
        frame.alpha_composite(INSIDE, (184, 153))
        width = round(56 * (1 - open_amount))
        for x in (184, 240):
            panel = STEPS.crop((x, 153, x + 56, 314)).resize((width, 161), Image.Resampling.LANCZOS)
            frame.alpha_composite(panel, (184 if x == 184 else 296 - width, 153))
        glow(frame, 240, 249, 118, GOLD, .55 * open_amount)
        glow(frame, 240, 319, 135, GOLD, .75 * open_amount, .27)
    for x in (71, 410):
        glow(frame, x, 225, 40, GOLD, .2 + .17 * sin(x + i * .7))


def autumn(frame, i):
    # A gust dislodges leaves at the impact. Each leaf turns on its own axis.
    for k in range(12):
        t = i - 75
        turn = sin(t / 4 + k)
        vx = .4 * t + 66 * ease(i, 89, 105)
        x = 29 + (k * 109 % 432) + sin(k + t / 8) * 19 + vx * (1 if k % 2 else -1)
        y = 48 + (k * 211 % 394) + (2 + k % 4) * t
        # Leave the face clear without popping particles out of existence.
        x -= {1: 55, 5: 84}.get(k, 0)
        r = (6 + k % 5) * (.8 + .2 * turn)
        leaf = Image.new("RGBA", (30, 30))
        draw = ImageDraw.Draw(leaf)
        colors = [(208, 91, 26), (223, 128, 27), (185, 49, 34)]
        pts = [(15 + a * r, 15 + b * r * turn) for a, b in
               [(-1, .2), (-.4, -.16), (-.48, -.6), (.1, -.4), (.57, -.52), (.6, -.2),
                (1, 0), (.5, .15), (.48, .5), (0, .34), (-.55, .6), (-.49, .28)]]
        draw.polygon(pts, colors[k % 3])
        draw.line((6, 16, 21, 14), (242, 162, 46))
        stamp(frame, leaf.rotate(k * 55 + t * 7, Image.Resampling.BICUBIC), x, y)


def exit_scene(hero, i):
    frame = STEPS.copy()
    doors(frame, i)
    progress = .8 * phase(i, 75, 100) + .2 * ease(i, 75, 100)
    x, y, h = 240 - 11 * progress, 316 + 208 * progress, 132 + 107 * progress
    lift = ease(i, 97, 106)
    actor(frame, hero, "down", ((i - 75) % 8 if i < 100 else 8), x, y, h, 1 - lift, 1 - lift)
    autumn(frame, i)
    if i >= 97:
        # Even without the guild's seal, the staff still answers.
        cx, cy = x + .17 * h, y - h * .46
        glow(frame, cx, cy, 44, ICE, lift * .67)
        star(frame, cx, cy, 13 * sin(pi * phase(i, 97, 109)), ICE)
        for k in range(8):
            age = phase(i, 97 + k, 111 + k)
            star(frame, cx + 34 * sin(age * 5 + k * 1.7) * age, cy - 69 * age, 4 * sin(pi * age), ICE)
    return frame


def palette_for(samples):
    # Compress the range of frequencies: dark pavement must not crowd out the
    # fair skin, cyan crystal and luminous yellow on a relatively tiny medallion.
    points = np.concatenate([np.asarray(img)[::3, ::3].reshape(-1, 3) for img in samples])
    colors, counts = np.unique(points // 8, axis=0, return_counts=True)
    colors = colors.astype(np.float32) * 8 + 3.5
    weights = counts ** .6
    rng = np.random.default_rng(42)
    selected = rng.choice(len(colors), 20000, p=weights / weights.sum())
    centers, _ = kmeans2(colors[selected], 244, iter=10, minit="++", seed=103)
    jewels = [(8, 77, 89), (12, 134, 133), (16, 189, 181), (121, 253, 247),
              ICE, (255, 253, 218), (255, 247, 215), (255, 236, 180),
              (255, 218, 172), (255, 202, 155), (237, 186, 138)]
    palette = Image.new("P", (1, 1))
    palette.putpalette(np.vstack((centers, jewels)).round().astype(np.uint8).ravel().tolist())
    return palette


# Still grain breaks up colour bands on the stone steps without a fresh
# noise field flashing on every frame, which would also defeat GIF deltas.
GRAIN = np.random.default_rng(42).integers(-4, 5, SIZE[::-1] + (1,), dtype=np.int16)


def render(hero_id):
    hero = hero_frames(hero_id)
    shots = []
    for span, scene in [(range(75), hearing), (range(75, FRAMES), exit_scene)]:
        # A stable palette per shot lets GIF store just the changing pixels.
        palette = palette_for([scene(hero, i).convert("RGB") for i in span[::7]])
        for i in span:
            rgb = scene(hero, i).convert("RGB")
            if scene is exit_scene:
                rgb = Image.fromarray(np.clip(np.asarray(rgb) + GRAIN, 0, 255).astype("uint8"))
            shots.append(rgb.quantize(palette=palette, dither=Image.Dither.NONE))
    out = UI / f"expulsion-{hero_id}.gif"
    pending = out.with_suffix(".tmp")
    shots[0].save(pending, "GIF", save_all=True, append_images=shots[1:], duration=STEP, optimize=True, disposal=1)
    with Image.open(pending) as movie:
        assert movie.size == SIZE and movie.n_frames == FRAMES and "loop" not in movie.info
        for i in range(FRAMES):
            movie.seek(i)
            movie.load()
            assert movie.info["duration"] == STEP
    pending.replace(out)
    print(f"{out.name}: {FRAMES} frames, {FRAMES * STEP} ms, {out.stat().st_size:,} bytes")


if __name__ == "__main__":
    for key in ["witch", "warlock"]:
        render(key)
