"""
HOTPOT GP 麻辣大奖赛 (v4 Key Art) — Procedural Blender 4.2.9 LTS Scene & Render Script

Usage:
  blender --background --factory-startup --python blender/hotpot_scene.py -- <shot>

Shots:
  cover  - Dramatic low chase angle behind hero kart mid-drift over yin-yang pot
  drift  - Side tracking shot drifting along clear bone broth edge with big steam spray
  items  - Item chaos with ? crates, chili turbo flames, shield bubble, peppercorn stun stars
  podium - 3-step championship podium in front of pot with gold trophy, confetti & 27-medal wall

Outputs:
  blender/renders/<shot>.png  (1280x800 RGBA/RGB PNG)
"""

import math
import os
import random
import sys
import time

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

# ---------------------------------------------------------------------------
# Constants & Paths
# ---------------------------------------------------------------------------
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
RENDER_DIR = os.path.join(SCRIPT_DIR, "renders")
os.makedirs(RENDER_DIR, exist_ok=True)

RES_X = 1280
RES_Y = 800
MAX_SAMPLES = 20  # <= 48 with OIDN denoiser & adaptive sampling (~2 min/shot CPU, peak < 450 MB)

R_INNER = 14.9
R_HALF = R_INNER * 0.5
TRACK_HALF_W = 1.95
BROTH_Z = 0.0
TABLE_Z = -3.65

FONT_BOLD_PATH = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_CJK_PATH = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"

VALID_SHOTS = ("cover", "drift", "items", "podium")


def parse_shot_arg():
    argv = sys.argv
    if "--" in argv:
        args = argv[argv.index("--") + 1 :]
        if args:
            shot = args[0].strip().lower()
            if shot in VALID_SHOTS:
                return shot
    return "cover"


# ---------------------------------------------------------------------------
# Utilities
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_collection(name, parent=None):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    if parent is None:
        bpy.context.scene.collection.children.link(col)
    else:
        parent.children.link(col)
    return col


def link_obj(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def set_smooth(mesh, smooth=True):
    n = len(mesh.polygons)
    if n > 0:
        mesh.polygons.foreach_set("use_smooth", [smooth] * n)
    mesh.update()


def new_mesh_obj(name, bm, mat=None, col=None, smooth=True, bevel_width=0.0, bevel_segs=2):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh, smooth)
    obj = bpy.data.objects.new(name, mesh)
    if mat is not None:
        obj.data.materials.append(mat)
    if col is None:
        col = bpy.context.scene.collection
    col.objects.link(obj)
    if bevel_width > 0.0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel_width
        mod.segments = bevel_segs
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(32.0)
        mod.harden_normals = False
    return obj


def set_bsdf(bsdf, name, val):
    if name in bsdf.inputs:
        bsdf.inputs[name].default_value = val


def make_mat(name, color, metallic=0.0, roughness=0.4, coat=0.0, coat_rough=0.05,
             emission_color=None, emission_strength=0.0, sss=0.0, alpha=1.0,
             spec=0.5, transmission=0.0, ior=1.45):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    set_bsdf(bsdf, "Base Color", (*color, 1.0))
    set_bsdf(bsdf, "Metallic", metallic)
    set_bsdf(bsdf, "Roughness", roughness)
    set_bsdf(bsdf, "IOR", ior)
    set_bsdf(bsdf, "Specular IOR Level", spec)
    set_bsdf(bsdf, "Coat Weight", coat)
    set_bsdf(bsdf, "Coat Roughness", coat_rough)
    set_bsdf(bsdf, "Subsurface Weight", sss)
    set_bsdf(bsdf, "Subsurface Scale", 0.08)
    set_bsdf(bsdf, "Transmission Weight", transmission)
    set_bsdf(bsdf, "Alpha", alpha)
    if emission_color is not None and emission_strength > 0.0:
        set_bsdf(bsdf, "Emission Color", (*emission_color, 1.0))
        set_bsdf(bsdf, "Emission Strength", emission_strength)
    return mat


def hex_to_lin(h):
    h = h.lstrip("#")
    vals = [int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4)]
    out = []
    for c in vals:
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def load_font(path):
    try:
        if os.path.exists(path):
            return bpy.data.fonts.load(path, check_existing=True)
    except Exception:
        pass
    return None


def aim_camera(cam_obj, pos, target, roll_deg=0.0):
    cam_obj.location = Vector(pos)
    direction = Vector(target) - Vector(pos)
    rot_quat = direction.to_track_quat("-Z", "Y")
    eul = rot_quat.to_euler()
    if roll_deg != 0.0:
        mat = rot_quat.to_matrix() @ Matrix.Rotation(math.radians(roll_deg), 3, "Z")
        eul = mat.to_euler()
    cam_obj.rotation_euler = eul


# ---------------------------------------------------------------------------
# Parametric Track & Yin-Yang Broth Math
# ---------------------------------------------------------------------------
def s_curve_x(y):
    """Exact X position of the yin-yang S-curve divider at given Y in [-R_INNER, R_INNER]."""
    y_clamped = max(-R_INNER, min(R_INNER, y))
    if y_clamped >= 0.0:
        dy = y_clamped - R_HALF
        return -math.sqrt(max(0.0, R_HALF * R_HALF - dy * dy))
    else:
        dy = y_clamped + R_HALF
        return math.sqrt(max(0.0, R_HALF * R_HALF - dy * dy))


def is_red_soup(x, y):
    """True if (x, y) lies on the spicy red chili oil half (-X side with +X lower bulb)."""
    return x < s_curve_x(y)


def s_curve_dist(x, y):
    """Approximate minimum Euclidean distance to the S-curve divider."""
    d_low = abs(math.hypot(x, y + R_HALF) - R_HALF) if x >= -0.2 else 99.0
    d_hi = abs(math.hypot(x, y - R_HALF) - R_HALF) if x <= 0.2 else 99.0
    d_cx = abs(x - s_curve_x(y))
    return min(d_low, d_hi, d_cx)


def track_pos_raw(theta):
    rx = 10.6 + 0.72 * math.cos(2.0 * theta + 0.35)
    ry = 9.95 + 0.55 * math.sin(2.0 * theta - 0.25)
    x = rx * math.cos(theta)
    y = ry * math.sin(theta)
    # Rise cleanly above the brass S-curve crossings near theta = +/- pi/2
    cross = abs(math.sin(theta)) ** 4
    # Lower slightly near clear-broth drift zone (theta ~ -0.15..+0.25)
    z = 0.42 + 0.46 * cross
    return Vector((x, y, z))


def track_frame(theta):
    eps = 0.002
    p = track_pos_raw(theta)
    p_prev = track_pos_raw(theta - eps)
    p_next = track_pos_raw(theta + eps)
    tang = (p_next - p_prev).normalized()
    up = Vector((0.0, 0.0, 1.0))
    # Outward normal in XY plane
    n_xy = Vector((tang.y, -tang.x, 0.0)).normalized()
    # Ensure outward from origin
    if n_xy.dot(Vector((p.x, p.y, 0.0))) < 0.0:
        n_xy = -n_xy
    # True right vector perpendicular to tangent and up
    right = tang.cross(up).normalized()
    return p, tang, right, n_xy


def min_dist_to_track_xy(x, y, samples=96):
    best = 999.0
    for i in range(samples):
        th = (2.0 * math.pi * i) / samples
        p = track_pos_raw(th)
        d = math.hypot(x - p.x, y - p.y)
        if d < best:
            best = d
    return best


