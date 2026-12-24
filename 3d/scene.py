import bpy,math,sys,random
from mathutils import Vector
random.seed(4)
OUT=sys.argv[1]; W=int(sys.argv[2]); SPP=int(sys.argv[3]); WHAT=sys.argv[4].split(',')
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene; sc.render.engine='CYCLES'; c=sc.cycles
c.samples=SPP; c.use_denoising=True; c.max_bounces=8; c.device='CPU'
sc.view_settings.view_transform='Khronos PBR Neutral'
sc.render.film_transparent=True; sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'
def mat(n,col,metal=0,rough=.4,coat=0,emit=0,aniso=0):
    m=bpy.data.materials.new(n); m.use_nodes=True; b=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value=(*col,1); b.inputs['Metallic'].default_value=metal; b.inputs['Roughness'].default_value=rough
    b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.06
    if emit: b.inputs['Emission Color'].default_value=(*col,1); b.inputs['Emission Strength'].default_value=emit
    return m
RED=mat('red',(.36,.0,.0),0,.42,.55); GRA=mat('gra',(.10,.103,.112),.85,.36); DARK=mat('dark',(.018,.019,.022),0,.5)
PCB=mat('pcb',(.022,.024,.03),0,.42,.5); TRACE=mat('trace',(.10,.105,.12),.4,.4); SIL=mat('sil',(.72,.73,.75),1,.24); MIR=mat('mir',(.86,.87,.89),1,.05)
GOLD=mat('gold',(.85,.55,.2),1,.25); WHITE=mat('white',(.85,.85,.85),0,.4); GREY=mat('grey',(.55,.56,.58),0,.38,.3); LED=mat('led',(.1,1,.3),0,.4,0,5); BLK=mat('blk',(.004,.004,.005),0,.6)
cur=None
def add(o,m,bev=0,seg=3):
    if m: o.data.materials.append(m)
    if bev:
        b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=seg; b.limit_method='ANGLE'
    if o.type=='MESH':
        for p in o.data.polygons: p.use_smooth=True
        if bev: o.modifiers.new('w','WEIGHTED_NORMAL')
    for col in o.users_collection: col.objects.unlink(o)
    cur.objects.link(o); return o
def box(x,y,z,sx,sy,sz,m,bev=.04):
    """x,y centre, z bottom"""
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z+sz/2)); o=bpy.context.object
    o.data.transform(__import__('mathutils').Matrix.Diagonal((sx,sy,sz,1))); return add(o,m,min(bev,min(sx,sy,sz)*.45))
def cyl(x,y,z,r,h,m,bev=.03,v=96):
    bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=h,vertices=v,location=(x,y,z+h/2)); return add(bpy.context.object,m,min(bev,h*.4))
def plate(shapes,z,h,m,bev=.05):
    cu=bpy.data.curves.new('p','CURVE'); cu.dimensions='2D'; cu.fill_mode='BOTH'; cu.extrude=h/2-bev; cu.bevel_depth=bev; cu.bevel_resolution=3
    for pts in shapes:
        s=cu.splines.new('POLY'); s.points.add(len(pts)-1); s.use_cyclic_u=True
        for p,q in zip(s.points,pts): p.co=(*q,0,1)
    o=bpy.data.objects.new('p',cu); sc.collection.objects.link(o); o.location.z=z+h/2; return add(o,m)
def rr(cx,cy,a,b,r=.12,n=8):
    P=[]
    for sx,sy,t in((1,1,0),(-1,1,90),(-1,-1,180),(1,-1,270)):
        for i in range(n+1):
            g=math.radians(t+90*i/n); P.append((cx+sx*(a/2-r)+r*math.cos(g),cy+sy*(b/2-r)+r*math.sin(g)))
    return P
circ=lambda x,y,r,n=128:[(x+r*math.cos(2*math.pi*i/n),y+r*math.sin(2*math.pi*i/n)) for i in range(n)]
def text(s,size,loc,rot,m,space=1,ex=.012):
    cu=bpy.data.curves.new('t','FONT'); cu.body=s; cu.size=size; cu.extrude=ex; cu.align_x='CENTER'; cu.align_y='CENTER'; cu.space_character=space
    o=bpy.data.objects.new('t',cu); sc.collection.objects.link(o); o.location=loc; o.rotation_euler=rot; return add(o,m)
def layer(n):
    global cur; cur=bpy.data.collections.new(n); sc.collection.children.link(cur)

