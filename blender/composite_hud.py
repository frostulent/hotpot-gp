"""
HOTPOT GP 麻辣大奖赛 (v4 Key Art) — PIL HUD Compositor

Reads raw 1280x800 Cycles renders from blender/renders/<shot>.png and composites
a crisp, punchy, thumbnail-legible arcade HUD without covering the center action.

Outputs (1280x800 JPEG, each < 256 KiB to satisfy both <400KB and main.ts DossierCaps):
  screenshots/1-cover.jpg
  screenshots/2-drift.jpg
  screenshots/3-items.jpg
  screenshots/4-podium.jpg
"""

import os
from PIL import Image, ImageDraw, ImageEnhance, ImageFont

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RENDER_DIR = os.path.join(ROOT_DIR, "blender", "renders")
OUT_DIR = os.path.join(ROOT_DIR, "screenshots")
os.makedirs(OUT_DIR, exist_ok=True)

W, H = 1280, 800
MAX_BYTES = 250 * 1024  # Safely under main.ts cap of 262,144 bytes (256 KiB) and prompt's 400 KB

FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_CJK = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"

HOOK_LINE = "EVERY DRIFT COOLS YOUR KART. STAY IN THE RED SOUP AND YOU BOIL OVER."
BOTTOM_STRIP = (
    "12 RACERS  ·  16 TRACK VARIANTS  ·  36 ITEMS  ·  27 MEDALS  ·  "
    "16 KARTS  ·  3 MODES  ·  48 CORNERS  ·  16 SHORTCUTS"
)


def load_font(size, cjk=False):
    path = FONT_CJK if cjk else FONT_BOLD
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()


def rounded_panel(draw, box, fill=(14, 16, 26, 198), outline=(255, 208, 64, 235), radius=14, width=3):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def text_shadow(draw, xy, text, font, fill=(255, 255, 255, 255), shadow=(0, 0, 0, 220), offset=(2, 2), anchor=None):
    kw = {"anchor": anchor} if anchor else {}
    draw.text((xy[0] + offset[0], xy[1] + offset[1]), text, font=font, fill=shadow, **kw)
    draw.text(xy, text, font=font, fill=fill, **kw)


