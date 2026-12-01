# Export a Blender scene to a web GLB for Vi Vu.
# blender -b model.blend -P scripts/blender-export.py -- assets/name-v2.glb
# Metres, +Y up (exporter converts Blender's +Z up), frontage facing +Z, no Draco.
import os
import sys

import bpy

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if len(args) != 1 or not args[0].endswith(".glb"):
    sys.exit("Cần đúng một đường dẫn .glb sau dấu --")
out = os.path.abspath(args[0])
os.makedirs(os.path.dirname(out), exist_ok=True)
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
if not meshes:
    sys.exit("Cảnh không có mesh để xuất.")
bpy.ops.object.select_all(action="DESELECT")
for o in meshes:
    o.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=out,
    export_format="GLB",
    use_selection=True,
    export_apply=True,
    export_yup=True,
    export_cameras=False,
    export_lights=False,
    export_draco_mesh_compression_enable=False,
)
print(f"VIVU_EXPORTED {out} {len(meshes)} mesh")
