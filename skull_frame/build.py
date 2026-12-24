"""Builds the fantasy skull frame in Blender (bpy). Coordinates are reference pixels:
x right, y down, z towards the viewer; converted to Blender units at the end.
Run:  python build.py   (needs: bpy numpy scipy opencv-python-headless scikit-image)"""
import bpy, bmesh, math, os, sys, random
import numpy as np, cv2
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from scipy.ndimage import gaussian_filter
from skimage.measure import marching_cubes

OUT = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(OUT, "textures"); os.makedirs(TEX, exist_ok=True)
CX, CY, S = 961.0, 430.0, 0.002
W, H, TS = 1922, 840, 2          # texture plane size and supersampling
rng = np.random.default_rng(7); random.seed(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = bpy.data.collections.new("SkullFrame"); scene.collection.children.link(col)

def co(x, y, z): return Vector(((x-CX)*S, -z*S, (CY-y)*S))
def L(x, y): return (x/2, y/2+80)          # left crop -> reference px
def K(x, y): return (x/3+640, y/3+480)     # skull crop -> reference px
def mir(p): return (2*CX-p[0],)+tuple(p[1:])

def curve(pts, n=5, closed=False):
    """pts: (x,y,corner?) -> polyline; Catmull-Rom between corners."""
    P = [(p[0], p[1], bool(len(p) > 2 and p[2])) for p in pts]
    m = len(P); out = []
    for i in range(m if closed else m-1):
        a, b = P[i], P[(i+1) % m]
        p0 = P[(i-1) % m] if (closed or i > 0) and not a[2] else a
        p3 = P[(i+2) % m] if (closed or i+2 < m) and not b[2] else b
        steps = 1 if (a[2] and b[2]) else n
        for k in range(steps):
            t = k/steps
            f = lambda j: .5*((2*a[j])+(b[j]-p0[j])*t+(2*p0[j]-5*a[j]+4*b[j]-p3[j])*t*t+(3*a[j]-p0[j]-3*b[j]+p3[j])*t**3)
            out.append((f(0), f(1)))
    if not closed: out.append(P[-1][:2])
    return out

# ------------------------------------------------------------------ textures
class Layer:
    def __init__(s, name, base):
        s.name = name
        s.rgb = np.ones((H*TS, W*TS, 3), np.float32)*np.array(base, np.float32)
        s.lines = np.zeros((H*TS, W*TS), np.float32)
        s.dark = np.zeros((H*TS, W*TS), np.float32)
    def poly(s, pts, c):
        cv2.fillPoly(s.rgb, [np.round(np.array(pts)*TS).astype(np.int32)], tuple(map(float, c)))
    def line(s, pts, w=1.6, k=1.0, target=None):
        buf = s.lines if target is None else target
        q = np.array(pts, float)
        for a, b in zip(q[:-1], q[1:]):
            n = max(1, int(np.hypot(*(b-a))/3))
            for i in range(n):          # chipped, uneven brush stroke
                p, r = a+(b-a)*i/n, a+(b-a)*(i+1)/n
                j = rng.normal(0, .22, 2)
                cv2.line(buf, tuple(np.round((p+j)*TS).astype(int).tolist()), tuple(np.round((r+j)*TS).astype(int).tolist()),
                         float(k*rng.uniform(.6, 1)), max(1, int(round(w*TS*rng.uniform(.6, 1.25)))), cv2.LINE_AA)

def noise(sig): 
    n = gaussian_filter(rng.standard_normal((H*TS, W*TS)).astype(np.float32), sig); return n/n.std()

WARM = [(142,382,75,1),(325,660,70,1),(152,612,45,.9),(299,745,60,1),(210,264,38,.9),(800,662,45,.9),(828,682,50,1),(843,742,45,1),
        (720,690,50,.5),(905,182,45,1),(240,372,35,.35),(210,555,40,.4),(410,690,60,.5)]
yy, xx = np.mgrid[0:H*TS, 0:W*TS].astype(np.float32)/TS
warm = np.zeros((H*TS, W*TS), np.float32)
for x, y, r, k in WARM:
    for cx in (x, 2*CX-x): warm = np.maximum(warm, k*np.exp(-((xx-cx)**2+(yy-y)**2)/(2*(r*.62)**2)))
grain = noise(1.2)*.028+noise(4)*.03+noise(16)*.035

stone = Layer("claws", (.40,.32,.40)); bars = Layer("bars", (.30,.22,.34))

def srgb2lin(c): c = np.asarray(c, float); return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)

def save_img(name, arr):
    a = (np.clip(arr, 0, 1)*255).astype(np.uint8)[..., ::-1]
    p = os.path.join(TEX, name+".png"); cv2.imwrite(p, a); im = bpy.data.images.load(p); im.name = name; return im

def finish_stone(l, warm_k):
    c = gaussian_filter(l.rgb, (1.5, 1.5, 0))
    w = (warm*warm_k)[..., None]; lum = c.mean(-1, keepdims=True)
    c = c*(1-w)+lum*np.array([1.42, .98, .58])*1.08*w
    c = c*(1+grain[..., None]*1.5)
    c *= 1-.55*np.clip(gaussian_filter(l.dark, 3.5), 0, 1)[..., None]
    ln = np.clip(gaussian_filter(l.lines, .7), 0, 1)[..., None]
    glow = np.clip(gaussian_filter(l.lines, 7)*2.2, 0, 1)[..., None]
    hi = np.array([.86, .76, .84])*(1-w)+np.array([1., .86, .62])*w
    c = c+glow*(.12+.34*w)*np.array([1, .72, .42])
    em = (ln*(.35+.65*w)*hi+glow*w*.30*np.array([1, .55, .2]))
    return save_img(l.name, c*(1-ln*.92)+hi*ln*.92), save_img(l.name+"_glow", em)

