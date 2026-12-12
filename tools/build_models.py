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
    return obj


def box(name, loc, size, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.scale = size
    o.rotation_euler = rot
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return finish(o, material, name)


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
    """Detailed winter survivor with a scoped rifle (Blender -Y = game forward)."""
    clear()
    coat = mat("Coat", "#9c3f30", 0.82)
    coat_dark = mat("CoatDark", "#6f2c22", 0.9)
    fur = mat("FurTrim", "#e7ddc8", 1.0)
    pants = mat("Pants", "#2c3442", 0.95)
    boots = mat("Boots", "#1f1913", 0.9)
    skin = mat("Skin", "#d9a77e", 0.75)
    hat = mat("Hat", "#a83c30", 0.92)
    scarf = mat("Scarf", "#c9a14a", 0.9)
    pack = mat("Pack", "#4b3b2a", 0.95)
    leather = mat("Leather", "#6b4a2c", 0.85)
    metal = mat("Metal", "#33383d", 0.35, metallic=0.75)
    wood = mat("Wood", "#5b3a22", 0.8)
    glass = mat("ScopeGlass", "#16242c", 0.2, metallic=0.4)
    glove = mat("Glove", "#2b2118", 0.9)

    parts = []

    # legs / boots
    for sx in (-0.17, 0.17):
        parts.append(box("leg", (sx, 0, 0.45), (0.22, 0.25, 0.82), pants))
        parts.append(box("kneepad", (sx, -0.14, 0.5), (0.2, 0.06, 0.2), leather))
        parts.append(box("boot", (sx, -0.06, 0.11), (0.24, 0.38, 0.22), boots))
        parts.append(box("bootsole", (sx, -0.06, 0.025), (0.26, 0.4, 0.05), metal))

    # torso / parka
    parts.append(sphere("torso", (0, 0, 1.3), 1, coat, (0.36, 0.28, 0.55)))
    parts.append(cylinder("coatskirt", (0, 0, 0.99), 0.34, 0.38, 0.26, coat_dark))
    parts.append(cylinder("belt", (0, 0, 0.99), 0.35, 0.35, 0.08, boots))
    parts.append(box("zipper", (0, -0.285, 1.3), (0.025, 0.02, 0.7), metal))
    for sx in (-0.19, 0.19):
        parts.append(box("pocket", (sx, -0.28, 1.16), (0.15, 0.04, 0.19), coat_dark))

    # arms / cuffs / gloves
    for sx in (-0.4, 0.4):
        parts.append(cylinder("sleeve", (sx, 0, 1.34), 0.115, 0.1, 0.62, coat))
        parts.append(cylinder("cuff", (sx, 0, 1.04), 0.125, 0.125, 0.13, fur))
        parts.append(sphere("glove", (sx, -0.02, 0.92), 0.12, glove))

    # head / hood / face
    parts.append(sphere("head", (0, -0.02, 1.92), 0.225, skin))
    parts.append(sphere("nose", (0, -0.225, 1.9), 0.045, skin))
    for sx in (-0.075, 0.075):
        parts.append(sphere("eye", (sx, -0.205, 1.965), 0.023, mat("Eye", "#1a1410", 0.5), segments=8, rings=6))
        parts.append(box("brow", (sx, -0.2, 2.0), (0.09, 0.02, 0.025), boots))
    parts.append(sphere("beard", (0, -0.11, 1.82), 0.2, mat("Beard", "#4a3427", 1.0), (1, 0.75, 0.55), segments=12, rings=8))
    parts.append(sphere("hood", (0, 0.1, 1.94), 1, coat_dark, (0.29, 0.27, 0.3)))
    parts.append(torus("hoodfur", (0, -0.1, 1.95), 0.23, 0.055, fur, rot=(math.pi / 2, 0, 0)))
    parts.append(sphere("beanie", (0, 0, 2.08), 0.235, hat, (1, 1, 0.75)))
    parts.append(cylinder("brim", (0, 0, 2.02), 0.24, 0.24, 0.09, hat))
    parts.append(sphere("pom", (0, 0, 2.26), 0.075, fur, segments=8, rings=6))
    parts.append(torus("scarf", (0, 0, 1.73), 0.2, 0.07, scarf))

    # backpack and gear
    parts.append(box("backpack", (0, 0.34, 1.36), (0.44, 0.26, 0.52), pack))
    parts.append(cylinder("bedroll", (0, 0.35, 1.67), 0.11, 0.11, 0.46, mat("Bedroll", "#8c6b47", 0.95), rot=(0, math.pi / 2, 0)))
    parts.append(box("pouch", (-0.27, 0.34, 1.22), (0.12, 0.2, 0.22), leather))
    for sx in (-0.18, 0.18):
        parts.append(box("strap", (sx, -0.28, 1.5), (0.05, 0.03, 0.62), leather))

    # scoped rifle, pointing toward -Y (game +Z)
    parts.append(box("receiver", (0.44, 0.0, 1.45), (0.12, 0.5, 0.14), metal))
    parts.append(cylinder("barrel", (0.44, -0.6, 1.47), 0.028, 0.028, 0.8, metal, rot=(math.pi / 2, 0, 0), vertices=10))
    parts.append(cylinder("muzzle", (0.44, -1.0, 1.47), 0.042, 0.042, 0.12, metal, rot=(math.pi / 2, 0, 0), vertices=10))
    parts.append(box("stock", (0.44, 0.42, 1.4), (0.1, 0.42, 0.16), wood))
    parts.append(box("magazine", (0.44, -0.02, 1.25), (0.1, 0.14, 0.24), metal))
    parts.append(cylinder("scope", (0.44, 0.0, 1.6), 0.05, 0.05, 0.32, metal, rot=(math.pi / 2, 0, 0), vertices=10))
    parts.append(cylinder("lens", (0.44, -0.17, 1.6), 0.045, 0.045, 0.02, glass, rot=(math.pi / 2, 0, 0), vertices=10))
    for sy in (-0.12, 0.12):
        parts.append(box("scopering", (0.44, sy, 1.56), (0.11, 0.03, 0.1), metal))
    parts.append(box("trigger", (0.44, 0.17, 1.36), (0.03, 0.1, 0.03), metal))
    parts.append(sphere("riflegrip", (0.44, 0.06, 1.42), 0.1, glove, segments=10, rings=8))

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
