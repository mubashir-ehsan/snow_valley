"""Convert the supplied OBJ character (with vertex colours) to assets/models/survivor.glb."""
import bpy
import os

SRC = "/Users/macbook/Downloads/54c59939-fbbd-46e3-9b1d-9d707fb7ecd8.obj"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "models", "survivor.glb")
SCALE = 1.8  # source model is ~1 unit tall


def clear():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)


def read_obj(path):
    verts, colors, faces = [], [], []
    with open(path, "r", encoding="utf-8", errors="ignore") as fh:
        for line in fh:
            if line.startswith("v "):
                p = line.split()[1:]
                # OBJ: x y z [r g b]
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

# OBJ is Y-up; convert to Blender Z-up: B = (x, -z, y)
coords = [(v[0] * SCALE, -v[2] * SCALE, v[1] * SCALE) for v in verts]

mesh = bpy.data.meshes.new("CharacterMesh")
mesh.from_pydata(coords, [], faces)
mesh.update()

attr = mesh.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="CORNER")
for poly in mesh.polygons:
    for loop_index in poly.loop_indices:
        vi = mesh.loops[loop_index].vertex_index
        c = colors[vi]
        attr.data[loop_index].color = (c[0], c[1], c[2], 1.0)

mat = bpy.data.materials.new("CharacterVertexColors")
mat.use_nodes = True
nodes = mat.node_tree.nodes
links = mat.node_tree.links
bsdf = nodes.get("Principled BSDF")
attribute = nodes.new("ShaderNodeAttribute")
attribute.attribute_name = "Col"
links.new(attribute.outputs["Color"], bsdf.inputs["Base Color"])
bsdf.inputs["Roughness"].default_value = 0.65
bsdf.inputs["Metallic"].default_value = 0.05

obj = bpy.data.objects.new("Character", mesh)
bpy.context.collection.objects.link(obj)
obj.data.materials.append(mat)
for poly in mesh.polygons:
    poly.use_smooth = True

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format="GLB",
    export_yup=True,
    export_cameras=False,
    export_lights=False,
)
print("WROTE", OUT, os.path.getsize(OUT), "bytes", len(verts), "vertices", len(faces), "faces")
