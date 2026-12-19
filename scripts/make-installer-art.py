#!/usr/bin/env python3
"""Draw the installer artwork of Beatra Desktop into src-tauri/installer/.

The pictures are made from the app icon (src-tauri/icons/app-icon.png) and the
brand colours of src/styles/app.css, and the results are committed: run this
again only when the icon or the colours change.

  NSIS (setup.exe)   nsis-header.bmp    150x57   white, icon + wordmark, sits
                                                 left in the white page header
                     nsis-sidebar.bmp   164x314  dark, on the welcome and
                                                 finish pages
  WiX (.msi)         wix-banner.bmp     493x58   white: WiX writes the page
                                                 title on its left, art right
                     wix-dialog.bmp     493x312  dark art in the left 164 px,
                                                 white where WiX writes text
  DMG (macOS)        dmg-background.png 660x400  app at (180,170), Applications
                                                 at (480,170), arrow between

Text is the product name only, so the pictures suit every installer language.
Needs Python 3 and Pillow; uses a macOS system font (falls back to Helvetica).

Usage: python3 scripts/make-installer-art.py
"""
from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ICON = ROOT / "src-tauri" / "icons" / "app-icon.png"
OUT = ROOT / "src-tauri" / "installer"

# Brand colours (src/styles/app.css) and the icon's own gradient ends.
BG = (0x1E, 0x1E, 0x1E)          # --bg
BG_DEEP = (0x12, 0x12, 0x14)
ACCENT = (0x1F, 0x72, 0xFE)      # --accent
ACCENT_TEXT = (0x5A, 0xA2, 0xFF) # --accent-text
ICON_TOP = (0x16, 0x3A, 0xA8)    # top of the icon's blue gradient
INK = (0x1E, 0x1E, 0x1E)         # wordmark on white
WHITE = (0xFF, 0xFF, 0xFF)
# Finder writes icon names in black (light mode) or white (dark mode) and we
# cannot choose: the plates under the names have a luminance near 0.2, which
# keeps both readable (about 5:1 with black, 4:1 with white).
LABEL_PLATE = (0x6E, 0x7D, 0x9B)

SS = 4  # supersampling factor for shapes and text

FONT_CANDIDATES = [
    "/System/Library/Fonts/SFNS.ttf",
    "/System/Library/Fonts/Helvetica.ttc",
]


def font(size: int, weight: str = "Semibold") -> ImageFont.FreeTypeFont:
    for path in FONT_CANDIDATES:
        try:
            f = ImageFont.truetype(path, size)
        except OSError:
            continue
        try:
            f.set_variation_by_name(weight)
        except (OSError, ValueError):
            pass  # not a variable font
        return f
    raise SystemExit("no usable system font found")


def mix(a, b, t: float):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def vertical_gradient(size, top, bottom) -> Image.Image:
    w, h = size
    ramp = Image.linear_gradient("L").resize((1, h), Image.BICUBIC)
    a = Image.new("RGB", (1, h), top)
    b = Image.new("RGB", (1, h), bottom)
    return Image.composite(b, a, ramp).resize((w, h), Image.NEAREST)


def radial_glow(base: Image.Image, center, radius, color, strength: float):
    """Lighten base towards color in a soft circle."""
    w, h = base.size
    g = Image.radial_gradient("L")  # 256x256, 0 at the centre, 255 at r=128
    g = g.resize((radius * 2, radius * 2), Image.BICUBIC)
    g = g.point(lambda v: round(255 * strength * max(0.0, 1 - v / 255) ** 2))
    mask = Image.new("L", (w, h), 0)
    mask.paste(g, (center[0] - radius, center[1] - radius))
    return Image.composite(Image.new("RGB", (w, h), color), base, mask)


def load_icon() -> Image.Image:
    """The icon's rounded square alone: macOS padding and drop shadow removed."""
    im = Image.open(ICON).convert("RGBA")
    r, g, b, a = im.split()
    # The shadow is black at low opacity; the square's own pixels are blue.
    blue = b.point(lambda v: 255 if v > 90 else 0)
    a = ImageChops.multiply(a, blue)
    im.putalpha(a)
    return im.crop(a.point(lambda v: 255 if v > 8 else 0).getbbox())


def icon_at(icon: Image.Image, size: int) -> Image.Image:
    return icon.resize((size, size), Image.LANCZOS)


def shadow(size, box, radius, blur, opacity) -> Image.Image:
    """An L mask of a blurred rounded rectangle, for a soft drop shadow."""
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rounded_rectangle(box, radius, fill=round(255 * opacity))
    return m.filter(ImageFilter.GaussianBlur(blur))


