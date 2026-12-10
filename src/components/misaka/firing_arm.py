"""MakeHuman right-arm skin and the matching summer-uniform sleeve."""
import math
from pathlib import Path

import numpy as np

SHOULDER = np.array([105., 143., -2.])
ELBOW = SHOULDER + [0, 62, 0]
WRIST = ELBOW + [0, 55, 0]
with np.load(Path(__file__).with_name('references') / 'coin-hand.npz') as source:
    HAND = {key: source[key] for key in source.files}


PHALANGES = {str(name):(head,tail) for name,head,tail in
             zip(HAND['articulated'],HAND['heads'],HAND['tails'])}


def skin_colors():
    vertices = HAND['vertices']
    color = np.tile([255.,217.,187.],(len(vertices),1))
    # Tint the nail beds and knuckles in the same restrained palette as the face.
    for name,(base,end) in PHALANGES.items():
        if 'Palm' in name:
            continue
        warmth = np.exp(-((vertices-base)**2).sum(axis=1)/12)
        color -= warmth[:,None]*[2.,6.,4.]
        if not name.endswith('3'):
            continue
        axis = end-base
        length = np.linalg.norm(axis)
        axis /= length
        up = np.array([.40,0.,1.]) if 'Thumb' in name else np.array([0.,0.,1.])
        side = np.cross(axis,up)
        side /= np.linalg.norm(side)
        dorsal = np.cross(side,axis)
        local = vertices-base
        t = local@axis/length
        width = 1.65 if 'Thumb' in name else 1.35
        oval = ((t-.67)/.38)**2 + (local@side/width)**2
        nail = np.clip((1-oval)*6,0,1)*np.clip((local@dorsal-.35)*2,0,1)
        color += nail[:,None]*([255.,217.,204.]-color)
    return color


def bind_hand(add_bone):
    for name,parent,head in zip(HAND['articulated'],HAND['parents'],HAND['heads']):
        add_bone(str(name),WRIST+head,str(parent))
    add_bone('RThumbTip',WRIST+HAND['thumb_tip'],'RThumb3')


def build_arm(emit, bone_index, world):
    # In each row: centre in rig pixels, ellipse radii, bone influences, sRGB colour.
    def rigid(bone):
        return [(bone, 1.)]

    def surface(name, rings, reference=(1., 0., 0.), cloth=False):
        vertices, weights, colors, triangles = [], [], [], []
        segments = 32
        centers = np.array([row[0] for row in rings])
        for i, (center, width, depth, influences, color) in enumerate(rings):
            tangent = centers[min(i + 1, len(rings) - 1)] - centers[max(0, i - 1)]
            tangent /= np.linalg.norm(tangent)
            wide = reference - tangent * np.dot(reference, tangent)
            wide /= np.linalg.norm(wide)
            deep = np.cross(wide, tangent)
            indices = [bone_index[b] for b, _ in influences]
            values = [value for _, value in influences]
            for j in range(segments):
                a = j * math.tau / segments
                offset = wide * width * math.cos(a) + deep * depth * math.sin(a)
                tint = np.asarray(color, dtype=float)
                if cloth:
                    # A tapered fold and cool shadow, like the painted far sleeve.
                    length = np.clip((center[1]-SHOULDER[1])/32,0,1)
                    fold = math.cos(a*3 - 2.5*length)
                    offset *= 1 + .055 * length * fold
                    shadow = np.clip((math.sin(a)-.12)*4,0,1)*.64
                    crease = np.clip((-fold-.67)*4,0,1)*length*.55
                    tint -= np.array([41,30,18]) * max(shadow,crease)
                vertices.append(world(center + offset))
                weights.append((indices + [0]*(4-len(indices)), values + [0.]*(4-len(values))))
                colors.append(tint)
                k = i * segments + j
                nxt = i * segments + (j + 1) % segments
                if i:
                    triangles.extend([(k-segments,nxt,k), (k-segments,nxt-segments,nxt)])
        last = (len(rings)-1) * segments
        for j in range(1, segments-1):
            triangles.extend([(0,j+1,j), (last,last+j,last+j+1)])
        # world() reflects the image Y axis. Correct the winding geometrically.
        a,b,c = triangles[0]
        normal = np.cross(vertices[b]-vertices[a],vertices[c]-vertices[a])
        if normal @ (vertices[c]-world(centers[1])) < 0:
            triangles = [(a,c,b) for a,b,c in triangles]
        emit(name, vertices, triangles, weights, colors)

    remap = np.array([bone_index[name] for name in HAND['bones']])
    # Shape the cross-sections in bind space. Y runs from the elbow (-55)
    # to the wrist (0), with the palm and coin contact points beyond it.
    arm = HAND['vertices'].copy()
    radius = np.interp(arm[:,1],
                       [-106, -100, -93, -85, -65, -55, -40, -26, -12, -5, 0],
                       [0.91, 0.95, 1.07, 1.18, 1.22, 1.21, 1.28, 1.26, 1.18, 1.10, 1.0])
    arm[:,0] *= radius
    arm[:,2] *= radius
    vertices = world(WRIST + arm)
    weights = list(zip(remap[HAND['indices']], HAND['weights']))
    # Close the one cut loop inside the sleeve using a shoulder-weighted cap.
    faces=HAND['triangles'].astype(int)
    edges=np.concatenate((faces[:,[0,1]],faces[:,[1,2]],faces[:,[2,0]]))
    _,first,counts=np.unique(np.sort(edges,axis=1),axis=0,return_index=True,return_counts=True)
    boundary=edges[first[counts==1]]
    cut=np.unique(boundary)
    center=len(vertices)
    vertices=np.vstack((vertices,vertices[cut].mean(axis=0)))
    faces=np.vstack((faces,np.column_stack((boundary[:,1],boundary[:,0],np.full(len(boundary),center)))))
    weights.append(([bone_index['RUpperArm'],0,0,0],[1.,0,0,0]))
    colors=skin_colors()
    emit('Coin_Arm_and_Hand',vertices,faces,weights,np.vstack((colors,colors[cut].mean(axis=0))))

    cloth, fold, seam = (248,246,235),(227,225,212),(210,211,199)
    sleeve = []
    for y,w,d,color in [
        (-12,2,2,cloth),(-10,8.8,8,cloth),(-5,13.8,13,cloth),(2,16.3,15.4,cloth),
        (10,16,14.8,cloth),(19,15.2,14.2,cloth),(26,16.2,14.6,cloth),
        (28,16.7,14.9,fold),(29,16.8,15.1,seam),(30,16.8,15.1,cloth),
        (32.4,16.6,14.9,cloth),(33,16.2,14.6,fold),(33.2,13.8,12.2,seam)
    ]:
        sleeve.append((SHOULDER+[0,y,0],w,d,rigid('RUpperArm'),color))
    surface('Right_Sleeve_and_Cuff',sleeve,cloth=True)
