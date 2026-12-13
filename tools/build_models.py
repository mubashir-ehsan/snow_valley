"""Generate the Snow Valley GLB models with Blender (headless).

Run:
  /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/build_models.py

Outputs assets/models/*.glb. Blender Z-up is converted to glTF Y-up on export.
Models face Blender -Y, which becomes Three.js +Z.
"""
import bpy
import math
import os
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "models")
os.makedirs(OUT, exist_ok=True)


def linear(hex_str):
    h = hex_str.lstrip("#")
    vals = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    out = []
    for v in vals:
        out.append(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92)
    return (*out, 1.0)


def mat(name, color, roughness=0.9, metallic=0.0, emissive=None):
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = linear(color)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emissive:
        bsdf.inputs["Emission Color"].default_value = linear(emissive)
        bsdf.inputs["Emission Strength"].default_value = 1.8
    return m


def clear():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)


def finish(obj, material, name):
    obj.name = name
    obj.data.materials.append(material)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def bevel(obj, width=0.03, segments=2):
    mod = obj.modifiers.new("SoftEdge", "BEVEL")
    mod.width = width
    mod.segments = segments
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj


def box(name, loc, size, material, rot=(0, 0, 0), smooth=True):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.scale = size
    o.rotation_euler = rot
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    edge = min(0.04, min(size) * 0.18)
    if edge > 0.004:
        bevel(o, edge, 2)
    o = finish(o, material, name)
    if not smooth:
        for poly in o.data.polygons:
            poly.use_smooth = False
    return o


def sphere(name, loc, radius, material, scale=(1, 1, 1), segments=16, rings=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=radius, location=loc)
    o = bpy.context.object
    o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, material, name)


def cylinder(name, loc, r1, r2, depth, material, rot=(0, 0, 0), vertices=10):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=r1, radius2=r2, depth=depth, location=loc)
    o = bpy.context.object
    o.rotation_euler = rot
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return finish(o, material, name)


def cone(name, loc, radius, depth, material, rot=(0, 0, 0), vertices=9):
    return cylinder(name, loc, radius, 0.0, depth, material, rot, vertices)


def torus(name, loc, major, minor, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_segments=16, minor_segments=8,
                                     major_radius=major, minor_radius=minor, location=loc)
    o = bpy.context.object
    o.rotation_euler = rot
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return finish(o, material, name)


def curve_tube(name, points, radius, material):
    cu = bpy.data.curves.new(name, type="CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = radius
    cu.bevel_resolution = 3
    spline = cu.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for bp, p in zip(spline.bezier_points, points):
        bp.co = p
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"
    o = bpy.data.objects.new(name, cu)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(material)
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target="MESH")
    return bpy.context.object


