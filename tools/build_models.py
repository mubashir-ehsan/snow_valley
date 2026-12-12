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
    clear()
    coat = mat("Coat", "#b8452f", 0.85)
    coat_dark = mat("CoatDark", "#8f3222", 0.9)
    pants = mat("Pants", "#333c4d", 0.95)
    boots = mat("Boots", "#2a2018", 0.95)
    skin = mat("Skin", "#e7b489", 0.8)
    hat = mat("Hat", "#d94f3d", 0.9)
    scarf = mat("Scarf", "#f0c05a", 0.9)
    pack = mat("Pack", "#5b4a36", 0.95)
    wood = mat("Bow", "#6b4a2c", 0.85)

    parts = []
    for sx in (-0.17, 0.17):
        parts.append(box("leg", (sx, 0, 0.42), (0.25, 0.26, 0.84), pants))
        parts.append(box("boot", (sx, -0.06, 0.09), (0.24, 0.36, 0.18), boots))
    parts.append(sphere("torso", (0, 0, 1.29), 1, coat, (0.35, 0.28, 0.56)))
    parts.append(cylinder("belt", (0, 0, 1.03), 0.34, 0.34, 0.12, boots))
    for sx in (-0.4, 0.4):
        parts.append(cylinder("arm", (sx, 0, 1.32), 0.105, 0.09, 0.6, coat_dark))
        parts.append(sphere("mitt", (sx, 0, 0.99), 0.115, boots))
    parts.append(sphere("head", (0, -0.02, 1.92), 0.225, skin))
    parts.append(sphere("nose", (0, -0.22, 1.9), 0.045, skin))
    for sx in (-0.075, 0.075):
        parts.append(sphere("eye", (sx, -0.205, 1.96), 0.022, mat("Eye", "#1a1410", 0.5), segments=8, rings=6))
    parts.append(sphere("beanie", (0, 0, 2.05), 0.235, hat, (1, 1, 0.8)))
    parts.append(cylinder("brim", (0, 0, 1.99), 0.24, 0.24, 0.09, hat))
    parts.append(sphere("pom", (0, 0, 2.25), 0.07, mat("Pom", "#f6f2ea", 0.95), segments=8, rings=6))
    parts.append(torus("scarf", (0, 0, 1.73), 0.21, 0.07, scarf))
    parts.append(box("backpack", (0, 0.32, 1.35), (0.42, 0.24, 0.5), pack))
    parts.append(cylinder("roll", (0, 0.33, 1.64), 0.11, 0.11, 0.42, mat("Roll", "#8c6b47", 0.95), rot=(0, math.pi / 2, 0)))
    parts.append(cylinder("quiver", (-0.3, -0.26, 1.36), 0.09, 0.075, 0.55, pack, rot=(0, 0, 0.3)))

    # bow: curve bulging toward -Y (game forward +Z)
    parts.append(curve_tube("bow", [
        Vector((0.46, 0.35, 0.85)),
        Vector((0.46, 0.05, 1.3)),
        Vector((0.46, 0.35, 1.75)),
    ], 0.024, wood))
    parts.append(cylinder("bowstring", (0.46, 0.35, 1.3), 0.008, 0.008, 0.9,
                          mat("String", "#e8e0d0", 0.6), vertices=6))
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