# ------------------------------------------------------------------ geometry
def new_obj(name, bm, mats, smooth=None):
    me = bpy.data.meshes.new(name); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    ob = bpy.data.objects.new(name, me); col.objects.link(ob)
    if smooth: me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(smooth))
    return ob

def facet(name, outline, ridges, zedge, zback, mats, layer=None, tint=None, ring=None, hl=1.0):
    """Faceted slab: outline [(x,y)], ridges [[(x,y,z)..]], walls down to zback."""
    V, Z, E = [], [], []
    for p in outline: V.append(p[:2]); Z.append(p[2] if len(p) > 2 else zedge)
    n = len(outline)
    for r in ridges:
        i0 = len(V)
        for p in r: V.append(p[:2]); Z.append(p[2])
        E += [(i0+i, i0+i+1) for i in range(len(r)-1)]
    vo, eo, fo, ov, oe, of = delaunay_2d_cdt([Vector(v) for v in V], E, [list(range(n))], 1, .6)
    bm = bmesh.new(); uv = bm.loops.layers.uv.new("UVMap"); zs = []
    for v, src in zip(vo, ov):
        if src: z = max(Z[i] for i in src)
        else:
            d = [((v.x-a[0])**2+(v.y-a[1])**2+1e-6, b) for a, b in zip(V, Z)]; d.sort(); d = d[:3]
            z = sum(b/a for a, b in d)/sum(1/a for a, b in d)
        zs.append(z)
    bv = [bm.verts.new(co(v.x, v.y, z)) for v, z in zip(vo, zs)]
    lum = []
    for f in fo:
        try: face = bm.faces.new([bv[i] for i in f])
        except ValueError: continue
        for lp, i in zip(face.loops, f): lp[uv].uv = (vo[i].x/W, 1-vo[i].y/H)
        if layer is not None:
            a, b, c = [np.array((vo[i].x, vo[i].y, zs[i])) for i in f[:3]]
            nn = np.cross(b-a, c-a); nn = nn/(np.linalg.norm(nn)+1e-9); nn = nn if nn[2] > 0 else -nn
            up = np.clip(-nn[1]*.95-nn[0]*.22, -1, 1)          # painted top light
            lo, md, hi = tint
            cc = np.array(md)+(np.array(hi)-md)*max(up, 0)*1.25+(np.array(md)-lo)*min(up, 0)*1.25
            layer.poly([(vo[i].x, vo[i].y) for i in f], cc)
    if layer is not None:
        for r in ridges: layer.line([p[:2] for p in r], 2.1, hl)
        o = [p[:2] for p in outline]; layer.line(o+o[:1], 2.4, 1, layer.dark); layer.line(o+o[:1], 1.0, .45*hl)
    # walls + back
    be = [e for e in bm.edges if len(e.link_faces) == 1]
    ext = bmesh.ops.extrude_edge_only(bm, edges=be)["geom"]
    for v in [g for g in ext if isinstance(g, bmesh.types.BMVert)]: v.co.y = -zback*S
    for f in [g for g in ext if isinstance(g, bmesh.types.BMFace)]:
        f.material_index = 1
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if len(e.link_faces) == 1], sides=0)
    for f in bm.faces:
        if all(abs(v.co.y+zback*S) < 1e-7 for v in f.verts): f.material_index = 1
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    ob = new_obj(name, bm, mats, 28)
    b = ob.modifiers.new("Worn edges", "BEVEL"); b.width = 1.1*S; b.segments = 2; b.limit_method = 'ANGLE'
    b.angle_limit = math.radians(24); b.use_clamp_overlap = True; b.harden_normals = False
    return ob

def both(name, outline, ridges, *a, **k):
    return [facet(name+"_L", outline, ridges, *a, **k),
            facet(name+"_R", [mir(p) for p in outline][::-1], [[mir(p) for p in r] for r in ridges], *a, **k)]

def crack(obs, pts, w, ztop, depth):
    """Boolean-cut a jagged wedge along pts (width w at start, 0 at end)."""
    pts = np.array(pts, float); q = []
    for a, b in zip(pts[:-1], pts[1:]):
        for t in (0, .5): q.append(a+(b-a)*t+(rng.normal(0, w*.16, 2) if t else 0))
    q.append(pts[-1]); q = np.array(q); d = np.gradient(q, axis=0); nrm = np.stack([-d[:, 1], d[:, 0]], 1)/np.linalg.norm(d, axis=1)[:, None]
    bm = bmesh.new(); rows = []
    for i, (p, n) in enumerate(zip(q, nrm)):
        ww = max(.35, w*.5*(1-i/(len(q)-1))**.8); dd = depth*(.35+.65*(1-i/(len(q)-1)))
        a, b = p+n*ww*2, p-n*ww*2
        rows.append([bm.verts.new(co(*a, ztop+dd)), bm.verts.new(co(*b, ztop+dd)), bm.verts.new(co(*p, ztop-dd))])
    for r, s in zip(rows[:-1], rows[1:]):
        for i in range(3): bm.faces.new([r[i], r[(i+1) % 3], s[(i+1) % 3], s[i]])
    bm.faces.new(rows[0]); bm.faces.new(rows[-1][::-1])
    c = new_obj("cut", bm, [])
    for ob in obs:
        m = ob.modifiers.new("Crack", "BOOLEAN"); m.object = c; m.operation = 'DIFFERENCE'; m.solver = 'EXACT'
        bpy.context.view_layer.objects.active = ob
        with bpy.context.temp_override(object=ob, active_object=ob):
            bpy.ops.object.modifier_move_to_index(modifier="Crack", index=0); bpy.ops.object.modifier_apply(modifier="Crack")
    bpy.data.objects.remove(c)

