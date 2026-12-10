"""Build the textured, skinned GLB from the same artwork and landmarks as the portrait.
Run after prepare_assets.py. Requires Pillow and NumPy. Coordinates below are in rig pixels.
"""
import io
import json
import math
import struct
from pathlib import Path

import numpy as np
from PIL import Image
from firing_arm import SHOULDER, ELBOW, WRIST, PHALANGES, bind_hand, build_arm
from anime_head import face_mesh, face_paint, ear_mesh
from bob_hair import bob_mesh, temple_lock, clip_flower, swept_fringe, curved_forelock
from pleated_skirt import skirt_mesh
from school_uniform import neck_mesh, vest_mesh, collar_leaf, crest_mesh, leg_mesh, sock_mesh, shoe_mesh, leg_path

HERE=Path(__file__).resolve().parent
OUT=HERE.parents[2]/'public/misaka'
S=.00282
ORIGIN=np.array([149.,588.,0.])
SIGNS=np.array([1.,-1.,1.])
WAIST_Y = 267.

def world(p):
    return (np.asarray(p)-ORIGIN)*SIGNS*S

def vector(p): return np.asarray(p)*SIGNS*S
def unit(v): return v/max(np.linalg.norm(v),1e-10)

def quat(axis,angle):
    angle=math.radians(angle)/2
    return np.r_[unit(np.array(axis,dtype=float))*math.sin(angle), math.cos(angle)]
I=np.array([0.,0.,0.,1.])
def mul(q,r):
    a,w=q[:3],q[3];b,v=r[:3],r[3]
    return np.r_[w*b+v*a+np.cross(a,b),w*v-a@b]
def inv(q):return np.r_[-q[:3],q[3]]
def rotate(q,p):return p+2*np.cross(q[:3],np.cross(q[:3],p)+q[3]*p)
def align(a,b):
    a,b=unit(a),unit(b);c=a@b
    if c<-.99999:return quat(unit(np.cross(a,[1,0,0]) if abs(a[0])<.8 else np.cross(a,[0,0,1])),180)
    return unit(np.r_[np.cross(a,b),1+c])
def ease(t):
    t=np.clip(t,0,1);return t*t*(3-2*t)

g={'asset':{'version':'2.0','generator':'Misaka portrait rig','extras':{'visualReference':'Misaka Mikoto by Usman Hayat','referenceUrl':'https://sketchfab.com/3d-models/misaka-mikoto-7241d158df504d5084e317862aed78ee','geometry':'Independent reconstruction from visual references'}},'scene':0,'scenes':[{'nodes':[]}],
   'nodes':[],'meshes':[],'materials':[],'textures':[],'images':[],'skins':[],'samplers':[{'wrapS':33071,'wrapT':33071,'magFilter':9729,'minFilter':9987}],
   'animations':[],'accessors':[],'bufferViews':[],'buffers':[]}
data=bytearray()
def put(items,obj):
    g[items].append(obj);return len(g[items])-1
def view(raw):
    while len(data)%4:data.append(0)
    off=len(data);data.extend(raw)
    return put('bufferViews',{'buffer':0,'byteOffset':off,'byteLength':len(raw)})
def acc(a,typ='VEC3',component=5126,bounds=False):
    a=np.asarray(a,dtype={5126:'<f4',5123:'<u2',5125:'<u4',5121:'u1'}[component])
    desc={'bufferView':view(a.tobytes()),'componentType':component,'count':len(a),'type':typ}
    if bounds:
        desc.update(min=np.atleast_1d(a.min(0)).tolist(),max=np.atleast_1d(a.max(0)).tolist())
    return put('accessors',desc)

pos={};parent={};bones={};joints=[]
def bone(name,p,base=None):
    pos[name]=world(p);parent[name]=base
    node=put('nodes',{'name':name,'translation':(pos[name]-(pos[base] if base else 0)).tolist(),'children':[]})
    if base:g['nodes'][bones[base]]['children'].append(node)
    else:g['scenes'][0]['nodes'].append(node)
    bones[name]=node;joints.append(name)
bone('Hips',[149,265,-2]);bone('Chest',[148,202,-1],'Hips')
bone('Neck',[146,124,0],'Chest');bone('Head',[146,106,2],'Neck')
def mirrored(p):
    p=np.array(p,dtype=float,copy=True)
    p[...,0]=296-p[...,0]
    return p

