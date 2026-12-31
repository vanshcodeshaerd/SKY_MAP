"""Renders a transparent still of every world with Cycles, for cards and stamps."""
import bpy, math, os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(HERE, "textures")
OUT = os.path.join(HERE, "..", "frontend", "public", "worlds")
os.makedirs(OUT, exist_ok=True)
# name: (texture, starting longitude to face, tilt in degrees, bump strength)
WORLDS = {"sun": ("sun", 0, 7, 0), "mercury": ("mercury", 20, 0, .25), "venus": ("venus_atmosphere", 0, 3, 0), "earth": ("earth_daymap", 60, 23, .1),
          "moon": ("moon", 0, 6, .3), "mars": ("mars", -80, 25, .25), "jupiter": ("jupiter", -47, 3, 0), "saturn": ("saturn", 0, 24, 0),
          "uranus": ("uranus", 0, 82, 0), "neptune": ("neptune", 14, 28, 0)}


def image(nt, name):
    n = nt.nodes.new("ShaderNodeTexImage")
    n.image = bpy.data.images.load(os.path.abspath(os.path.join(TEX, name)))
    return n


for name, (tex, lon, tilt, bump) in WORLDS.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64)
    globe = bpy.context.object
    bpy.ops.object.shade_smooth()
    m = bpy.data.materials.new("m"); m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    t = image(nt, tex + ".jpg")
    if name == "sun":
        em = nt.nodes.new("ShaderNodeEmission"); em.inputs[1].default_value = 1.5
        nt.links.new(t.outputs[0], em.inputs[0]); nt.links.new(em.outputs[0], out.inputs[0])
    else:
        nt.links.new(t.outputs[0], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = .85
        if bump:
            b = nt.nodes.new("ShaderNodeBump"); b.inputs["Strength"].default_value = bump; b.inputs["Distance"].default_value = .03
            nt.links.new(t.outputs[0], b.inputs["Height"]); nt.links.new(b.outputs[0], bsdf.inputs["Normal"])
        if name == "earth":
            mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.inputs["B"].default_value = (1, 1, 1, 1)
            mix.inputs[7].default_value = (1, 1, 1, 1)
            c = image(nt, "earth_clouds.jpg")
            nt.links.new(c.outputs[0], mix.inputs[0]); nt.links.new(t.outputs[0], mix.inputs[6]); nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    globe.data.materials.append(m)
    # Blender's UV sphere puts texture centre (longitude 0) at +X... turn it to face the camera at -Y.
    globe.rotation_euler = (math.radians(12), math.radians(tilt), 0)
    globe.data.transform(__import__("mathutils").Matrix.Rotation(math.radians(-90 - lon), 4, "Z"))
    if name == "saturn":
        bpy.ops.mesh.primitive_circle_add(vertices=2, radius=1)
        bpy.data.objects.remove(bpy.context.object)
        n, vs, fs = 160, [], []
        for i in range(n):
            a = 2 * math.pi * i / n
            vs += [(1.24 * math.cos(a), 1.24 * math.sin(a), 0), (2.27 * math.cos(a), 2.27 * math.sin(a), 0)]
        fs = [(2 * i, 2 * i + 1, (2 * i + 3) % (2 * n), (2 * i + 2) % (2 * n)) for i in range(n)]
        me = bpy.data.meshes.new("ring"); me.from_pydata(vs, [], fs)
        uv = me.uv_layers.new()
        for l in me.loops:
            uv.data[l.index].uv = (0.002 if l.vertex_index % 2 == 0 else .998, .5)
        ro = bpy.data.objects.new("ring", me); s.collection.objects.link(ro)
        ro.rotation_euler = globe.rotation_euler
        rm = bpy.data.materials.new("r"); rm.use_nodes = True
        b2 = next(x for x in rm.node_tree.nodes if x.type == "BSDF_PRINCIPLED")
        rt = image(rm.node_tree, "saturn_ring_alpha.png")
        rm.node_tree.links.new(rt.outputs[0], b2.inputs["Base Color"]); rm.node_tree.links.new(rt.outputs[1], b2.inputs["Alpha"])
        b2.inputs["Emission Color"].default_value = (.5, .42, .3, 1); b2.inputs["Emission Strength"].default_value = .15
        me.materials.append(rm)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); s.collection.objects.link(cam); s.camera = cam
    cam.location, cam.rotation_euler = (0, -10, 0), (math.pi / 2, 0, 0)
    cam.data.type, cam.data.ortho_scale = "ORTHO", 4.7 if name == "saturn" else 2.1
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); s.collection.objects.link(sun)
    sun.data.energy, sun.rotation_euler = 4.2, (math.radians(58), 0, math.radians(-38))
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (.10, .13, .3, 1)
    s.render.engine, s.cycles.samples, s.cycles.use_denoising = "CYCLES", 20, False
    s.render.film_transparent = True
    s.view_settings.view_transform = "Standard"
    s.render.image_settings.color_mode = "RGBA"
    s.render.resolution_x = s.render.resolution_y = 480
    png = os.path.join(OUT, name + ".png")
    s.render.filepath = png
    bpy.ops.render.render(write_still=True)
    Image.open(png).save(os.path.join(OUT, name + ".webp"), quality=86)
    os.remove(png)
    print("rendered", name)