# ------------------------------------------------------------------ materials
def mat(name, color=None, image=None, rough=.6, emit=0, emit_img=None, emit_col=None, vcol=None, spec=.4, coat=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough; b.inputs["Specular IOR Level"].default_value = spec; b.inputs["Coat Weight"].default_value = coat
    if color is not None: b.inputs["Base Color"].default_value = (*srgb2lin(color), 1)
    def img(i):
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = i; t.location = (-400, 200 if i is image else -200); return t
    if image: nt.links.new(img(image).outputs[0], b.inputs["Base Color"])
    if emit_img: nt.links.new(img(emit_img).outputs[0], b.inputs["Emission Color"])
    if emit_col is not None: b.inputs["Emission Color"].default_value = (*srgb2lin(emit_col), 1)
    if vcol:
        a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = vcol; a.location = (-400, 200); nt.links.new(a.outputs[0], b.inputs["Base Color"])
    b.inputs["Emission Strength"].default_value = emit
    return m

M_stone = mat("Stone_Claws", (.5,.4,.5), rough=.62); M_side = mat("Stone_Side", (.27,.19,.28), rough=.75)
M_bar = mat("Stone_Bars", (.35,.27,.4), rough=.65); M_back = mat("Backplate", (.10,.07,.11), rough=.9)
T_claw = ((.27,.185,.215), (.50,.395,.455), (.80,.69,.81)); T_bar = ((.21,.14,.23), (.41,.31,.47), (.62,.51,.70))

ZB = -34
# --- claws (left side, mirrored)
hornA = curve([(*L(1018,97),1), L(900,76), L(760,88), L(640,119), (*L(531,161),1), (*L(570,235),1), (*L(620,298),1), L(735,236), L(835,203), (*L(935,190),1), L(985,142)], closed=True)
ridA = [[(*p, 30+34*math.sin(math.pi*min(1, .5+.5*i/20))**.6 if i else 62) for i, p in enumerate(curve([L(570,235), L(700,186), L(850,140), L(1016,98)], 7))]]
ridA[0][-1] = (*ridA[0][-1][:2], 24)
A = both("Claw_Upper", hornA, ridA, 24, ZB, [M_stone, M_side], stone, T_claw)

oB = curve([(*L(525,168),1), L(432,258), (*L(350,340),1), L(285,438), L(190,560), (*L(90,672),1), L(172,745), L(240,842), L(284,950), (*L(300,1069),1),
            (*L(410,946),1), (*L(497,910),1), L(448,830), L(416,745), L(411,680), L(440,632), (*L(495,585),1), (*L(440,533),1), L(505,430), (*L(613,304),1), (*L(563,241),1)], closed=True)
pk = (*L(285,605), 84)
def rid(pts, zs, n=4):
    c = curve(pts, n); d = np.r_[0, np.cumsum(np.hypot(*np.diff(np.array(c), axis=0).T))]
    k = [d[min(i*n if len(pts) > 2 else (len(c)-1)*i, len(c)-1)] for i in range(len(pts))] if len(c) > len(pts) else d
    return [(*p, float(np.interp(t, k, zs))) for p, t in zip(c, d)]
ridB = [rid([L(563,241), L(420,375), L(376,487)], [62, 66, 62]), rid([L(376,487), L(285,605)], [62, 84], 1),
        rid([L(376,487), L(440,533)], [62, 24], 1), [(*L(350,340), 24), (*L(420,375), 66)],
        rid([L(285,605), L(190,628), L(90,672)], [84, 56, 24]), rid([L(285,605), L(390,600), L(495,585)], [84, 60, 26]),
        rid([L(285,605), L(328,720), L(350,790), L(410,946)], [84, 70, 64, 60]),
        rid([L(328,720), L(362,676), L(411,650)], [70, 44, 24])]
B = both("Claw_Side", oB, ridB, 24, ZB, [M_stone, M_side], stone, T_claw)

oC = curve([(*L(502,916),1), L(562,985), (*L(658,1066),1), L(725,1052), (*L(790,1030),1), (*L(805,1100),1), L(900,1112), L(985,1145), (*L(1050,1205),1),
            L(910,1213), L(790,1238), L(690,1280), (*L(597,1336),1), L(548,1240), L(480,1166), L(400,1114), (*L(303,1074),1), (*L(419,953),1)], closed=True)
ridC = [rid([L(419,953), L(545,1062), L(652,1160)], [58, 66, 86]), rid([L(652,1160), L(630,1250), L(597,1336)], [86, 60, 24]),
        rid([L(652,1160), L(800,1158), L(930,1170), L(1050,1205)], [86, 64, 50, 24]), rid([L(652,1160), L(725,1090), L(790,1030)], [86, 60, 24])]
C = both("Claw_Lower", oC, ridC, 24, ZB, [M_stone, M_side], stone, T_claw)

# --- horns beside the skull
oD = curve([(*K(628,146),1), L(0,0) and K(540,172), K(440,245), K(362,350), K(327,425), (*K(326,484),1), K(245,532), K(170,585), (*K(110,640),1), K(250,634), K(380,650), K(485,705), K(560,755),
            (*K(612,802),1), K(655,735), (*K(735,690),1), (*K(790,560),1), (*K(700,462),1), K(622,478), K(572,440), K(556,370), K(572,275)], closed=True)
ridD = [rid([K(628,146), K(540,235), K(462,345), K(450,450), K(478,547)], [44, 72, 84, 86, 92]),
        rid([K(478,547), K(330,575), K(210,607), K(110,640)], [92, 76, 60, 44]), rid([K(478,547), K(565,602)], [92, 98], 1),
        rid([K(565,602), K(600,700), K(612,802)], [98, 74, 44]), rid([K(565,602), K(700,470)], [98, 70], 1)]
D = both("Skull_Horn", oD, ridD, 44, ZB, [M_stone, M_side], stone, T_claw)

# --- bars
def bar(name, top, bot, rf, zr, zedge, z1):
    outline = top+bot[::-1]
    return facet(name, outline, [[(*p, zr) for p in rf]], zedge, z1, [M_bar, M_side], bars, T_bar, hl=.65)
def topy(x): return 137+11*((CX-x)/361)**2 if x < CX else topy(2*CX-x)
def bseg(name, x0t, x0b, x1t, x1b):
    xs = lambda a, b: np.linspace(a, b, 8)
    t = [(x, topy(x)) for x in xs(x0t, x1t)]; b = [(x, 198) for x in xs(x0b, x1b)]
    m0, m1 = (x0t*.25+x0b*.75), (x1t*.25+x1b*.75)
    return bar(name, t, b, [(x, 183) for x in xs(m0, m1)], 46, 26, ZB)
b1 = bseg("Bar_Top_1", 480, 500, 783, 763); b2 = bseg("Bar_Top_2", 787, 767, 1140-4, 1156-4); b3 = bseg("Bar_Top_3", 1275-3, 1232-3, 1440, 1425)
b4 = bseg("Bar_Top_4", 1140, 1156, 1275-7, 1232-7)
xs = np.linspace(400, 1522, 24)
xt = np.linspace(330, 1592, 24)
bb = [(306,742), (335,730), (375,718)]; bb = bb+[(x, 711) for x in np.linspace(425, 1497, 20)]+[mir(p) for p in bb[::-1]]
b5 = bar("Bar_Bottom", [(x, 641) for x in xt], bb, [(x, 672) for x in xs], 44, 24, ZB)

# --- gem
def dia(t, l, b): return [(CX, t), (l, 182), (CX, b), (2*CX-l, 182)]
def ringpiece(name, rings, mats):
    bm = bmesh.new(); uv = bm.loops.layers.uv.new("UVMap"); rs = [[(p, bm.verts.new(co(*p, z))) for p in dia(*d)] for d, z in rings]
    for r, s in zip(rs, rs[1:]+rs[:1]):
        for i in range(4):
            q = [r[i], r[(i+1) % 4], s[(i+1) % 4], s[i]]; f = bm.faces.new([v for _, v in q])
            for lp in f.loops:
                p = next(p for p, v in q if v is lp.vert); lp[uv].uv = (p[0]/W, 1-p[1]/H)
    ob = new_obj(name, bm, mats, 25); b = ob.modifiers.new("Worn edges", "BEVEL"); b.width = 1.4*S; b.segments = 2; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(20); return ob
stone.poly(dia(100, 885, 254), (.60,.42,.30)); stone.poly([(CX,100),(885,182),(CX,182)], (.80,.60,.46)); stone.poly([(CX,100),(2*CX-885,182),(CX,182)], (.70,.51,.40))
for a, b_, k in ((dia(124,908,234), .62, 1),): stone.poly(a, (.42,.30,.20)); stone.line(a+a[:1], 1.7, 1)
M_gold = M_stone
ringpiece("Gem_Setting", [((107,893,247), ZB), ((107,893,247), 48), ((124,908,234), 70), ((140,921,223), 40), ((140,921,223), ZB)], [M_stone])
M_gem = mat("Gem", (.35,.85,.02), rough=.08, emit=.55, emit_col=(.30,.82,.0), spec=.6, coat=.6)
M_gem.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = .5
bm = bmesh.new(); r0 = [bm.verts.new(co(*p, 40)) for p in dia(139,920,224)]; r1 = [bm.verts.new(co(*p, 62)) for p in dia(149,931,213)]; ap = bm.verts.new(co(CX, 177, 82))
for i in range(4):
    bm.faces.new([r0[i], r0[(i+1) % 4], r1[(i+1) % 4], r1[i]]); bm.faces.new([r1[i], r1[(i+1) % 4], ap])
bm.faces.new(r0[::-1])
gem = new_obj("Gem", bm, [M_gem])
me_ = gem.data; ca = me_.color_attributes.new("Col", 'FLOAT_COLOR', 'CORNER')
for p in me_.polygons:
    n = p.normal; b_ = 1.0+.55*n.z*1.6-.35*n.x; cc = np.array([.34+.22*max(n.z-n.x, 0), .80, .02])*np.clip(b_, .45, 1.35)
    for li in p.loop_indices: ca.data[li].color = (*srgb2lin(np.clip(cc, 0, 1)), 1)
_nt = M_gem.node_tree; _a = _nt.nodes.new("ShaderNodeVertexColor"); _a.layer_name = "Col"
for s_ in ("Base Color", "Emission Color"): _nt.links.new(_a.outputs[0], _nt.nodes["Principled BSDF"].inputs[s_])
M_edge = mat("Glow_Edge", (.85,1,.35), rough=.4, emit=2.2, emit_col=(.80,1,.25))
gem.data.materials.append(M_edge); g = gem.modifiers.new("Glow edges", "BEVEL"); g.width = .8*S; g.segments = 1; g.limit_method = 'ANGLE'; g.angle_limit = .1; g.material = 1

# --- green panel
half_o = [L(795,196), L(640,310), L(510,432), L(438,530), L(411,690), L(498,895), L(612,1018), L(715,1062), L(865,1098), L(1000,1116)]
half_i = [L(820,257), L(690,360), L(580,455), L(516,540), L(482,690), L(560,810), L(652,942), L(760,974), L(895,994), L(1000,1001)]
topo = [(905, 199), (CX, 246), (1017, 199)]; topi = [(908, 214), (CX, 254), (1014, 214)]
oP = half_o[::-1]+[(515, 199)]+topo+[mir((515, 199))]+[mir(p) for p in half_o]
iP = half_i[::-1]+[(480, 215)]+topi+[mir((480, 215))]+[mir(p) for p in half_i]
ZP = 30
M_panel = mat("Panel_Glow", rough=.55, spec=.2)
rP = [[(*p, ZP) for p in iP+iP[:1]]]+[[(*a, 4), (*b, ZP)] for a, b in zip(oP, iP)]
panel = facet("Panel", [(*p, 4) for p in oP], rP, 4, ZB+4, [M_panel, M_panel]); panel.modifiers.clear()
cr = [([L(1010,250), L(955,275), L(930,330), L(912,360), L(882,408)], 7), ([L(505,432), L(575,470), L(640,520), L(690,575), L(760,630)], 8),
      ([L(866,1094), L(905,1000), L(960,925), L(1010,870), L(1055,825)], 8),
      ([(1660,296), (1620,324), (1585,365), (1556,400), (1540,440), (1482,462)], 9), ([(1552,398+36), (1590,452)], 4),
      ([(1437,212), (1432,240), (1420,275), (1380,310)], 7), ([(1405,620), (1398,580), (1382,555), (1364,538)], 7), ([(1448,628), (1470,585), (1490,560), (1512,535)], 7)]
for p, w in cr: crack([panel], p, w, ZP, 13)
for ob, p, w in ((B[0], [L(236,850), L(262,808), L(276,782)], 7), (C[0], [L(470,1175), L(500,1140), L(515,1120)], 4), (B[1], [mir(L(225,815)), mir(L(250,785))], 5),
                 (A[1], [mir(L(740,95)), mir(L(752,125))], 4), (b5, [(560,715), (575,690), (572,665)], 5), (b5, [(1190,638), (1183,668), (1196,690)], 5)):
    crack([ob], p, w, 40, 22)

# panel paint: base gradient, skull glow, veins, bright rim
gr = np.clip((yy-200)/390, 0, 1)
base = np.stack([.24+.22*gr**1.4, .50+.28*gr, .0*gr], -1)
pil = 1-.16*np.exp(-((yy-250)/60)**2); base *= pil[..., None]*(1+.028*noise(34)+.012*noise(9))[..., None]
gl = np.exp(-(((xx-CX)/300)**2+((yy-585)/95)**2)); base += gl[..., None]*np.array([.50, .24, .0])
v = np.zeros_like(xx)
veins = [[L(1290,450), L(1200,520), L(1130,590), L(1040,625), L(960,715)], [L(930,640), L(870,690), L(760,745), L(700,810), L(705,900), L(770,960), L(860,985)],
         [L(1560,700), L(1480,790), L(1435,870), L(1440,940), L(1380,990)], [(1100,392), (1190,385), (1250,395), (1278,440), (1240,480), (1190,495), (1178,530), (1195,572)],
         [(930,440), (965,425), (1000,395)], [(1535,415), (1480,465), (1440,515), (1410,570)]]
for q in veins:
    c = curve(q, 10); n = len(c)
    for i in range(n-1):
        k = math.sin(math.pi*(i+1)/(n+1))**.5
        cv2.line(v, tuple(int(t*TS) for t in c[i]), tuple(int(t*TS) for t in c[i+1]), float(k), max(1, int(2.4*TS*k)), cv2.LINE_AA)
base += (gaussian_filter(v, 3)*.40+gaussian_filter(v, 9)*.55+gaussian_filter(v, 28)*1.5)[..., None]*np.array([.75, .62, .06])
mask = np.zeros_like(xx); cv2.fillPoly(mask, [np.round(np.array(iP)*TS).astype(np.int32)], 1.)
bev = base*.52; bev[..., 0] *= .55
pan = np.where(mask[..., None] > .5, base, bev)
rim = np.zeros_like(xx); cv2.polylines(rim, [np.round(np.array(iP)*TS).astype(np.int32)], True, 1., int(1.7*TS), cv2.LINE_AA)
for a, b_ in zip(oP, iP):
    if any(np.hypot(*(np.array(b_)-q)) < 1 or np.hypot(*(np.array(mir(b_))-q)) < 1 for q in (L(820,257), L(580,455), L(482,690), L(652,942))):
        cv2.line(rim, tuple(int(t*TS) for t in a), tuple(int(t*TS) for t in b_), .55, 2, cv2.LINE_AA)
pan = pan+(gaussian_filter(rim, 12)*1.5)[..., None]*np.array([.45, .6, .05])
r1_ = np.clip(gaussian_filter(rim, 1), 0, 1)[..., None]; pan = pan*(1-r1_)+np.array([.88, 1, .36])*r1_
im_panel = save_img("panel", pan)
def link_img(m, im, *socks):
    nt = m.node_tree; t = nt.nodes.new("ShaderNodeTexImage"); t.image = im; t.location = (-400, 100)
    for s in socks: nt.links.new(t.outputs[0], nt.nodes["Principled BSDF"].inputs[s])
link_img(M_panel, im_panel, "Base Color", "Emission Color"); M_panel.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = .62
for m_, l_, k_ in ((M_stone, stone, 1), (M_bar, bars, .55)):
    ia, ib = finish_stone(l_, k_); link_img(m_, ia, "Base Color"); link_img(m_, ib, "Emission Color")
    m_.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = .55

# --- backplate tying everything together
hb = [(480,155), (330,148), (272,172), (190,262), (125,380), (110,430), (150,540), (160,606), (240,650), (310,690), (480,700)]
bp = hb+[mir(p) for p in hb[::-1]]
facet("Backplate", bp, [], ZB+6, ZB-10, [M_back, M_back]).modifiers.clear()

# ------------------------------------------------------------------ skull (SDF sculpt), units: skull-crop px relative to x=960
def smin(a, b, k): h = np.clip(.5+.5*(b-a)/k, 0, 1); return b*(1-h)+a*h-k*h*(1-h)
def smax(a, b, k): return -smin(-a, -b, k)
def ell(P, c, r):
    q = [(P[i]-c[i])/r[i] for i in range(3)]; k0 = np.sqrt(sum(t*t for t in q)); k1 = np.sqrt(sum((q[i]/r[i])**2 for i in range(3))); return k0*(k0-1)/(k1+1e-9)
def cap(P, a, b, ra, rb, flat=1):
    a, b = np.array(a, float), np.array(b, float); ab = b-a; pa = [P[i]-a[i] for i in range(3)]
    h = np.clip(sum(pa[i]*ab[i] for i in range(3))/(ab@ab), 0, 1); return np.sqrt(sum((pa[i]-ab[i]*h)**2 for i in range(3)))-(ra+(rb-ra)*h)
def box(P, c, b, r):
    q = [np.abs(P[i]-c[i])-b[i]+r for i in range(3)]; return np.sqrt(sum(np.maximum(t, 0)**2 for t in q))+np.minimum(np.maximum.reduce(q), 0)-r
def tri(x, y, pts):
    d = None                                   # convex polygon half-planes
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]+pts[:1]):
        n = np.array([y1-y0, x0-x1], float); n /= np.linalg.norm(n); t = (x-x0)*n[0]+(y-y0)*n[1]; d = t if d is None else np.maximum(d, t)
    return d