for side in ('R','L'):
    def arm_bone(name,p,base):
        bone(name if side=='R' else 'L'+name[1:],p if side=='R' else mirrored(p),
             base if side=='R' or base=='Chest' else 'L'+base[1:])
    arm_bone('RUpperArm',SHOULDER,'Chest')
    arm_bone('RForearm',ELBOW,'RUpperArm')
    arm_bone('RHand',WRIST,'RForearm')
    arm_bone('RElbowBend',ELBOW,'RUpperArm')
    bind_hand(arm_bone)
    for joint,y,base in [('Thigh',306,'Hips'),('Shin',414,side+'Thigh'),('Foot',545,side+'Shin')]:
        cx,cz=leg_path(side,y)
        bone(side+joint,[cx,y,cz],base)
bone('Hem',[150,WAIST_Y,0],'Hips')
ib=[]
for name in joints:
    m=np.eye(4);m[:3,3]=-pos[name];ib.append(m.T.flatten())
put('skins',{'name':'Shared character skeleton','skeleton':bones['Hips'],'joints':[bones[k] for k in joints],'inverseBindMatrices':acc(ib,'MAT4')})

def image_texture(image):
    f=io.BytesIO();image.save(f,format='PNG',optimize=True)
    return put('textures',{'sampler':0,'source':put('images',{'bufferView':view(f.getvalue()),'mimeType':'image/png'})})
def primitive(name,positions,faces,uv,weights,material,morph=None,normals=None,colors=None):
    p=np.asarray(positions,dtype=float);indices=np.asarray(faces);norm=np.zeros_like(p)
    normal=np.cross(p[indices[:,1]]-p[indices[:,0]],p[indices[:,2]]-p[indices[:,0]])
    for j in range(3):np.add.at(norm,indices[:,j],normal)
    if normals is not None:
        norm=np.asarray(normals,dtype=float)
    else:
        # UV islands duplicate positions at each rim. Share their area-weighted
        # normals, including the seam at the back of a periodic surface.
        _,groups=np.unique(np.round(p,8),axis=0,return_inverse=True)
        merged=np.zeros((groups.max()+1,3))
        np.add.at(merged,groups,norm)
        norm=merged[groups]
    norm/=np.maximum(np.linalg.norm(norm,axis=1)[:,None],1e-10)
    attr={'POSITION':acc(p,bounds=True),'NORMAL':acc(norm)}
    if 'baseColorTexture' in g['materials'][material]['pbrMetallicRoughness']:
        attr['TEXCOORD_0']=acc(uv,'VEC2')
    if colors is not None:
        srgb=np.asarray(colors)/255
        linear=np.where(srgb<=.04045,srgb/12.92,((srgb+.055)/1.055)**2.4)
        # RGBA keeps every vertex aligned to a 4-byte boundary in glTF.
        rgba=np.column_stack((np.rint(255*np.clip(linear,0,1)),np.full(len(p),255)))
        attr['COLOR_0']=acc(rgba,'VEC4',5121)
        g['accessors'][attr['COLOR_0']]['normalized']=True
    if weights:
        j,w=zip(*weights);attr.update(JOINTS_0=acc(j,'VEC4',5123),WEIGHTS_0=acc(w,'VEC4'))
    prim={'attributes':attr,'indices':acc(indices.flatten(),'SCALAR',5123),'material':material}
    mesh={'name':name,'primitives':[prim]}
    if morph is not None:
        prim['targets']=[{'POSITION':acc(morph,bounds=True)}];mesh.update(weights=[0],extras={'targetNames':['Blink']})
    node={'name':name,'mesh':put('meshes',mesh)}
    if weights:node['skin']=0
    n=put('nodes',node);g['scenes'][0]['nodes'].append(n);return n

def rigid_weights(joint,count):
    return [([joints.index(joint),0,0,0],[1,0,0,0])]*count

face_material=put('materials',{'name':'Face','pbrMetallicRoughness':{
    'baseColorTexture':{'index':image_texture(face_paint())},'metallicFactor':0,'roughnessFactor':1}})
points,faces,uv,blink=face_mesh()
headnode=primitive('Mikoto_Head',world(points),faces,uv,rigid_weights('Head',len(points)),
                   face_material,morph=vector(blink))
