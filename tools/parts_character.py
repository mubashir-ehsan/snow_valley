"""Convert the supplied person OBJ into a GLB with separately pivotable body parts.

No skinning: each body region becomes its own mesh parented to a named pivot
node, so arms, hands, legs and head can be rotated directly in Three.js.
"""
import bpy
import math
import os

SRC = "/tmp/person_model/tripo_convert_041ebf2a-e92d-4fca-b59e-5cecb4b19e9a.obj"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "models", "survivor.glb")
SCALE = 1.8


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


def classify(cx, cy, cz):
    # Blender-space coords: x = sideways, y = depth, z = height
    ax = abs(cx)
    if cz > 1.50:
        return "Head"
    if abs(cy) > 0.10 and 0.65 < cz < 1.47:
        side = "L" if cy < 0 else "R"
        if cz > 1.06:
            return "UpperArm" + side
        if cz > 0.84:
            return "Forearm" + side
        return "Hand" + side
    if cz < 0.85:
        side = "L" if cy < 0 else "R"
        if cz > 0.45:
            return "Thigh" + side
        if cz > 0.12:
            return "Shin" + side
        return "Foot" + side
    return "Torso"


PIVOTS = {
    "Head": (0, 0, 1.34),
    "Torso": (0, 0, 0.85),
    "UpperArmL": (0, -0.18, 1.32), "ForearmL": (0, -0.23, 1.06), "HandL": (0, -0.25, 0.84),
    "UpperArmR": (0, 0.18, 1.32), "ForearmR": (0, 0.23, 1.06), "HandR": (0, 0.25, 0.84),
    "ThighL": (0, -0.08, 0.82), "ShinL": (0, -0.08, 0.45), "FootL": (0, -0.08, 0.09),
    "ThighR": (0, 0.08, 0.82), "ShinR": (0, 0.08, 0.45), "FootR": (0, 0.08, 0.09),
}

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

verts, colors, faces = read_obj(SRC)
coords = [(v[0] * SCALE, -v[2] * SCALE, v[1] * SCALE) for v in verts]

groups = {name: [] for name in PIVOTS}
for f in faces:
    if len(f) < 3:
        continue
    cx = sum(coords[i][0] for i in f) / len(f)
    cy = sum(coords[i][1] for i in f) / len(f)
    cz = sum(coords[i][2] for i in f) / len(f)
    groups[classify(cx, cy, cz)].append(f)

mat = bpy.data.materials.new("CharacterVertexColors")
mat.use_nodes = True
bsdf = mat.node_tree.nodes.get("Principled BSDF")
attr_node = mat.node_tree.nodes.new("ShaderNodeAttribute")
attr_node.attribute_name = "Col"
mat.node_tree.links.new(attr_node.outputs["Color"], bsdf.inputs["Base Color"])
bsdf.inputs["Roughness"].default_value = 0.7

root = bpy.data.objects.new("CharacterRoot", None)
bpy.context.collection.objects.link(root)

for name, face_list in groups.items():
    if not face_list:
        continue
    px, py, pz = PIVOTS[name]
    used = sorted({i for f in face_list for i in f})
    remap = {old: new for new, old in enumerate(used)}
    local = [(coords[i][0] - px, coords[i][1] - py, coords[i][2] - pz) for i in used]
    local_faces = [[remap[i] for i in f] for f in face_list]

    mesh = bpy.data.meshes.new(name + "Mesh")
    mesh.from_pydata(local, [], local_faces)
    mesh.update()
    ca = mesh.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="CORNER")
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            c = colors[used[mesh.loops[li].vertex_index]]
            ca.data[li].color = (c[0], c[1], c[2], 1.0)
        poly.use_smooth = True

    part = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(part)
    part.data.materials.append(mat)
    part.parent = root
    part.location = (px, py, pz)

# Bake -90 degree Z rotation into the whole hierarchy so it faces game-forward.
root.rotation_euler.z = -math.pi / 2

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format="GLB",
    export_yup=True,
    export_cameras=False,
    export_lights=False,
)
print("WROTE", OUT, os.path.getsize(OUT), "bytes;", {k: len(v) for k, v in groups.items()})