def skull(x, y, z):
    X = np.abs(x); P = (X, y, z)
    d = ell(P, (0, 415, 150), (298, 240, 235))                              # cranium
    d = smin(d, ell(P, (0, 540, 175), (235, 130, 180)), 40)                 # mid face
    d = smin(d, cap(P, (262, 430, 205), (258, 575, 215), 42, 50), 34)        # temple -> cheekbone
    d = smin(d, cap(P, (258, 585, 220), (150, 650, 285), 46, 38), 30)        # cheek -> jaw
    taper = 1+(y-740)*-.00035
    d = smin(d, box((X*taper, y, z), (0, 725, 210), (172, 104, 118+14*np.sqrt(np.clip(1-(X/190)**2, 0, 1))), 34), 34)# upper jaw
    d = smin(d, cap(P, (0, 470, 330), (0, 545, 350), 34, 26), 45)           # nose bridge
    d = smax(d, -ell(P, (152, 503, 385), (90, 74, 150)), 14)                # eye sockets
    br = smin(cap(P, (52, 476, 372), (186, 372, 352), 27, 31), cap(P, (186, 372, 352), (262, 430, 268), 30, 24), 12)
    d = smin(d, br, 12)                                                     # angry brows
    nose = smax(tri(X, y, [(-30, 540), (16, 540), (66, 640), (34, 642), (-30, 612)]), -(z-255), 6)
    d = smax(d, -(nose), 9)
    for gx in (0, 89):
        g = np.maximum(np.maximum(np.abs(X-gx)-(6+5*np.clip((y-712)/110, 0, 1)), 712-y), 262-z); d = smax(d, -g, 9)  # tooth gaps
    return d