def colored_part(name,joint,surface,material):
    points,faces,colors=surface
    return primitive(name,world(points),faces,np.zeros((len(points),2)),rigid_weights(joint,len(points)),
                     material,colors=colors)
hair_material=put('materials',{'name':'Chestnut hair','pbrMetallicRoughness':{'metallicFactor':.02,'roughnessFactor':.50}})
def surface_material(name,roughness):
    return put('materials',{'name':name,'pbrMetallicRoughness':{'metallicFactor':0,'roughnessFactor':roughness}})
skin_material=surface_material('Skin',.93)
cloth_material=surface_material('Summer uniform',.94)
for sign in [-1,1]:
    colored_part(f'Ear_{sign}','Head',ear_mesh(sign),skin_material)
colored_part('Layered_Bob','Head',bob_mesh(),hair_material)
for i,lock in enumerate([(-.62,-.96,-1.03,35,88,.15),(-1.27,-1.48,-1.89,45,107,.11),
                         (1.04,1.18,1.48,36,99,.14),(1.48,1.74,2.03,48,110,.14),
                         (-2.08,-2.25,-2.49,60,117,.16,3),(2.38,2.6,2.83,55,118,.16,2),
                         (-1.18,-1.48,-1.81,58,92,.077,10),(1.67,1.52,1.32,55,89,.073,7),
                         (-2.58,-2.70,-2.91,60,120,.09,4),(2.70,2.79,2.92,53,114,.085,3)]):
    colored_part(f'Bob_Lock_{i+1}','Head',temple_lock(*lock),hair_material)
# These strands fall diagonally from the part. Their free ends can overlap
# the forehead independently of the continuous scalp beneath them.
for i,fringe in enumerate([(-.19,-.20,-.28,23,71,.16),(-.43,-.56,-.65,26,72,.14),
                          (-.70,-.78,-.87,27,79,.16),(.18,.29,.08,24,67,.15),
                          (.52,.57,.40,26,65,.15),(.77,.92,.82,30,74,.15)]):
    colored_part(f'Swept_Fringe_{i+1}','Head',swept_fringe(*fringe),hair_material)
colored_part('Hooked_Forelock','Head',curved_forelock(),hair_material)
for i,clip in enumerate([(-1.05,54,4.2),(-1.12,62.2,3.9)]):
    colored_part(f'Flower_Clip_{i+1}','Head',clip_flower(*clip),hair_material)
def blended_part(name,surface,first,second,blend,material):
    points,faces,colors=surface
    amount=blend(points[:,1])
    indices=[joints.index(first),joints.index(second),0,0]
    weights=[(indices,[1-t,t,0,0]) for t in amount]
    return primitive(name,world(points),faces,np.zeros((len(points),2)),weights,material,colors=colors)

blended_part('Neck',neck_mesh(),'Head','Chest',lambda y:ease((y-100)/29),skin_material)
blended_part('Summer_Vest',vest_mesh(),'Chest','Hips',lambda y:ease((y-199)/66),cloth_material)
for sign in (-1,1):
    colored_part('Collar_Right' if sign<0 else 'Collar_Left','Chest',collar_leaf(sign),cloth_material)
colored_part('School_Crest','Chest',crest_mesh(),cloth_material)
colored_part('Pleated_Skirt','Hem',skirt_mesh(),cloth_material)
leather_material=surface_material('Loafer leather',.55)

for tag in ('R','L'):
    # Mirror the articulated arm in bind space, including knuckles and nails.
    # Surface winding is recalculated by the sleeve builder after reflection.
    right=tag=='R'
    remap={n:joints.index(n if right else 'L'+n[1:]) for n in joints if n.startswith('R')}
    def emit_arm_mesh(name,vertices,triangles,weights,colors):
        sleeve='Sleeve' in name
        if not right:
            name='Left_Sleeve_and_Cuff' if sleeve else 'Resting_Arm_and_Hand'
            if not sleeve:triangles=np.asarray(triangles)[:,::-1]
        material=cloth_material if sleeve else skin_material
        primitive(name,vertices,triangles,np.zeros((len(vertices),2)),weights,material,colors=colors)
    build_arm(emit_arm_mesh,remap,world if right else lambda p:world(mirrored(p)))
    blended_part(tag+'_Leg',leg_mesh(tag),tag+'Thigh',tag+'Shin',lambda y:ease((y-402)/25),skin_material)
    colored_part(tag+'_Loose_Sock',tag+'Shin',sock_mesh(tag),cloth_material)
    colored_part(tag+'_Loafer',tag+'Foot',shoe_mesh(tag),leather_material)

