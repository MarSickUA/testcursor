"""Usage: python render.py <Cam_Front|Cam_Angle> out.png [percent] [samples]"""
import bpy, os, sys, addon_utils
addon_utils.enable("cycles"); d = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.open_mainfile(filepath=os.path.join(d, "skull_frame.blend")); s = bpy.context.scene
s.camera = bpy.data.objects[sys.argv[1]]; s.render.filepath = os.path.abspath(sys.argv[2])
s.render.resolution_percentage = int(sys.argv[3]) if len(sys.argv) > 3 else 100
s.cycles.samples = int(sys.argv[4]) if len(sys.argv) > 4 else 64
if sys.argv[1] == "Cam_Angle": s.render.resolution_x, s.render.resolution_y = 1920, 1080
bpy.ops.render.render(write_still=True)