# ---------- 1 Sockel: roter Netzwerkblock
layer('base')
box(0,0,0,10,10,.16,GRA,.05)
box(0,0,.16,10,10,1.75,RED,.10)
plate([rr(0,0,9.0,9.0,.2)],1.88,.09,GRA,.03)
for i in range(8):
    x=-3.72+i*.98
    box(x,-5.0,.52,.80,.10,.86,SIL,.02); box(x,-5.02,.58,.68,.12,.72,BLK,.02)
    for k in range(6): box(x-.2+k*.08,-5.09,1.16,.035,.02,.12,GOLD,.004)
    box(x-.24,-5.03,1.52,.12,.06,.07,LED,.01); box(x+.24,-5.03,1.52,.12,.06,.07,LED if i%3 else GOLD,.01)
E=1/29.
def poly(pts,y0,s,m):   # Logobuchstaben auf der rechten Seite (+x)
    cu=bpy.data.curves.new('l','CURVE'); cu.dimensions='2D'; cu.fill_mode='BOTH'; cu.extrude=.015
    sp=cu.splines.new('POLY'); sp.points.add(len(pts)-1); sp.use_cyclic_u=True
    for p,q in zip(sp.points,pts): p.co=(q[0]*s,-q[1]*s,0,1)
    o=bpy.data.objects.new('l',cu); sc.collection.objects.link(o); o.rotation_euler=(math.pi/2,0,math.pi/2); o.location=(5.01,y0,1.42); add(o,m)
S=.035
poly([(0,0),(29,0),(29,6),(18,6),(18,23),(11,23),(11,6),(0,6)],-3.6,S,WHITE)
poly([(0,0),(25,0),(25,6),(7,6),(7,9),(24,9),(24,14),(7,14),(7,17),(25,17),(25,23),(0,23)],-1.3,S,WHITE)
poly([(0,0),(26,0),(26,6),(7,6),(7,17),(26,17),(26,23),(0,23)],1.0,S,WHITE)

# ---------- 2 Datentraeger
layer('drives')
plate([rr(0,0,9.6,9.6,.25)],0,.18,GRA,.05)
for sx in(-1,1):
    for sy in(-1,1): cyl(sx*4.45,sy*4.45,.18,.17,.10,SIL)
X,Y=-1.55,0
plate([rr(X,Y,5.7,8.4,.3)],.18,.34,SIL,.05)
plate([rr(X,Y,5.7,8.4,.3),rr(X,Y,5.3,8.0,.35)],.50,.50,SIL,.05)
box(X,Y,.5,5.3,8.0,.06,DARK,.01)
for k in range(2): cyl(X,1.25,.62+k*.17,2.52,.06,MIR,.015,192)
cyl(X,1.25,.6,.72,.40,SIL,.05); cyl(X,1.25,1.0,.5,.04,GRA,.01)
for i in range(6): cyl(X+.58*math.cos(i*math.pi/3),1.25+.58*math.sin(i*math.pi/3),1.0,.055,.03,DARK,.005,24)
px,py=X+1.75,-2.55
cyl(px,py,.56,.52,.48,SIL,.05); cyl(px,py,1.04,.2,.04,DARK,.01)
tx,ty=X+.65,.35; ang=math.atan2(ty-py,tx-px); L=math.hypot(tx-px,ty-py)
a=plate([[(0,-.42),(L,-.09),(L,.09),(0,.42)]],.90,.07,SIL,.015); a.location.x=px; a.location.y=py; a.rotation_euler.z=ang
h=box(0,0,0,.34,.2,.06,DARK,.01); h.location=(tx,ty,.90); h.rotation_euler.z=ang
plate([rr(X-.5,-3.1,3.0,1.5,.3)],.56,.3,GRA,.05)
for i,yy in enumerate((2.55,0,-2.55)):
    box(3.0,yy,.18,2.5,2.2,.34,GRA,.07); plate([rr(3.0,yy,2.0,1.7,.08)],.50,.035,[RED,DARK,DARK][i],.01)
    text('SSD',.52,(3.0,yy,.545),(0,0,math.pi/2),WHITE,1.15,.004)

# ---------- 3 Mainboard
layer('board')
plate([rr(0,0,9.6,9.6,.2)],0,.16,PCB,.03)
for i in range(120):   # Leiterbahnen
    x=random.uniform(-4.4,4.4); y=random.uniform(-4.4,4.4); l=random.uniform(.5,2.6)
    if random.random()<.5: x=max(-4.5+l/2,min(4.5-l/2,x)); box(x,y,.158,l,.028,.008,TRACE,0)
    else: y=max(-4.5+l/2,min(4.5-l/2,y)); box(x,y,.158,.028,l,.008,TRACE,0)