# A separate metallic arcade token has two faces, a milled rim and its own flight track.
r=.019;verts=[];uv=[];faces=[]
for z in [-.002,.002]:
    for i in range(64):
        t=i*math.tau/64;verts.append([r*math.cos(t),r*math.sin(t),z]);uv.append([.5+.495*math.cos(t),.5-.495*math.sin(t)])
for i in range(64):
    j=(i+1)%64;faces.extend([(i,j,64+j),(i,64+j,64+i)])
for i in range(1,63):faces.extend([(0,i+1,i),(64,64+i,65+i)])
coinbytes=(OUT/'layers/coin.png').read_bytes()
tex=put('textures',{'sampler':0,'source':put('images',{'bufferView':view(coinbytes),'mimeType':'image/png'})})
mat=put('materials',{'name':'Arcade silver','doubleSided':True,'pbrMetallicRoughness':{'baseColorTexture':{'index':tex},'metallicFactor':.42,'roughnessFactor':.35}})
coinnode=primitive('Arcade_Token',verts,faces,uv,None,mat)
g['nodes'][coinnode]['translation']=(pos['RThumbTip']+[0,.019,0]).tolist()

def oriented_arm(direction,thumb_side):
    # The second axis controls pronation, particularly when aiming into the camera.
    d=unit(direction)
    swing=align([0,-1,0],d)
    x=rotate(swing,np.array([1.,0,0]))
    roll=math.atan2(d@np.cross(x,thumb_side),x@thumb_side)
    return mul(quat(d,math.degrees(roll)),swing)

def slerp(q,r,k):
    if q@r<0:r=-r
    angle=math.acos(np.clip(q@r,-1,1))
    if angle<1e-5:return unit((1-k)*q+k*r)
    return (math.sin((1-k)*angle)*q+math.sin(k*angle)*r)/math.sin(angle)

IDLE_UPPER=unit(vector([-22,57,10]))
IDLE_FORE=unit(vector([-31,-42,17]))
AIM_UPPER=unit(vector([-40,0,50]))
AIM_FORE=unit(vector([-31,-13,43]))
def wrist_rest(upper,fore,hand_dir,thumb_side):
    fore_frame=oriented_arm(fore,unit(np.cross(upper,fore)))
    return mul(inv(fore_frame),oriented_arm(hand_dir,thumb_side))
IDLE_WRIST=wrist_rest(IDLE_UPPER,IDLE_FORE,unit(vector([-15,-28,3])),[-1,0,0])
AIM_WRIST=wrist_rest(AIM_UPPER,AIM_FORE,AIM_FORE,[0,1,0])

