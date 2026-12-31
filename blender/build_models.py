"""Models and animates the rocket and Pip the astronaut, then exports GLB files.

    pip install bpy --extra-index-url https://download.blender.org/pypi/
    python blender/build_models.py            (add --preview DIR to render stills)
or  blender --background --python blender/build_models.py
"""
import bpy, math, os, sys
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "output")
PREVIEW = sys.argv[sys.argv.index("--preview") + 1] if "--preview" in sys.argv else None


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30


def mat(name, rgb, rough=0.45, metal=0.0, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    lin = [((c / 255) / 12.92 if c / 255 <= 0.04045 else ((c / 255 + 0.055) / 1.055) ** 2.4) for c in rgb]
    b.inputs["Base Color"].default_value = (*lin, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*lin, 1)
        b.inputs["Emission Strength"].default_value = emit
    return m


def finish(name, material, parent=None, smooth=True):
    o = bpy.context.object
    o.name = name
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    o.data.materials.append(material)
    if smooth:
        bpy.ops.object.shade_smooth()
    if parent:
        o.parent = parent
        o.matrix_parent_inverse = parent.matrix_world.inverted()
    return o


def ball(name, loc, scale, m, parent=None, seg=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, location=loc)
    bpy.context.object.scale = scale
    return finish(name, m, parent)


def box(name, loc, scale, m, parent=None, bevel=0.12, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    b = o.modifiers.new("b", "BEVEL")
    b.width, b.segments = bevel, 5
    bpy.ops.object.modifier_apply(modifier="b")
    return finish(name, m, parent)


def tube(name, loc, r, h, m, parent=None, rot=(0, 0, 0), r2=None):
    bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=r, radius2=r if r2 is None else r2, depth=h, location=loc, rotation=rot)
    o = bpy.context.object
    b = o.modifiers.new("b", "BEVEL")
    b.width, b.segments, b.limit_method = min(r, h) * 0.22, 3, "ANGLE"
    bpy.ops.object.modifier_apply(modifier="b")
    return finish(name, m, parent)


def ring(name, loc, r, thick, m, parent=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=thick, major_segments=40, minor_segments=12, location=loc, rotation=rot)
    return finish(name, m, parent)


def lathe(name, profile, m, parent=None, steps=40):
    verts, faces, n = [], [], len(profile)
    for s in range(steps):
        a = 2 * math.pi * s / steps
        verts += [(r * math.cos(a), r * math.sin(a), z) for r, z in profile]
    for s in range(steps):
        t = (s + 1) % steps
        faces += [(s * n + i, t * n + i, t * n + i + 1, s * n + i + 1) for i in range(n - 1)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=0.0005)
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    return finish(name, m, parent)


def pivot(name, loc, parent=None):
    o = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(o)
    o.location = loc
    bpy.context.view_layer.update()
    if parent:
        o.parent = parent
        o.matrix_parent_inverse = parent.matrix_world.inverted()
    bpy.context.view_layer.update()
    return o


def keys(o, path, frames):
    for f, v in frames:
        setattr(o, path, v)
        o.keyframe_insert(path, frame=f)


def export(name, last):
    s = bpy.context.scene
    s.frame_start, s.frame_end = 1, last
    os.makedirs(OUT, exist_ok=True)
    if PREVIEW:
        preview(name)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + ".glb"), export_format="GLB", export_yup=True,
                              export_apply=True, export_animation_mode="SCENE", export_cameras=False, export_lights=False)


def preview(name):
    s = bpy.context.scene
    objs = [o for o in s.objects if o.type == "MESH"]
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    mid = sum(pts, Vector()) / len(pts)
    size = max((p - mid).length for p in pts)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    s.collection.objects.link(cam)
    s.camera = cam
    cam.location = mid + Vector((0.55, -1, 0.3)).normalized() * size * 3.4
    cam.rotation_euler = (mid - cam.location).to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.rotation_euler = 3.5, (0.9, 0.2, 0.5)
    s.collection.objects.link(sun)
    w = bpy.data.worlds.new("w")
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.12, 0.18, 0.42, 1)
    s.render.engine = "CYCLES"
    s.cycles.samples, s.cycles.use_denoising = 24, False
    s.render.resolution_x = s.render.resolution_y = 480
    s.frame_set(12)
    s.render.filepath = os.path.join(PREVIEW, name + ".png")
    bpy.ops.render.render(write_still=True)
    s.frame_set(1)
    for o in (cam, sun):
        bpy.data.objects.remove(o)