def join(objects, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = name
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    return obj


def export(filename):
    path = os.path.join(OUT, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_cameras=False,
        export_lights=False,
    )
    print(f"WROTE {path} ({os.path.getsize(path)} bytes)")


# ---------------------------------------------------------------- survivor
def build_survivor():
    """High-fidelity stylised explorer matching the reference character art."""
    clear()
    skin = mat("Skin", "#f3c8a1", 0.85)
    hair_dark = mat("HairDark", "#3d2619", 0.95)
    hair_mid = mat("HairMid", "#5b3a24", 0.95)
    hair_light = mat("HairLight", "#7a5231", 0.95)
    shirt = mat("Shirt", "#e9e3d6", 0.95)
    red = mat("Hoodie", "#c93c2c", 0.88)
    red_dark = mat("HoodieShade", "#92291f", 0.92)
    cargo = mat("Cargo", "#6c6d48", 0.95)
    cargo_dark = mat("CargoShade", "#4f5034", 0.95)
    boots = mat("Boots", "#805030", 0.88)
    sole = mat("Sole", "#ecdcbc", 0.95)
    glove = mat("Glove", "#33291f", 0.9)
    pack = mat("Backpack", "#70704a", 0.95)
    strap = mat("Strap", "#8d6d3e", 0.9)
    buckle = mat("Buckle", "#b9bec4", 0.4, metallic=0.6)
    wood = mat("AxeHandle", "#a06f3f", 0.82)
    steel = mat("AxeSteel", "#c2c9cf", 0.3, metallic=0.8)
    gunmetal = mat("Gunmetal", "#33383d", 0.35, metallic=0.75)
    glass = mat("ScopeGlass", "#16242c", 0.2, metallic=0.4)
    eye_w = mat("EyeWhite", "#fffaf2", 0.35)
    iris = mat("Iris", "#6b3c1a", 0.35)
    pupil = mat("Pupil", "#100b07", 0.3)
    shine = mat("EyeShine", "#ffffff", 0.25)
    mouth = mat("Mouth", "#7a4030", 0.8)
    cheek = mat("Cheek", "#e8a184", 0.9)

    parts = []

    # ---- boots with cream soles, toe caps and laces ----
    for sx in (-0.19, 0.19):
        parts.append(box("boot", (sx, -0.02, 0.17), (0.32, 0.5, 0.32), boots))
        parts.append(box("sole", (sx, -0.02, 0.045), (0.35, 0.53, 0.09), sole))
        parts.append(sphere("toe", (sx, -0.25, 0.17), 0.16, boots, scale=(1, 1, 0.9)))
        for k in range(4):
            z = 0.18 + k * 0.055
            parts.append(curve_tube("lace", [
                Vector((sx - 0.1, -0.29, z)),
                Vector((sx, -0.31, z + 0.015)),
                Vector((sx + 0.1, -0.29, z)),
            ], 0.012, sole))

    # ---- cargo shorts / trousers ----
    for sx in (-0.19, 0.19):
        parts.append(box("trouser", (sx, 0, 0.72), (0.31, 0.32, 0.64), cargo))
        parts.append(box("rollcuff", (sx, 0, 0.44), (0.33, 0.34, 0.12), cargo_dark))
        parts.append(box("frontpocket", (sx, -0.18, 0.74), (0.2, 0.06, 0.25), cargo_dark))
        parts.append(box("sidepocket", (sx + (0.17 if sx > 0 else -0.17), 0, 0.68), (0.07, 0.26, 0.28), cargo_dark))
    parts.append(box("belt", (0, 0, 0.99), (0.5, 0.34, 0.09), strap))
    parts.append(box("buckle", (0, -0.18, 0.99), (0.11, 0.03, 0.11), buckle))

    # ---- torso: white tee under open red hoodie ----
    parts.append(box("tee", (0, 0, 1.37), (0.5, 0.36, 0.55), shirt))
    parts.append(box("teefront", (0, -0.45, 1.37), (0.28, 0.05, 0.5), shirt))
    parts.append(sphere("hoodie", (0, 0.04, 1.37), 1, red, scale=(0.56, 0.43, 0.55), segments=20, rings=14))
    for sx in (-0.2, 0.2):
        parts.append(box("hoodiepanel", (sx, -0.36, 1.35), (0.19, 0.055, 0.58), red))
    parts.append(box("zipper", (0, -0.39, 1.35), (0.022, 0.02, 0.62), buckle))
    # hoodie drawstrings
    for sx in (-0.09, 0.09):
        parts.append(curve_tube("drawstring", [
            Vector((sx, -0.37, 1.62)),
            Vector((sx * 1.1, -0.4, 1.45)),
            Vector((sx * 1.2, -0.39, 1.3)),
        ], 0.012, sole))

    # ---- arms / fingerless gloves ----
    for sx in (-0.56, 0.56):
        parts.append(cylinder("sleeve", (sx, 0, 1.36), 0.16, 0.14, 0.66, red))
        parts.append(cylinder("cuff", (sx, 0, 1.05), 0.16, 0.16, 0.12, red_dark))
        parts.append(sphere("glove", (sx, -0.02, 0.95), 0.145, glove))
        for f in (-0.06, 0, 0.06):
            parts.append(cylinder("finger", (sx + f, -0.11, 0.9), 0.025, 0.02, 0.1, skin, rot=(1.2, 0, 0), vertices=7))

    # ---- big head / face ----
    parts.append(sphere("head", (0, -0.02, 1.92), 0.46, skin, segments=24, rings=16))
    for sx in (-1, 1):
        parts.append(sphere("ear", (sx * 0.45, 0, 1.88), 0.12, skin))
        parts.append(sphere("eyewhite", (sx * 0.18, -0.4, 1.97), 0.13, eye_w, scale=(1, 0.62, 1), segments=16, rings=10))
        parts.append(sphere("iris", (sx * 0.18, -0.475, 1.97), 0.076, iris, scale=(1, 0.5, 1), segments=14, rings=9))
        parts.append(sphere("pupil", (sx * 0.18, -0.51, 1.97), 0.043, pupil, scale=(1, 0.5, 1), segments=12, rings=8))
        parts.append(sphere("shine", (sx * 0.18 + 0.022, -0.545, 2.0), 0.02, shine, segments=8, rings=6))
        parts.append(curve_tube("brow", [
            Vector((sx * 0.08, -0.44, 2.1)),
            Vector((sx * 0.18, -0.47, 2.13)),
            Vector((sx * 0.28, -0.42, 2.09)),
        ], 0.022, hair_dark))
    parts.append(sphere("nose", (0, -0.46, 1.86), 0.05, skin))
    for sx in (-1, 1):
        parts.append(sphere("cheek", (sx * 0.31, -0.4, 1.83), 0.055, cheek, scale=(1, 0.35, 0.7)))
    parts.append(curve_tube("smile", [
        Vector((-0.12, -0.44, 1.73)),
        Vector((0, -0.49, 1.7)),
        Vector((0.12, -0.44, 1.73)),
    ], 0.014, mouth))

    # ---- messy hair: cap, strands and fringe ----
    parts.append(sphere("haircap", (0, 0.04, 2.16), 1, hair_dark, scale=(0.49, 0.44, 0.36), segments=20, rings=14))
    tufts = [
        (-0.34, -0.1, 2.34, 0.18, 0.46, (0.1, 0.2, -0.55), hair_mid),
        (-0.18, -0.18, 2.48, 0.16, 0.5, (0.05, 0.05, -0.2), hair_dark),
        (0.0, -0.12, 2.55, 0.18, 0.55, (0, 0, 0), hair_mid),
        (0.19, -0.14, 2.5, 0.17, 0.52, (0, -0.05, 0.2), hair_dark),
        (0.36, -0.06, 2.34, 0.16, 0.46, (-0.1, -0.2, 0.6), hair_light),
        (-0.42, 0.12, 2.24, 0.14, 0.4, (0.25, 0, -0.8), hair_dark),
        (0.42, 0.12, 2.24, 0.14, 0.4, (-0.25, 0, 0.8), hair_mid),
        (-0.25, -0.36, 2.18, 0.12, 0.34, (0, 0.5, -0.3), hair_light),
        (0.05, -0.38, 2.2, 0.13, 0.36, (0, 0.4, 0.1), hair_mid),
        (0.3, -0.34, 2.16, 0.12, 0.34, (0, -0.4, 0.35), hair_dark),
    ]
    for i, (tx, ty, tz, r, h, rot, m) in enumerate(tufts):
        parts.append(cone("hairtuft", (tx, ty, tz), r, h, m, rot=rot, vertices=8))
    # a few curved strands for volume
    parts.append(curve_tube("strand", [
        Vector((-0.4, -0.1, 2.4)), Vector((-0.5, -0.2, 2.2)), Vector((-0.44, -0.3, 2.05)),
    ], 0.035, hair_mid))
    parts.append(curve_tube("strand", [
        Vector((0.4, -0.1, 2.4)), Vector((0.52, -0.18, 2.22)), Vector((0.45, -0.3, 2.06)),
    ], 0.035, hair_dark))

    # ---- hood resting behind the head ----
    parts.append(sphere("hood", (0, 0.24, 1.96), 1, red_dark, scale=(0.52, 0.3, 0.48)))
    parts.append(torus("hoodtrim", (0, 0.12, 1.94), 0.46, 0.075, red, rot=(math.pi / 2, 0, 0)))

    # ---- backpack, bedroll, buckles ----
    parts.append(box("backpack", (0, 0.4, 1.36), (0.6, 0.36, 0.64), pack))
    parts.append(box("packpocket", (0, 0.62, 1.26), (0.46, 0.16, 0.38), cargo_dark))
    parts.append(cylinder("bedroll", (0, 0.42, 1.74), 0.14, 0.14, 0.6, cargo_dark, rot=(0, math.pi / 2, 0)))
    for sx in (-0.34, 0.34):
        parts.append(box("sidepouch", (sx, 0.4, 1.3), (0.1, 0.22, 0.26), strap))
        parts.append(box("pouchbuckle", (sx, 0.4, 1.43), (0.08, 0.06, 0.03), buckle))
    for sx in (-0.2, 0.2):
        parts.append(box("shoulderstrap", (sx, -0.28, 1.42), (0.07, 0.03, 0.66), strap))
        parts.append(box("strapbuckle", (sx, -0.3, 1.25), (0.08, 0.04, 0.06), buckle))

    # ---- axe over shoulder ----
    parts.append(cylinder("axehandle", (0.52, 0.06, 1.78), 0.055, 0.055, 1.4, wood, rot=(0, 0.3, 0)))
    parts.append(cylinder("axecollar", (0.63, 0.06, 2.4), 0.075, 0.075, 0.12, steel, rot=(0, 0.3, 0)))
    parts.append(box("axehead", (0.66, 0.06, 2.5), (0.5, 0.12, 0.32), steel))
    parts.append(cone("axeblade", (0.98, 0.06, 2.5), 0.25, 0.38, steel, rot=(0, 0, -math.pi / 2), vertices=7))

    # ---- compact scoped rifle (kept for shooting gameplay) ----
    parts.append(box("receiver", (-0.5, -0.02, 1.34), (0.1, 0.44, 0.13), gunmetal))
    parts.append(cylinder("barrel", (-0.5, -0.52, 1.36), 0.026, 0.026, 0.72, gunmetal, rot=(math.pi / 2, 0, 0), vertices=10))
    parts.append(cylinder("muzzle", (-0.5, -0.88, 1.36), 0.038, 0.038, 0.1, gunmetal, rot=(math.pi / 2, 0, 0), vertices=10))
    parts.append(box("stock", (-0.5, 0.3, 1.3), (0.09, 0.38, 0.15), wood))
    parts.append(box("magazine", (-0.5, -0.04, 1.2), (0.09, 0.13, 0.21), gunmetal))
    parts.append(cylinder("scope", (-0.5, -0.02, 1.5), 0.045, 0.045, 0.3, gunmetal, rot=(math.pi / 2, 0, 0), vertices=10))
    parts.append(cylinder("lens", (-0.5, -0.17, 1.5), 0.04, 0.04, 0.02, glass, rot=(math.pi / 2, 0, 0), vertices=10))

    join(parts, "Survivor")
    export("survivor.glb")


# ---------------------------------------------------------------- ibex
def build_ibex():
    clear()
    fur = mat("Fur", "#8a6a4b", 1.0)
    dark = mat("FurDark", "#5f4932", 1.0)
    belly = mat("Belly", "#c7b18f", 1.0)
    horn = mat("Horn", "#2f2a24", 0.8)
    parts = []
    parts.append(box("body", (0, 0, 0.98), (1.15, 0.55, 0.62), fur))
    parts.append(box("belly", (0, 0, 0.74), (1.0, 0.46, 0.2), belly))
    parts.append(cylinder("neck", (0, -0.42, 1.2), 0.17, 0.22, 0.55, fur, rot=(0.55, 0, 0)))
    parts.append(box("head", (0, -0.68, 1.44), (0.3, 0.46, 0.3), dark))
    parts.append(cone("beard", (0, -0.72, 1.27), 0.08, 0.26, dark, rot=(math.pi, 0, 0), vertices=6))
    for sx in (-1, 1):
        parts.append(cylinder("horn", (sx * 0.1, -0.58, 1.62), 0.028, 0.055, 0.62, horn,
                              rot=(0.55, 0, sx * 0.12), vertices=6))
        parts.append(box("ear", (sx * 0.2, -0.6, 1.5), (0.16, 0.1, 0.05), dark,
                         rot=(0, 0, sx * 0.3)))
    for sx in (-0.42, 0.42):
        for sy in (-0.22, 0.22):
            parts.append(cylinder("leg", (sx, sy, 0.4), 0.065, 0.055, 0.78, dark, vertices=6))
    parts.append(cone("tail", (0, 0.32, 1.05), 0.07, 0.22, dark, rot=(1.2, 0, 0), vertices=6))
    join(parts, "Ibex")
    export("ibex.glb")


# ---------------------------------------------------------------- sheep
def build_sheep():
    clear()
    wool = mat("Wool", "#efe9dc", 1.0)
    dark = mat("Face", "#3b3630", 0.9)
    parts = []
    parts.append(sphere("body", (0, 0, 0.78), 0.55, wool, (1.05, 0.85, 0.85)))
    parts.append(box("head", (0, -0.58, 0.86), (0.3, 0.36, 0.3), dark))
    for sx in (-1, 1):
        parts.append(box("ear", (sx * 0.19, -0.56, 0.94), (0.16, 0.1, 0.06), dark,
                         rot=(0, 0, sx * 0.4)))
    for sx in (-0.3, 0.3):
        for sy in (-0.25, 0.25):
            parts.append(cylinder("leg", (sx, sy, 0.25), 0.06, 0.05, 0.5, dark, vertices=6))
    join(parts, "Sheep")
    export("sheep.glb")


# ---------------------------------------------------------------- bird
def build_bird():
    clear()
    feather = mat("Feather", "#4a4f5a", 0.95)
    parts = []
    parts.append(cone("body", (0, 0, 0), 0.11, 0.55, feather, rot=(math.pi / 2, 0, 0), vertices=6))
    for sx in (-1, 1):
        parts.append(box("wing", (sx * 0.31, 0, 0), (0.62, 0.24, 0.03), feather,
                         rot=(0, 0, sx * 0.08)))
    join(parts, "Bird")
    export("bird.glb")


# ---------------------------------------------------------------- pine
def build_pine():
    clear()
    bark = mat("Bark", "#4b3524", 1.0)
    needles = mat("Needles", "#2f5a3a", 0.95)
    snow = mat("Snow", "#f4f9fe", 0.85)
    body = []
    snow_parts = []
    body.append(cylinder("trunk", (0, 0, 0.8), 0.16, 0.3, 1.6, bark, vertices=7))
    layers = [(1.45, 2.25, 3.3), (3.35, 1.7, 2.9), (5.05, 1.15, 2.4)]
    for i, (z, r, h) in enumerate(layers):
        body.append(cone("foliage", (0, 0, z), r, h, needles, vertices=8))
        snow_parts.append(cone("snow", (0, 0, z + h * 0.24), r * 0.72, h * 0.48, snow, vertices=8))
    join(body, "PineBody")
    join(snow_parts, "Snow")
    export("pine.glb")


# ---------------------------------------------------------------- house
def build_house():
    clear()
    plaster = mat("Plaster", "#d9c9ac", 0.95)
    roof = mat("Roof", "#4a3124", 0.9)
    wood = mat("Door", "#3b2618", 0.95)
    trim = mat("Trim", "#6d4c33", 0.9)
    glow = mat("Window", "#3a2a12", 0.4, emissive="#ffc266")
    stone = mat("Chimney", "#7b7266", 0.95)
    snow = mat("Snow", "#f2f8fe", 0.85)

    w, d, wall_h, roof_h = 6.0, 5.2, 3.2, 2.3
    angle = math.atan2(roof_h, d / 2)
    slope = math.hypot(d / 2, roof_h) + 0.35

    body = [box("walls", (0, 0, wall_h / 2), (w, d, wall_h), plaster)]
    snow_parts = []
    for side in (-1, 1):
        body.append(box("roof", (0, side * d / 4, wall_h + roof_h / 2),
                        (w + 0.9, slope, 0.18), roof, rot=(-side * angle, 0, 0)))
        snow_parts.append(box("snowroof", (0, side * d / 4, wall_h + roof_h / 2 + 0.13),
                              (w + 0.98, slope + 0.04, 0.2), snow, rot=(-side * angle, 0, 0)))
    body.append(box("ridge", (0, 0, wall_h + roof_h + 0.02), (w + 1.0, 0.16, 0.16), trim))
    body.append(box("door", (0, -d / 2 - 0.04, 0.875), (0.95, 0.1, 1.75), wood))
    for wx in (-1.55, 1.55):
        body.append(box("window", (wx, -d / 2 - 0.03, 1.95), (0.78, 0.06, 0.82), glow))
    body.append(box("chimney", (w * 0.28, d * 0.18, wall_h + roof_h * 0.7), (0.55, 0.55, 1.25), stone))
    snow_parts.append(box("chimneysnow", (w * 0.28, d * 0.18, wall_h + roof_h * 0.7 + 0.66),
                          (0.65, 0.65, 0.12), snow))
    join(body, "HouseBody")
    join(snow_parts, "Snow")
    export("house.glb")


for builder in (build_survivor, build_ibex, build_sheep, build_bird, build_pine, build_house):
    builder()

print("ALL MODELS DONE")