def motion(t,fire,portrait=False):
    q={n:I.copy() for n in joints}
    breath=math.sin(t*math.tau/(1 if fire else 2.76))
    if fire:
        reach=ease(t/.20)*(1-ease((t-.67)/.33))
        kick=(1-math.exp(-max(0,t-.2)/.024))**2*math.exp(-max(0,t-.2)/.14)
        charge=ease(t/.12)*(1-ease((t-.12)/.1));lift=0
    else:
        launch=math.sin(math.pi*np.clip((t-.39)/.22,0,1))
        catch=math.sin(math.pi*np.clip((t-1.42)/.22,0,1))
        lift=0 if portrait else launch*9-catch*4
        reach=kick=charge=0
    root=pos['Hips']+vector([-3*charge+2*kick,1.3+breath*.6+6*charge+2*kick,-3*charge-6*kick])
    q['Chest']=mul(quat([0,1,0],14*reach+1.1*breath),quat([1,0,0],-7*charge+8*kick))
    q['Head']=mul(quat([0,1,0],-7*reach),quat([0,0,1],-2*breath))
    q['Hem']=mul(quat([1,0,0],-6*kick),quat([0,0,1],breath*1.1))
    wp={};wq={}
    def fk():
        for n in joints:
            b=parent[n]
            if b is None:wp[n]=root;wq[n]=q[n];continue
            wp[n]=wp[b]+rotate(wq[b],pos[n]-pos[b]);wq[n]=mul(wq[b],q[n])
    fk()
    # Raise the shoulder first and open the elbow a fraction later. Both segment
    # frames share the bend axis. This keeps the sleeve and forearm from rolling apart.
    def extension(start,end):
        return ease((t-start)/(end-start))*(1-ease((t-.64)/.36)) if fire else 0
    shoulder_blend=extension(0,.16)
    elbow_blend=extension(.037,.195)
    upper=unit((1-shoulder_blend)*IDLE_UPPER+shoulder_blend*AIM_UPPER)
    fore=unit((1-elbow_blend)*IDLE_FORE+elbow_blend*AIM_FORE)
    hinge=unit(np.cross(upper,fore))
    upper=rotate(quat(hinge,-lift*.42),upper)
    fore=rotate(quat(hinge,lift*.68),fore)
    upper_q=oriented_arm(upper,hinge)
    fore_q=oriented_arm(fore,hinge)
    q['RUpperArm']=mul(inv(wq['Chest']),upper_q)
    q['RForearm']=mul(inv(upper_q),fore_q)
    q['RElbowBend']=slerp(I,q['RForearm'],.5)
    # Interpolate the local wrist roll independently from elbow extension.
    # A projected world-space thumb direction can flip near a foreshortened palm.
    q['RHand']=mul(quat([1,0,0],lift),slerp(IDLE_WRIST,AIM_WRIST,extension(.012,.205)))
    flick=(ease((t-.115)/.075)*(1-ease((t-.24)/.27))) if fire else lift/28
    # The left elbow opens sideways and the palm follows the back of the hip.
    upper_l=unit(vector([35,50,-7]))
    fore_l=unit(vector([-37,34,-8]))
    upper_frame=oriented_arm(upper_l,unit(np.cross(upper_l,fore_l)))
    fore_frame=oriented_arm(fore_l,unit(np.cross(upper_l,fore_l)))
    q['LUpperArm']=upper_frame
    q['LForearm']=mul(inv(upper_frame),fore_frame)
    q['LElbowBend']=slerp(I,q['LForearm'],.5)
    # Transport the forearm roll into the palm. Re-aiming a palm axis here
    # can insert a half-turn and pinch the wrist during linear skinning.
    hand_dir=unit(vector([-12,17,-8]))
    q['LHand']=mul(inv(fore_frame),mul(align(fore_l,hand_dir),fore_frame))
    for finger in ('Index','Middle','Ring','Little','Thumb'):
        for segment in (1,2,3):
            q[f'L{finger}{segment}']=quat([1,0,0],8 if finger!='Thumb' else 4)
    # Opposition holds the token against the curled index. On release the
    # thumb opens at the saddle joint, followed by the two distal joints.
    opening=max(0.,flick)
    catch=max(0.,-lift/4)
    peace=1. if portrait else (0. if fire else 1-ease((t-.09)/.26)+ease((t-1.78)/.40))
    for finger,closed,spread,release in [
        ('Index',(34,53,22),-8,(21,32,15)),
        ('Middle',(66,83,44),8,(8,7,4)),
        ('Ring',(71,87,46),15,(6,5,3)),
        ('Little',(75,84,44),21,(4,4,2))]:
        for segment,(angle,relax) in enumerate(zip(closed,release),1):
            head,tail=PHALANGES[f'R{finger}{segment}']
            # Curl towards the palm on each digit's own transverse axis.
            axis=np.cross(vector(tail-head),[0,0,-1]) if finger!='Index' else [1,0,0]
            extension_angle=(angle-4)*peace if finger in ('Index','Middle') else 0.
            turn=quat(axis,angle-relax*opening-4*catch-extension_angle)
            if segment==1:turn=mul(quat([0,0,1],spread+peace*({'Index':22,'Middle':-17}.get(finger,0))),turn)
            q[f'R{finger}{segment}']=turn
    for i in range(1,5):
        q[f'RPalm{i}']=quat([0,1,0],(i-1)*(-2.4+opening*.9))
    for i,(closed,open_angle) in enumerate([(-19,19),(-11,9),(-8,3)],1):
        q[f'RThumb{i}']=mul(quat([0,0,1],closed+(open_angle-closed)*opening),
                            quat([1,0,0],(5-i)*(1-opening)))
    # Two-bone IK keeps both soles on the ground as the pelvis settles and recoils.
    for tag in ['R','L']:
        a,b,c=[tag+k for k in ['Thigh','Shin','Foot']]
        h=wp[a];foot=pos[c];line=foot-h;axis=unit(line)
        l1=np.linalg.norm(pos[b]-pos[a]);l2=np.linalg.norm(pos[c]-pos[b])
        distance=min(np.linalg.norm(line),l1+l2-1e-7)
        along=(l1*l1-l2*l2+distance*distance)/(2*distance)
        pole=(pos[b]-pos[a])-axis*((pos[b]-pos[a])@axis)
        knee=h+axis*along+unit(pole)*math.sqrt(max(0,l1*l1-along*along))
        q[a]=align(pos[b]-pos[a],knee-h);q[b]=mul(inv(q[a]),align(pos[c]-pos[b],foot-knee));q[c]=inv(mul(q[a],q[b]))
    fk()
    coin=wp['RThumbTip'].copy()
    if fire:
        tr=ease((t-.2)/.16);coin+=np.array([-.7,.45,1.55])*tr*(1-ease((t-.73)/.14))
        size=1-ease((t-.37)/.11)+ease((t-.83)/.13);spin=tr*math.tau*4
    else:
        tr=np.clip((t-.47)/.99,0,1);coin=coin+np.array([0,4*tr*(1-tr)*.30,0])
        spin=tr*math.tau*4;size=1
    tilt=math.radians(-43)*(1-min(1,abs(spin)/math.pi)) if fire else math.radians(-43)*(1-4*tr*(1-tr))
    coin[1]+=.019*math.cos(tilt)+.002*abs(math.sin(tilt))
    orientation=mul(quat([0,1,0],math.degrees(spin)),quat([1,0,0],math.degrees(tilt)))
    return q,root,coin,orientation,[0 if portrait else size]*3

