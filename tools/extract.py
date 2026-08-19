#!/usr/bin/env python3
"""Extract sprites from the design mockup by flooding tile/panel backgrounds."""
from collections import deque
from pathlib import Path
from PIL import Image

SRC = Path("/home/ubuntu/logs/2026/08/19/20260819T180001Z_design/game_design.png")
OUT = Path("/home/ubuntu/threejs_clockworkgardendefense/assets")


def flood_bg(im, is_bg, pad=4):
    w, h = im.size
    px = im.load()
    vis = bytearray(w * h)
    q = deque()
    for x in range(w):
        q.append((x, 0))
        q.append((x, h - 1))
    for y in range(h):
        q.append((0, y))
        q.append((w - 1, y))
    while q:
        x, y = q.popleft()
        i = y * w + x
        if vis[i]:
            continue
        vis[i] = 1
        r, g, b, a = px[x, y]
        if a < 8 or not is_bg(r, g, b):
            continue
        px[x, y] = (0, 0, 0, 0)
        if x + 1 < w:
            q.append((x + 1, y))
        if x > 0:
            q.append((x - 1, y))
        if y + 1 < h:
            q.append((x, y + 1))
        if y > 0:
            q.append((x, y - 1))
    # second pass: kill leftover bg-ish pixels near transparent
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if is_bg(r, g, b):
                # only if a neighbor is already transparent
                edge = False
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0:
                        edge = True
                        break
                if edge:
                    px[x, y] = (0, 0, 0, 0)
    bbox = im.getbbox()
    if bbox:
        l, t, r, b = bbox
        l = max(0, l - pad)
        t = max(0, t - pad)
        r = min(w, r + pad)
        b = min(h, b + pad)
        im = im.crop((l, t, r, b))
    return im


def is_tile(r, g, b):
    # dark slate floor
    if r < 55 and g < 60 and b < 70 and abs(r - g) < 18 and abs(g - b) < 22:
        return True
    # gold diamond tiles (not the brighter gold of objects if very saturated)
    if 140 < r < 240 and 90 < g < 200 and b < 110 and r > g >= b and (r - b) > 50:
        # keep very bright gold object cores
        if r > 230 and g > 200:
            return False
        return True
    # green garden tiles
    if r < 90 and 40 < g < 170 and b < 90 and g > r + 10:
        return True
    # water / teal canal
    if r < 90 and 50 < g < 190 and 90 < b < 230 and b > r + 20:
        return True
    # cyan dashed canal marks
    if 40 < r < 120 and 140 < g < 230 and 160 < b < 240:
        return True
    return False


def is_panel(r, g, b):
    # dark navy HUD panels
    if r < 40 and g < 50 and b < 60:
        return True
    # tile peeking around HUD
    return is_tile(r, g, b)


def extract(box, dest, bgfn, pad=6):
    im = Image.open(SRC).convert("RGBA").crop(box)
    im = flood_bg(im, bgfn, pad=pad)
    dest.parent.mkdir(parents=True, exist_ok=True)
    im.save(dest)
    print(f"extract {dest.name} {im.size} bbox_ok={im.getbbox() is not None}")


def main():
    extract((1474, 158, 1654, 336), OUT / "sprites" / "flower_gold.png", is_tile)
    extract((1668, 298, 1810, 444), OUT / "sprites" / "flower_magenta.png", is_tile)
    extract((78, 248, 248, 424), OUT / "sprites" / "flower_red.png", is_tile)
    extract((1594, 798, 1770, 980), OUT / "sprites" / "flower_teal.png", is_tile)
    extract((28, 778, 220, 972), OUT / "sprites" / "flower_gold_bl.png", is_tile)
    extract((18, 16, 128, 150), OUT / "ui" / "gear_portrait.png", is_panel, pad=2)
    extract((548, 900, 718, 1054), OUT / "ui" / "hourglass.png", is_panel, pad=2)
    extract((1690, 860, 1910, 1070), OUT / "ui" / "radar_bezel.png", is_panel, pad=2)
    extract((580, 180, 860, 458), OUT / "sprites" / "_extract_seedling.png", is_tile)
    extract((540, 468, 760, 618), OUT / "sprites" / "_extract_player.png", is_tile)
    extract((1088, 330, 1354, 556), OUT / "sprites" / "_extract_boss.png", is_tile)
    extract((1328, 168, 1478, 330), OUT / "sprites" / "_extract_drone.png", is_tile)
    extract((368, 508, 520, 678), OUT / "sprites" / "_extract_turret.png", is_tile)
    extract((420, 610, 610, 770), OUT / "sprites" / "_extract_echo.png", is_tile)
    extract((930, 568, 1150, 738), OUT / "sprites" / "_extract_bramble.png", is_tile)
    # HUD panel crops as visual reference (keep opaque)
    src = Image.open(SRC)
    (OUT / "ui").mkdir(parents=True, exist_ok=True)
    src.crop((8, 8, 430, 168)).save(OUT / "ui" / "_ref_hud_tl.png")
    src.crop((500, 4, 1420, 92)).save(OUT / "ui" / "_ref_hud_tc.png")
    src.crop((1480, 6, 1910, 140)).save(OUT / "ui" / "_ref_hud_tr.png")
    src.crop((8, 900, 520, 1074)).save(OUT / "ui" / "_ref_hud_bl.png")
    src.crop((530, 880, 1400, 1074)).save(OUT / "ui" / "_ref_hud_bc.png")


if __name__ == "__main__":
    main()
