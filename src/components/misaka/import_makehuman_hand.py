"""Extract the CC0 MakeHuman right arm from base.obj, default.mhskel and default_weights.mhw.

Run with those three local filenames in that order to rebuild references/coin-hand.npz.
Upstream: https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data
License: https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/LICENSE.md
Only the mesh and numeric rig data are used.
"""
import json
import sys
from pathlib import Path

import numpy as np


def unit(vector):
    return vector / np.linalg.norm(vector)


def load_body(path):
    points, faces = [], []
    group = ''
    for line in Path(path).read_text().splitlines():
        parts = line.split()
        if not parts:
            continue
        if parts[0] == 'v':
            points.append([float(v) for v in parts[1:4]])
        elif parts[0] == 'g':
            group = parts[1]
        elif parts[0] == 'f' and group == 'body':
            faces.append([int(v.split('/')[0])-1 for v in parts[1:]])
    return np.array(points), faces


def subdivide(v, quads):
    """One Catmull-Clark step on coordinates and weights together, including open sleeve edge."""
    centers = v[quads].mean(axis=1)
    edges, by_vertex = {}, [[] for _ in v]
    for i, face in enumerate(quads):
        for a,b in zip(face,np.roll(face,-1)):
            edges.setdefault(tuple(sorted((a,b))),[]).append(i)
            by_vertex[a].append(i)
    edge_id = {pair:len(v)+i for i,pair in enumerate(edges)}
    neighbors = [[] for _ in v]
    boundary = [[] for _ in v]
    midpoints = []
    for (a,b), incident in edges.items():
        neighbors[a].append(b)
        neighbors[b].append(a)
        if len(incident)==1:
            midpoints.append((v[a]+v[b])/2)
            boundary[a].append(b)
            boundary[b].append(a)
        else:
            midpoints.append((v[a]+v[b]+centers[incident].sum(axis=0))/4)
    smooth = v.copy()
    for i, ns in enumerate(neighbors):
        if boundary[i]:
            smooth[i] = .75*v[i]+.25*v[boundary[i]].mean(axis=0)
        else:
            n = len(ns)
            smooth[i] = (centers[by_vertex[i]].mean(axis=0)+v[ns].mean(axis=0)+(n-2)*v[i])/n
    triangles = []
    for i, face in enumerate(quads):
        center = len(v)+len(edges)+i
        for j, a in enumerate(face):
            prev = edge_id[tuple(sorted((a,face[j-1])))]
            nxt = edge_id[tuple(sorted((a,face[(j+1)%len(face)])))]
            triangles.extend(((a,nxt,center),(a,center,prev)))
    return np.vstack((smooth,midpoints,centers)),np.asarray(triangles,dtype=np.uint16)


def extract(obj, skeleton, skin):
    points, faces = load_body(obj)
    rig = json.loads(Path(skeleton).read_text())
    source = json.loads(Path(skin).read_text())
    assert source['license'] == rig['license'] == 'CC0'

    def joint(name, end='head'):
        return points[rig['joints'][rig['bones'][name][end]]].mean(axis=0)
    fingers = ['Thumb','Index','Middle','Ring','Little']
    names = {'upperarm01.R':'RUpperArm','upperarm02.R':'RUpperArm',
             'lowerarm01.R':'RForearm','lowerarm02.R':'RForearm','wrist.R':'RHand'}
    for i in range(1,5):
        names[f'metacarpal{i}.R'] = 'RPalm'+str(i)
    for i,name in enumerate(fingers,1):
        for j in range(1,4):
            names[f'finger{i}-{j}.R'] = f'R{name}{j}'

    shoulder, elbow, wrist = [joint(n) for n in ('upperarm01.R','lowerarm01.R','wrist.R')]
    across = joint('finger2-1.R') - joint('finger5-1.R')
    hand_length = 42 / np.linalg.norm(joint('finger3-3.R','tail')-wrist)

    def frame(origin, direction, scale, joint_y):
        along = unit(direction)
        wide = unit(across-along*np.dot(along,across))
        axes = np.stack((wide,along,-np.cross(wide,along)),axis=1)
        return lambda p: (p-origin) @ axes * scale + [0,joint_y,0]

    hand = frame(wrist,joint('finger3-1.R')-wrist,hand_length,0)
    fore = frame(wrist,wrist-elbow,[hand_length,55/np.linalg.norm(wrist-elbow),hand_length],0)
    upper = frame(elbow,elbow-shoulder,[hand_length,62/np.linalg.norm(elbow-shoulder),hand_length],-55)
    bones = list(dict.fromkeys(names.values()))
    weights = np.zeros((len(points),len(bones)))
    for source_name, name in names.items():
        ids, values = np.asarray(source['weights'][source_name]).T
        weights[ids.astype(int),bones.index(name)] += values
    total = weights.sum(axis=1)
    weights /= np.maximum(total[:,None],1e-9)
    wu,wf = weights[:,0:1],weights[:,1:2]
    rest = upper(points)*wu + fore(points)*wf + hand(points)*(1-wu-wf)
    # Terminate under the opaque sleeve. The rest, including the wrist and webbing,
    # stays a single continuous surface from the original model.
    include = (total>.6) & (rest[:,1]>-106)
    quads = np.array([face for face in faces if include[face].all()])
    ids,indices = np.unique(quads,return_inverse=True)
    packed,tris = subdivide(np.column_stack((rest,weights))[ids],indices.reshape(quads.shape))
    rest,weights = packed[:,:3],packed[:,3:]
    elbow_mix = np.clip(1-abs(rest[:,1]+55)/13,0,1)
    elbow_weight = elbow_mix*(weights[:,0]+weights[:,1])
    weights[:,:2] *= 1-elbow_mix[:,None]
    weights = np.column_stack((weights,elbow_weight))
    bones.append('RElbowBend')
    top = np.argsort(-weights,axis=1)[:,:4]
    values = np.take_along_axis(weights,top,axis=1)
    values /= values.sum(axis=1)[:,None]
    articulated = [(s,n) for s,n in names.items() if s.startswith(('metacarpal','finger'))]
    thumb_end = hand(joint('finger1-3.R','tail'))
    final_axis = unit(thumb_end-hand(joint('finger1-3.R')))
    distal = weights[:,bones.index('RThumb3')]>.72
    # Use the skin surface at the thumb tip for the coin socket.
    pad = rest[distal]
    projection = pad @ final_axis
    tip = pad[projection>projection.max()-1.0].mean(axis=0)
    path = Path(__file__).with_name('references')/'coin-hand.npz'
    np.savez_compressed(path,vertices=rest.astype('f4'),triangles=tris,bones=bones,
                        indices=top.astype('u1'),weights=values.astype('f4'),
                        articulated=[n for _,n in articulated],
                        parents=[names[rig['bones'][s]['parent']] for s,_ in articulated],
                        heads=np.array([hand(joint(s)) for s,_ in articulated],dtype='f4'),
                        tails=np.array([hand(joint(s,'tail')) for s,_ in articulated],dtype='f4'),
                        thumb_tip=tip.astype('f4'))
    print(path.name,len(rest),'vertices,',len(tris),'triangles')


if __name__ == '__main__':
    extract(*sys.argv[1:])