for name,duration in [('Idle_Toss',2.76),('Railgun',1.),('Portrait_Peace',2.76)]:
    times=np.linspace(0,duration,round(duration*(64 if name=='Railgun' else 32))+1);isfire=name=='Railgun'
    keys=[motion(t,isfire,name=='Portrait_Peace') for t in times]
    anim={'name':name,'channels':[],'samplers':[]};time=acc(times,'SCALAR',bounds=True)
    def track(node,path,values,typ):
        vs=np.asarray(values)
        if path=='rotation':
            for i in range(1,len(vs)):
                if vs[i-1]@vs[i]<0:vs[i]*=-1
        idx=len(anim['samplers']);anim['samplers'].append({'input':time,'output':acc(vs,typ),'interpolation':'LINEAR'})
        anim['channels'].append({'sampler':idx,'target':{'node':node,'path':path}})
    for n in joints:
        qs=[k[0][n] for k in keys]
        if n=='Head' or max(np.linalg.norm(q-I) for q in qs)>.001:track(bones[n],'rotation',qs,'VEC4')
    track(bones['Hips'],'translation',[k[1] for k in keys],'VEC3')
    track(coinnode,'translation',[k[2] for k in keys],'VEC3')
    track(coinnode,'rotation',[k[3] for k in keys],'VEC4')
    track(coinnode,'scale',[k[4] for k in keys],'VEC3')
    if not isfire:track(headnode,'weights',[math.sin(math.pi*np.clip((t-2.01)/.18,0,1)) for t in times],'SCALAR')
    g['animations'].append(anim)
for node in g['nodes']:
    if node.get('children')==[]:del node['children']
g['buffers']=[{'byteLength':len(data)}]
desc=json.dumps(g,separators=(',',':')).encode();desc+=b' '*(-len(desc)%4);data.extend(b'\0'*(-len(data)%4))
def chunk(kind,payload):return struct.pack('<I4s',len(payload),kind)+payload
body=chunk(b'JSON',desc)+chunk(b'BIN\0',data)
path=OUT/'misaka.glb';path.write_bytes(struct.pack('<4sII',b'glTF',2,len(body)+12)+body)
print(path.name,len(g['meshes']),'meshes,',len(joints),'joints,',len(data),'buffer bytes')
