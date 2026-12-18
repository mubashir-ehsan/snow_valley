"""Build a rigged GLB character from the supplied person OBJ.

Creates an armature with upper arms, forearms, hands, thighs, shins, feet,
spine and head, then binds the mesh with automatic weights.
"""
import bpy
import math
import os

SRC = "/tmp/person_model/tripo_convert_041ebf2a-e92d-4fca-b59e-5cecb4b19e9a.obj"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "models", "survivor.glb")
SCALE = 1.8


def clear():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)


def read_obj(path):
    verts, colors, faces = [], [], []
    with open(path, "r", encoding="utf-8", errors="ignore") as fh:
        for line in fh:
            if line.startswith("v "):
                p = line.split()[1:]
                verts.append((float(p[0]), float(p[1]), float(p[2])))
                colors.append(tuple(float(c) for c in p[3:6]) if len(p) >= 6 else (0.8, 0.8, 0.8))
            elif line.startswith("f "):
                idxs = []
                for token in line.split()[1:]:
                    idx = int(token.split("/")[0])
                    if idx < 0:
                        idx = len(verts) + idx + 1
                    idxs.append(idx - 1)
                faces.append(idxs)
    return verts, colors, faces


clear()
verts, colors, faces = read_obj(SRC)
coords = [(v[0] * SCALE, -v[2] * SCALE, v[1] * SCALE) for v in verts]

mesh = bpy.data.meshes.new("CharacterMesh")
mesh.from_pydata(coords, [], faces)
mesh.update()
attr = mesh.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="CORNER")
for poly in mesh.polygons:
    for li in poly.loop_indices:
        c = colors[mesh.loops[li].vertex_index]
        attr.data[li].color = (c[0], c[1], c[2], 1.0)
    poly.use_smooth = True

mat = bpy.data.materials.new("CharacterVertexColors")
mat.use_nodes = True
bsdf = mat.node_tree.nodes.get("Principled BSDF")
node = mat.node_tree.nodes.new("ShaderNodeAttribute")
node.attribute_name = "Col"
mat.node_tree.links.new(node.outputs["Color"], bsdf.inputs["Base Color"])
bsdf.inputs["Roughness"].default_value = 0.7

obj = bpy.data.objects.new("Character", mesh)
bpy.context.collection.objects.link(obj)
obj.data.materials.append(mat)

# ---- armature ----
arm_data = bpy.data.armatures.new("CharacterArmature")
arm = bpy.data.objects.new("CharacterRig", arm_data)
bpy.context.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
arm.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")

bones = {
    "Spine": ((0, 0, 0.82), (0, 0, 1.34), None),
    "Head": ((0, 0, 1.34), (0, 0, 1.74), "Spine"),
    "UpperArmL": ((-0.17, 0, 1.32), (-0.23, 0, 1.06), "Spine"),
    "ForearmL": ((-0.23, 0, 1.06), (-0.25, 0, 0.84), "UpperArmL"),
    "HandL": ((-0.25, 0, 0.84), (-0.25, 0, 0.73), "ForearmL"),
    "UpperArmR": ((0.17, 0, 1.32), (0.23, 0, 1.06), "Spine"),
    "ForearmR": ((0.23, 0, 1.06), (0.25, 0, 0.84), "UpperArmR"),
    "HandR": ((0.25, 0, 0.84), (0.25, 0, 0.73), "ForearmR"),
    "ThighL": ((-0.08, 0, 0.82), (-0.08, 0, 0.45), "Spine"),
    "ShinL": ((-0.08, 0, 0.45), (-0.08, 0, 0.09), "ThighL"),
    "FootL": ((-0.08, 0, 0.09), (-0.08, -0.14, 0.04), "ShinL"),
    "ThighR": ((0.08, 0, 0.82), (0.08, 0, 0.45), "Spine"),
    "ShinR": ((0.08, 0, 0.45), (0.08, 0, 0.09), "ThighR"),
    "FootR": ((0.08, 0, 0.09), (0.08, -0.14, 0.04), "ShinR"),
}
for name, (head, tail, parent) in bones.items():
    eb = arm_data.edit_bones.new(name)
    eb.head = head
    eb.tail = tail
    if parent:
        eb.parent = arm_data.edit_bones[parent]

bpy.ops.object.mode_set(mode="OBJECT")

# bind mesh to armature with automatic weights
bpy.ops.object.select_all(action="DESELECT")
obj.select_set(True)
arm.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type="ARMATURE_AUTO")

# add a small corrective smooth modifier
mod = obj.modifiers.new("Smooth", "CORRECTIVE_SMOOTH")
mod.factor = 0.3
mod.iterations = 2

# Bake a -90 degree Z rotation into both mesh and rig so the character faces
# the game's forward axis without any runtime rotation of the skinned root.
obj.rotation_euler.z = -math.pi / 2
arm.rotation_euler.z = -math.pi / 2

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format="GLB",
    export_yup=True,
    export_skins=True,
    export_animations=False,
    export_cameras=False,
    export_lights=False,
)
print("WROTE", OUT, os.path.getsize(OUT), "bytes with", len(bones), "bones")