def draw_top_banner(draw, accent=(255, 196, 36, 255)):
    # Thin sleek top hook strip — leaves center action completely open
    rounded_panel(
        draw, (12, 8, W - 12, 42),
        fill=(18, 12, 18, 212), outline=accent, radius=10, width=2,
    )
    f_hook = load_font(15)
    text_shadow(draw, (W // 2, 25), HOOK_LINE, f_hook, fill=(255, 232, 110, 255), anchor="mm", offset=(1, 2))


def draw_bottom_strip(draw):
    rounded_panel(
        draw, (12, H - 40, W - 12, H - 8),
        fill=(14, 12, 18, 218), outline=(255, 196, 36, 210), radius=9, width=2,
    )
    f_bot = load_font(13)
    text_shadow(draw, (W // 2, H - 24), BOTTOM_STRIP, f_bot, fill=(255, 244, 204, 255), anchor="mm", offset=(1, 1))


def draw_heat_bar(draw, x, y, w, h, heat_pct, state_label, cooling=False):
    rounded_panel(draw, (x, y, x + w, y + h + 38), fill=(18, 14, 20, 208), outline=(255, 92, 48, 235), radius=12, width=2)
    f_sm = load_font(12)
    f_xs = load_font(11)
    lbl_col = (110, 235, 255, 255) if cooling else (255, 176, 64, 255)
    text_shadow(draw, (x + 12, y + 7), f"HEAT {heat_pct}% · {state_label}", f_sm, fill=lbl_col)
    if cooling:
        draw.rounded_rectangle((x + w - 84, y + 5, x + w - 10, y + 23), radius=7, fill=(14, 152, 204, 235))
        draw.text((x + w - 47, y + 14), "COOLING", font=f_xs, fill=(255, 255, 255, 255), anchor="mm")

    bx0, by0, bx1, by1 = x + 12, y + 28, x + w - 12, y + h + 22
    draw.rounded_rectangle((bx0, by0, bx1, by1), radius=6, fill=(42, 42, 54, 240))
    fill_w = max(8, int((bx1 - bx0 - 4) * (heat_pct / 100.0)))
    # Horizontal gradient segments: cyan -> amber -> fiery red
    for i in range(fill_w):
        t = i / max(1, bx1 - bx0 - 4)
        if t < 0.42:
            c = (int(40 + 215 * (t / 0.42)), int(212 - 30 * (t / 0.42)), int(255 - 180 * (t / 0.42)), 255)
        elif t < 0.72:
            u = (t - 0.42) / 0.30
            c = (255, int(182 - 80 * u), int(75 - 45 * u), 255)
        else:
            u = (t - 0.72) / 0.28
            c = (255, int(102 - 66 * u), int(30 + 10 * u), 255)
        draw.line([(bx0 + 2 + i, by0 + 2), (bx0 + 2 + i, by1 - 2)], fill=c)
    # Zone ticks
    for zf in (0.40, 0.70):
        tx = int(bx0 + (bx1 - bx0) * zf)
        draw.line([(tx, by0), (tx, by1)], fill=(255, 255, 255, 190), width=2)


def draw_race_hud(draw, pos_text, lap_text, speed_text, standings, heat_pct, heat_label, cooling=False,
                  badge_text=None, item_tag=None, title_stamp=False):
    draw_top_banner(draw)

    # Big Position badge (top-left)
    rounded_panel(draw, (18, 52, 240, 132), fill=(18, 14, 24, 210), outline=(255, 214, 64, 245), radius=14, width=3)
    f_pos = load_font(48)
    f_of = load_font(22)
    text_shadow(draw, (34, 62), pos_text, f_pos, fill=(255, 224, 64, 255), offset=(3, 3))
    text_shadow(draw, (172, 82), "/12", f_of, fill=(235, 240, 255, 245), offset=(2, 2))

    # Left compact standings column (3 rows — slim, crisp, keeps center wide open)
    row_h = 30
    box_h = 30 + len(standings) * row_h + 6
    rounded_panel(draw, (18, 142, 240, 142 + box_h), fill=(14, 14, 22, 196), outline=(255, 196, 64, 190), radius=12, width=2)
    f_hdr = load_font(12)
    f_row = load_font(14)
    text_shadow(draw, (30, 150), "STANDINGS · 12", f_hdr, fill=(255, 214, 102, 255), offset=(1, 1))
    for i, (rk, name, gap, is_you, dot_col) in enumerate(standings):
        ry = 172 + i * row_h
        if is_you:
            draw.rounded_rectangle((24, ry - 2, 234, ry + row_h - 5), radius=6, fill=(255, 196, 36, 92), outline=(255, 220, 80, 230), width=1)
        draw.ellipse((30, ry + 5, 42, ry + 17), fill=dot_col, outline=(255, 255, 255, 220), width=1)
        text_shadow(draw, (48, ry + 3), f"{rk}  {name}", f_row,
                    fill=(255, 242, 120, 255) if is_you else (240, 244, 252, 255), offset=(1, 1))
        text_shadow(draw, (228, ry + 3), gap, f_hdr,
                    fill=(255, 220, 120, 255) if is_you else (188, 206, 228, 255), anchor="ra", offset=(1, 1))

    # Top-right Lap + Speed card
    rounded_panel(draw, (W - 284, 52, W - 18, 124), fill=(18, 14, 24, 210), outline=(64, 218, 255, 240), radius=14, width=3)
    f_lap = load_font(20)
    f_spd = load_font(28)
    f_unit = load_font(13)
    text_shadow(draw, (W - 266, 60), lap_text, f_lap, fill=(255, 232, 120, 255), offset=(2, 2))
    text_shadow(draw, (W - 102, 86), speed_text, f_spd, fill=(108, 242, 255, 255), anchor="ra", offset=(2, 2))
    text_shadow(draw, (W - 32, 95), "KM/H", f_unit, fill=(230, 242, 255, 245), anchor="ra", offset=(1, 1))

    # Heat gauge bar (under top-right lap/speed)
    draw_heat_bar(draw, W - 284, 132, 266, 16, heat_pct, heat_label, cooling=cooling)

    # Optional crisp event pill (top-center, well above hero kart!)
    if badge_text:
        f_bd = load_font(16)
        tw = int(draw.textlength(badge_text, font=f_bd))
        px0 = W // 2 - tw // 2 - 20
        px1 = W // 2 + tw // 2 + 20
        rounded_panel(draw, (px0, 52, px1, 86), fill=(214, 34, 24, 228), outline=(255, 226, 92, 255), radius=16, width=2)
        text_shadow(draw, (W // 2, 69), badge_text, f_bd, fill=(255, 248, 212, 255), anchor="mm", offset=(1, 1))

    # Cover logo stamp (compact top-center title lockup so hero kart + pot dominate!)
    if title_stamp:
        f_ttl = load_font(34)
        f_sub = load_font(20, cjk=True)
        rounded_panel(draw, (W // 2 - 245, 50, W // 2 + 245, 114),
                      fill=(164, 18, 18, 218), outline=(255, 214, 68, 255), radius=16, width=3)
        text_shadow(draw, (W // 2 - 64, 72), "HOTPOT GP", f_ttl, fill=(255, 232, 92, 255), anchor="mm", offset=(3, 3))
        text_shadow(draw, (W // 2 + 128, 72), "麻辣大奖赛", f_sub, fill=(255, 250, 230, 255), anchor="mm", offset=(2, 2))
        f_tag = load_font(12)
        text_shadow(draw, (W // 2, 100), "CHONGQING HOTPOT KART CHAMPIONSHIP  ·  YIN-YANG POT CIRCUIT", f_tag,
                    fill=(255, 226, 150, 255), anchor="mm", offset=(1, 1))

    # Optional small active-item indicator chip (bottom-right above strip)
    if item_tag:
        f_it = load_font(14)
        rounded_panel(draw, (W - 268, H - 90, W - 18, H - 48),
                      fill=(28, 18, 42, 218), outline=(255, 200, 56, 245), radius=12, width=2)
        text_shadow(draw, (W - 143, H - 69), item_tag, f_it, fill=(255, 236, 118, 255), anchor="mm", offset=(1, 1))

    draw_bottom_strip(draw)


def draw_podium_hud(draw):
    draw_top_banner(draw, accent=(255, 215, 64, 255))

    # Big 1ST Champion Badge (top-left)
    rounded_panel(draw, (18, 52, 314, 144), fill=(18, 14, 24, 214), outline=(255, 215, 64, 255), radius=16, width=3)
    f_1 = load_font(58)
    f_ch = load_font(16)
    text_shadow(draw, (34, 62), "1ST", f_1, fill=(255, 224, 64, 255), offset=(3, 3))
    text_shadow(draw, (176, 76), "CHAMPION!", f_ch, fill=(255, 246, 210, 255), offset=(2, 2))
    text_shadow(draw, (176, 102), "A-LA · 148 PTS", load_font(12), fill=(116, 235, 255, 255), offset=(1, 1))

    # Medal wall summary badge (bottom-left above strip)
    rounded_panel(draw, (18, H - 110, 266, H - 48), fill=(26, 16, 20, 212), outline=(255, 208, 64, 240), radius=12, width=2)
    text_shadow(draw, (32, H - 98), "MEDAL WALL:  18 / 27", load_font(16), fill=(255, 228, 92, 255), offset=(1, 1))
    text_shadow(draw, (32, H - 72), "8-TRACK GRAND PRIX COMPLETE", load_font(12), fill=(235, 240, 255, 235), offset=(1, 1))

    # Championship mini-table (right side, compact so podium heroes & trophy stay clear!)
    rows = [
        ("1", "A-La (YOU)", "148", True, (255, 59, 48, 255)),
        ("2", "Chef Guo", "132", False, (255, 196, 36, 255)),
        ("3", "Drift Lin", "118", False, (255, 128, 0, 255)),
        ("4", "Pepp. Mei", "102", False, (255, 64, 154, 255)),
        ("5", "King Tripe", "88", False, (213, 0, 0, 255)),
        ("6", "Ice-J. Bo", "76", False, (0, 196, 232, 255)),
    ]
    tx0, ty0, tx1 = W - 268, 52, W - 18
    rh = 30
    rounded_panel(draw, (tx0, ty0, tx1, ty0 + 40 + len(rows) * rh + 12),
                  fill=(14, 14, 24, 208), outline=(255, 212, 64, 235), radius=14, width=3)
    text_shadow(draw, (tx0 + 14, ty0 + 11), "CHAMPIONSHIP · TOP 6/12", load_font(13), fill=(255, 224, 88, 255), offset=(1, 1))
    text_shadow(draw, (tx1 - 14, ty0 + 11), "PTS", load_font(12), fill=(195, 214, 240, 255), anchor="ra", offset=(1, 1))
    for i, (rk, nm, pts, is_you, dcol) in enumerate(rows):
        ry = ty0 + 42 + i * rh
        if is_you:
            draw.rounded_rectangle((tx0 + 8, ry - 2, tx1 - 8, ry + rh - 5), radius=6,
                                   fill=(255, 204, 42, 92), outline=(255, 228, 96, 235), width=1)
        draw.ellipse((tx0 + 14, ry + 5, tx0 + 26, ry + 17), fill=dcol, outline=(255, 255, 255, 230), width=1)
        text_shadow(draw, (tx0 + 34, ry + 3), f"{rk}  {nm}", load_font(14),
                    fill=(255, 240, 112, 255) if is_you else (242, 246, 255, 255), offset=(1, 1))
        text_shadow(draw, (tx1 - 14, ry + 3), pts, load_font(15),
                    fill=(255, 226, 86, 255) if is_you else (150, 224, 255, 255), anchor="ra", offset=(1, 1))

    draw_bottom_strip(draw)


def enhance_arcade_punch(img):
    # Vivid mobile-game-ad polish on top of AgX Punchy render
    img = ImageEnhance.Color(img).enhance(1.22)
    img = ImageEnhance.Contrast(img).enhance(1.06)
    img = ImageEnhance.Brightness(img).enhance(1.04)
    return img


def save_under_cap(img, out_path):
    rgb = img.convert("RGB")
    for q in (92, 88, 84, 80, 76, 72, 68, 62):
        rgb.save(out_path, format="JPEG", quality=q, optimize=True, progressive=True)
        sz = os.path.getsize(out_path)
        if sz <= MAX_BYTES:
            return sz, q
    return os.path.getsize(out_path), 62


def composite_shot(shot, out_name):
    in_path = os.path.join(RENDER_DIR, f"{shot}.png")
    out_path = os.path.join(OUT_DIR, out_name)
    if not os.path.exists(in_path):
        raise FileNotFoundError(f"Missing render: {in_path}")

    base = Image.open(in_path).convert("RGBA")
    if shot == "items":
        # v4 review: a blurred foreground prop covers the left third of the
        # items render; crop to the action (right 80%) before HUD composite.
        base = base.crop((256, 80, 1280, 720))
    if base.size != (W, H):
        base = base.resize((W, H), Image.LANCZOS)
    base = enhance_arcade_punch(base.convert("RGB")).convert("RGBA")

    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    if shot == "cover":
        draw_race_hud(
            draw,
            pos_text="3RD",
            lap_text="LAP 3/3",
            speed_text="147",
            standings=[
                ("1", "Chef Guo", "LEAD", False, (255, 196, 36, 255)),
                ("2", "Ice-J. Bo", "+0.4", False, (0, 196, 232, 255)),
                ("3", "A-La (YOU)", "+0.8", True, (255, 59, 48, 255)),
            ],
            heat_pct=78,
            heat_label="BOILING",
            cooling=True,
            title_stamp=True,
        )
    elif shot == "drift":
        draw_race_hud(
            draw,
            pos_text="2ND",
            lap_text="LAP 3/3",
            speed_text="158",
            standings=[
                ("1", "Chef Guo", "LEAD", False, (255, 196, 36, 255)),
                ("2", "A-La (YOU)", "+0.3", True, (255, 112, 0, 255)),
                ("3", "Ice-J. Bo", "+1.1", False, (0, 196, 232, 255)),
            ],
            heat_pct=62,
            heat_label="SCALDING",
            cooling=True,
            badge_text="DRIFT COOLING  ·  -34 HEAT/S",
            item_tag="ITEM: ICE-JELLY COOLANT",
        )
    elif shot == "items":
        draw_race_hud(
            draw,
            pos_text="3RD",
            lap_text="LAP 3/3",
            speed_text="164",
            standings=[
                ("1", "Pepp. Mei", "LEAD", False, (255, 64, 154, 255)),
                ("2", "Drift Lin", "+0.2", False, (255, 128, 0, 255)),
                ("3", "A-La (YOU)", "+0.5", True, (255, 196, 36, 255)),
            ],
            heat_pct=54,
            heat_label="SCALDING",
            cooling=False,
            badge_text="SHIELD ACTIVE  ·  36 ITEMS",
            item_tag="ITEM: CILANTRO SHIELD (x2)",
        )
    elif shot == "podium":
        draw_podium_hud(draw)

    merged = Image.alpha_composite(base, overlay)
    sz, q = save_under_cap(merged, out_path)
    print(f"[composite_hud] {shot} -> {out_path} ({W}x{H}, {sz:,} bytes, q={q})")


def main():
    jobs = [
        ("cover", "1-cover.jpg"),
        ("drift", "2-drift.jpg"),
        ("items", "3-items.jpg"),
        ("podium", "4-podium.jpg"),
    ]
    for shot, out_name in jobs:
        composite_shot(shot, out_name)


if __name__ == "__main__":
    main()