for i in range(16): box(-2.5+i*.11,-1.4,.158,.035,2.6,.008,TRACE,0)
for sx in(-1,1):
    for sy in(-1,1): cyl(sx*4.45,sy*4.45,.16,.2,.05,GOLD)
box(-.9,1.5,.16,3.0,3.0,.16,DARK,.05); box(-.9,1.5,.32,2.45,2.45,.10,SIL,.04); plate([rr(-.9,1.5,2.0,2.0,.15)],.40,.16,SIL,.05)
text('O-TEC',.42,(-.9,1.5,.565),(0,0,0),GRA,1.1,.003)
for k in range(4):   # RAM
    x=1.65+k*.62
    box(x,1.4,.16,.34,5.0,.22,DARK,.03); box(x,1.4,.30,.10,4.7,1.15,PCB,.02); box(x,1.4,.45,.24,4.6,.92,RED if k%2==0 else GRA,.05)
    for j in range(7): box(x,1.4-1.95+j*.65,1.33,.14,.34,.12,RED if k%2==0 else GRA,.02)
for k in range(11): box(-3.55,3.9-k*.36,.16,1.0,.13,.95,GRA,.02)   # Kuehlrippen
box(-3.55,2.1,.16,1.05,3.9,.3,GRA,.03)
for k in range(9): box(-2.2+k*.36,4.15,.16,.13,.75,.75,GRA,.02)
for k,yy in enumerate((-2.0,-3.0,-4.0)):
    box(-1.2,yy,.16,5.4,.34,.42,[GREY,DARK,DARK][k],.04); box(-1.2,yy,.5,5.1,.08,.09,BLK,0)
box(3.35,-2.6,.16,1.9,1.9,.18,GRA,.05); plate([rr(3.35,-2.6,1.3,1.3,.06)],.33,.05,SIL,.015)
box(-1.2,-2.5,.16,3.0,.42,.10,PCB,.01)
for (x,y) in [(-2.75,-.9),(-2.35,-.9),(-1.95,-.9),(-2.75,-1.3),(-2.35,-1.3),(1.0,-.8),(1.0,-1.25),(2.0,-1.35),(.6,-.8),(.6,-1.25)]:
    cyl(x,y,.16,.15,.36,SIL,.03,32)
for i in range(60):
    x=random.uniform(-4.3,4.3); y=random.choice([-4.45,-1.62,-.45,4.62]); box(x,y,.16,.14,.08,.06,random.choice([GREY,GOLD,DARK]),.01)
for k in range(4): box(-4.45,-1.0-k*.9,.16,.7,.7,.62,SIL,.03)

# ---------- 4 Luefter
layer('fan')
plate([rr(0,0,9.6,9.6,.5),circ(0,0,4.35)],0,1.1,DARK,.07)
plate([circ(0,0,4.55),circ(0,0,4.36)],1.05,.10,RED,.03)
for sx in(-1,1):
    for sy in(-1,1): cyl(sx*4.1,sy*4.1,1.08,.30,.05,SIL); cyl(sx*4.1,sy*4.1,1.125,.13,.02,BLK,.004,6)
N=9
for b in range(N):
    V=[];F=[];nr,na=14,10
    for i in range(nr+1):
        r=1.05+(4.18-1.05)*i/nr
        for j in range(na+1):
            t=j/na; wd=.60-.06*i/nr; sw=.42*(i/nr)**1.3
            an=2*math.pi*b/N+sw+(t-.5)*wd; z=.16+.76*t+.10*math.sin(math.pi*t)
            V.append((r*math.cos(an),r*math.sin(an),z))
    for i in range(nr):
        for j in range(na): a0=i*(na+1)+j; F.append((a0,a0+1,a0+na+2,a0+na+1))
    me=bpy.data.meshes.new('b'); me.from_pydata(V,[],F); o=bpy.data.objects.new('b',me); sc.collection.objects.link(o); add(o,GREY)
    s=o.modifiers.new('s','SOLIDIFY'); s.thickness=.07; s.offset=0
for k in range(4):
    o=box(0,0,.02,8.8,.28,.12,DARK,.03); o.rotation_euler.z=math.pi/8+k*math.pi/4
cyl(0,0,.1,1.2,1.0,GREY,.12)
plate([rr(-.1,-.1,.86,.86,.02)],1.09,.03,RED,.008); plate([rr(.06,.06,.98,.98,.02),rr(.06,.06,.70,.70,.02)],1.10,.05,GRA,.01)