def rocket():
    reset()
    white, red = mat("hull", (243, 245, 255), 0.35), mat("coral", (255, 111, 89), 0.4)
    yellow, glass = mat("sunbeam", (255, 200, 61), 0.4), mat("glass", (92, 214, 232), 0.08, 0.2, 0.25)
    dark, fire, core = mat("engine", (44, 52, 104), 0.4, 0.5), mat("flame", (255, 150, 40), 1, 0, 3), mat("flameCore", (255, 236, 150), 1, 0, 5)
    root = pivot("Rocket", (0, 0, 0))
    body = lathe("body", [(0, -1.02), (.42, -1.02), (.56, -.9), (.7, -.45), (.75, 0), (.7, .5), (.57, .92)], white, root)
    lathe("nose", [(.57, .92), (.46, 1.2), (.3, 1.47), (.12, 1.68), (0, 1.74)], red, root)
    ring("collar", (0, 0, .92), .565, .045, yellow, root)
    ring("belt", (0, 0, -.62), .65, .045, yellow, root)
    ball("tip", (0, 0, 1.76), (.075, .075, .075), yellow, root, 16)
    ring("frame", (0, -.71, .28), .27, .06, yellow, root, (math.pi / 2, 0, 0))
    ball("window", (0, -.66, .28), (.26, .12, .26), glass, root)
    tube("nozzle", (0, 0, -1.14), .4, .28, dark, root, r2=.3)
    for i in range(3):
        a = math.radians(90 + 120 * i)
        prof = [(.55, -.25), (.95, -.72), (1.12, -1.35), (.98, -1.42), (.72, -1.08), (.48, -.92)]
        w, v = .06, []
        for side in (-w, w):
            v += [(r * math.cos(a) - side * math.sin(a), r * math.sin(a) + side * math.cos(a), z) for r, z in prof]
        n = len(prof)
        f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(j, j + n, (j + 1) % n + n, (j + 1) % n) for j in range(n)]
        me = bpy.data.meshes.new("fin")
        me.from_pydata(v, [], f)
        o = bpy.data.objects.new("fin", me)
        bpy.context.collection.objects.link(o)
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode="OBJECT")
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments = .05, 3
        bpy.ops.object.modifier_apply(modifier="b")
        finish("fin%d" % i, red, root)
    fl = pivot("Flame", (0, 0, -1.25), root)
    lathe("flameOuter", [(0, -1.25), (.3, -1.32), (.34, -1.55), (.2, -2.0), (0, -2.45)], fire, fl, 24)
    lathe("flameInner", [(0, -1.24), (.17, -1.3), (.19, -1.5), (.1, -1.8), (0, -2.05)], core, fl, 24)
    keys(fl, "scale", [(1, (1, 1, 1)), (5, (.9, .9, 1.25)), (9, (1.06, 1.06, .85)), (14, (.94, .94, 1.18)), (19, (1.04, 1.04, .9)), (24, (1, 1, 1))])
    export("rocket", 24)


def astronaut():
    reset()
    suit, trim = mat("suit", (243, 245, 255), .55), mat("coral", (255, 111, 89), .45)
    visor, gold = mat("visor", (24, 30, 84), .05, .4), mat("sunbeam", (255, 200, 61), .35)
    grey, light = mat("grey", (150, 162, 206), .5), mat("light", (92, 214, 232), .3, 0, 1.5)
    root = pivot("Pip", (0, 0, 0))
    torso = pivot("Torso", (0, 0, .75), root)
    box("chest", (0, 0, 1.08), (.84, .58, .8), suit, torso, .22)
    ring("belt", (0, 0, .78), .33, .055, trim, torso)
    box("panel", (0, -.3, 1.12), (.4, .08, .26), grey, torso, .035)
    for x, m in ((-.1, trim), (.0, gold), (.1, light)):
        ball("button", (x, -.35, 1.14), (.036, .024, .036), m, torso, 12)
    box("pack", (0, .4, 1.14), (.68, .32, .8), grey, torso, .1)
    head = pivot("Head", (0, 0, 1.48), torso)
    ball("helmet", (0, 0, 1.95), (.56, .54, .54), suit, head)
    ball("visorGlass", (0, -.15, 1.95), (.45, .435, .38), visor, head)
    ring("neck", (0, 0, 1.5), .3, .06, trim, head)
    for x in (-1, 1):
        tube("ear", (x * .56, 0, 1.95), .15, .11, trim, head, (0, math.pi / 2, 0))
        ball("eye", (x * .15, -.56, 1.97), (.05, .028, .08), light, head, 16)
    tube("antenna", (.56, 0, 2.27), .018, .5, grey, head)
    ball("antennaTip", (.56, 0, 2.54), (.06, .06, .06), gold, head, 16)
    limbs = {}
    for side, x in (("L", 1), ("R", -1)):
        arm = pivot("Arm" + side, (x * .43, 0, 1.36), torso)
        ball("shoulder", (x * .46, 0, 1.33), (.18, .18, .18), suit, arm, 24)
        tube("upperArm", (x * .53, 0, 1.08), .14, .46, suit, arm, (0, math.radians(-14 * x), 0))
        ring("cuff", (x * .585, 0, .87), .14, .035, trim, arm, (0, math.radians(-14 * x), 0))
        ball("glove", (x * .61, 0, .75), (.155, .155, .165), grey, arm, 24)
        leg = pivot("Leg" + side, (x * .2, 0, .72), root)
        tube("thigh", (x * .21, 0, .46), .185, .5, suit, leg)
        ring("anklet", (x * .21, 0, .26), .18, .035, trim, leg)
        box("boot", (x * .21, -.06, .12), (.36, .5, .24), grey, leg, .09)
        limbs[side] = (arm, leg)
    r = math.radians
    keys(torso, "location", [(1, (0, 0, .75)), (30, (0, 0, .78)), (60, (0, 0, .75)), (90, (0, 0, .78)), (120, (0, 0, .75))])
    keys(head, "rotation_euler", [(1, (0, 0, 0)), (20, (0, r(7), r(8))), (60, (0, r(7), r(8))), (85, (0, 0, r(-6))), (120, (0, 0, 0))])
    up = [(1, (0, 0, 0)), (12, (0, r(112), 0))] + [(12 + 8 * i, (0, r(112 + (16 if i % 2 else -14)), 0)) for i in range(1, 6)] + [(68, (0, 0, 0)), (120, (0, 0, 0))]
    keys(limbs["R"][0], "rotation_euler", up)
    keys(limbs["L"][0], "rotation_euler", [(1, (0, 0, 0)), (30, (r(8), 0, 0)), (60, (0, 0, 0)), (90, (r(-8), 0, 0)), (120, (0, 0, 0))])
    export("astronaut", 120)


rocket()
astronaut()
print("exported to", os.path.normpath(OUT))
