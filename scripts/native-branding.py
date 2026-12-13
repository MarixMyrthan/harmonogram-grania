"""Generate original calendar icons for the generated Capacitor projects."""
import json
import math
from pathlib import Path
import struct
import sys
import zlib

KIND = "game"
COLOR = (37, 99, 235) if KIND == "meet" else (109, 40, 217)
DARK = (29, 78, 216) if KIND == "meet" else (76, 29, 149)
WHITE = (255, 255, 255)
DARK_INK = (30, 41, 59)

def rounded(x, y, x0, y0, x1, y1, r):
    dx = max(x0 + r - x, 0, x - (x1 - r))
    dy = max(y0 + r - y, 0, y - (y1 - r))
    return dx * dx + dy * dy <= r * r

def disc(x, y, cx, cy, r):
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r

def glyph(x, y):
    if rounded(x, y, .23, .25, .77, .77, .065):
        if .25 < y < .39:
            return (231, 236, 255)
        if KIND == "meet":
            if any(disc(x, y, cx, cy, .041) for cx in (.36, .50, .64) for cy in (.49, .63)):
                return COLOR
        else:
            if rounded(x, y, .32, .46, .68, .68, .07):
                if rounded(x, y, .365, .535, .455, .565, .008) or rounded(x, y, .395, .505, .425, .595, .008):
                    return WHITE
                if disc(x, y, .60, .535, .018) or disc(x, y, .64, .58, .018):
                    return WHITE
                return COLOR
        return WHITE
    if rounded(x, y, .34, .18, .40, .32, .025) or rounded(x, y, .60, .18, .66, .32, .025):
        return WHITE
    return None

def chunk(tag, data):
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xffffffff)

def png(path, size, mode):
    # RGB for iOS app icons, RGBA for Android foreground.
    alpha = mode == "foreground"
    rows = bytearray()
    for iy in range(size):
        y = (iy + .5) / size
        rows.append(0)
        for ix in range(size):
            x = (ix + .5) / size
            gx, gy = ((x - .5) / .77 + .5, (y - .5) / .77 + .5) if alpha else (x, y)
            mark = glyph(gx, gy)
            if alpha:
                rows.extend((*mark, 255) if mark else (0, 0, 0, 0))
            else:
                background = tuple(round(a * (1-y) + b * y) for a,b in zip(COLOR,DARK))
                rows.extend(mark or background)
    header = struct.pack(">IIBBBBB", size, size, 8, 6 if alpha else 2, 0, 0, 0)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b""))

def android():
    res = Path("android/app/src/main/res")
    count = 0
    for path in res.glob("mipmap-*/*.png"):
        if path.stem not in ("ic_launcher", "ic_launcher_round", "ic_launcher_foreground"):
            continue
        data = path.read_bytes()
        width, height = struct.unpack(">II", data[16:24])
        if width != height:
            raise SystemExit(f"Unexpected icon size: {path}")
        png(path, width, "foreground" if path.stem.endswith("foreground") else "icon")
        count += 1
    if count == 0:
        raise SystemExit("No Android launcher PNG resources found")
    # Keep adaptive background consistent with the foreground.
    color = "#%02x%02x%02x" % COLOR
    for path in res.glob("values/*.xml"):
        text = path.read_text()
        import re
        updated = re.sub(r'(<color name="ic_launcher_background">)[^<]+(</color>)', lambda m: m[1]+color+m[2], text)
        if updated != text:
            path.write_text(updated)
    for path in res.glob("drawable*/ic_launcher_background.xml"):
        path.write_text('<?xml version="1.0" encoding="utf-8"?>\n<shape xmlns:android="http://schemas.android.com/apk/res/android"><solid android:color="' + color + '"/></shape>\n')
    print(f"Generated {count} Android launcher images")

def ios():
    path = Path("ios/App/App/Assets.xcassets/AppIcon.appiconset")
    manifest = json.loads((path / "Contents.json").read_text())
    count = 0
    for entry in manifest["images"]:
        name = entry.get("filename")
        if not name:
            continue
        size = int(round(float(entry["size"].split("x")[0]) * float(entry.get("scale","1x").rstrip("x"))))
        png(path / name, size, "icon")
        count += 1
    if count == 0:
        raise SystemExit("No iOS app icon images found")
    print(f"Generated {count} iOS app icons")

if __name__ == "__main__":
    {"android": android, "ios": ios}[sys.argv[1]]()