# ---------- 5 Deckelrahmen
layer('lid')
plate([rr(0,0,10,10,.1),rr(0,0,7.5,7.5,.06)],0,.62,GRA,.06)
for sx in(-1,1):
    for sy in(-1,1): cyl(sx*4.38,sy*4.38,.61,.2,.04,SIL); cyl(sx*4.38,sy*4.38,.645,.09,.02,BLK,.003,6)

# ---------- Licht
sc.collection.objects.link(o:=bpy.data.objects.new('w',None))
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True
bg=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND'); bg.inputs[0].default_value=(.80,.86,1,1); bg.inputs[1].default_value=.38
def area(loc,size,power,col=(1,1,1),tgt=(0,0,1)):
    l=bpy.data.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size,l.size_y=size; l.energy=power; l.color=col
    o=bpy.data.objects.new('a',l); sc.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
area((-9,5,15),(11,7),2600,(1,.98,.95)); area((-6,-17,6),(5,12),1300); area((17,-3,7),(3,12),1100,(.92,.96,1)); area((3,14,9),(14,3),1100)
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
cols={k:bpy.data.collections[k] for k in('base','drives','board','fan','lid')}
def look(p,t): co.location=p; co.rotation_euler=(Vector(t)-Vector(p)).to_track_quat('-Z','Y').to_euler()
sc.render.resolution_x=W
def go(n): sc.render.filepath=f'{OUT}/{n}.png'; bpy.ops.render.render(write_still=True)
EL=math.radians(38)
def iso(tz=.6):
    cam.type='ORTHO'; cam.ortho_scale=15.2; d=60
    look((d*math.cos(EL)*math.sin(math.pi/4),-d*math.cos(EL)*math.cos(math.pi/4),d*math.sin(EL)+tz),(0,0,tz)); sc.render.resolution_y=int(W*.72)
for n in cols:
    if n in WHAT:
        iso()
        for k,cc in cols.items(): cc.hide_render=k!=n
        go(n)
STACK={'base':0,'drives':2.0,'board':3.15,'fan':4.75,'lid':5.9}
def stack(z):
    for k,cc in cols.items():
        cc.hide_render=False
        for o in cc.objects: o.location.z+=z[k]
if 'stack' in WHAT: stack(STACK); iso(3.2); go('stack')

if 'macro' in WHAT:
    layer('cable'); REDC=mat('rc',(.36,0,0),0,.45,.3); GC=mat('gc',(.30,.31,.33),0,.5)
    for i,m in ((1,GC),(2,REDC),(4,GC),(5,REDC),(6,GC)):
        x=-3.72+i*.98
        box(x,-5.35,.62,.62,.95,.60,GREY,.05); box(x,-6.0,.68,.50,.6,.48,m,.14); box(x,-5.45,1.2,.22,.8,.06,GREY,.02)
        cu=bpy.data.curves.new('k','CURVE'); cu.dimensions='3D'; cu.bevel_depth=.165; cu.bevel_resolution=8; cu.resolution_u=40
        sp=cu.splines.new('BEZIER'); sp.bezier_points.add(2)
        P=[(x,-6.2,.92),(x-.8-.2*i,-9.2,.35+.0*i),(x-4.2-.5*i,-13.5,.17)]
        H=[(0,-1.4,0),(-.7,-1.3,-.25),(-2,-1.5,0)]
        for p,q,hh in zip(sp.bezier_points,P,H): p.co=q; p.handle_right=[a+b for a,b in zip(q,hh)]; p.handle_left=[a-b for a,b in zip(q,hh)]
        o=bpy.data.objects.new('k',cu); sc.collection.objects.link(o); add(o,m)
    FL=mat('floor',(.030,.031,.035),0,.33); box(0,0,-.2,200,200,.2,FL,0)
    for k in('drives','board','fan','lid'): cols[k].hide_render=True
    sc.render.film_transparent=False; bg.inputs[1].default_value=.05
    for l in bpy.data.lights: l.energy*=.28
    area((-12,-9,5),(1.2,14),900,(.9,.95,1),(-1,-5,1)); area((9,-9,4.5),(6,2),520,(1,.93,.9),(0,-6,1))
    LED.node_tree.nodes[0]; 
    for n in LED.node_tree.nodes:
        if n.type=='BSDF_PRINCIPLED': n.inputs['Emission Strength'].default_value=14
    cam.type='PERSP'; cam.lens=62; look((7.2,-17.2,5.0),(-5.2,-4.6,1.5)); cam.dof.use_dof=True; cam.dof.aperture_fstop=.13; cam.dof.focus_distance=(Vector((7.2,-17.2,5.0))-Vector((1.2,-5.4,1))).length
    sc.render.resolution_y=int(W*.56); go('macro')
