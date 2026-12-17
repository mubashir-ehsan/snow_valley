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
    """PUBG-style battle-royale operator: helmet, face mask, tactical vest,
    military uniform, backpack and an assault rifle held at the ready."""
    clear()
    skin = mat("Skin", "#c98f64", 0.8)
    helmet = mat("Helmet", "#4b5a3b", 0.75)
    helmet_dark = mat("HelmetShade", "#35422c", 0.85)
    mask = mat("FaceMask", "#2b3029", 0.9)
    shirt = mat("FieldShirt", "#5d6347", 0.95)
    vest = mat("Vest", "#3e4a35", 0.9)
    vest_light = mat("VestLight", "#556044", 0.9)
    strap = mat("Strap", "#6b5a3a", 0.9)
    cargo = mat("Cargo", "#565b40", 0.95)
    cargo_dark = mat("CargoShade", "#3f4430", 0.95)
    boots = mat("Boots", "#2e241b", 0.85)
    glove = mat("Glove", "#292a25", 0.9)
    pack = mat("Pack", "#56583b", 0.95)
    buckle = mat("Buckle", "#9aa0a4", 0.4, metallic=0.6)
    gun = mat("Rifle", "#2b2f33", 0.35, metallic=0.7)
    grip = mat("Grip", "#3c3328", 0.8)
    glass = mat("ScopeGlass", "#101c22", 0.2, metallic=0.4)
    eye_w = mat("EyeWhite", "#e8ddd0", 0.4)
    iris = mat("Iris", "#5a3a20", 0.4)
    pupil = mat("Pupil", "#100b08", 0.3)
    mouth = mat("Scarf", "#6b2f25", 0.9)

    parts = []

    # boots and trousers
    for sx in (-0.16, 0.16):
        parts.append(box("boot", (sx, -0.02, 0.11), (0.24, 0.36, 0.22), boots))
        parts.append(box("sole", (sx, -0.02, 0.025), (0.26, 0.38, 0.05), gun))
        parts.append(box("trouser", (sx, 0, 0.56), (0.25, 0.27, 0.86), cargo))
        parts.append(box("kneepad", (sx, -0.16, 0.55), (0.2, 0.07, 0.24), cargo_dark))
        parts.append(box("cargopocket", (sx + (0.14 if sx > 0 else -0.14), 0, 0.7), (0.06, 0.24, 0.26), cargo_dark))
    parts.append(box("belt", (0, 0, 0.98), (0.5, 0.31, 0.08), strap))
    parts.append(box("buckle", (0, -0.17, 0.98), (0.09, 0.03, 0.08), buckle))

    # torso, vest and pouches
    parts.append(box("shirt", (0, 0, 1.33), (0.44, 0.28, 0.6), shirt))
    parts.append(box("vest", (0, -0.02, 1.34), (0.5, 0.34, 0.62), vest))
    parts.append(box("vestfront", (0, -0.2, 1.34), (0.42, 0.05, 0.58), vest_light))
    for sx in (-0.15, 0.15):
        parts.append(box("pouch", (sx, -0.24, 1.2), (0.14, 0.06, 0.16), vest_light))
        parts.append(box("pouchbuckle", (sx, -0.27, 1.2), (0.05, 0.02, 0.04), buckle))
    parts.append(box("chestrap", (0, -0.23, 1.52), (0.42, 0.03, 0.07), strap))
    for sx in (-0.18, 0.18):
        parts.append(box("shoulderstrap", (sx, 0, 1.53), (0.07, 0.32, 0.58), strap))

    # arms / gloves
    for sx in (-0.34, 0.34):
        parts.append(cylinder("sleeve", (sx, 0, 1.34), 0.12, 0.11, 0.62, shirt))
        parts.append(cylinder("bracer", (sx, 0, 1.06), 0.12, 0.12, 0.14, glove))
        parts.append(sphere("glovehand", (sx, -0.04, 0.95), 0.115, glove))

    # head, eyes and face mask
    parts.append(sphere("head", (0, -0.01, 1.74), 0.21, skin, segments=16, rings=12))
    for sx in (-1, 1):
        parts.append(sphere("eye", (sx * 0.085, -0.19, 1.77), 0.045, eye_w, segments=10, rings=7))
        parts.append(sphere("iris", (sx * 0.085, -0.225, 1.77), 0.025, iris, segments=9, rings=6))
        parts.append(sphere("pupil", (sx * 0.085, -0.245, 1.77), 0.014, pupil, segments=8, rings=6))
        parts.append(box("brow", (sx * 0.085, -0.19, 1.83), (0.09, 0.02, 0.025), helmet_dark))
    parts.append(box("facemask", (0, -0.19, 1.64), (0.27, 0.05, 0.15), mask))
    parts.append(box("scarf", (0, -0.16, 1.57), (0.3, 0.08, 0.08), mouth))

    # helmet + chin strap
    parts.append(sphere("helmet", (0, 0.0, 1.9), 1, helmet, scale=(0.235, 0.24, 0.2), segments=18, rings=12))
    parts.append(box("helmetbrim", (0, -0.18, 1.86), (0.36, 0.1, 0.045), helmet_dark))
    for sx in (-1, 1):
        parts.append(curve_tube("chinstrap", [
            Vector((sx * 0.2, 0.0, 1.84)),
            Vector((sx * 0.16, -0.08, 1.63)),
            Vector((sx * 0.08, -0.17, 1.56)),
        ], 0.014, strap))

    # backpack with bedroll
    parts.append(box("backpack", (0, 0.24, 1.32), (0.44, 0.26, 0.58), pack))
    parts.append(box("packpocket", (0, 0.4, 1.24), (0.36, 0.14, 0.32), vest_light))
    parts.append(cylinder("bedroll", (0, 0.25, 1.68), 0.1, 0.1, 0.44, cargo_dark, rot=(0, math.pi / 2, 0)))
    for sx in (-0.3, 0.3):
        parts.append(box("sidepouch", (sx, 0.2, 1.3), (0.08, 0.2, 0.24), strap))

    join(parts, "Survivor")
    export("survivor.glb")