# ---------------------------------------------------------------------------
# Rich Procedural Materials Library
# ---------------------------------------------------------------------------
def build_materials():
    M = {}

    # Dark hammered cauldron bronze/gunmetal
    mat_pot = bpy.data.materials.new("PotMetal")
    mat_pot.use_nodes = True
    nt = mat_pot.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 9.0
    noise.inputs["Detail"].default_value = 6.0
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.14
    bump.inputs["Distance"].default_value = 0.04
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (*hex_to_lin("#1c1512"), 1.0)
    ramp.color_ramp.elements[1].color = (*hex_to_lin("#3d2a1c"), 1.0)
    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    set_bsdf(bsdf, "Metallic", 0.88)
    set_bsdf(bsdf, "Roughness", 0.30)
    set_bsdf(bsdf, "Coat Weight", 0.35)
    set_bsdf(bsdf, "Coat Roughness", 0.15)
    M["pot_metal"] = mat_pot

    # Polished gleaming Chongqing gold-brass
    M["brass"] = make_mat("Brass", hex_to_lin("#e8a825"), metallic=0.96, roughness=0.17, coat=0.4, coat_rough=0.08)
    M["gold_trophy"] = make_mat("GoldTrophy", hex_to_lin("#ffd43b"), metallic=1.0, roughness=0.11, coat=0.5, coat_rough=0.05)
    M["silver"] = make_mat("Silver", hex_to_lin("#d9e4ec"), metallic=0.96, roughness=0.16, coat=0.3)
    M["bronze"] = make_mat("Bronze", hex_to_lin("#c97336"), metallic=0.93, roughness=0.22, coat=0.25)
    M["chrome"] = make_mat("Chrome", hex_to_lin("#f2f6fa"), metallic=1.0, roughness=0.08)

    # Spicy Red Chili Oil Broth (麻辣红汤) — rich, marbled, glossy, vivid!
    mat_red = bpy.data.materials.new("RedBroth")
    mat_red.use_nodes = True
    nt = mat_red.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    n1 = nt.nodes.new("ShaderNodeTexNoise")
    n1.inputs["Scale"].default_value = 0.55
    n1.inputs["Detail"].default_value = 5.0
    n1.inputs["Distortion"].default_value = 1.6
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.inputs["Scale"].default_value = 2.4
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.22
    ramp.color_ramp.elements[0].color = (*hex_to_lin("#8c0a04"), 1.0)
    e_mid = ramp.color_ramp.elements.new(0.56)
    e_mid.color = (*hex_to_lin("#e01f0c"), 1.0)
    ramp.color_ramp.elements[-1].position = 0.85
    ramp.color_ramp.elements[-1].color = (*hex_to_lin("#ff6214"), 1.0)
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.16
    bump.inputs["Distance"].default_value = 0.06
    mix_h = nt.nodes.new("ShaderNodeMix")
    mix_h.data_type = "FLOAT"
    mix_h.inputs["Factor"].default_value = 0.38
    nt.links.new(tc.outputs["Object"], n1.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])
    nt.links.new(n1.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Emission Color"])
    nt.links.new(n1.outputs["Fac"], mix_h.inputs["A"])
    nt.links.new(vor.outputs["Distance"], mix_h.inputs["B"])
    nt.links.new(mix_h.outputs["Result"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    set_bsdf(bsdf, "Roughness", 0.08)
    set_bsdf(bsdf, "Specular IOR Level", 0.75)
    set_bsdf(bsdf, "Coat Weight", 1.0)
    set_bsdf(bsdf, "Coat Roughness", 0.03)
    set_bsdf(bsdf, "Emission Strength", 0.28)
    M["red_broth"] = mat_red

    # Clear Creamy Bone Broth (清汤) — appetizing warm ivory-gold marbled surface
    mat_clr = bpy.data.materials.new("ClearBroth")
    mat_clr.use_nodes = True
    nt = mat_clr.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    n1 = nt.nodes.new("ShaderNodeTexNoise")
    n1.inputs["Scale"].default_value = 0.65
    n1.inputs["Detail"].default_value = 4.0
    n1.inputs["Distortion"].default_value = 1.1
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (*hex_to_lin("#edd29a"), 1.0)
    e_mid = ramp.color_ramp.elements.new(0.6)
    e_mid.color = (*hex_to_lin("#fff1cf"), 1.0)
    ramp.color_ramp.elements[-1].position = 0.88
    ramp.color_ramp.elements[-1].color = (*hex_to_lin("#fffbe9"), 1.0)
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.11
    bump.inputs["Distance"].default_value = 0.05
    nt.links.new(tc.outputs["Object"], n1.inputs["Vector"])
    nt.links.new(n1.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Emission Color"])
    nt.links.new(n1.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    set_bsdf(bsdf, "Roughness", 0.11)
    set_bsdf(bsdf, "Specular IOR Level", 0.68)
    set_bsdf(bsdf, "Coat Weight", 1.0)
    set_bsdf(bsdf, "Coat Roughness", 0.04)
    set_bsdf(bsdf, "Emission Strength", 0.20)
    M["clear_broth"] = mat_clr

    # Oil bubbles (glossy amber/cream domes — no slow refraction needed)
    M["oil_bubble_red"] = make_mat("OilBubbleRed", hex_to_lin("#ff7b1c"), roughness=0.04, coat=1.0, coat_rough=0.02,
                                   emission_color=hex_to_lin("#ff5500"), emission_strength=0.45)
    M["oil_bubble_clr"] = make_mat("OilBubbleClr", hex_to_lin("#fff3c2"), roughness=0.05, coat=1.0, coat_rough=0.02,
                                   emission_color=hex_to_lin("#ffe49e"), emission_strength=0.28)

    # Ingredients (glossy clearcoat, no slow Random-Walk SSS)
    M["chili"] = make_mat("ChiliRed", hex_to_lin("#ee1814"), roughness=0.14, coat=0.95, coat_rough=0.04,
                          emission_color=hex_to_lin("#dd1600"), emission_strength=0.14)
    M["chili_stem"] = make_mat("ChiliStem", hex_to_lin("#2d8a34"), roughness=0.45, coat=0.2)
    M["peppercorn"] = make_mat("Peppercorn", hex_to_lin("#4a1510"), roughness=0.22, coat=0.75, coat_rough=0.09)
    M["star_anise"] = make_mat("StarAnise", hex_to_lin("#5c2612"), roughness=0.42, coat=0.35)
    M["scallion"] = make_mat("Scallion", hex_to_lin("#2ebd4b"), roughness=0.28, coat=0.5)
    M["goji"] = make_mat("Goji", hex_to_lin("#ff2a14"), roughness=0.18, coat=0.85, coat_rough=0.06,
                         emission_color=hex_to_lin("#dd1a00"), emission_strength=0.12)
    M["jujube"] = make_mat("Jujube", hex_to_lin("#941620"), roughness=0.18, coat=0.9, coat_rough=0.05)
    M["lotus"] = make_mat("LotusRoot", hex_to_lin("#f7e8cb"), roughness=0.30, coat=0.45)
    M["lotus_hole"] = make_mat("LotusHole", hex_to_lin("#4a3320"), roughness=0.85)
    M["mushroom_cap"] = make_mat("MushroomCap", hex_to_lin("#854e26"), roughness=0.30, coat=0.6)
    M["mushroom_stem"] = make_mat("MushroomStem", hex_to_lin("#efe0c4"), roughness=0.48)
    M["egg_white"] = make_mat("EggWhite", hex_to_lin("#fffbf0"), roughness=0.18, coat=0.85)
    M["egg_yolk"] = make_mat("EggYolk", hex_to_lin("#ff9800"), roughness=0.12, coat=0.95,
                             emission_color=hex_to_lin("#ff7700"), emission_strength=0.18)
    M["meatball"] = make_mat("Meatball", hex_to_lin("#a15022"), roughness=0.34, coat=0.75, coat_rough=0.12)
    M["fishcake"] = make_mat("Fishcake", hex_to_lin("#ffe6eb"), roughness=0.32, coat=0.55)
    M["bamboo"] = make_mat("Bamboo", hex_to_lin("#d4a24c"), roughness=0.42, coat=0.3)
    M["bamboo_cord"] = make_mat("BambooCord", hex_to_lin("#593a1e"), roughness=0.82)
    M["corn"] = make_mat("Corn", hex_to_lin("#ffcf24"), roughness=0.26, coat=0.65, coat_rough=0.09)
    M["shrimp"] = make_mat("Shrimp", hex_to_lin("#ff758f"), roughness=0.22, coat=0.85)

    # Track Asphalt (procedural fine grain + crisp satin reflection)
    mat_asp = bpy.data.materials.new("Asphalt")
    mat_asp.use_nodes = True
    nt = mat_asp.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 34.0
    noise.inputs["Detail"].default_value = 8.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (*hex_to_lin("#202633"), 1.0)
    ramp.color_ramp.elements[1].color = (*hex_to_lin("#323b4d"), 1.0)
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.14
    bump.inputs["Distance"].default_value = 0.02
    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    set_bsdf(bsdf, "Roughness", 0.48)
    set_bsdf(bsdf, "Specular IOR Level", 0.55)
    M["asphalt"] = mat_asp

    M["curb_red"] = make_mat("CurbRed", hex_to_lin("#eb2020"), roughness=0.28, coat=0.55)
    M["curb_white"] = make_mat("CurbWhite", hex_to_lin("#f7f9fc"), roughness=0.30, coat=0.45)
    M["lane_white"] = make_mat("LaneWhite", hex_to_lin("#fffef5"), roughness=0.34,
                               emission_color=hex_to_lin("#fff6d6"), emission_strength=0.14)
    M["track_slab"] = make_mat("TrackSlab", hex_to_lin("#3a2c24"), metallic=0.55, roughness=0.42)
    M["lacquer_red"] = make_mat("LacquerRed", hex_to_lin("#c41218"), roughness=0.18, coat=0.95, coat_rough=0.04)
    M["check_black"] = make_mat("CheckBlack", hex_to_lin("#141720"), roughness=0.28, coat=0.4)
    M["dark_trim"] = make_mat("DarkTrim", hex_to_lin("#181b22"), roughness=0.42, metallic=0.2)
    M["tire"] = make_mat("Tire", hex_to_lin("#16191f"), roughness=0.72, spec=0.32)
    M["visor"] = make_mat("Visor", hex_to_lin("#101828"), metallic=0.45, roughness=0.05, coat=1.0, coat_rough=0.02)
    M["visor_gold"] = make_mat("VisorGold", hex_to_lin("#ffbe3b"), metallic=0.85, roughness=0.07, coat=1.0, coat_rough=0.02)

    # Emissive glow materials (calibrated for rich saturated AgX Punchy hues — no pastel blowout!)
    M["headlight"] = make_mat("Headlight", hex_to_lin("#fff4b8"), roughness=0.08,
                              emission_color=hex_to_lin("#ffe680"), emission_strength=3.5)
    M["flame_hot"] = make_mat("FlameHot", hex_to_lin("#ff5e00"), roughness=0.2,
                              emission_color=hex_to_lin("#ff4800"), emission_strength=4.5)
    M["flame_core"] = make_mat("FlameCore", hex_to_lin("#ffdf40"), roughness=0.2,
                               emission_color=hex_to_lin("#ffd000"), emission_strength=6.5)
    M["flame_cool"] = make_mat("FlameCool", hex_to_lin("#00b8ff"), roughness=0.2,
                               emission_color=hex_to_lin("#009cff"), emission_strength=4.5)
    M["spark_gold"] = make_mat("SparkGold", hex_to_lin("#ffbe00"), roughness=0.1,
                               emission_color=hex_to_lin("#ffa800"), emission_strength=5.5)
    M["spark_cyan"] = make_mat("SparkCyan", hex_to_lin("#00dcff"), roughness=0.1,
                               emission_color=hex_to_lin("#00c4ff"), emission_strength=5.5)
    M["stun_purple"] = make_mat("StunPurple", hex_to_lin("#c43bff"), roughness=0.15,
                                emission_color=hex_to_lin("#a81eff"), emission_strength=4.2)
    M["boost_green"] = make_mat("BoostGreen", hex_to_lin("#00e07d"), roughness=0.2,
                                emission_color=hex_to_lin("#00d46a"), emission_strength=3.0)

    # Glowing Chongqing Red Paper Lantern shader (deep jewel red edge -> warm amber glow core)
    mat_lan = bpy.data.materials.new("LanternPaper")
    mat_lan.use_nodes = True
    nt = mat_lan.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.45
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (*hex_to_lin("#ff8800"), 1.0)
    em = ramp.color_ramp.elements.new(0.38)
    em.color = (*hex_to_lin("#e6120a"), 1.0)
    ramp.color_ramp.elements[-1].position = 1.0
    ramp.color_ramp.elements[-1].color = (*hex_to_lin("#8c0505"), 1.0)
    nt.links.new(lw.outputs["Facing"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Emission Color"])
    set_bsdf(bsdf, "Roughness", 0.48)
    set_bsdf(bsdf, "Coat Weight", 0.25)
    set_bsdf(bsdf, "Emission Strength", 2.05)
    M["lantern"] = mat_lan

    # Soft Backlit Steam shader (delicate, wispy white vapor — never polka-dot blobs!)
    mat_steam = bpy.data.materials.new("Steam")
    mat_steam.use_nodes = True
    nt = mat_steam.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    mix = nt.nodes.new("ShaderNodeMixShader")
    transp = nt.nodes.new("ShaderNodeBsdfTransparent")
    emiss = nt.nodes.new("ShaderNodeEmission")
    emiss.inputs["Color"].default_value = (*hex_to_lin("#ffffff"), 1.0)
    emiss.inputs["Strength"].default_value = 1.65
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.55
    ramp_s = nt.nodes.new("ShaderNodeValToRGB")
    ramp_s.color_ramp.interpolation = "EASE"
    ramp_s.color_ramp.elements[0].position = 0.0
    ramp_s.color_ramp.elements[0].color = (0.14, 0.14, 0.14, 1.0)
    ramp_s.color_ramp.elements[-1].position = 0.68
    ramp_s.color_ramp.elements[-1].color = (0.0, 0.0, 0.0, 1.0)
    nt.links.new(lw.outputs["Facing"], ramp_s.inputs["Fac"])
    nt.links.new(ramp_s.outputs["Color"], mix.inputs["Fac"])
    nt.links.new(transp.outputs["BSDF"], mix.inputs[1])
    nt.links.new(emiss.outputs["Emission"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    M["steam"] = mat_steam

    # Cool Cyan-White Drift Steam
    mat_steam_c = mat_steam.copy()
    mat_steam_c.name = "SteamCool"
    for n in mat_steam_c.node_tree.nodes:
        if n.type == "EMISSION":
            n.inputs["Color"].default_value = (*hex_to_lin("#dff7ff"), 1.0)
            n.inputs["Strength"].default_value = 1.75
        elif n.type == "VALTORGB":
            n.color_ramp.elements[0].color = (0.18, 0.18, 0.18, 1.0)
    M["steam_cool"] = mat_steam_c

    # Translucent Fresnel Shield Bubble
    mat_shield = bpy.data.materials.new("ShieldBubble")
    mat_shield.use_nodes = True
    nt = mat_shield.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    mix = nt.nodes.new("ShaderNodeMixShader")
    transp = nt.nodes.new("ShaderNodeBsdfTransparent")
    emiss = nt.nodes.new("ShaderNodeEmission")
    emiss.inputs["Color"].default_value = (*hex_to_lin("#29f2c8"), 1.0)
    emiss.inputs["Strength"].default_value = 3.6
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.32
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.05, 0.05, 0.05, 1.0)
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = (0.92, 0.92, 0.92, 1.0)
    nt.links.new(lw.outputs["Facing"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], mix.inputs["Fac"])
    nt.links.new(transp.outputs["BSDF"], mix.inputs[1])
    nt.links.new(emiss.outputs["Emission"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    M["shield"] = mat_shield

    # Item crate glossy vibrant gold-magenta shell
    M["crate_body"] = make_mat("CrateBody", hex_to_lin("#ff9a14"), metallic=0.25, roughness=0.14,
                               coat=1.0, coat_rough=0.04,
                               emission_color=hex_to_lin("#ff6d00"), emission_strength=0.65)
    M["crate_rim"] = make_mat("CrateRim", hex_to_lin("#ff2e88"), metallic=0.45, roughness=0.18,
                              coat=0.9, emission_color=hex_to_lin("#ff1e7a"), emission_strength=0.45)
    M["crate_q"] = make_mat("CrateQ", hex_to_lin("#ffffff"), roughness=0.1,
                            emission_color=hex_to_lin("#fffbe6"), emission_strength=5.0)

    # Dark warm walnut wood table surface
    mat_wood = bpy.data.materials.new("DarkWood")
    mat_wood.use_nodes = True
    nt = mat_wood.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.6, 0.25, 1.0)
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.inputs["Scale"].default_value = 3.2
    wave.inputs["Distortion"].default_value = 5.5
    wave.inputs["Detail"].default_value = 4.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (*hex_to_lin("#26150d"), 1.0)
    ramp.color_ramp.elements[1].color = (*hex_to_lin("#57321e"), 1.0)
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.08
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], wave.inputs["Vector"])
    nt.links.new(wave.outputs["Color"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    set_bsdf(bsdf, "Roughness", 0.36)
    set_bsdf(bsdf, "Coat Weight", 0.45)
    set_bsdf(bsdf, "Coat Roughness", 0.18)
    M["wood_table"] = mat_wood

    # Distant hazy mountain & city silhouettes
    M["mountain_near"] = make_mat("MountainNear", hex_to_lin("#4a7ab5"), roughness=0.95, spec=0.05,
                                  emission_color=hex_to_lin("#4d80bf"), emission_strength=0.35)
    M["mountain_far"] = make_mat("MountainFar", hex_to_lin("#7da8d6"), roughness=0.98, spec=0.02,
                                 emission_color=hex_to_lin("#8fbbe6"), emission_strength=0.45)

    # Distant Chongqing skyline buildings with subtle warm lit windows
    mat_city = bpy.data.materials.new("CitySilhouette")
    mat_city.use_nodes = True
    nt = mat_city.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    brk = nt.nodes.new("ShaderNodeTexBrick")
    brk.inputs["Scale"].default_value = 0.42
    brk.inputs["Mortar Size"].default_value = 0.22
    brk.inputs["Color1"].default_value = (*hex_to_lin("#2a4f82"), 1.0)
    brk.inputs["Color2"].default_value = (*hex_to_lin("#ffbe4f"), 1.0)
    brk.inputs["Mortar"].default_value = (*hex_to_lin("#30568a"), 1.0)
    brk.offset = 0.0
    nt.links.new(tc.outputs["Object"], brk.inputs["Vector"])
    nt.links.new(brk.outputs["Color"], bsdf.inputs["Base Color"])
    # Emissive windows only on bright orange bricks
    ramp_e = nt.nodes.new("ShaderNodeValToRGB")
    ramp_e.color_ramp.elements[0].position = 0.45
    ramp_e.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp_e.color_ramp.elements[1].position = 0.68
    ramp_e.color_ramp.elements[1].color = (*hex_to_lin("#ffc159"), 1.0)
    nt.links.new(brk.outputs["Color"], ramp_e.inputs["Fac"])
    nt.links.new(ramp_e.outputs["Color"], bsdf.inputs["Emission Color"])
    set_bsdf(bsdf, "Roughness", 0.85)
    set_bsdf(bsdf, "Emission Strength", 1.15)
    M["city"] = mat_city

    M["bowl_cream"] = make_mat("BowlCream", hex_to_lin("#f7efe1"), roughness=0.16, coat=0.9)
    M["chopstick"] = make_mat("Chopstick", hex_to_lin("#3d2214"), roughness=0.35, coat=0.5)
    return M


# ---------------------------------------------------------------------------
# Giant Yin-Yang Hotpot Cauldron & Broth
# ---------------------------------------------------------------------------
def build_pot(M, col):
    # 1. Outer cauldron lathe profile (dark hammered steel/bronze body)
    profile_body = [
        (0.0, -3.55),
        (11.6, -3.55),
        (13.8, -3.05),
        (15.4, -1.90),
        (16.25, -0.30),
        (16.05, 0.85),
        (15.60, 1.18),
        (14.90, 1.05),
        (14.90, -1.10),
        (0.0, -1.10),
    ]
    bm = bmesh.new()
    verts = [bm.verts.new((r, 0.0, z)) for (r, z) in profile_body]
    edges = [bm.edges.new((verts[i], verts[i + 1])) for i in range(len(verts) - 1)]
    bmesh.ops.spin(bm, geom=verts + edges, cent=(0, 0, 0), axis=(0, 0, 1), steps=84, angle=math.tau)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.005)
    new_mesh_obj("PotBody", bm, M["pot_metal"], col, smooth=True)

    # 2. Gleaming thick rolled brass rim torus
    bm_r = bmesh.new()
    segs_maj, segs_min = 84, 18
    r_maj, r_min = 15.62, 0.62
    rings = []
    for i in range(segs_maj):
        a = math.tau * i / segs_maj
        ca, sa = math.cos(a), math.sin(a)
        ring = []
        for j in range(segs_min):
            b = math.tau * j / segs_min
            rr = r_maj + r_min * math.cos(b) * 1.35
            zz = 1.24 + r_min * math.sin(b) * 0.72
            ring.append(bm_r.verts.new((rr * ca, rr * sa, zz)))
        rings.append(ring)
    for i in range(segs_maj):
        r0, r1 = rings[i], rings[(i + 1) % segs_maj]
        for j in range(segs_min):
            j1 = (j + 1) % segs_min
            bm_r.faces.new((r0[j], r1[j], r1[j1], r0[j1]))
    new_mesh_obj("PotBrassRim", bm_r, M["brass"], col, smooth=True)

    # Decorative outer brass belt & rivets
    bm_b = bmesh.new()
    for z_band, rad in [(0.15, 16.22), (-1.45, 15.72)]:
        bmesh.ops.create_cone(
            bm_b, cap_ends=False, segments=72, radius1=rad, radius2=rad * 0.995, depth=0.22,
            matrix=Matrix.Translation((0, 0, z_band)),
        )
    for k in range(28):
        a = math.tau * k / 28
        rx, ry = 16.28 * math.cos(a), 16.28 * math.sin(a)
        bmesh.ops.create_uvsphere(
            bm_b, u_segments=8, v_segments=6, radius=0.14,
            matrix=Matrix.Translation((rx, ry, 0.15)),
        )
    new_mesh_obj("PotBrassDecor", bm_b, M["brass"], col, smooth=True)

    # Twin heavy Chongqing curved ear handles
    for side in (-1, 1):
        bm_h = bmesh.new()
        steps = 22
        pts = []
        for i in range(steps + 1):
            t = i / steps
            ang = math.radians(-52.0 + 104.0 * t)
            rr = 16.1 + 2.35 * math.sin(t * math.pi)
            yy = side * (rr * math.cos(ang * 0.34))
            xx = rr * math.sin(ang * 0.34)
            zz = 0.65 + 0.85 * math.sin(t * math.pi)
            pts.append(Vector((xx, yy, zz)))
        _extrude_tube(bm_h, pts, 0.34, 12, cap=True)
        # Mounting collar pads
        for end in (pts[0], pts[-1]):
            bmesh.ops.create_uvsphere(
                bm_h, u_segments=10, v_segments=8, radius=0.52,
                matrix=Matrix.Translation(end) @ Matrix.Scale(0.55, 4, (0, 1, 0)),
            )
        new_mesh_obj(f"PotHandle_{side}", bm_h, M["brass"], col, smooth=True)

    # 3. Brass Yin-Yang S-curve divider wall (dips neatly under track crossings!)
    n_seg = 96
    pts_s = []
    for i in range(n_seg + 1):
        t = i / n_seg
        if t <= 0.5:
            u = t * 2.0
            a = -math.pi * 0.5 + u * math.pi
            x = R_HALF * math.cos(a)
            y = -R_HALF + R_HALF * math.sin(a)
        else:
            u = (t - 0.5) * 2.0
            a = -math.pi * 0.5 + u * math.pi
            x = -R_HALF * math.cos(a)
            y = R_HALF + R_HALF * math.sin(a)
        pts_s.append((x, y))

    bm_div = bmesh.new()
    bm_cap = bmesh.new()
    prev_ring = None
    prev_cap = None
    for i, (x, y) in enumerate(pts_s):
        p0 = Vector(pts_s[max(0, i - 1)])
        p1 = Vector(pts_s[min(n_seg, i + 1)])
        tang = (p1 - p0).normalized()
        nrm = Vector((-tang.y, tang.x))
        # Dip crest gracefully beneath the raised track deck near track crossings
        d_trk = min_dist_to_track_xy(x, y, samples=72)
        if d_trk < TRACK_HALF_W + 0.55:
            top_z = 0.24
        elif d_trk < TRACK_HALF_W + 1.55:
            f = (d_trk - (TRACK_HALF_W + 0.55)) / 1.0
            f = f * f * (3.0 - 2.0 * f)
            top_z = 0.24 + 0.72 * f
        else:
            top_z = 0.96
        half_w = 0.24
        ring = [
            bm_div.verts.new((x - nrm.x * half_w, y - nrm.y * half_w, -0.8)),
            bm_div.verts.new((x + nrm.x * half_w, y + nrm.y * half_w, -0.8)),
            bm_div.verts.new((x + nrm.x * half_w, y + nrm.y * half_w, top_z)),
            bm_div.verts.new((x - nrm.x * half_w, y - nrm.y * half_w, top_z)),
        ]
        # Rounded wider crest lip
        cw = 0.34
        cap_ring = [
            bm_cap.verts.new((x - nrm.x * cw, y - nrm.y * cw, top_z - 0.04)),
            bm_cap.verts.new((x - nrm.x * (cw * 0.7), y - nrm.y * (cw * 0.7), top_z + 0.14)),
            bm_cap.verts.new((x + nrm.x * (cw * 0.7), y + nrm.y * (cw * 0.7), top_z + 0.14)),
            bm_cap.verts.new((x + nrm.x * cw, y + nrm.y * cw, top_z - 0.04)),
        ]
        if prev_ring is not None:
            for k in range(4):
                k1 = (k + 1) % 4
                bm_div.faces.new((prev_ring[k], prev_ring[k1], ring[k1], ring[k]))
                bm_cap.faces.new((prev_cap[k], prev_cap[k1], cap_ring[k1], cap_ring[k]))
        prev_ring = ring
        prev_cap = cap_ring
    new_mesh_obj("YinYangDivider", bm_div, M["brass"], col, smooth=True)
    new_mesh_obj("YinYangDividerCap", bm_cap, M["gold_trophy"], col, smooth=True)

    # 4. Two Broth Surfaces (clean exact S-curve polygon split, zero seam gap)
    _build_broth_half("RedBrothSurface", M["red_broth"], col, side="red", pts_s=pts_s)
    _build_broth_half("ClearBrothSurface", M["clear_broth"], col, side="clear", pts_s=pts_s)


def _build_broth_half(name, mat, col, side="red", pts_s=None):
    # Fine grid inside pot, keeping faces strictly on the desired side (with slight 0.25 overlap under divider)
    bm = bmesh.new()
    step = 0.56
    nx = int((R_INNER * 2.02) / step)
    verts_grid = {}
    for iy in range(-nx // 2, nx // 2 + 1):
        for ix in range(-nx // 2, nx // 2 + 1):
            x = ix * step
            y = iy * step
            if math.hypot(x, y) > R_INNER + 0.5:
                continue
            sx = s_curve_x(y)
            if side == "red" and x > sx + 0.65:
                continue
            if side == "clear" and x < sx - 0.65:
                continue
            wave = 0.032 * math.sin(x * 0.72 + y * 0.45) + 0.022 * math.cos(x * 0.35 - y * 0.85)
            verts_grid[(ix, iy)] = bm.verts.new((x, y, BROTH_Z + wave))
    for (ix, iy), v00 in verts_grid.items():
        v10 = verts_grid.get((ix + 1, iy))
        v11 = verts_grid.get((ix + 1, iy + 1))
        v01 = verts_grid.get((ix, iy + 1))
        if v10 and v11 and v01:
            cx = (v00.co.x + v11.co.x) * 0.5
            cy = (v00.co.y + v11.co.y) * 0.5
            if math.hypot(cx, cy) <= R_INNER + 0.25:
                sx = s_curve_x(cy)
                if side == "red" and cx <= sx + 0.14:
                    bm.faces.new((v00, v10, v11, v01))
                elif side == "clear" and cx >= sx - 0.14:
                    bm.faces.new((v00, v10, v11, v01))
    new_mesh_obj(name, bm, mat, col, smooth=True)


def _extrude_tube(bm, pts, radius, segs=10, cap=True, taper=None):
    rings = []
    n = len(pts)
    for i, p in enumerate(pts):
        if i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == n - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
        ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
        u = t.cross(ref).normalized()
        v = t.cross(u).normalized()
        r = radius if taper is None else radius * taper(i / max(1, n - 1))
        ring = []
        for s in range(segs):
            a = math.tau * s / segs
            pos = p + (u * math.cos(a) + v * math.sin(a)) * r
            ring.append(bm.verts.new(pos))
        rings.append(ring)
    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(segs):
            s1 = (s + 1) % segs
            bm.faces.new((r0[s], r0[s1], r1[s1], r1[s]))
    if cap and rings:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])


# ---------------------------------------------------------------------------
# Floating Broth Ingredients
# ---------------------------------------------------------------------------
def make_chili_mesh(name, M, scale=1.0):
    bm = bmesh.new()
    pts = []
    for i in range(11):
        t = i / 10.0
        ang = t * 1.15
        pts.append(Vector((math.sin(ang) * 0.72 * scale, (t - 0.5) * 1.45 * scale, 0.08 * math.sin(t * math.pi) * scale)))

    def taper(u):
        return max(0.08, math.sin((1.0 - u) * math.pi * 0.72) * (1.0 - u * 0.35))

    _extrude_tube(bm, pts, 0.17 * scale, 10, cap=True, taper=taper)
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh, True)
    mesh.materials.append(M["chili"])
    return mesh


def make_chili_stem_mesh(name, M, scale=1.0):
    bm = bmesh.new()
    pts = [
        Vector((0.0, -0.70 * scale, 0.02 * scale)),
        Vector((-0.08 * scale, -0.92 * scale, 0.10 * scale)),
        Vector((-0.18 * scale, -1.08 * scale, 0.16 * scale)),
    ]
    _extrude_tube(bm, pts, 0.045 * scale, 6, cap=True, taper=lambda u: 1.0 - 0.45 * u)
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh, True)
    mesh.materials.append(M["chili_stem"])
    return mesh


def spawn_floating_ingredients(M, col, rng, extra_clear_near=None):
    chili_mesh = make_chili_mesh("ChiliProto", M, 1.0)
    stem_mesh = make_chili_stem_mesh("ChiliStemProto", M, 1.0)

    # Lotus root prototype (cylinder + 8 recessed dark holes on top)
    bm_lot = bmesh.new()
    bmesh.ops.create_cone(bm_lot, cap_ends=True, segments=22, radius1=0.62, radius2=0.62, depth=0.14)
    lot_mesh = bpy.data.meshes.new("LotusProto")
    bm_lot.normal_update()
    bm_lot.to_mesh(lot_mesh)
    bm_lot.free()
    set_smooth(lot_mesh, True)
    lot_mesh.materials.append(M["lotus"])

    bm_lh = bmesh.new()
    bmesh.ops.create_cone(bm_lh, cap_ends=True, segments=10, radius1=0.085, radius2=0.085, depth=0.155)
    for k in range(7):
        a = math.tau * k / 7
        bmesh.ops.create_cone(
            bm_lh, cap_ends=True, segments=10, radius1=0.085, radius2=0.085, depth=0.155,
            matrix=Matrix.Translation((0.33 * math.cos(a), 0.33 * math.sin(a), 0.0)),
        )
    lh_mesh = bpy.data.meshes.new("LotusHolesProto")
    bm_lh.normal_update()
    bm_lh.to_mesh(lh_mesh)
    bm_lh.free()
    set_smooth(lh_mesh, True)
    lh_mesh.materials.append(M["lotus_hole"])

    # Shared tiny meshes
    bm_sph = bmesh.new()
    bmesh.ops.create_uvsphere(bm_sph, u_segments=10, v_segments=8, radius=1.0)
    sph_mesh_red = bpy.data.meshes.new("BubRedMesh")
    bm_sph.to_mesh(sph_mesh_red)
    set_smooth(sph_mesh_red, True)
    sph_mesh_red.materials.append(M["oil_bubble_red"])

    sph_mesh_clr = sph_mesh_red.copy()
    sph_mesh_clr.materials.clear()
    sph_mesh_clr.materials.append(M["oil_bubble_clr"])

    sph_mesh_pep = sph_mesh_red.copy()
    sph_mesh_pep.materials.clear()
    sph_mesh_pep.materials.append(M["peppercorn"])

    sph_mesh_goji = sph_mesh_red.copy()
    sph_mesh_goji.materials.clear()
    sph_mesh_goji.materials.append(M["goji"])

    sph_mesh_jujube = sph_mesh_red.copy()
    sph_mesh_jujube.materials.clear()
    sph_mesh_jujube.materials.append(M["jujube"])
    bm_sph.free()

    # Mushroom cap mesh
    bm_m = bmesh.new()
    bmesh.ops.create_uvsphere(bm_m, u_segments=14, v_segments=8, radius=0.45)
    for v in bm_m.verts:
        if v.co.z < 0:
            v.co.z *= 0.15
        else:
            v.co.z *= 0.65
    mush_mesh = bpy.data.meshes.new("MushroomMesh")
    bm_m.normal_update()
    bm_m.to_mesh(mush_mesh)
    bm_m.free()
    set_smooth(mush_mesh, True)
    mush_mesh.materials.append(M["mushroom_cap"])

    # Scallion ring
    bm_sc = bmesh.new()
    segs = 14
    r_o, r_i, h = 0.22, 0.14, 0.08
    top_o, top_i, bot_o, bot_i = [], [], [], []
    for k in range(segs):
        a = math.tau * k / segs
        ca, sa = math.cos(a), math.sin(a)
        top_o.append(bm_sc.verts.new((r_o * ca, r_o * sa, h)))
        top_i.append(bm_sc.verts.new((r_i * ca, r_i * sa, h)))
        bot_o.append(bm_sc.verts.new((r_o * ca, r_o * sa, 0)))
        bot_i.append(bm_sc.verts.new((r_i * ca, r_i * sa, 0)))
    for k in range(segs):
        k1 = (k + 1) % segs
        bm_sc.faces.new((top_o[k], top_o[k1], top_i[k1], top_i[k]))
        bm_sc.faces.new((bot_i[k], bot_i[k1], bot_o[k1], bot_o[k]))
        bm_sc.faces.new((bot_o[k], bot_o[k1], top_o[k1], top_o[k]))
        bm_sc.faces.new((top_i[k], top_i[k1], bot_i[k1], bot_i[k]))
    scal_mesh = bpy.data.meshes.new("ScallionMesh")
    bm_sc.normal_update()
    bm_sc.to_mesh(scal_mesh)
    bm_sc.free()
    set_smooth(scal_mesh, True)
    scal_mesh.materials.append(M["scallion"])

    # Corn slice mesh
    bm_cn = bmesh.new()
    bmesh.ops.create_cone(bm_cn, cap_ends=True, segments=14, radius1=0.38, radius2=0.38, depth=0.26)
    corn_mesh = bpy.data.meshes.new("CornMesh")
    bm_cn.normal_update()
    bm_cn.to_mesh(corn_mesh)
    bm_cn.free()
    set_smooth(corn_mesh, True)
    corn_mesh.materials.append(M["corn"])

    def place_inst(name, mesh, loc, rot=(0, 0, 0), scl=(1, 1, 1)):
        o = bpy.data.objects.new(name, mesh)
        o.location = loc
        o.rotation_euler = rot
        o.scale = scl
        col.objects.link(o)
        return o

    def sample_spot(want_red):
        for _ in range(40):
            r = math.sqrt(rng.random()) * (R_INNER - 0.85)
            a = rng.random() * math.tau
            x, y = r * math.cos(a), r * math.sin(a)
            if is_red_soup(x, y) != want_red:
                continue
            if s_curve_dist(x, y) < 0.75:
                continue
            if min_dist_to_track_xy(x, y, samples=48) < TRACK_HALF_W + 0.55:
                continue
            return x, y
        return None

    # Red broth: chilies, peppercorns, scallion rings, simmering oil bubbles
    for i in range(30):
        sp = sample_spot(True)
        if not sp:
            continue
        x, y = sp
        yaw = rng.random() * math.tau
        s = rng.uniform(0.75, 1.25)
        place_inst(f"Chili_{i}", chili_mesh, (x, y, 0.05), (0.08, -0.05, yaw), (s, s, s))
        place_inst(f"ChiliStem_{i}", stem_mesh, (x, y, 0.05), (0.08, -0.05, yaw), (s, s, s))
    for i in range(28):
        sp = sample_spot(True)
        if not sp:
            continue
        x, y = sp
        rad = rng.uniform(0.11, 0.19)
        place_inst(f"Pepper_{i}", sph_mesh_pep, (x, y, rad * 0.4), (0, 0, 0), (rad, rad, rad))
    for i in range(18):
        sp = sample_spot(True)
        if not sp:
            continue
        x, y = sp
        place_inst(f"Scallion_{i}", scal_mesh, (x, y, 0.02), (rng.uniform(-0.1, 0.1), rng.uniform(-0.1, 0.1), rng.random() * 6.28))
    for i in range(34):
        sp = sample_spot(True)
        if not sp:
            continue
        x, y = sp
        rad = rng.uniform(0.14, 0.42)
        place_inst(f"BubbleR_{i}", sph_mesh_red, (x, y, 0.0), (0, 0, 0), (rad, rad, rad * 0.46))

    # Clear broth: lotus root slices, goji berries, jujubes, mushrooms, corn, bubbles
    clear_extra = extra_clear_near or []
    for i in range(13):
        if i < len(clear_extra):
            x, y = clear_extra[i]
        else:
            sp = sample_spot(False)
            if not sp:
                continue
            x, y = sp
        s = rng.uniform(0.82, 1.18)
        rot = (rng.uniform(-0.08, 0.08), rng.uniform(-0.08, 0.08), rng.random() * 6.28)
        place_inst(f"Lotus_{i}", lot_mesh, (x, y, 0.045), rot, (s, s, s))
        place_inst(f"LotusH_{i}", lh_mesh, (x, y, 0.045), rot, (s, s, s))
    for i in range(28):
        sp = sample_spot(False)
        if not sp:
            continue
        x, y = sp
        s = rng.uniform(0.13, 0.21)
        place_inst(f"Goji_{i}", sph_mesh_goji, (x, y, 0.05), (0, 0, rng.random() * 6.28), (s * 1.65, s * 0.85, s * 0.8))
    for i in range(12):
        sp = sample_spot(False)
        if not sp:
            continue
        x, y = sp
        s = rng.uniform(0.24, 0.34)
        place_inst(f"Jujube_{i}", sph_mesh_jujube, (x, y, 0.08), (0, 0, rng.random() * 6.28), (s * 1.45, s * 0.92, s * 0.85))
    for i in range(11):
        sp = sample_spot(False)
        if not sp:
            continue
        x, y = sp
        s = rng.uniform(0.82, 1.25)
        place_inst(f"Mush_{i}", mush_mesh, (x, y, 0.04), (rng.uniform(-0.18, 0.18), rng.uniform(-0.18, 0.18), rng.random() * 6.28), (s, s, s))
    for i in range(8):
        sp = sample_spot(False)
        if not sp:
            continue
        x, y = sp
        place_inst(f"Corn_{i}", corn_mesh, (x, y, 0.05), (rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12), rng.random() * 6.28))
    for i in range(22):
        sp = sample_spot(False)
        if not sp:
            continue
        x, y = sp
        rad = rng.uniform(0.12, 0.36)
        place_inst(f"BubbleC_{i}", sph_mesh_clr, (x, y, 0.0), (0, 0, 0), (rad, rad, rad * 0.42))


# ---------------------------------------------------------------------------
# Race Track, Curbs, Dashes, Start/Finish Arch & Bamboo Shortcut Bridge
# ---------------------------------------------------------------------------
def build_track(M, col):
    segs = 112
    bm_road = bmesh.new()
    bm_slab = bmesh.new()
    prev_top = None
    prev_slb = None
    slab_d = 0.24
    for i in range(segs + 1):
        th = math.tau * (i % segs) / segs
        p, tang, right, _ = track_frame(th)
        il = p - right * TRACK_HALF_W
        ir = p + right * TRACK_HALF_W
        r_ring = [bm_road.verts.new(il), bm_road.verts.new(ir)]
        s_ring = [
            bm_slab.verts.new(il - Vector((0, 0, 0.01))),
            bm_slab.verts.new(ir - Vector((0, 0, 0.01))),
            bm_slab.verts.new(ir - Vector((0, 0, slab_d))),
            bm_slab.verts.new(il - Vector((0, 0, slab_d))),
        ]
        if prev_top is not None:
            bm_road.faces.new((prev_top[0], prev_top[1], r_ring[1], r_ring[0]))
            for k in range(4):
                k1 = (k + 1) % 4
                bm_slab.faces.new((prev_slb[k], prev_slb[k1], s_ring[k1], s_ring[k]))
        prev_top = r_ring
        prev_slb = s_ring
    new_mesh_obj("TrackAsphalt", bm_road, M["asphalt"], col, smooth=True)
    new_mesh_obj("TrackSlab", bm_slab, M["track_slab"], col, smooth=False)

    # Support pylons dropping cleanly from BELOW road slab into broth (no poking through asphalt!)
    bm_py = bmesh.new()
    for i in range(18):
        th = math.tau * i / 18.0
        p, _, right, _ = track_frame(th)
        for sgn in (-0.72, 0.72):
            px = p + right * (TRACK_HALF_W * sgn)
            top_z = p.z - slab_d - 0.02
            bot_z = -1.0
            h_py = top_z - bot_z
            bmesh.ops.create_cone(
                bm_py, cap_ends=True, segments=10, radius1=0.22, radius2=0.18, depth=h_py,
                matrix=Matrix.Translation((px.x, px.y, (top_z + bot_z) * 0.5)),
            )
    new_mesh_obj("TrackPylons", bm_py, M["pot_metal"], col, smooth=True)

    # Alternating raised red & white beveled rumble curbs + center dashes
    bm_cr = bmesh.new()
    bm_cw = bmesh.new()
    bm_ln = bmesh.new()
    n_curb = 96
    for i in range(n_curb):
        th0 = math.tau * i / n_curb
        th1 = math.tau * (i + 1) / n_curb
        p0, _, r0, _ = track_frame(th0)
        p1, _, r1, _ = track_frame(th1)
        target_bm = bm_cr if (i % 2 == 0) else bm_cw
        for sgn in (-1.0, 1.0):
            a_in = p0 + r0 * (sgn * (TRACK_HALF_W - 0.04))
            a_out = p0 + r0 * (sgn * (TRACK_HALF_W + 0.34))
            b_in = p1 + r1 * (sgn * (TRACK_HALF_W - 0.04))
            b_out = p1 + r1 * (sgn * (TRACK_HALF_W + 0.34))
            _add_thick_quad(target_bm, a_in, a_out, b_out, b_in, z_up=0.075, z_dn=-0.10)
        # Painted center dashes
        if i % 2 == 0:
            th_m = math.tau * (i + 0.68) / n_curb
            pm, _, rm, _ = track_frame(th_m)
            _add_thick_quad(
                bm_ln,
                p0 - r0 * 0.11, p0 + r0 * 0.11,
                pm + rm * 0.11, pm - rm * 0.11,
                z_up=0.018, z_dn=0.0,
            )
    new_mesh_obj("CurbsRed", bm_cr, M["curb_red"], col, smooth=False, bevel_width=0.025, bevel_segs=2)
    new_mesh_obj("CurbsWhite", bm_cw, M["curb_white"], col, smooth=False, bevel_width=0.025, bevel_segs=2)
    new_mesh_obj("CenterDashes", bm_ln, M["lane_white"], col, smooth=False)

    # Checkered start/finish line stripe at theta_arch
    theta_arch = math.pi * 0.42
    p_a, tang_a, right_a, _ = track_frame(theta_arch)
    bm_chk_w = bmesh.new()
    bm_chk_b = bmesh.new()
    cols = 10
    rows = 2
    for r_i in range(rows):
        for c_i in range(cols):
            u0 = -TRACK_HALF_W + (2.0 * TRACK_HALF_W * c_i) / cols
            u1 = -TRACK_HALF_W + (2.0 * TRACK_HALF_W * (c_i + 1)) / cols
            v0 = -0.5 + r_i * 0.5
            v1 = v0 + 0.5
            tbm = bm_chk_w if (r_i + c_i) % 2 == 0 else bm_chk_b
            q0 = p_a + right_a * u0 + tang_a * v0
            q1 = p_a + right_a * u1 + tang_a * v0
            q2 = p_a + right_a * u1 + tang_a * v1
            q3 = p_a + right_a * u0 + tang_a * v1
            _add_thick_quad(tbm, q0, q1, q2, q3, z_up=0.022, z_dn=0.0)
    new_mesh_obj("StartCheckW", bm_chk_w, M["curb_white"], col, smooth=False)
    new_mesh_obj("StartCheckB", bm_chk_b, M["check_black"], col, smooth=False)

    # Start / Finish Arch Gantry
    build_start_arch(M, col, theta_arch)

    # Bamboo Plank Shortcut Bridge spanning across inner courtyard over S-curve!
    build_bamboo_bridge(M, col, math.pi * 0.92, math.pi * 0.08)


def _add_thick_quad(bm, a, b, c, d, z_up=0.06, z_dn=0.0):
    up = Vector((0, 0, z_up))
    dn = Vector((0, 0, z_dn))
    vt = [bm.verts.new(p + up) for p in (a, b, c, d)]
    vb = [bm.verts.new(p + dn) for p in (a, b, c, d)]
    bm.faces.new(vt)
    bm.faces.new(vb[::-1])
    for k in range(4):
        k1 = (k + 1) % 4
        bm.faces.new((vb[k], vb[k1], vt[k1], vt[k]))


def build_start_arch(M, col, theta):
    p, tang, right, _ = track_frame(theta)
    rot_z = math.atan2(right.y, right.x)
    arch_parent = bpy.data.objects.new("StartArch", None)
    arch_parent.location = p
    arch_parent.rotation_euler = (0, 0, rot_z)
    col.objects.link(arch_parent)

    span = TRACK_HALF_W + 0.55
    pillar_h = 4.95
    bm_p = bmesh.new()
    bm_g = bmesh.new()
    for sgn in (-1.0, 1.0):
        px = sgn * span
        # Main lacquered crimson pillar
        bmesh.ops.create_cone(
            bm_p, cap_ends=True, segments=16, radius1=0.34, radius2=0.25, depth=pillar_h,
            matrix=Matrix.Translation((px, 0.0, pillar_h * 0.5 - 0.15)),
        )
        # Gold plinth & decorative collar rings
        bmesh.ops.create_cone(
            bm_g, cap_ends=True, segments=16, radius1=0.46, radius2=0.40, depth=0.45,
            matrix=Matrix.Translation((px, 0.0, 0.12)),
        )
        for z_ring in (1.6, 3.3, 4.75):
            bmesh.ops.create_cone(
                bm_g, cap_ends=True, segments=16, radius1=0.36, radius2=0.36, depth=0.18,
                matrix=Matrix.Translation((px, 0.0, z_ring)),
            )
    # Crossbar signboard
    bmesh.ops.create_cube(
        bm_p, size=1.0,
        matrix=Matrix.Translation((0.0, 0.0, pillar_h - 0.35)) @ Matrix.Diagonal((span * 2.38, 0.52, 1.28, 1.0)),
    )
    # Upturned Chongqing gold roof eaves on top
    bmesh.ops.create_cube(
        bm_g, size=1.0,
        matrix=Matrix.Translation((0.0, 0.0, pillar_h + 0.42)) @ Matrix.Diagonal((span * 2.75, 0.72, 0.22, 1.0)),
    )
    for sgn in (-1.0, 1.0):
        bmesh.ops.create_cone(
            bm_g, cap_ends=True, segments=8, radius1=0.24, radius2=0.05, depth=1.15,
            matrix=Matrix.Translation((sgn * (span * 1.48), 0.0, pillar_h + 0.62))
            @ Matrix.Rotation(sgn * math.radians(-62.0), 4, "Y"),
        )
    o_p = new_mesh_obj("ArchPillars", bm_p, M["lacquer_red"], col, smooth=True, bevel_width=0.04, bevel_segs=2)
    o_g = new_mesh_obj("ArchGoldTrim", bm_g, M["gold_trophy"], col, smooth=True, bevel_width=0.03, bevel_segs=2)
    o_p.parent = arch_parent
    o_g.parent = arch_parent

    # 3D beveled glowing "HOTPOT GP" lettering on BOTH front and back of banner
    font_b = load_font(FONT_BOLD_PATH)
    for face_sgn, rot_f in ((1.0, math.pi), (-1.0, 0.0)):
        txt_curve = bpy.data.curves.new(f"ArchText_{face_sgn}", "FONT")
        txt_curve.body = "HOTPOT GP"
        txt_curve.align_x = "CENTER"
        txt_curve.align_y = "CENTER"
        txt_curve.size = 0.78
        txt_curve.extrude = 0.06
        txt_curve.bevel_depth = 0.018
        if font_b:
            txt_curve.font = font_b
        txt_obj = bpy.data.objects.new(f"ArchTextObj_{face_sgn}", txt_curve)
        txt_obj.data.materials.append(M["gold_trophy"])
        txt_obj.location = (0.0, face_sgn * 0.30, pillar_h - 0.35)
        txt_obj.rotation_euler = (math.pi * 0.5, 0.0, rot_f)
        txt_obj.parent = arch_parent
        col.objects.link(txt_obj)


def build_bamboo_bridge(M, col, th_a, th_b):
    pa, _, _, _ = track_frame(th_a)
    pb, _, _, _ = track_frame(th_b)
    # Curve gently southward/upward over the central S-divider courtyard
    pmid = (pa + pb) * 0.5 + Vector((0.0, -1.6, 1.35))
    steps = 22
    pts = []
    for i in range(steps + 1):
        t = i / steps
        p = (1 - t) ** 2 * pa + 2 * (1 - t) * t * pmid + t ** 2 * pb
        pts.append(p)

    bm_planks = bmesh.new()
    bm_rails = bmesh.new()
    bm_glow = bmesh.new()
    half_w = 1.18
    for i in range(steps):
        p0, p1 = pts[i], pts[i + 1]
        mid = (p0 + p1) * 0.5
        d = (p1 - p0).normalized()
        rt = d.cross(Vector((0, 0, 1))).normalized()
        seg_len = (p1 - p0).length
        mat_local = Matrix((
            (rt.x, d.x, 0.0, mid.x),
            (rt.y, d.y, 0.0, mid.y),
            (0.0, d.z, 1.0, mid.z),
            (0.0, 0.0, 0.0, 1.0),
        ))
        bmesh.ops.create_cube(
            bm_planks, size=1.0,
            matrix=mat_local @ Matrix.Diagonal((half_w * 2.0, seg_len * 0.84, 0.14, 1.0)),
        )
        # Side emerald shortcut glow trim
        for sgn in (-1.0, 1.0):
            edge_m = mat_local @ Matrix.Translation((sgn * (half_w - 0.12), 0.0, 0.08))
            bmesh.ops.create_cube(
                bm_glow, size=1.0,
                matrix=edge_m @ Matrix.Diagonal((0.09, seg_len * 0.72, 0.04, 1.0)),
            )
    # Continuous bamboo side rails & posts
    for sgn in (-1.0, 1.0):
        rail_pts = [p + (pts[min(steps, i + 1)] - pts[max(0, i - 1)]).cross(Vector((0, 0, 1))).normalized() * (sgn * (half_w + 0.08)) + Vector((0, 0, 0.58))
                    for i, p in enumerate(pts)]
        _extrude_tube(bm_rails, rail_pts, 0.085, 8, cap=True)
        for i in range(0, steps + 1, 3):
            rp = rail_pts[i]
            bmesh.ops.create_cone(
                bm_rails, cap_ends=True, segments=8, radius1=0.075, radius2=0.065, depth=0.80,
                matrix=Matrix.Translation((rp.x, rp.y, rp.z - 0.34)),
            )
    new_mesh_obj("BambooBridgePlanks", bm_planks, M["bamboo"], col, smooth=False, bevel_width=0.025, bevel_segs=2)
    new_mesh_obj("BambooBridgeRails", bm_rails, M["bamboo_cord"], col, smooth=True)
    new_mesh_obj("BambooBridgeGlow", bm_glow, M["boost_green"], col, smooth=False)


# ---------------------------------------------------------------------------
# Hero-Quality Multi-Part Kart Builder
# ---------------------------------------------------------------------------
def build_kart(
    name, M, col, location, yaw,
    primary_hex, secondary_hex, helmet_hex,
    topping="chili", visor_gold=False,
    steer_deg=0.0, roll_deg=0.0, pitch_deg=0.0,
    scale=1.0, flame_mode="hot", flame_scale=1.0,
    shield=False, stun_stars=False, drift_sparks=False,
):
    root = bpy.data.objects.new(name, None)
    root.location = location
    root.rotation_euler = (math.radians(pitch_deg), math.radians(roll_deg), yaw)
    root.scale = (scale, scale, scale)
    col.objects.link(root)

    mat_pri = make_mat(f"KPri_{name}", hex_to_lin(primary_hex), metallic=0.18, roughness=0.16, coat=1.0, coat_rough=0.04)
    mat_sec = make_mat(f"KSec_{name}", hex_to_lin(secondary_hex), metallic=0.10, roughness=0.20, coat=0.95, coat_rough=0.05)
    mat_helm = make_mat(f"KHelm_{name}", hex_to_lin(helmet_hex), metallic=0.14, roughness=0.10, coat=1.0, coat_rough=0.02)
    mat_suit = make_mat(f"KSuit_{name}", hex_to_lin(secondary_hex), roughness=0.45, coat=0.15)

    def attach(obj):
        obj.parent = root
        return obj

    # 1. Sculpted rounded beveled racing chassis (facing +Y forward in local space!)
    bm_body = bmesh.new()
    # Lower floorpan tub
    bmesh.ops.create_cube(
        bm_body, size=1.0,
        matrix=Matrix.Translation((0.0, 0.0, 0.30)) @ Matrix.Diagonal((1.06, 1.88, 0.24, 1.0)),
    )
    # Tapered sleek nose cone sloping down slightly
    v_n = bmesh.ops.create_cube(
        bm_body, size=1.0,
        matrix=Matrix.Translation((0.0, 0.92, 0.38)) @ Matrix.Diagonal((0.76, 0.68, 0.28, 1.0)),
    )
    for v in v_n["verts"]:
        if v.co.y > 1.0:
            v.co.x *= 0.68
            v.co.z -= 0.08
    # Sculpted side pods left & right
    for sgn in (-1.0, 1.0):
        bmesh.ops.create_cube(
            bm_body, size=1.0,
            matrix=Matrix.Translation((sgn * 0.50, -0.05, 0.42)) @ Matrix.Diagonal((0.36, 1.24, 0.34, 1.0)),
        )
    # Rear engine cowl hump
    bmesh.ops.create_cube(
        bm_body, size=1.0,
        matrix=Matrix.Translation((0.0, -0.68, 0.50)) @ Matrix.Diagonal((0.92, 0.68, 0.42, 1.0)),
    )
    attach(new_mesh_obj(f"{name}_Body", bm_body, mat_pri, col, smooth=True, bevel_width=0.075, bevel_segs=3))

    # Secondary accent nose bumper + stripe fairings
    bm_sec = bmesh.new()
    bmesh.ops.create_cube(
        bm_sec, size=1.0,
        matrix=Matrix.Translation((0.0, 1.24, 0.26)) @ Matrix.Diagonal((0.86, 0.24, 0.16, 1.0)),
    )
    bmesh.ops.create_cube(
        bm_sec, size=1.0,
        matrix=Matrix.Translation((0.0, 0.80, 0.50)) @ Matrix.Diagonal((0.32, 0.86, 0.09, 1.0)),
    )
    for sgn in (-1.0, 1.0):
        bmesh.ops.create_cube(
            bm_sec, size=1.0,
            matrix=Matrix.Translation((sgn * 0.65, -0.05, 0.42)) @ Matrix.Diagonal((0.09, 0.96, 0.18, 1.0)),
        )
    attach(new_mesh_obj(f"{name}_Trim", bm_sec, mat_sec, col, smooth=True, bevel_width=0.04, bevel_segs=2))

    # Cockpit interior & bucket seat backrest
    bm_cp = bmesh.new()
    bmesh.ops.create_cube(
        bm_cp, size=1.0,
        matrix=Matrix.Translation((0.0, -0.08, 0.44)) @ Matrix.Diagonal((0.64, 0.72, 0.20, 1.0)),
    )
    bmesh.ops.create_cube(
        bm_cp, size=1.0,
        matrix=Matrix.Translation((0.0, -0.34, 0.64)) @ Matrix.Rotation(math.radians(-16), 4, "X")
        @ Matrix.Diagonal((0.56, 0.16, 0.46, 1.0)),
    )
    attach(new_mesh_obj(f"{name}_Cockpit", bm_cp, M["dark_trim"], col, smooth=True, bevel_width=0.035, bevel_segs=2))

    # Twin round headlights on nose
    bm_hl = bmesh.new()
    for sgn in (-1.0, 1.0):
        bmesh.ops.create_uvsphere(
            bm_hl, u_segments=12, v_segments=8, radius=0.095,
            matrix=Matrix.Translation((sgn * 0.30, 1.19, 0.42)) @ Matrix.Scale(0.55, 4, (0, 1, 0)),
        )
    attach(new_mesh_obj(f"{name}_Headlights", bm_hl, M["headlight"], col, smooth=True))

    # Steering column & torus steering wheel
    bm_st = bmesh.new()
    bmesh.ops.create_cone(
        bm_st, cap_ends=True, segments=10, radius1=0.038, radius2=0.032, depth=0.38,
        matrix=Matrix.Translation((0.0, 0.30, 0.62)) @ Matrix.Rotation(math.radians(38), 4, "X"),
    )
    sw_center = Vector((0.0, 0.18, 0.76))
    sw_rot = Matrix.Rotation(math.radians(52), 4, "X")
    _add_torus(bm_st, sw_center, sw_rot, r_maj=0.14, r_min=0.028, seg_maj=20, seg_min=8)
    attach(new_mesh_obj(f"{name}_Wheel", bm_st, M["dark_trim"], col, smooth=True))

    # Driver: torso, gloved arms reaching steering wheel, glossy helmet sphere + curved visor!
    bm_tr = bmesh.new()
    bmesh.ops.create_cone(
        bm_tr, cap_ends=True, segments=14, radius1=0.23, radius2=0.20, depth=0.40,
        matrix=Matrix.Translation((0.0, -0.14, 0.68)),
    )
    for sgn in (-1.0, 1.0):
        arm_pts = [
            Vector((sgn * 0.21, -0.10, 0.80)),
            Vector((sgn * 0.26, 0.05, 0.76)),
            Vector((sgn * 0.14, 0.18, 0.76)),
        ]
        _extrude_tube(bm_tr, arm_pts, 0.068, 8, cap=True)
    attach(new_mesh_obj(f"{name}_DriverTorso", bm_tr, mat_suit, col, smooth=True))

    # Gloves gripping wheel
    bm_gl = bmesh.new()
    for sgn in (-1.0, 1.0):
        bmesh.ops.create_uvsphere(
            bm_gl, u_segments=10, v_segments=8, radius=0.072,
            matrix=Matrix.Translation((sgn * 0.135, 0.18, 0.76)),
        )
    attach(new_mesh_obj(f"{name}_Gloves", bm_gl, M["dark_trim"], col, smooth=True))

    # Oversized glossy helmet sphere + stripe crest
    helm_pos = Vector((0.0, -0.12, 1.12))
    bm_h = bmesh.new()
    bmesh.ops.create_uvsphere(bm_h, u_segments=24, v_segments=18, radius=0.285, matrix=Matrix.Translation(helm_pos))
    attach(new_mesh_obj(f"{name}_Helmet", bm_h, mat_helm, col, smooth=True))

    # Helmet visor curved forward shell (high contrast glossy dark or gold!)
    bm_v = bmesh.new()
    bmesh.ops.create_uvsphere(
        bm_v, u_segments=18, v_segments=12, radius=0.268,
        matrix=Matrix.Translation(helm_pos + Vector((0.0, 0.065, 0.01))) @ Matrix.Diagonal((0.98, 0.92, 0.56, 1.0)),
    )
    attach(new_mesh_obj(f"{name}_Visor", bm_v, M["visor_gold"] if visor_gold else M["visor"], col, smooth=True))

    # Rear racing spoiler wing + twin struts + curved endplates
    bm_sp = bmesh.new()
    for sgn in (-1.0, 1.0):
        bmesh.ops.create_cube(
            bm_sp, size=1.0,
            matrix=Matrix.Translation((sgn * 0.34, -0.84, 0.86)) @ Matrix.Rotation(math.radians(-18), 4, "X")
            @ Matrix.Diagonal((0.08, 0.24, 0.44, 1.0)),
        )
    bmesh.ops.create_cube(
        bm_sp, size=1.0,
        matrix=Matrix.Translation((0.0, -0.92, 1.10)) @ Matrix.Rotation(math.radians(14), 4, "X")
        @ Matrix.Diagonal((1.42, 0.42, 0.085, 1.0)),
    )
    for sgn in (-1.0, 1.0):
        bmesh.ops.create_cube(
            bm_sp, size=1.0,
            matrix=Matrix.Translation((sgn * 0.72, -0.92, 1.12)) @ Matrix.Diagonal((0.07, 0.48, 0.28, 1.0)),
        )
    attach(new_mesh_obj(f"{name}_Spoiler", bm_sp, mat_sec, col, smooth=True, bevel_width=0.025, bevel_segs=2))

    # Twin metallic exhaust pipes angled skyward + emissive turbo flame cones!
    bm_ex = bmesh.new()
    bm_fl_out = bmesh.new()
    bm_fl_in = bmesh.new()
    for sgn in (-1.0, 1.0):
        m_ex = (
            Matrix.Translation((sgn * 0.27, -1.04, 0.56))
            @ Matrix.Rotation(math.radians(74), 4, "X")
            @ Matrix.Rotation(sgn * math.radians(-12), 4, "Z")
        )
        bmesh.ops.create_cone(bm_ex, cap_ends=True, segments=14, radius1=0.09, radius2=0.115, depth=0.46, matrix=m_ex)
        if flame_scale > 0.01:
            flen = 0.92 * flame_scale
            m_fl = (
                Matrix.Translation((sgn * 0.27, -1.08 - flen * 0.38, 0.57 + flen * 0.11))
                @ Matrix.Rotation(math.radians(74), 4, "X")
                @ Matrix.Rotation(sgn * math.radians(-10), 4, "Z")
            )
            bmesh.ops.create_cone(
                bm_fl_out, cap_ends=True, segments=12, radius1=0.092 * min(1.35, flame_scale), radius2=0.008,
                depth=flen, matrix=m_fl,
            )
            bmesh.ops.create_cone(
                bm_fl_in, cap_ends=True, segments=10, radius1=0.052 * min(1.25, flame_scale), radius2=0.005,
                depth=flen * 0.62, matrix=m_fl,
            )
    attach(new_mesh_obj(f"{name}_Exhausts", bm_ex, M["chrome"], col, smooth=True))
    if flame_scale > 0.01:
        f_mat = M["flame_cool"] if flame_mode == "cool" else M["flame_hot"]
        o_fo = attach(new_mesh_obj(f"{name}_FlamesOut", bm_fl_out, f_mat, col, smooth=True))
        o_fi = attach(new_mesh_obj(f"{name}_FlamesIn", bm_fl_in, M["flame_core"], col, smooth=True))
        o_fo.visible_shadow = False
        o_fi.visible_shadow = False

    # 4 Chunky Racing Wheels (axles + rubber tires + gold/silver rims + hubcaps)
    wheel_specs = [
        (-0.68, 0.66, 0.27, 0.22, steer_deg),   # FL
        (0.68, 0.66, 0.27, 0.22, steer_deg),    # FR
        (-0.76, -0.60, 0.34, 0.29, 0.0),        # RL
        (0.76, -0.60, 0.34, 0.29, 0.0),         # RR
    ]
    bm_ax = bmesh.new()
    bmesh.ops.create_cone(
        bm_ax, cap_ends=True, segments=10, radius1=0.05, radius2=0.05, depth=1.34,
        matrix=Matrix.Translation((0.0, 0.66, 0.27)) @ Matrix.Rotation(math.pi * 0.5, 4, "Y"),
    )
    bmesh.ops.create_cone(
        bm_ax, cap_ends=True, segments=10, radius1=0.06, radius2=0.06, depth=1.48,
        matrix=Matrix.Translation((0.0, -0.60, 0.34)) @ Matrix.Rotation(math.pi * 0.5, 4, "Y"),
    )
    attach(new_mesh_obj(f"{name}_Axles", bm_ax, M["chrome"], col, smooth=True))

    for idx, (wx, wy, wr, ww, s_deg) in enumerate(wheel_specs):
        w_root = bpy.data.objects.new(f"{name}_Wheel{idx}", None)
        w_root.location = (wx, wy, wr)
        w_root.rotation_euler = (0, 0, math.radians(s_deg))
        w_root.parent = root
        col.objects.link(w_root)

        bm_t = bmesh.new()
        bmesh.ops.create_cone(
            bm_t, cap_ends=True, segments=22, radius1=wr, radius2=wr, depth=ww,
            matrix=Matrix.Rotation(math.pi * 0.5, 4, "Y"),
        )
        o_t = new_mesh_obj(f"{name}_Tire{idx}", bm_t, M["tire"], col, smooth=True, bevel_width=0.045, bevel_segs=2)
        o_t.parent = w_root

        bm_rim = bmesh.new()
        bmesh.ops.create_cone(
            bm_rim, cap_ends=True, segments=18, radius1=wr * 0.58, radius2=wr * 0.58, depth=ww + 0.03,
            matrix=Matrix.Rotation(math.pi * 0.5, 4, "Y"),
        )
        bmesh.ops.create_cone(
            bm_rim, cap_ends=True, segments=10, radius1=wr * 0.22, radius2=wr * 0.16, depth=ww + 0.09,
            matrix=Matrix.Rotation(math.pi * 0.5, 4, "Y"),
        )
        o_r = new_mesh_obj(f"{name}_Rim{idx}", bm_rim, M["gold_trophy"], col, smooth=True)
        o_r.parent = w_root

    # Signature Hotpot Ingredient Topping mounted prominently behind cockpit / hood!
    _add_kart_topping(name, topping, M, col, attach)

    # Optional Cilantro/Jujube Shield Bubble sphere
    if shield:
        bm_sh = bmesh.new()
        bmesh.ops.create_uvsphere(bm_sh, u_segments=28, v_segments=20, radius=1.56, matrix=Matrix.Translation((0.0, 0.0, 0.72)))
        o_sh = attach(new_mesh_obj(f"{name}_Shield", bm_sh, M["shield"], col, smooth=True))
        o_sh.visible_shadow = False

    # Optional Orbiting Peppercorn Stun Stars above helmet!
    if stun_stars:
        bm_st = bmesh.new()
        for k in range(5):
            a = math.tau * k / 5.0
            pos = Vector((0.52 * math.cos(a), -0.10 + 0.52 * math.sin(a), 1.62 + 0.06 * math.sin(k * 2.0)))
            _add_star_3d(bm_st, pos, r_out=0.17, r_in=0.075, thick=0.07)
        o_st = attach(new_mesh_obj(f"{name}_StunStars", bm_st, M["spark_gold"], col, smooth=False))
        o_st.visible_shadow = False

    # Optional Drift Spark Arc off rear outer tire (sleek tapered sparks, not blocky dots)
    if drift_sparks:
        bm_sc = bmesh.new()
        bm_sg = bmesh.new()
        for k in range(10):
            px = 0.88 + 0.14 * (k % 3) + 0.06 * k
            py = -0.85 - k * 0.18
            pz = 0.10 + 0.06 * math.sin(k * 0.9) + (k % 2) * 0.05
            rad = 0.042 + 0.018 * (1.0 - k / 11.0)
            target = bm_sc if k % 2 == 0 else bm_sg
            bmesh.ops.create_cone(
                target, cap_ends=True, segments=6, radius1=rad, radius2=0.005, depth=0.36,
                matrix=Matrix.Translation((px, py, pz)) @ Matrix.Rotation(math.radians(78), 4, "X")
                @ Matrix.Rotation(math.radians(18), 4, "Z"),
            )
        o_sc = attach(new_mesh_obj(f"{name}_SparksC", bm_sc, M["spark_cyan"], col, smooth=False))
        o_sg = attach(new_mesh_obj(f"{name}_SparksG", bm_sg, M["spark_gold"], col, smooth=False))
        o_sc.visible_shadow = False
        o_sg.visible_shadow = False

    return root


def _add_torus(bm, center, rot_mat, r_maj=0.14, r_min=0.028, seg_maj=18, seg_min=8):
    rings = []
    for i in range(seg_maj):
        a = math.tau * i / seg_maj
        ca, sa = math.cos(a), math.sin(a)
        ring = []
        for j in range(seg_min):
            b = math.tau * j / seg_min
            rr = r_maj + r_min * math.cos(b)
            local = Vector((rr * ca, rr * sa, r_min * math.sin(b)))
            ring.append(bm.verts.new(center + (rot_mat @ local)))
        rings.append(ring)
    for i in range(seg_maj):
        r0, r1 = rings[i], rings[(i + 1) % seg_maj]
        for j in range(seg_min):
            j1 = (j + 1) % seg_min
            bm.faces.new((r0[j], r1[j], r1[j1], r0[j1]))


def _add_star_3d(bm, pos, r_out=0.18, r_in=0.07, thick=0.06):
    verts_f = []
    verts_b = []
    for i in range(10):
        a = math.tau * i / 10.0
        r = r_out if i % 2 == 0 else r_in
        verts_f.append(bm.verts.new(pos + Vector((r * math.cos(a), thick * 0.5, r * math.sin(a)))))
        verts_b.append(bm.verts.new(pos + Vector((r * math.cos(a), -thick * 0.5, r * math.sin(a)))))
    cf = bm.verts.new(pos + Vector((0, thick * 0.85, 0)))
    cb = bm.verts.new(pos + Vector((0, -thick * 0.85, 0)))
    for i in range(10):
        i1 = (i + 1) % 10
        bm.faces.new((cf, verts_f[i], verts_f[i1]))
        bm.faces.new((cb, verts_b[i1], verts_b[i]))
        bm.faces.new((verts_f[i], verts_b[i], verts_b[i1], verts_f[i1]))


def _add_kart_topping(name, topping, M, col, attach):
    pos = Vector((0.0, -0.62, 0.84))
    if topping == "chili":
        bm = bmesh.new()
        pts = [Vector((0.0, -0.35 + t * 0.82, 0.14 * math.sin(t * math.pi))) for t in [i / 8.0 for i in range(9)]]
        _extrude_tube(bm, pts, 0.145, 10, cap=True, taper=lambda u: max(0.12, math.sin((1.0 - u) * math.pi * 0.72)))
        o = attach(new_mesh_obj(f"{name}_TopChili", bm, M["chili"], col, smooth=True))
        o.location = pos + Vector((0, 0.08, 0.08))
        o.rotation_euler = (math.radians(16), 0, math.radians(-12))
    elif topping == "egg":
        bm_w = bmesh.new()
        bmesh.ops.create_uvsphere(bm_w, u_segments=14, v_segments=10, radius=0.28, matrix=Matrix.Diagonal((1.0, 1.32, 0.48, 1.0)))
        o_w = attach(new_mesh_obj(f"{name}_TopEggW", bm_w, M["egg_white"], col, smooth=True))
        o_w.location = pos + Vector((0, 0, -0.04))
        bm_y = bmesh.new()
        bmesh.ops.create_uvsphere(bm_y, u_segments=12, v_segments=10, radius=0.15, matrix=Matrix.Diagonal((1.0, 1.0, 0.65, 1.0)))
        o_y = attach(new_mesh_obj(f"{name}_TopEggY", bm_y, M["egg_yolk"], col, smooth=True))
        o_y.location = pos + Vector((0, 0.02, 0.07))
    elif topping == "mushroom":
        bm_c = bmesh.new()
        bmesh.ops.create_uvsphere(bm_c, u_segments=14, v_segments=8, radius=0.32)
        for v in bm_c.verts:
            v.co.z *= 0.25 if v.co.z < 0 else 0.72
        o_c = attach(new_mesh_obj(f"{name}_TopMush", bm_c, M["mushroom_cap"], col, smooth=True))
        o_c.location = pos + Vector((0, 0, 0.06))
        bm_s = bmesh.new()
        bmesh.ops.create_cone(bm_s, cap_ends=True, segments=10, radius1=0.11, radius2=0.09, depth=0.24)
        o_s = attach(new_mesh_obj(f"{name}_TopMushS", bm_s, M["mushroom_stem"], col, smooth=True))
        o_s.location = pos + Vector((0, 0, -0.05))
    elif topping == "lotus":
        bm_l = bmesh.new()
        bmesh.ops.create_cone(bm_l, cap_ends=True, segments=20, radius1=0.34, radius2=0.34, depth=0.12)
        o_l = attach(new_mesh_obj(f"{name}_TopLotus", bm_l, M["lotus"], col, smooth=True))
        o_l.location = pos + Vector((0, 0, 0.14))
        o_l.rotation_euler = (math.radians(68), 0, 0)
        bm_h = bmesh.new()
        for k in range(6):
            a = math.tau * k / 6.0
            bmesh.ops.create_cone(
                bm_h, cap_ends=True, segments=8, radius1=0.055, radius2=0.055, depth=0.135,
                matrix=Matrix.Translation((0.18 * math.cos(a), 0.18 * math.sin(a), 0)),
            )
        o_h = attach(new_mesh_obj(f"{name}_TopLotusH", bm_h, M["lotus_hole"], col, smooth=True))
        o_h.location = o_l.location
        o_h.rotation_euler = o_l.rotation_euler
    elif topping == "pot":
        bm_p = bmesh.new()
        bmesh.ops.create_cone(bm_p, cap_ends=True, segments=18, radius1=0.26, radius2=0.32, depth=0.26)
        o_p = attach(new_mesh_obj(f"{name}_TopPot", bm_p, M["gold_trophy"], col, smooth=True))
        o_p.location = pos + Vector((0, 0, 0.02))
        bm_b = bmesh.new()
        bmesh.ops.create_cone(bm_b, cap_ends=True, segments=16, radius1=0.28, radius2=0.28, depth=0.06)
        o_b = attach(new_mesh_obj(f"{name}_TopPotB", bm_b, M["red_broth"], col, smooth=True))
        o_b.location = pos + Vector((0, 0, 0.14))
    else:  # shrimp / corn
        bm_c = bmesh.new()
        bmesh.ops.create_cone(bm_c, cap_ends=True, segments=14, radius1=0.18, radius2=0.13, depth=0.52)
        o_c = attach(new_mesh_obj(f"{name}_TopCorn", bm_c, M["corn"] if topping == "corn" else M["shrimp"], col, smooth=True))
        o_c.location = pos + Vector((0, 0.02, 0.08))
        o_c.rotation_euler = (math.radians(72), 0, 0)


# ---------------------------------------------------------------------------
# Props: Hanging Red Lanterns, Skewers, Steam Clouds, Item Crates, Environment
# ---------------------------------------------------------------------------
def build_lanterns(M, col, arcs=None):
    # Shared ribbed lantern mesh
    bm_l = bmesh.new()
    segs_u, segs_v = 24, 14
    bmesh.ops.create_uvsphere(bm_l, u_segments=segs_u, v_segments=segs_v, radius=1.0)
    for v in bm_l.verts:
        ang = math.atan2(v.co.y, v.co.x)
        rib = 1.0 + 0.065 * abs(math.cos(ang * 6.0))
        v.co.x *= 0.88 * rib
        v.co.y *= 0.88 * rib
        v.co.z *= 0.72
    lan_mesh = bpy.data.meshes.new("LanternBodyMesh")
    bm_l.normal_update()
    bm_l.to_mesh(lan_mesh)
    bm_l.free()
    set_smooth(lan_mesh, True)
    lan_mesh.materials.append(M["lantern"])

    bm_cap = bmesh.new()
    bmesh.ops.create_cone(bm_cap, cap_ends=True, segments=16, radius1=0.34, radius2=0.28, depth=0.14,
                          matrix=Matrix.Translation((0, 0, 0.70)))
    bmesh.ops.create_cone(bm_cap, cap_ends=True, segments=16, radius1=0.28, radius2=0.34, depth=0.14,
                          matrix=Matrix.Translation((0, 0, -0.70)))
    bmesh.ops.create_cone(bm_cap, cap_ends=True, segments=10, radius1=0.04, radius2=0.12, depth=0.68,
                          matrix=Matrix.Translation((0, 0, -1.12)))
    cap_mesh = bpy.data.meshes.new("LanternCapMesh")
    bm_cap.normal_update()
    bm_cap.to_mesh(cap_mesh)
    bm_cap.free()
    set_smooth(cap_mesh, True)
    cap_mesh.materials.append(M["gold_trophy"])

    if arcs is None:
        arcs = [
            (Vector((-16.2, 6.0, 8.6)), Vector((16.2, 6.0, 8.6)), 7, 1.8),
            (Vector((-14.5, -10.0, 8.0)), Vector((0.0, 14.5, 9.2)), 6, 1.6),
            (Vector((14.5, -10.0, 8.0)), Vector((0.0, 14.5, 9.2)), 6, 1.6),
        ]

    bm_wires = bmesh.new()
    pole_spots = set()
    l_idx = 0
    for (p0, p1, count, sag) in arcs:
        pts = []
        for i in range(17):
            t = i / 16.0
            p = p0.lerp(p1, t) - Vector((0, 0, 4.0 * sag * t * (1.0 - t)))
            pts.append(p)
        _extrude_tube(bm_wires, pts, 0.04, 6, cap=False)
        for p_end in (p0, p1):
            key = (round(p_end.x, 1), round(p_end.y, 1))
            if key not in pole_spots:
                pole_spots.add(key)
                bmesh.ops.create_cone(
                    bm_wires, cap_ends=True, segments=10, radius1=0.18, radius2=0.12, depth=p_end.z + 2.0,
                    matrix=Matrix.Translation((p_end.x, p_end.y, (p_end.z - 2.0) * 0.5)),
                )
        for i in range(count):
            t = (i + 0.5) / count
            p = p0.lerp(p1, t) - Vector((0, 0, 4.0 * sag * t * (1.0 - t) + 0.85))
            o_l = bpy.data.objects.new(f"Lantern_{l_idx}", lan_mesh)
            o_l.location = p
            o_l.scale = (0.95, 0.95, 0.95)
            col.objects.link(o_l)
            o_c = bpy.data.objects.new(f"LanternCap_{l_idx}", cap_mesh)
            o_c.location = p
            o_c.scale = (0.95, 0.95, 0.95)
            col.objects.link(o_c)
            # Subtle warm point light on just 2 hero lanterns (shader emission handles the rest fast!)
            if l_idx in (3, 10):
                ld = bpy.data.lights.new(f"LanLight_{l_idx}", "POINT")
                ld.color = hex_to_lin("#ff8833")
                ld.energy = 240.0
                ld.shadow_soft_size = 1.8
                lo = bpy.data.objects.new(f"LanLight_{l_idx}", ld)
                lo.location = p - Vector((0, 0, 0.35))
                col.objects.link(lo)
            l_idx += 1
    new_mesh_obj("LanternRig", bm_wires, M["dark_trim"], col, smooth=True)


def build_skewers(M, col):
    spots = [
        (14.0, 9.2, 0.35, -0.25),
        (-13.8, 9.8, -0.32, -0.22),
        (-15.0, -1.5, -0.28, 0.24),
        (15.1, -2.0, 0.30, 0.22),
    ]
    for idx, (x, y, rx, ry) in enumerate(spots):
        root = bpy.data.objects.new(f"Skewer_{idx}", None)
        root.location = (x, y, 1.0)
        root.rotation_euler = (rx, ry, idx * 0.8)
        col.objects.link(root)

        bm_s = bmesh.new()
        bmesh.ops.create_cone(bm_s, cap_ends=True, segments=8, radius1=0.11, radius2=0.05, depth=8.2,
                              matrix=Matrix.Translation((0, 0, 3.0)))
        os_ = new_mesh_obj(f"SkewerStick_{idx}", bm_s, M["bamboo"], col, smooth=True)
        os_.parent = root

        bm_mb = bmesh.new()
        bm_fc = bmesh.new()
        bm_sc = bmesh.new()
        for k, zz in enumerate([1.8, 3.0, 4.2, 5.4, 6.4]):
            if k in (0, 2, 4):
                bmesh.ops.create_uvsphere(bm_mb, u_segments=14, v_segments=10, radius=0.62,
                                          matrix=Matrix.Translation((0, 0, zz)) @ Matrix.Diagonal((1.0, 1.0, 0.86, 1.0)))
            elif k == 1:
                bmesh.ops.create_cone(bm_fc, cap_ends=True, segments=14, radius1=0.58, radius2=0.58, depth=0.65,
                                      matrix=Matrix.Translation((0, 0, zz)))
            else:
                bmesh.ops.create_cone(bm_sc, cap_ends=True, segments=12, radius1=0.45, radius2=0.45, depth=0.46,
                                      matrix=Matrix.Translation((0, 0, zz)))
        for nm, bm_i, mat_i in [
            (f"SkMB_{idx}", bm_mb, M["meatball"]),
            (f"SkFC_{idx}", bm_fc, M["fishcake"]),
            (f"SkSC_{idx}", bm_sc, M["scallion"]),
        ]:
            oi = new_mesh_obj(nm, bm_i, mat_i, col, smooth=True)
            oi.parent = root


def build_giant_rim_decor(M, col):
    chili_m = make_chili_mesh("GiantChili", M, 2.35)
    stem_m = make_chili_stem_mesh("GiantChiliStem", M, 2.35)
    for i, (ang, z) in enumerate([(0.32 * math.pi, 1.6), (0.68 * math.pi, 1.6), (-0.18 * math.pi, 1.55)]):
        px, py = 15.6 * math.cos(ang), 15.6 * math.sin(ang)
        o = bpy.data.objects.new(f"GiantChili_{i}", chili_m)
        o.location = (px, py, z)
        o.rotation_euler = (0.35, -0.25, ang + 1.2)
        col.objects.link(o)
        os_ = bpy.data.objects.new(f"GiantChiliStem_{i}", stem_m)
        os_.location = o.location
        os_.rotation_euler = o.rotation_euler
        col.objects.link(os_)


def spawn_steam_cluster(name, center, M, col, rng, count=8, radius_spread=1.6, size_range=(0.55, 1.25), cool=False):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=10, radius=1.0)
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh, True)
    mesh.materials.append(M["steam_cool"] if cool else M["steam"])
    c = Vector(center)
    for i in range(count):
        t = i / max(1, count - 1)
        off = Vector((
            rng.uniform(-radius_spread, radius_spread) * (0.4 + 0.6 * t),
            rng.uniform(-radius_spread, radius_spread) * (0.4 + 0.6 * t),
            t * 1.9 + rng.uniform(0.0, 0.35),
        ))
        r = rng.uniform(*size_range) * (0.72 + 0.45 * t)
        o = bpy.data.objects.new(f"{name}_{i}", mesh)
        o.location = c + off
        o.scale = (r * 1.45, r * rng.uniform(1.05, 1.35), r * 0.62)
        o.rotation_euler = (0.0, rng.uniform(-0.18, 0.18), rng.random() * math.tau)
        o.visible_shadow = False  # huge speed win + clean luminous steam!
        col.objects.link(o)


def build_item_crate(name, location, yaw, M, col, scale=1.0):
    root = bpy.data.objects.new(name, None)
    root.location = location
    root.rotation_euler = (math.radians(16), math.radians(-14), yaw)
    root.scale = (scale, scale, scale)
    col.objects.link(root)

    bm_b = bmesh.new()
    bmesh.ops.create_cube(bm_b, size=0.92)
    o_b = new_mesh_obj(f"{name}_Box", bm_b, M["crate_body"], col, smooth=True, bevel_width=0.09, bevel_segs=3)
    o_b.parent = root

    bm_r = bmesh.new()
    for sgn in (-0.46, 0.46):
        bmesh.ops.create_cube(bm_r, size=1.0, matrix=Matrix.Translation((0, sgn, 0)) @ Matrix.Diagonal((0.96, 0.06, 0.96, 1.0)))
    # Simple chamfered frame bars around front/back
    bm_r.clear()
    for sgn_z in (-0.46, 0.46):
        for sgn_y in (-0.46, 0.46):
            bmesh.ops.create_cube(bm_r, size=1.0, matrix=Matrix.Translation((0, sgn_y, sgn_z)) @ Matrix.Diagonal((0.98, 0.10, 0.10, 1.0)))
    for sgn_x in (-0.46, 0.46):
        for sgn_y in (-0.46, 0.46):
            bmesh.ops.create_cube(bm_r, size=1.0, matrix=Matrix.Translation((sgn_x, sgn_y, 0)) @ Matrix.Diagonal((0.10, 0.10, 0.98, 1.0)))
    o_r = new_mesh_obj(f"{name}_Rim", bm_r, M["crate_rim"], col, smooth=True, bevel_width=0.02, bevel_segs=2)
    o_r.parent = root

    font_b = load_font(FONT_BOLD_PATH)
    for k, (loc, rot) in enumerate([
        ((0, -0.49, 0), (math.pi * 0.5, 0, 0)),
        ((0, 0.49, 0), (math.pi * 0.5, 0, math.pi)),
        ((-0.49, 0, 0), (math.pi * 0.5, 0, -math.pi * 0.5)),
        ((0.49, 0, 0), (math.pi * 0.5, 0, math.pi * 0.5)),
    ]):
        tc = bpy.data.curves.new(f"{name}_Q_{k}", "FONT")
        tc.body = "?"
        tc.align_x = "CENTER"
        tc.align_y = "CENTER"
        tc.size = 0.72
        tc.extrude = 0.04
        tc.bevel_depth = 0.015
        if font_b:
            tc.font = font_b
        to = bpy.data.objects.new(f"{name}_QObj_{k}", tc)
        to.location = loc
        to.rotation_euler = rot
        to.data.materials.append(M["crate_q"])
        to.visible_shadow = False
        to.parent = root
        col.objects.link(to)


def build_star_anise_mine(name, location, M, col, scale=1.0):
    bm = bmesh.new()
    for k in range(8):
        a = math.tau * k / 8.0
        bmesh.ops.create_cone(
            bm, cap_ends=True, segments=8, radius1=0.14 * scale, radius2=0.04 * scale, depth=0.45 * scale,
            matrix=Matrix.Rotation(a, 4, "Z") @ Matrix.Translation((0.28 * scale, 0, 0.12 * scale))
            @ Matrix.Rotation(math.pi * 0.5, 4, "Y"),
        )
    o = new_mesh_obj(name, bm, M["stun_purple"], col, smooth=True)
    o.location = location


def build_environment(M, col, rng):
    # Dark warm polished walnut table under the pot
    bm_t = bmesh.new()
    bmesh.ops.create_grid(bm_t, x_segments=4, y_segments=4, size=75.0, matrix=Matrix.Translation((0, 0, TABLE_Z)))
    new_mesh_obj("WoodTable", bm_t, M["wood_table"], col, smooth=False)

    # Scattered small dipping bowls & chopsticks at outer table corners (cheap scale cues!)
    for i, (bx, by, sc) in enumerate([(-21.5, -10.0, 1.3), (21.0, -7.5, 1.15), (19.5, 13.0, 1.4)]):
        bm_bw = bmesh.new()
        prof = [(0.0, 0.0), (1.1, 0.0), (1.55, 0.65), (1.85, 1.45), (1.72, 1.50), (1.42, 0.72), (0.0, 0.38)]
        vs = [bm_bw.verts.new((r * sc, 0, z * sc)) for r, z in prof]
        es = [bm_bw.edges.new((vs[k], vs[k + 1])) for k in range(len(vs) - 1)]
        bmesh.ops.spin(bm_bw, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), steps=28, angle=math.tau)
        bmesh.ops.remove_doubles(bm_bw, verts=bm_bw.verts, dist=0.005)
        ob = new_mesh_obj(f"SideBowl_{i}", bm_bw, M["bowl_cream"], col, smooth=True)
        ob.location = (bx, by, TABLE_Z)
    # Pair of dark lacquered chopsticks on table
    bm_cs = bmesh.new()
    for off in (-0.28, 0.28):
        bmesh.ops.create_cone(
            bm_cs, cap_ends=True, segments=8, radius1=0.14, radius2=0.07, depth=13.5,
            matrix=Matrix.Translation((19.5 + off, -13.5, TABLE_Z + 0.16))
            @ Matrix.Rotation(math.radians(72), 4, "Z") @ Matrix.Rotation(math.pi * 0.5, 4, "X"),
        )
    new_mesh_obj("Chopsticks", bm_cs, M["chopstick"], col, smooth=True)

    # Distant soft hazy Chongqing mountains (lower silhouettes so bright blue sky shines above!)
    for ring_idx, (rad, base_h, amp, mat_k) in enumerate([
        (58.0, 5.2, 5.2, "mountain_near"),
        (80.0, 8.8, 7.0, "mountain_far"),
    ]):
        bm_mt = bmesh.new()
        segs = 64
        bot_v = []
        top_v = []
        for i in range(segs):
            a = math.tau * i / segs
            h = base_h + amp * (0.45 + 0.55 * math.sin(a * 5.0 + ring_idx * 1.4)) * (0.65 + 0.35 * math.cos(a * 3.0))
            x, y = rad * math.cos(a), rad * math.sin(a)
            bot_v.append(bm_mt.verts.new((x, y, TABLE_Z - 1.0)))
            top_v.append(bm_mt.verts.new((x, y, h)))
        for i in range(segs):
            i1 = (i + 1) % segs
            bm_mt.faces.new((bot_v[i], bot_v[i1], top_v[i1], top_v[i]))
        new_mesh_obj(f"Mountains_{ring_idx}", bm_mt, M[mat_k], col, smooth=True)

    # Chongqing hillside skyline silhouettes with warm glowing windows
    bm_ct = bmesh.new()
    for i in range(42):
        a = math.tau * i / 42.0 + rng.uniform(-0.04, 0.04)
        rad = rng.uniform(43.0, 51.0)
        w = rng.uniform(1.6, 3.2)
        d = rng.uniform(1.6, 2.8)
        h = rng.uniform(4.2, 11.2)
        x, y = rad * math.cos(a), rad * math.sin(a)
        bmesh.ops.create_cube(
            bm_ct, size=1.0,
            matrix=Matrix.Translation((x, y, TABLE_Z + h * 0.5))
            @ Matrix.Rotation(a + math.pi * 0.5, 4, "Z")
            @ Matrix.Diagonal((w, d, h, 1.0)),
        )
    new_mesh_obj("CitySkyline", bm_ct, M["city"], col, smooth=False)


# ---------------------------------------------------------------------------
# Podium Stage, Gold Trophy Cup & 27-Medal Wall
# ---------------------------------------------------------------------------
def build_podium_stage(M, col, rng):
    podium_center = Vector((0.0, -21.0, TABLE_Z))
    root = bpy.data.objects.new("PodiumRoot", None)
    root.location = podium_center
    col.objects.link(root)

    # Wide glossy crimson stage deck in front of the pot
    bm_dk = bmesh.new()
    bmesh.ops.create_cube(
        bm_dk, size=1.0,
        matrix=Matrix.Translation((0.0, -0.4, 0.25)) @ Matrix.Diagonal((10.8, 6.8, 0.5, 1.0)),
    )
    odk = new_mesh_obj("StageDeck", bm_dk, M["pot_metal"], col, smooth=True, bevel_width=0.06, bevel_segs=2)
    odk.parent = root

    # Gold front trim rail
    bm_tr = bmesh.new()
    bmesh.ops.create_cube(
        bm_tr, size=1.0,
        matrix=Matrix.Translation((0.0, -3.82, 0.45)) @ Matrix.Diagonal((10.9, 0.18, 0.14, 1.0)),
    )
    otr = new_mesh_obj("StageTrim", bm_tr, M["brass"], col, smooth=True, bevel_width=0.025, bevel_segs=2)
    otr.parent = root

    # 3 stepped podium blocks: (#1 Center, #2 Left, #3 Right)
    steps_spec = [
        ("1", 0.0, 2.25, 3.35, 3.45, M["gold_trophy"]),
        ("2", -3.25, 1.55, 2.95, 3.05, M["silver"]),
        ("3", 3.25, 1.02, 2.95, 3.05, M["bronze"]),
    ]
    font_b = load_font(FONT_BOLD_PATH)
    step_tops = {}
    for label, x, h, w, d, trim_mat in steps_spec:
        bm_b = bmesh.new()
        bmesh.ops.create_cube(
            bm_b, size=1.0,
            matrix=Matrix.Translation((x, 0.0, 0.5 + h * 0.5)) @ Matrix.Diagonal((w, d, h, 1.0)),
        )
        ob = new_mesh_obj(f"PodStep_{label}", bm_b, M["lacquer_red"], col, smooth=True, bevel_width=0.06, bevel_segs=2)
        ob.parent = root

        bm_cap = bmesh.new()
        bmesh.ops.create_cube(
            bm_cap, size=1.0,
            matrix=Matrix.Translation((x, 0.0, 0.5 + h + 0.06)) @ Matrix.Diagonal((w + 0.22, d + 0.22, 0.14, 1.0)),
        )
        oc = new_mesh_obj(f"PodCap_{label}", bm_cap, trim_mat, col, smooth=True, bevel_width=0.03, bevel_segs=2)
        oc.parent = root

        tc = bpy.data.curves.new(f"PodNum_{label}", "FONT")
        tc.body = label
        tc.align_x = "CENTER"
        tc.align_y = "CENTER"
        tc.size = 1.05 if label == "1" else 0.85
        tc.extrude = 0.08
        tc.bevel_depth = 0.025
        if font_b:
            tc.font = font_b
        to = bpy.data.objects.new(f"PodNumObj_{label}", tc)
        to.location = (x, -d * 0.5 - 0.09, 0.5 + h * 0.52)
        to.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
        to.data.materials.append(trim_mat)
        to.parent = root
        col.objects.link(to)

        step_tops[label] = podium_center + Vector((x, 0.15, 0.5 + h + 0.13))

    # Three Champion Karts proudly parked atop the 3 steps!
    # #1 A-La (facing forward towards camera at -Y -> yaw = math.pi)
    build_kart(
        "Podium_1st_ALa", M, col, step_tops["1"], yaw=math.pi + math.radians(-10),
        primary_hex="#ff2a24", secondary_hex="#ffd43b", helmet_hex="#ff3b30",
        topping="chili", visor_gold=True, scale=1.08, flame_mode="hot", flame_scale=0.55,
    )
    # #2 Chef Guo (gold heritage pot kart)
    build_kart(
        "Podium_2nd_Guo", M, col, step_tops["2"], yaw=math.pi + math.radians(-24),
        primary_hex="#ffb300", secondary_hex="#fff4d6", helmet_hex="#ffd43b",
        topping="pot", visor_gold=False, scale=0.98, flame_scale=0.0,
    )
    # #3 Drift Lin (orange & cyan drift kart)
    build_kart(
        "Podium_3rd_Lin", M, col, step_tops["3"], yaw=math.pi + math.radians(22),
        primary_hex="#ff6f00", secondary_hex="#e0f7fa", helmet_hex="#00c2ff",
        topping="egg", visor_gold=False, scale=0.98, flame_scale=0.0,
    )

    # Hero Gold Lathed Trophy Cup positioned proudly at front-left of #1 pedestal!
    cup_pos = podium_center + Vector((0.0, -1.65, 0.5 + 2.25 + 0.12))
    _build_gold_trophy(M, col, cup_pos)

    # 27-Medal Wall Boards flanking left & right behind the podium (leaving center giant pot CLEAR!)
    _build_medal_wall_wings(M, col, podium_center)

    # Festive fluttering colored confetti rectangles
    confetti_cols = [
        ("#ffd43b", "ConfGold"), ("#ff2e3d", "ConfRed"), ("#24d8ff", "ConfCyan"),
        ("#fffef2", "ConfW"), ("#ff4fc6", "ConfMag"), ("#3bf28a", "ConfGrn"),
    ]
    conf_mats = [make_mat(nm, hex_to_lin(hx), roughness=0.28, coat=0.6,
                          emission_color=hex_to_lin(hx), emission_strength=0.45)
                 for hx, nm in confetti_cols]
    for i in range(115):
        bm_cf = bmesh.new()
        bmesh.ops.create_cube(bm_cf, size=1.0, matrix=Matrix.Diagonal((0.26, 0.11, 0.015, 1.0)))
        oc = new_mesh_obj(f"Confetti_{i}", bm_cf, conf_mats[i % len(conf_mats)], col, smooth=False)
        oc.location = podium_center + Vector((
            rng.uniform(-6.8, 6.8),
            rng.uniform(-2.6, 2.2),
            rng.uniform(1.8, 7.6),
        ))
        oc.rotation_euler = (rng.random() * 6.28, rng.random() * 6.28, rng.random() * 6.28)
        oc.visible_shadow = False


def _build_gold_trophy(M, col, base_pos):
    # Dark mahogany plinth
    bm_pl = bmesh.new()
    bmesh.ops.create_cone(bm_pl, cap_ends=True, segments=20, radius1=0.52, radius2=0.46, depth=0.36,
                          matrix=Matrix.Translation((0, 0, 0.18)))
    opl = new_mesh_obj("TrophyPlinth", bm_pl, M["wood_table"], col, smooth=True, bevel_width=0.025, bevel_segs=2)
    opl.location = base_pos

    # Smooth lathed gold cup silhouette
    prof = [
        (0.0, 0.36), (0.36, 0.36), (0.28, 0.50), (0.14, 0.62), (0.12, 0.90),
        (0.24, 1.05), (0.48, 1.32), (0.58, 1.72), (0.63, 1.88), (0.56, 1.90),
        (0.46, 1.56), (0.28, 1.24), (0.0, 1.20),
    ]
    bm_c = bmesh.new()
    vs = [bm_c.verts.new((r, 0, z)) for r, z in prof]
    es = [bm_c.edges.new((vs[k], vs[k + 1])) for k in range(len(vs) - 1)]
    bmesh.ops.spin(bm_c, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), steps=32, angle=math.tau)
    bmesh.ops.remove_doubles(bm_c, verts=bm_c.verts, dist=0.004)
    # Dual curved trophy handles
    for sgn in (-1.0, 1.0):
        pts = [
            Vector((sgn * 0.44, 0.0, 1.28)),
            Vector((sgn * 0.78, 0.0, 1.36)),
            Vector((sgn * 0.84, 0.0, 1.66)),
            Vector((sgn * 0.58, 0.0, 1.78)),
        ]
        _extrude_tube(bm_c, pts, 0.062, 10, cap=True)
    oc = new_mesh_obj("TrophyCup", bm_c, M["gold_trophy"], col, smooth=True)
    oc.location = base_pos


def _build_medal_wall_wings(M, col, podium_center):
    # Two symmetrical boards flanking behind podium (holding 3×5 + 3×4 = 27 medals total!)
    locked_mat = make_mat("MedalLocked", hex_to_lin("#2d3442"), metallic=0.45, roughness=0.55)
    wing_specs = [
        ("Left", -5.2, 2.55, 0.28, 5, 3, 12),   # 15 discs, 12 unlocked
        ("Right", 5.2, 2.55, -0.28, 4, 3, 6),   # 12 discs, 6 unlocked -> 18/27 total!
    ]
    disc_bm = bmesh.new()
    bmesh.ops.create_cone(disc_bm, cap_ends=True, segments=18, radius1=0.25, radius2=0.25, depth=0.08,
                          matrix=Matrix.Rotation(math.pi * 0.5, 4, "X"))
    gold_disc = bpy.data.meshes.new("MedalGoldMesh")
    disc_bm.to_mesh(gold_disc)
    set_smooth(gold_disc, True)
    gold_disc.materials.append(M["gold_trophy"])

    lock_disc = gold_disc.copy()
    lock_disc.materials.clear()
    lock_disc.materials.append(locked_mat)
    disc_bm.free()

    for label, ox, oy, yaw, cols_n, rows_n, unlocked_n in wing_specs:
        board_w = cols_n * 0.68 + 0.55
        board_h = rows_n * 0.68 + 0.65
        root = bpy.data.objects.new(f"MedalBoard_{label}", None)
        root.location = podium_center + Vector((ox, oy, 2.65))
        root.rotation_euler = (0.0, 0.0, yaw)
        col.objects.link(root)

        bm_bd = bmesh.new()
        bmesh.ops.create_cube(bm_bd, size=1.0, matrix=Matrix.Diagonal((board_w, 0.16, board_h, 1.0)))
        ob = new_mesh_obj(f"MBFrame_{label}", bm_bd, M["lacquer_red"], col, smooth=True, bevel_width=0.05, bevel_segs=2)
        ob.parent = root

        bm_rm = bmesh.new()
        for sz in (-board_h * 0.5, board_h * 0.5):
            bmesh.ops.create_cube(bm_rm, size=1.0, matrix=Matrix.Translation((0, -0.02, sz)) @ Matrix.Diagonal((board_w + 0.18, 0.22, 0.12, 1.0)))
        or_ = new_mesh_obj(f"MBRim_{label}", bm_rm, M["brass"], col, smooth=True)
        or_.parent = root

        idx = 0
        for r in range(rows_n):
            for c in range(cols_n):
                mx = (c - (cols_n - 1) * 0.5) * 0.66
                mz = ((rows_n - 1) * 0.5 - r) * 0.66
                m_obj = bpy.data.objects.new(f"Medal_{label}_{idx}", gold_disc if idx < unlocked_n else lock_disc)
                m_obj.location = (mx, -0.10, mz)
                m_obj.parent = root
                col.objects.link(m_obj)
                idx += 1


# ---------------------------------------------------------------------------
# World Sky, Lighting & Cycles Setup
# ---------------------------------------------------------------------------
def setup_world_and_lights(col, shot):
    scene = bpy.context.scene
    world = bpy.data.worlds.new("HotpotWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    # Bright cheerful golden-hour horizon -> crisp saturated cerulean sky zenith!
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (*hex_to_lin("#ffd18a"), 1.0)
    e1 = ramp.color_ramp.elements.new(0.08)
    e1.color = (*hex_to_lin("#8cd4ff"), 1.0)
    e2 = ramp.color_ramp.elements.new(0.24)
    e2.color = (*hex_to_lin("#3d9ef2"), 1.0)
    ramp.color_ramp.elements[-1].position = 0.65
    ramp.color_ramp.elements[-1].color = (*hex_to_lin("#125bc7"), 1.0)
    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 1.02
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Strong warm golden key Sun
    sun_d = bpy.data.lights.new("KeySun", "SUN")
    sun_d.color = hex_to_lin("#ffe6bd")
    sun_d.energy = 4.4
    sun_d.angle = math.radians(3.2)
    sun_o = bpy.data.objects.new("KeySun", sun_d)
    sun_o.rotation_euler = (math.radians(52), math.radians(14), math.radians(-38))
    col.objects.link(sun_o)

    # Large soft sky-cyan fill Area (keeps shadows colorful and bright, not dark/muddy!)
    fill_d = bpy.data.lights.new("SkyFill", "AREA")
    fill_d.color = hex_to_lin("#bfe4ff")
    fill_d.energy = 850.0
    fill_d.size = 18.0
    fill_o = bpy.data.objects.new("SkyFill", fill_d)
    if shot == "podium":
        aim_camera(fill_o, (14.0, -33.0, 13.0), (0.0, -20.5, 0.0))
    else:
        aim_camera(fill_o, (16.0, -14.0, 13.0), (0.0, 0.0, 0.5))
    col.objects.link(fill_o)

    # Warm golden-amber Rim Area for glowing halos on helmets, spoilers & steam!
    rim_d = bpy.data.lights.new("WarmRim", "AREA")
    rim_d.color = hex_to_lin("#ffb969")
    rim_d.energy = 1150.0
    rim_d.size = 16.0
    rim_o = bpy.data.objects.new("WarmRim", rim_d)
    if shot == "podium":
        aim_camera(rim_o, (-11.0, -10.0, 9.5), (0.0, -20.5, -0.5))
    else:
        aim_camera(rim_o, (-8.0, 18.0, 10.5), (0.0, -2.0, 0.8))
    col.objects.link(rim_o)

    # Extra front stage punch for podium heroes
    if shot == "podium":
        sp_d = bpy.data.lights.new("PodiumSpot", "AREA")
        sp_d.color = hex_to_lin("#fff1cf")
        sp_d.energy = 520.0
        sp_d.size = 7.5
        sp_o = bpy.data.objects.new("PodiumSpot", sp_d)
        aim_camera(sp_o, (-4.5, -33.0, 6.8), (0.0, -20.8, -0.8))
        col.objects.link(sp_o)


def configure_render(shot, out_path):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.threads_mode = "AUTO"
    scene.cycles.samples = MAX_SAMPLES
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.045
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 1
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 2
    scene.cycles.transparent_max_bounces = 24
    scene.cycles.caustics_reflective = False
    scene.cycles.caustics_refractive = False
    scene.cycles.sample_clamp_indirect = 6.0
    scene.cycles.use_light_tree = False

    try:
        scene.cycles.use_denoising = True
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
        scene.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    except Exception as exc:
        print(f"[WARN] OIDN config skipped: {exc}")

    scene.render.resolution_x = RES_X
    scene.render.resolution_y = RES_Y
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.filepath = out_path

    # Punchy saturated arcade look via AgX!
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Punchy"
    except Exception:
        scene.view_settings.look = "None"
    scene.view_settings.exposure = -0.05 if shot != "podium" else -0.08
    scene.view_settings.gamma = 1.0


def setup_camera(col, pos, target, lens=32.0, dof_dist=None, fstop=5.6, roll_deg=0.0):
    cam_d = bpy.data.cameras.new("MainCamera")
    cam_d.lens = lens
    cam_d.clip_start = 0.2
    cam_d.clip_end = 250.0
    if dof_dist is not None:
        cam_d.dof.use_dof = True
        cam_d.dof.focus_distance = dof_dist
        cam_d.dof.aperture_fstop = fstop
    cam_o = bpy.data.objects.new("MainCamera", cam_d)
    aim_camera(cam_o, pos, target, roll_deg=roll_deg)
    col.objects.link(cam_o)
    bpy.context.scene.camera = cam_o
    return cam_o


# ---------------------------------------------------------------------------
# Shot Staging Functions
# ---------------------------------------------------------------------------
def stage_cover(M, col, rng):
    """Elevated dramatic 3/4 chase angle behind hero kart mid-drift sweeping across ENTIRE Yin-Yang pot!"""
    th_h = -0.62 * math.pi
    p_h, tang_h, right_h, _ = track_frame(th_h)
    yaw_h = math.atan2(-tang_h.x, tang_h.y)
    hero_pos = p_h + right_h * 0.20
    # Drifting CCW (turning LEFT): nose pitched inward (+yaw), rear swung outward, front wheels counter-steered right!
    build_kart(
        "Hero_ALa", M, col, hero_pos, yaw=yaw_h + math.radians(26),
        primary_hex="#eb1c18", secondary_hex="#ffbf00", helmet_hex="#f01e1a",
        topping="chili", visor_gold=True, steer_deg=-26.0, roll_deg=6.5,
        scale=1.22, flame_mode="cool", flame_scale=1.35, drift_sparks=True,
    )
    # Subtle cool wisps trailing behind-left of hero tire (away from rivals & camera!)
    spawn_steam_cluster("HeroDriftSteam", hero_pos - tang_h * 1.65 - right_h * 1.35 + Vector((0, 0, 0.08)),
                        M, col, rng, count=4, radius_spread=0.55, size_range=(0.28, 0.48), cool=True)

    # Rival pack charging tightly ahead around the curve across BOTH red & clear broths!
    rivals = [
        ("Rival_Bo", th_h + 0.28, -0.95, "#00a8cc", "#dff7fc", "#00c2f2", "lotus", 0.95, "cool"),
        ("Rival_Guo", th_h + 0.44, 0.72, "#f09c00", "#fff0bf", "#ffbf00", "pot", 1.1, "hot"),
        ("Rival_Mei", th_h + 0.60, -0.45, "#e6197a", "#ffd9eb", "#ff268c", "shrimp", 0.95, "hot"),
        ("Rival_Lin", th_h + 0.78, 0.88, "#f05a00", "#ffe6bd", "#ff7700", "egg", 0.85, "hot"),
        ("Rival_Hero", th_h + 0.96, -0.60, "#00a852", "#d6ffdf", "#00d466", "mushroom", 0.8, "hot"),
    ]
    for nm, th, lat, cp, cs, ch, top, fs, fm in rivals:
        p, t, r, _ = track_frame(th)
        yw = math.atan2(-t.x, t.y)
        build_kart(nm, M, col, p + r * lat, yaw=yw, primary_hex=cp, secondary_hex=cs,
                   helmet_hex=ch, topping=top, flame_mode=fm, flame_scale=fs, scale=1.04)

    # Soft distant wisps rising above red & clear halves (never obstructing hero or rivals!)
    spawn_steam_cluster("SteamRedA", (-6.8, 0.5, 0.35), M, col, rng, count=5, radius_spread=1.6, size_range=(0.55, 0.90))
    spawn_steam_cluster("SteamClearA", (5.8, 3.2, 0.35), M, col, rng, count=5, radius_spread=1.6, size_range=(0.55, 0.90))

    # Elevated 3/4 chase camera backed up so FULL hero kart + exhaust flames + rivals + BOTH broths show!
    cam_pos = hero_pos - tang_h * 6.4 + right_h * 2.45 + Vector((0.0, 0.0, 4.15))
    cam_tgt = hero_pos + tang_h * 6.8 - right_h * 5.6 + Vector((0.0, 0.0, 0.45))
    setup_camera(col, cam_pos, cam_tgt, lens=26.0, dof_dist=(hero_pos - cam_pos).length + 0.3, fstop=6.3, roll_deg=-2.0)


def stage_drift(M, col, rng):
    """Low 3/4 side tracking shot drifting along the clear bone broth edge with giant steam spray!"""
    th_h = -0.06 * math.pi  # Right side — shimmering creamy CLEAR BONE BROTH!
    p_h, tang_h, right_h, _ = track_frame(th_h)
    yaw_h = math.atan2(-tang_h.x, tang_h.y)
    hero_pos = p_h + right_h * 0.55
    build_kart(
        "Hero_Drift", M, col, hero_pos, yaw=yaw_h + math.radians(32),
        primary_hex="#f05a00", secondary_hex="#fff0c4", helmet_hex="#eb1c18",
        topping="egg", visor_gold=True, steer_deg=-28.0, roll_deg=7.5,
        scale=1.22, flame_mode="cool", flame_scale=1.45, drift_sparks=True,
    )
    # Fluffy billowing cooling steam plume trailing dynamically behind drifting kart!
    for k in range(3):
        spawn_steam_cluster(
            f"BigDriftSteam_{k}",
            hero_pos - tang_h * (1.35 + k * 1.45) + right_h * (0.35 + k * 0.35) + Vector((0, 0, 0.12 + k * 0.18)),
            M, col, rng, count=5, radius_spread=0.72 + k * 0.25, size_range=(0.35, 0.68 + k * 0.12), cool=(k < 2),
        )

    rivals = [
        ("Rival_Chase1", th_h - 0.24, -0.55, "#eb1c18", "#ffbf00", "#f01e1a", "chili", 1.1),
        ("Rival_Chase2", th_h - 0.38, 0.68, "#00a8cc", "#dff7fc", "#00c2f2", "lotus", 0.95),
        ("Rival_Chase3", th_h - 0.52, -0.15, "#9c14eb", "#ffecb3", "#bd33ff", "corn", 0.8),
    ]
    for nm, th, lat, cp, cs, ch, top, fs in rivals:
        p, t, r, _ = track_frame(th)
        yw = math.atan2(-t.x, t.y)
        build_kart(nm, M, col, p + r * lat, yaw=yw - math.radians(14), primary_hex=cp, secondary_hex=cs,
                   helmet_hex=ch, topping=top, flame_scale=fs, scale=1.02)

    spawn_steam_cluster("SteamBgRed", (-6.5, 4.5, 0.35), M, col, rng, count=5, radius_spread=1.8, size_range=(0.55, 0.95))

    # Low side tracking camera safely INSIDE pot rim skimming right above lotus-dotted clear bone broth!
    cam_pos = hero_pos + right_h * 2.9 + tang_h * 3.8 + Vector((0.0, 0.0, 2.55))
    cam_tgt = hero_pos - tang_h * 1.4 - right_h * 0.8 + Vector((0.0, 0.0, 0.72))
    setup_camera(col, cam_pos, cam_tgt, lens=32.0, dof_dist=(hero_pos - cam_pos).length, fstop=6.3, roll_deg=2.5)


def stage_items(M, col, rng):
    """High-energy item chaos: ? crates, chili turbo flames, shield bubble, peppercorn stun stars!"""
    th_mid = 0.08 * math.pi
    p_h, tang_h, right_h, _ = track_frame(th_mid)
    yaw_h = math.atan2(-tang_h.x, tang_h.y)

    # Hero kart in foreground center with glowing emerald Cilantro/Jujube SHIELD BUBBLE!
    hero_pos = p_h - right_h * 0.15
    build_kart(
        "Item_HeroShield", M, col, hero_pos, yaw=yaw_h,
        primary_hex="#ffb300", secondary_hex="#fff4d6", helmet_hex="#ff3b30",
        topping="pot", visor_gold=True, scale=1.12, flame_mode="cool", flame_scale=0.95, shield=True,
    )

    # Rival blasting huge CHILI TURBO flame right beside hero!
    p_t, t_t, r_t, _ = track_frame(th_mid + 0.09)
    build_kart(
        "Item_ChiliTurbo", M, col, p_t - r_t * 1.35, yaw=math.atan2(-t_t.x, t_t.y) + math.radians(8),
        primary_hex="#ff1e1e", secondary_hex="#ffe066", helmet_hex="#ff5722",
        topping="chili", scale=1.08, flame_mode="hot", flame_scale=2.35,
    )

    # Rival spun out slightly with orbiting PEPPERCORN STUN STARS above helmet!
    p_s, t_s, r_s, _ = track_frame(th_mid - 0.10)
    build_kart(
        "Item_Stunned", M, col, p_s + r_s * 1.25, yaw=math.atan2(-t_s.x, t_s.y) + math.radians(38),
        primary_hex="#ff3b8d", secondary_hex="#ffe6f0", helmet_hex="#aa00ff",
        topping="shrimp", scale=1.05, flame_scale=0.0, stun_stars=True,
    )

    # Trailing chaotic rivals
    for nm, th, lat, cp, cs, ch, top, fs in [
        ("Item_R1", th_mid + 0.25, 0.85, "#00bcd4", "#e0f7fa", "#00d4ff", "lotus", 1.2),
        ("Item_R2", th_mid - 0.26, -0.85, "#00c86b", "#e0ffe8", "#00e676", "mushroom", 1.1),
        ("Item_R3", th_mid + 0.39, -0.65, "#ff6d00", "#fff0d6", "#ff8c00", "egg", 1.0),
    ]:
        p, t, r, _ = track_frame(th)
        build_kart(nm, M, col, p + r * lat, yaw=math.atan2(-t.x, t.y), primary_hex=cp, secondary_hex=cs,
                   helmet_hex=ch, topping=top, flame_scale=fs, scale=0.98)

    # Floating glowing ? Item Crates across the track ahead!
    p_cr, _, r_cr, _ = track_frame(th_mid + 0.17)
    for idx, lat in enumerate((-1.25, 0.0, 1.25)):
        build_item_crate(f"ItemCrate_{idx}", p_cr + r_cr * lat + Vector((0, 0, 1.25 + 0.16 * (idx % 2))),
                         yaw=yaw_h + idx * 0.55, M=M, col=col, scale=0.98)
    # (foreground crate removed in v4 review: it sat against the camera and
    # blurred over the left third of the frame)

    # Glowing Star-Anise hazard mines on track
    p_m, _, r_m, _ = track_frame(th_mid - 0.16)
    build_star_anise_mine("StarMine_0", p_m - r_m * 0.2, M, col, scale=1.15)
    build_star_anise_mine("StarMine_1", p_t + r_t * 0.85, M, col, scale=1.15)

    # Streaking glowing purple peppercorn projectile mid-air
    bm_pp = bmesh.new()
    bmesh.ops.create_uvsphere(bm_pp, u_segments=14, v_segments=10, radius=0.34)
    op = new_mesh_obj("PeppercornShot", bm_pp, M["stun_purple"], col, smooth=True)
    op.location = hero_pos + tang_h * 1.4 + r_s * 1.1 + Vector((0, 0, 1.05))
    op.visible_shadow = False

    spawn_steam_cluster("ItemSteamA", (-4.8, 3.0, 0.4), M, col, rng, count=7, radius_spread=2.0, size_range=(0.7, 1.4))
    spawn_steam_cluster("ItemSteamB", (3.8, 6.2, 0.4), M, col, rng, count=6, radius_spread=1.9, size_range=(0.7, 1.35))

    # Dynamic 3/4 action angle looking cleanly over the hero chaos across the pot!
    cam_pos = hero_pos + tang_h * 5.2 + right_h * 4.4 + Vector((0.0, 0.0, 3.45))
    cam_tgt = hero_pos + tang_h * 0.1 - right_h * 0.4 + Vector((0.0, 0.0, 0.82))
    setup_camera(col, cam_pos, cam_tgt, lens=29.0, dof_dist=(hero_pos - cam_pos).length + 0.5, fstop=6.3, roll_deg=-2.0)


def stage_podium(M, col, rng):
    """Celebratory 3-step podium in front of the steaming yin-yang pot with trophy, confetti & 27-medal wall!"""
    build_podium_stage(M, col, rng)
    # Add rich steam plumes billowing over the giant pot looming behind the podium!
    spawn_steam_cluster("PodSteamRed", (-6.2, -2.5, 0.45), M, col, rng, count=8, radius_spread=2.4, size_range=(0.85, 1.75))
    spawn_steam_cluster("PodSteamClear", (5.8, -1.5, 0.45), M, col, rng, count=8, radius_spread=2.4, size_range=(0.85, 1.75))
    spawn_steam_cluster("PodSteamTop", (0.0, 2.5, 0.55), M, col, rng, count=7, radius_spread=2.6, size_range=(0.9, 1.8))

    # Add a high arc of celebratory glowing red lanterns framing top of podium view!
    build_lanterns(M, col, arcs=[
        (Vector((-12.5, -18.5, 8.6)), Vector((12.5, -18.5, 8.6)), 7, 1.05),
    ])

    cam_pos = Vector((0.35, -32.6, 6.2))
    cam_tgt = Vector((0.0, -16.5, -0.35))
    setup_camera(col, cam_pos, cam_tgt, lens=28.0, dof_dist=13.2, fstop=7.1)


# ---------------------------------------------------------------------------
# Main Entry
# ---------------------------------------------------------------------------
def main():
    t0 = time.time()
    shot = parse_shot_arg()
    print(f"[hotpot_scene] Building shot: {shot}")

    clear_scene()
    rng = random.Random(42 + VALID_SHOTS.index(shot) * 101)

    M = build_materials()
    col_env = get_collection("Environment")
    col_pot = get_collection("Hotpot")
    col_trk = get_collection("Track")
    col_prp = get_collection("Props")
    col_shot = get_collection("Shot")

    build_environment(M, col_env, rng)
    build_pot(M, col_pot)

    extra_clear = None
    if shot == "drift":
        # Ensure crisp hero lotus root discs float right beside the drifting kart in clear broth!
        extra_clear = [(11.8, -2.5), (13.1, -0.4), (12.4, 2.1), (13.6, -4.1), (11.2, 3.8)]
    spawn_floating_ingredients(M, col_pot, rng, extra_clear_near=extra_clear)

    build_track(M, col_trk)
    if shot != "podium":
        build_lanterns(M, col_prp)
    else:
        # Still hang pot rim lanterns behind the podium for rich background depth
        build_lanterns(M, col_prp, arcs=[
            (Vector((-16.2, 4.0, 7.6)), Vector((16.2, 4.0, 7.6)), 7, 1.6),
        ])
    build_skewers(M, col_prp)
    build_giant_rim_decor(M, col_prp)
    setup_world_and_lights(col_env, shot)

    if shot == "cover":
        stage_cover(M, col_shot, rng)
    elif shot == "drift":
        stage_drift(M, col_shot, rng)
    elif shot == "items":
        stage_items(M, col_shot, rng)
    elif shot == "podium":
        stage_podium(M, col_shot, rng)

    out_path = os.path.join(RENDER_DIR, f"{shot}.png")
    configure_render(shot, out_path)
    t_build = time.time() - t0
    print(f"[hotpot_scene] Scene built in {t_build:.2f}s — rendering {RES_X}x{RES_Y} @ {MAX_SAMPLES} samples -> {out_path}")

    t_ren0 = time.time()
    bpy.ops.render.render(write_still=True)
    t_ren = time.time() - t_ren0
    t_tot = time.time() - t0
    print(f"[hotpot_scene] DONE {shot}: engine={bpy.context.scene.render.engine} samples={MAX_SAMPLES} "
          f"build={t_build:.2f}s render={t_ren:.2f}s total={t_tot:.2f}s file={out_path}")


if __name__ == "__main__":
    main()