sx, sy, sz = np.arange(-330, 331, 5.), np.arange(150, 856, 5.), np.arange(-130, 440, 5.)
G = np.meshgrid(sx, sy, sz, indexing="ij"); vol = skull(*G)
vol = np.maximum(vol, -(G[2]+100))
vs, fs, _, _ = marching_cubes(vol, 0, spacing=(5, 5, 5)); vs = vs+np.array([sx[0], sy[0], sz[0]])
bm = bmesh.new(); 
SZ = lambda z: z/3-6
bvs = [bm.verts.new(co(CX+p[0]/3, p[1]/3+480, SZ(p[2]))) for p in vs]
for f in fs: bm.faces.new([bvs[i] for i in f])
M_skull = mat("Skull_Bone", rough=.55, vcol="Col")
sk = new_obj("Skull", bm, [M_skull], 60)
# painted colour from the SDF: cavities dark, convex edges light
e = 1.5; g = np.stack([skull(*(vs+np.eye(3)[i]*e).T)-skull(*(vs-np.eye(3)[i]*e).T) for i in range(3)], 1); g /= np.linalg.norm(g, axis=1)[:, None]+1e-9
occ = np.clip(np.mean([skull(*(vs+g*h).T)/h for h in (14, 32, 60)], 0), 0, 1)
cvx = np.clip(np.mean([skull(*(vs-g*h).T)/h+1 for h in (10, 20)], 0)*2.2, 0, 1)
up = np.clip(-g[:, 1], -1, 1); t = np.clip((vs[:, 1]-300)/520, 0, 1)
c = np.array([.76,.65,.66])*(1-t[:, None])+np.array([.60,.45,.44])*t[:, None]
c = c*(1+.16*up[:, None])*(.16+.84*occ[:, None]**1.3); c = c+(np.array([.96,.86,.82])-c)*(np.clip(cvx*1.5, 0, 1)*np.clip(occ*1.3-.2, 0, 1)*.9)[:, None]
bounce = np.clip(1-np.abs(vs[:, 1]-330)/200, 0, 1)*np.clip(np.abs(g[:, 0])*1.3-.55, 0, 1); c = c+(np.array([.62,.66,.28])-c)*(bounce*.6)[:, None]
c *= (1+rng.normal(0, .025, len(c)))[:, None]
ca = sk.data.color_attributes.new("Col", 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set("color", np.c_[srgb2lin(np.clip(c, 0, 1)), np.ones(len(c))].astype(np.float32).ravel())
dm = sk.modifiers.new("Decimate", "DECIMATE"); dm.ratio = .55

# eyes: glowing orbs, darker rim -> hot core via vertex colour
M_eye = mat("Eye_Glow", (.2,.6,0), rough=.45, emit=1.0, spec=.15)
nt = M_eye.node_tree; a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Col"
for s in ("Base Color", "Emission Color"): nt.links.new(a.outputs[0], nt.nodes["Principled BSDF"].inputs[s])
for sgn, nm in ((-1, "L"), (1, "R")):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=24, radius=1)
    ex, ey, ez = CX+sgn*152/3, 480+506/3, SZ(240)
    cs = []
    for q in bm.verts:
        n = q.co.copy(); r = math.hypot(n.x+sgn*.22, n.z-.0) if n.y < 0 else 2
        cs.append(r); q.co = co(ex, ey, ez)+Vector((n.x*26*S, n.y*22*S, n.z*22*S))
    ob = new_obj("Eye_"+nm, bm, [M_eye], 80); k = np.array(cs)[:, None]
    cc = np.array([.04,.26,.0])+(np.array([.33,.80,.02])-np.array([.04,.26,0]))*np.clip(1.05-k, 0, 1)**.9+np.array([.75,.35,.6])*np.exp(-(k/.2)**2)+np.array([.25,.15,.0])*np.exp(-(k/.45)**2)
    ca = ob.data.color_attributes.new("Col", 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set("color", np.c_[srgb2lin(np.clip(cc, 0, 1)), np.ones(len(cc))].astype(np.float32).ravel())

# ------------------------------------------------------------------ moss: overlapping leaf scales
M_moss = mat("Moss", rough=.8, vcol="Col", spec=.2)
def moss(name, area, strands, z0, seed):
    r = random.Random(seed); leaves = []
    poly = np.array(area, np.float32); x0, y0 = poly.min(0); x1, y1 = poly.max(0); area_px = cv2.contourArea(poly)
    for _ in range(int(area_px/9)):
        x, y = r.uniform(x0, x1), r.uniform(y0, y1); d = cv2.pointPolygonTest(poly, (x, y), True)
        if d > 0: leaves.append((x, y, z0+min(d, 16)*1.0, r.uniform(8, 13), (x-(x0+x1)/2)/(x1-x0)*1.5, min(1, d/14)))
    for (ax, ay), (bx, by), w in strands:
        n = int(math.hypot(bx-ax, by-ay)*1.3)
        for i in range(n):
            t = i/n; ww = w*(1-t)**.8+1.2; u = r.uniform(-1, 1)
            leaves.append((ax+(bx-ax)*t+u*ww, ay+(by-ay)*t, z0+(1-u*u)*ww*.9+2, 6+6*(1-t), u*.55, .5+.5*(1-abs(u))))
    bm = bmesh.new(); cs = []
    for x, y, z, s, tilt, k in leaves:
        a = tilt+r.uniform(-.45, .45); d = np.array([math.sin(a), math.cos(a)]); n = np.array([d[1], -d[0]]); w = s*.42
        top = (x-d[0]*s*.45, y-d[1]*s*.45); tip = (x+d[0]*s*.8, y+d[1]*s*.8); br_ = r.uniform(.75, 1.15)*(.5+.5*k)
        vv = [(*top, z), (x+n[0]*w, y+n[1]*w, z), (*tip, z+1.5), (x-n[0]*w, y-n[1]*w, z), (x, y, z+s*.42), (x, y, z-s*.3)]
        b = [bm.verts.new(co(*q)) for q in vv]
        for i in range(4): bm.faces.new([b[i], b[(i+1) % 4], b[4]]); bm.faces.new([b[(i+1) % 4], b[i], b[5]])
        for j, m in enumerate((1.05, .75, .85, .75, 1.35, .3)): cs.append(np.array([.70,.74,.12])*br_*m)
    ob = new_obj(name, bm, [M_moss])
    ca = ob.data.color_attributes.new("Col", 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set("color", np.c_[srgb2lin(np.clip(cs, 0, 1)), np.ones(len(cs))].astype(np.float32).ravel())
mt = [L(955,188), L(1010,160), L(1060,128), L(1115,112), L(1175,122), L(1228,162), L(1160,168), L(1110,190), L(1075,215), L(1040,205)]
mb = [L(962,1115), L(1030,1080), L(1090,1062), L(1160,1062), L(1240,1078), L(1318,1124), L(1240,1122), L(1190,1140), L(1130,1170), L(1080,1150), L(1050,1122)]
st = [(L(1068,190), L(1058,262), 11)]; sb = [(L(1115,1140), L(1115,1368), 17), (L(1190,1125), L(1188,1205), 6)]
moss("Moss_Top_L", mt, st, 42, 1); moss("Moss_Top_R", [mir(p) for p in mt], [(mir(a), mir(b), w) for a, b, w in st], 42, 2)
moss("Moss_Bottom_L", mb, sb, 42, 3); moss("Moss_Bottom_R", [mir(p) for p in mb], [(mir(a), mir(b), w) for a, b, w in sb], 42, 4)

# ------------------------------------------------------------------ root, light, camera
root = bpy.data.objects.new("SkullFrame", None); root.empty_display_size = .3; col.objects.link(root)
for o in list(col.objects):
    if o is not root: o.parent = root
def area(name, loc, size, power, color, target=(0, 0, 0)):
    l = bpy.data.lights.new(name, 'AREA'); l.energy = power; l.size = size; l.color = color; o = bpy.data.objects.new(name, l); scene.collection.objects.link(o)
    o.location = loc; o.rotation_euler = (Vector(target)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
area("Key", (-1.6, -3.2, 3.2), 1.6, 190, (1, .95, .92)); area("Fill", (2.8, -3.5, .6), 2.5, 50, (.80, .78, 1)); area("Warm_Low", (0, -2.4, -2.6), 2, 42, (1, .62, .32))
gp = bpy.data.lights.new("Skull_Glow", 'POINT'); gp.energy = .7; gp.color = (.6, 1, .1); gp.shadow_soft_size = .1
go = bpy.data.objects.new("Skull_Glow", gp); go.location = co(CX, 520, 75); scene.collection.objects.link(go)
wd = bpy.data.worlds.new("World"); scene.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes.get("Background"); bg.inputs[0].default_value = (.30, .27, .36, 1); bg.inputs[1].default_value = .45
cam = bpy.data.objects.new("Cam_Front", bpy.data.cameras.new("Cam_Front")); scene.collection.objects.link(cam); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1918*S
cam.location = co(959, 410, 2500); cam.rotation_euler = (math.pi/2, 0, 0); scene.camera = cam
c2 = bpy.data.objects.new("Cam_Angle", bpy.data.cameras.new("Cam_Angle")); scene.collection.objects.link(c2); c2.data.lens = 70
c2.location = (3.1, -6.6, 1.5); c2.rotation_euler = (Vector((.13, 0, -.03))-c2.location).to_track_quat('-Z', 'Y').to_euler()
scene.render.resolution_x, scene.render.resolution_y = 1918, 820
scene.render.film_transparent = True; scene.view_settings.view_transform = 'Standard'
import addon_utils; addon_utils.enable("cycles", default_set=True); scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = 64; scene.cycles.use_denoising = True
for im in bpy.data.images: im.pack()
# glTF has no per-vertex emission: use a flat glow for the export, then restore the links
relink = []
for m, c in ((M_eye, (.10, .42, 0)), (M_gem, (.10, .38, 0))):
    sock = m.node_tree.nodes["Principled BSDF"].inputs["Emission Color"]; relink.append((m.node_tree, sock.links[0].from_socket, sock))
    m.node_tree.links.remove(sock.links[0]); sock.default_value = (*srgb2lin(c), 1)
bpy.ops.object.select_all(action='DESELECT')
for o in col.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "skull_frame.glb"), use_selection=True, export_apply=True, export_image_format='JPEG', export_jpeg_quality=88, export_vertex_color='MATERIAL')
for nt_, a_, b_ in relink: nt_.links.new(a_, b_)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "skull_frame.blend"), compress=True)
dg = bpy.context.evaluated_depsgraph_get(); print("TRIS", sum(len(o.evaluated_get(dg).to_mesh().loop_triangles) for o in col.objects if o.type == 'MESH'))