def paste_icon(canvas: Image.Image, icon: Image.Image, size: int, xy, shadow_on=True):
    x, y = xy
    if shadow_on:
        s = shadow(canvas.size, (x, y + max(1, size // 24), x + size, y + size + max(1, size // 24)),
                   size * 0.225, max(1, size / 14), 0.45)
        canvas.paste(Image.new("RGB", canvas.size, (0, 0, 0)), (0, 0), s)
    small = icon_at(icon, size)
    canvas.paste(small, (x, y), small)


def text_layer(size, text, px, weight, fill, anchor_xy, anchor="mm", tracking=0.0):
    """Text drawn at SS times the size, scaled down: returns (RGB, mask) at size."""
    w, h = size
    big = Image.new("L", (w * SS, h * SS), 0)
    d = ImageDraw.Draw(big)
    f = font(px * SS, weight)
    x, y = anchor_xy[0] * SS, anchor_xy[1] * SS
    if tracking:
        # letter by letter for a little extra spacing, all on one baseline
        widths = [d.textlength(c, font=f) for c in text]
        total = sum(widths) + tracking * SS * (len(text) - 1)
        if anchor[0] == "m":
            x -= total / 2
        elif anchor[0] == "r":
            x -= total
        left, top, right, bottom = d.textbbox((0, 0), text, font=f, anchor="ls")
        if anchor[1] == "t":
            y -= top
        elif anchor[1] == "m":
            y -= top / 2
        elif anchor[1] == "b":
            y -= bottom
        for c, cw in zip(text, widths):
            d.text((x, y), c, font=f, fill=255, anchor="ls")
            x += cw + tracking * SS
    else:
        d.text((x, y), text, font=f, fill=255, anchor=anchor)
    mask = big.resize((w, h), Image.LANCZOS)
    return Image.new("RGB", (w, h), fill), mask


def draw_text(canvas, *args, **kwargs):
    layer, mask = text_layer(canvas.size, *args, **kwargs)
    canvas.paste(layer, (0, 0), mask)


def bars_mask(size, box, heights, gap_ratio=0.45) -> Image.Image:
    """The icon's waveform motif: rounded bars in box, heights in 0..1."""
    w, h = size
    m = Image.new("L", (w * SS, h * SS), 0)
    d = ImageDraw.Draw(m)
    x0, y0, x1, y1 = (v * SS for v in box)
    n = len(heights)
    bw = (x1 - x0) / (n + (n - 1) * gap_ratio)
    cy = (y0 + y1) / 2
    for i, t in enumerate(heights):
        bx = x0 + i * bw * (1 + gap_ratio)
        bh = max(bw, (y1 - y0) * t)
        d.rounded_rectangle((bx, cy - bh / 2, bx + bw, cy + bh / 2), bw * 0.32, fill=255)
    return m.resize((w, h), Image.LANCZOS)


def save_bmp(im: Image.Image, name: str):
    im = im.convert("RGB")  # 24-bit, no alpha: what NSIS and WiX load
    im.info.clear()
    im.save(OUT / name, format="BMP")


def save_png(im: Image.Image, name: str):
    im = im.convert("RGB")
    im.info.clear()
    im.save(OUT / name, format="PNG", optimize=True)


# ---------------------------------------------------------------- pictures

def dark_panel(size, icon, logo, logo_cy, word_px, word_gap) -> Image.Image:
    """The dark brand panel shared by the NSIS sidebar and the WiX dialog."""
    w, h = size
    im = vertical_gradient(size, mix(ICON_TOP, BG_DEEP, 0.55), BG_DEEP)
    im = radial_glow(im, (w // 2, logo_cy), int(w * 0.95), ACCENT, 0.42)
    # a faint waveform low on the panel, echoing the icon
    heights = [0.30, 0.52, 0.78, 0.60, 1.00, 0.68, 0.42, 0.85, 0.55, 0.34, 0.62, 0.40]
    band = bars_mask(size, (14, h - 74, w - 14, h - 22), heights)
    im.paste(Image.new("RGB", size, ACCENT_TEXT), (0, 0), band.point(lambda v: v * 22 // 255))
    paste_icon(im, icon, logo, ((w - logo) // 2, logo_cy - logo // 2))
    draw_text(im, "Beatra", word_px, "Semibold", WHITE,
              (w / 2, logo_cy + logo / 2 + word_gap), anchor="mt", tracking=0.4)
    return im


def nsis_sidebar(icon):
    save_bmp(dark_panel((164, 314), icon, logo=76, logo_cy=118, word_px=22, word_gap=16),
             "nsis-sidebar.bmp")


def nsis_header(icon):
    w, h = 150, 57
    im = Image.new("RGB", (w, h), WHITE)
    size = 36
    paste_icon(im, icon, size, (10, (h - size) // 2), shadow_on=False)
    draw_text(im, "Beatra", 19, "Semibold", INK, (10 + size + 9, h / 2 + 0.5), anchor="lm")
    save_bmp(im, "nsis-header.bmp")


def wix_banner(icon):
    w, h = 493, 58
    im = Image.new("RGB", (w, h), WHITE)
    # WiX writes the title and description from x=20 to about x=410:
    # that stays white; a faint blue wash and the icon fill the last 80 px.
    ramp = Image.linear_gradient("L").rotate(90).resize((w - 400, h))  # 0 left .. 255 right
    wash = Image.new("L", (w, h), 0)
    wash.paste(ramp.point(lambda v: round(255 * (v / 255) ** 1.6)), (400, 0))
    im = Image.composite(Image.new("RGB", (w, h), mix(ACCENT, WHITE, 0.90)), im, wash)
    size = 38
    paste_icon(im, icon, size, (w - size - 12, (h - size) // 2), shadow_on=False)
    save_bmp(im, "wix-banner.bmp")


def wix_dialog(icon):
    w, h = 493, 312
    im = Image.new("RGB", (w, h), WHITE)
    # WiX lays the welcome and finish text over x >= 180 (135 dialog units):
    # the art stays in the left 164 px.
    im.paste(dark_panel((164, h), icon, logo=76, logo_cy=118, word_px=22, word_gap=16), (0, 0))
    save_bmp(im, "wix-dialog.bmp")


DMG_W, DMG_H = 660, 400
DMG_APP = (180, 170)
DMG_APPS = (480, 170)


def dmg_background():
    w, h = DMG_W, DMG_H
    im = vertical_gradient((w, h), mix(ICON_TOP, BG_DEEP, 0.62), BG_DEEP)
    im = radial_glow(im, (w // 2, 150), 360, ACCENT, 0.30)

    big = Image.new("L", (w * SS, h * SS), 0)
    d = ImageDraw.Draw(big)

    # soft pads under the two icons (Finder draws 128 px icons centred on them)
    pads = Image.new("L", (w * SS, h * SS), 0)
    pd = ImageDraw.Draw(pads)
    for cx, cy in (DMG_APP, DMG_APPS):
        pd.rounded_rectangle(((cx - 96) * SS, (cy - 88) * SS, (cx + 96) * SS, (cy + 104) * SS),
                             26 * SS, fill=255)
    pads = pads.resize((w, h), Image.LANCZOS)
    im.paste(Image.new("RGB", (w, h), WHITE), (0, 0), pads.point(lambda v: v * 14 // 255))

    # plates for the names Finder writes under the icons
    plates = Image.new("L", (w * SS, h * SS), 0)
    pl = ImageDraw.Draw(plates)
    for cx, cy in (DMG_APP, DMG_APPS):
        top = cy + 64 + 5
        pl.rounded_rectangle(((cx - 66) * SS, top * SS, (cx + 66) * SS, (top + 24) * SS),
                             12 * SS, fill=255)
    plates = plates.resize((w, h), Image.LANCZOS)
    im.paste(Image.new("RGB", (w, h), LABEL_PLATE), (0, 0), plates)

    # the arrow, from the app to Applications
    y = DMG_APP[1]
    x0, x1 = DMG_APP[0] + 96 + 18, DMG_APPS[0] - 96 - 18
    lw = 5
    d.rounded_rectangle((x0 * SS, (y - lw / 2) * SS, (x1 - 6) * SS, (y + lw / 2) * SS),
                        lw / 2 * SS, fill=255)
    head = 15
    d.line([((x1 - head) * SS, (y - head) * SS), (x1 * SS, y * SS),
            ((x1 - head) * SS, (y + head) * SS)], fill=255, width=lw * SS, joint="curve")
    for px, py in (((x1 - head), (y - head)), ((x1 - head), (y + head)), (x1, y)):
        r = lw / 2
        d.ellipse(((px - r) * SS, (py - r) * SS, (px + r) * SS, (py + r) * SS), fill=255)
    arrow = big.resize((w, h), Image.LANCZOS)
    # fade the shaft in from the left
    fade = Image.linear_gradient("L").rotate(90).resize((x1 - x0, h))
    fade = fade.point(lambda v: 60 + v * 195 // 255)  # dim at the app, full at the head
    fmask = Image.new("L", (w, h), 255)
    fmask.paste(fade, (x0, 0))
    arrow = ImageChops.multiply(arrow, fmask)
    im.paste(Image.new("RGB", (w, h), ACCENT_TEXT), (0, 0), arrow)

    # a quiet signature under the window's content
    heights = [0.35, 0.6, 0.95, 0.7, 1.0, 0.75, 0.45]
    mark = bars_mask((w, h), (w / 2 - 44, 318, w / 2 - 26, 334), heights)
    im.paste(Image.new("RGB", (w, h), mix(ACCENT_TEXT, BG_DEEP, 0.35)), (0, 0), mark)
    draw_text(im, "Beatra", 15, "Semibold", mix(WHITE, BG_DEEP, 0.35),
              (w / 2 - 20, 326.5), anchor="lm", tracking=0.3)
    save_png(im, "dmg-background.png")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    icon = load_icon()
    nsis_header(icon)
    nsis_sidebar(icon)
    wix_banner(icon)
    wix_dialog(icon)
    dmg_background()
    for p in sorted(OUT.glob("*.bmp")) + sorted(OUT.glob("*.png")):
        with Image.open(p) as im:
            print(f"{p.relative_to(ROOT)}  {im.size[0]}x{im.size[1]}  {im.mode}")


if __name__ == "__main__":
    main()