# ---------------------------------------------------------------- rifle
def build_rifle():
    """Standalone scoped assault rifle, origin at the receiver, barrel along -Y."""
    clear()
    gun = mat("RifleBody", "#2b2f33", 0.35, metallic=0.7)
    grip = mat("Grip", "#3c3328", 0.8)
    glass = mat("ScopeGlass", "#101c22", 0.2, metallic=0.4)
    parts = []
    parts.append(box("receiver", (0, 0, 0), (0.1, 0.42, 0.14), gun))
    parts.append(cylinder("barrel", (0, -0.5, 0.02), 0.027, 0.027, 0.72, gun, rot=(math.pi / 2, 0, 0), vertices=10))
    parts.append(cylinder("muzzle", (0, -0.88, 0.02), 0.04, 0.04, 0.12, gun, rot=(math.pi / 2, 0, 0), vertices=10))
    parts.append(box("handguard", (0, -0.28, 0.0), (0.09, 0.28, 0.1), grip))
    parts.append(box("stock", (0, 0.32, -0.04), (0.08, 0.36, 0.14), grip))
    parts.append(box("magazine", (0, -0.02, -0.16), (0.08, 0.12, 0.24), gun))
    parts.append(box("pistolgrip", (0, 0.14, -0.1), (0.07, 0.12, 0.14), grip))
    parts.append(cylinder("scope", (0, 0, 0.16), 0.04, 0.04, 0.26, gun, rot=(math.pi / 2, 0, 0), vertices=10))
    parts.append(cylinder("lens", (0, -0.14, 0.16), 0.035, 0.035, 0.02, glass, rot=(math.pi / 2, 0, 0), vertices=10))
    join(parts, "Rifle")
    export("rifle.glb")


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
def gable(name, y, material, w, wall_h, roof_h):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(
        [(-w / 2, y, wall_h), (w / 2, y, wall_h), (0, y, wall_h + roof_h)],
        [],
        [(0, 1, 2)],
    )
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(material)
    return obj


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
    body.append(gable("gable_front", -d / 2 + 0.02, plaster, w, wall_h, roof_h))
    body.append(gable("gable_back", d / 2 - 0.02, plaster, w, wall_h, roof_h))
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


for builder in (build_survivor, build_rifle, build_ibex, build_sheep, build_bird, build_pine, build_house):
    builder()

print("ALL MODELS DONE")
