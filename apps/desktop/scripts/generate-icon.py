"""Generate the original PitchLens app icon (no third-party artwork).

Run from the repository: python apps/desktop/scripts/generate-icon.py
Outputs resources/icons/icon.ico (multi-size) and icon.png (512 px).
"""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / "resources" / "icons"
SCALE = 4
SIZE = 256

BG = (11, 18, 32, 255)  # #0B1220
RING = (56, 189, 248, 255)  # sky-400
CORE = (14, 165, 233, 255)  # sky-500
SPARK = (251, 191, 36, 255)  # amber-400


def draw_icon(size: int) -> Image.Image:
    canvas = Image.new("RGBA", (size * SCALE, size * SCALE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    s = size * SCALE

    # Rounded square plate.
    margin = s * 0.04
    draw.rounded_rectangle(
        (margin, margin, s - margin, s - margin),
        radius=s * 0.22,
        fill=BG,
    )

    # Lens ring.
    ring_box = (s * 0.19, s * 0.19, s * 0.81, s * 0.81)
    draw.ellipse(ring_box, outline=RING, width=int(s * 0.075))

    # Aperture core.
    core_box = (s * 0.36, s * 0.36, s * 0.64, s * 0.64)
    draw.ellipse(core_box, fill=CORE)

    # Scouting spark.
    spark_r = s * 0.055
    cx, cy = s * 0.74, s * 0.26
    draw.ellipse((cx - spark_r, cy - spark_r, cx + spark_r, cy + spark_r), fill=SPARK)

    # Crosshair ticks on the ring (north/south/east/west).
    tick = int(s * 0.045)
    width = int(s * 0.028)
    for x0, y0, x1, y1 in (
        (s * 0.5, s * 0.10, s * 0.5, s * 0.10 + tick),
        (s * 0.5, s * 0.90 - tick, s * 0.5, s * 0.90),
        (s * 0.10, s * 0.5, s * 0.10 + tick, s * 0.5),
        (s * 0.90 - tick, s * 0.5, s * 0.90, s * 0.5),
    ):
        draw.line((x0, y0, x1, y1), fill=RING, width=width)

    return canvas.resize((size, size), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    base = draw_icon(SIZE)
    base.save(OUT / "icon.png")
    sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    base.save(OUT / "icon.ico", sizes=sizes)
    print(f"wrote {OUT / 'icon.png'} and {OUT / 'icon.ico'}")


if __name__ == "__main__":
    main()
