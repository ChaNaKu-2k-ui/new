#!/usr/bin/env python3
"""Build favicon.ico and the 192/512 app icons from assets/logo.webp (needs Pillow)."""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
logo = Image.open(os.path.join(ROOT, "assets/logo.webp")).convert("RGBA")


def rounded(img, radius_ratio):
    m = Image.new("L", img.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, img.size[0] - 1, img.size[1] - 1], radius=int(img.size[0] * radius_ratio), fill=255)
    out = img.copy()
    out.putalpha(m)
    return out


def tile(size):
    """Dark tile with the logo in the centre 66%, so it also survives a circular maskable crop."""
    bg = Image.new("RGBA", (size, size), (10, 14, 20, 255))
    inner = int(size * 0.66)
    l = rounded(logo.resize((inner, inner), Image.LANCZOS), 0.18)
    bg.alpha_composite(l, ((size - inner) // 2, (size - inner) // 2))
    return bg


for s in (192, 512):
    tile(s).convert("RGB").save(os.path.join(ROOT, "assets/icon-%d.png" % s), optimize=True)
ico = [rounded(logo.resize((s, s), Image.LANCZOS), 0.18) for s in (16, 32, 48)]
ico[2].save(os.path.join(ROOT, "favicon.ico"), format="ICO", sizes=[(16, 16), (32, 32), (48, 48)], append_images=ico[:2])
print("icons written")
