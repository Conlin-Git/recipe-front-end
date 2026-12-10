"""Fit the project's articulated coin hand to the wrist of the Hunyuan mesh."""
from io import BytesIO

import numpy as np
from PIL import Image

from firing_arm import HAND, skin_colors


def unit(v):
    return v / np.linalg.norm(v)


# The imported template uses a left-handed wrist frame, Y along the fingers.
WRIST = np.array([-.199, .8585, .0004])
ALONG = unit(np.array([-.08, .088, .017]))
ACROSS = unit(np.cross(ALONG, [0, 0, 1]))
FRAME = np.column_stack((ACROSS, ALONG, -np.cross(ACROSS, ALONG)))
SCALE = .00217
DIGITS = ['Thumb', 'Index', 'Middle', 'Ring', 'Little']


def hand_points(points):
    return WRIST + SCALE * (points @ FRAME.T)


# Distal bone endpoint lies just inside the index fingertip.
INDEX_PAD = hand_points(HAND['tails'][list(HAND['articulated']).index('RIndex3')])


def hand_landmarks():
    return {str(n): (str(parent), p) for n, parent, p in
            zip(HAND['articulated'], HAND['parents'], hand_points(HAND['heads']))} | {
                'RThumbTip': ('RThumb3', hand_points(HAND['thumb_tip']))}


def wrist_ring(tris, lower_cut, vertices):
    # UV seams can duplicate vertex indices on one physical wrist loop.
    _, welded = np.unique(vertices.round(6), axis=0, return_inverse=True)
    kept = tris[lower_cut]
    edges = np.concatenate([kept[:, [0, 1]], kept[:, [1, 2]], kept[:, [2, 0]]])
    _, first, count = np.unique(np.sort(welded[edges], axis=1), axis=0,
                                return_index=True, return_counts=True)
    border = edges[first[count == 1]]
    cut_points = np.unique(welded[tris[~lower_cut]])
    border = border[np.isin(welded[border],cut_points).all(axis=1)]
    neighbors, representatives = {}, {}
    for a,b in border:
        wa, wb = int(welded[a]), int(welded[b])
        if wa == wb:
            continue
        representatives.update({wa:a, wb:b})
        neighbors.setdefault(wa,set()).add(wb)
        neighbors.setdefault(wb,set()).add(wa)
    if not neighbors or any(len(n)!=2 for n in neighbors.values()):
        raise ValueError('The cut must produce a single closed wrist loop')
    first = next(iter(neighbors))
    loop = [first]
    prev = None
    while True:
        following = next(i for i in neighbors[loop[-1]] if i != prev)
        if following == first:
            break
        prev = loop[-1]
        loop.append(following)
    if len(loop)!=len(neighbors):
        raise ValueError('Disconnected wrist boundary')
    return np.array([representatives[i] for i in loop])


def fit_hand(g, data, attribute, vertices, body_attrs, joints, weights, bone_names):
    prim = g['meshes'][0]['primitives'][0]
    def read(index):
        a = g['accessors'][index]
        v = g['bufferViews'][a['bufferView']]
        dtype = {5126:'<f4', 5125:'<u4', 5123:'<u2'}[a['componentType']]
        dim = {'SCALAR':1, 'VEC2':2, 'VEC3':3}[a['type']]
        return np.ndarray((a['count'], dim), dtype=dtype, buffer=data,
                          offset=v.get('byteOffset', 0)+a.get('byteOffset', 0),
                          strides=(v.get('byteStride',np.dtype(dtype).itemsize*dim),
                                   np.dtype(dtype).itemsize)).copy()

    faces = read(prim['indices']).reshape(-1, 3)
    # Remove just the fixed peace-sign hand. The opening ends on the forearm.
    distal = ((vertices[:, 0] < -.15) & (vertices[:, 1] > .79) &
              (np.sum((vertices - WRIST)*ALONG,axis=1) > -.012))
    keep = ~distal[faces].all(axis=1)
    old_ring = wrist_ring(faces, keep, vertices)
    prim['indices'] = attribute(faces[keep].ravel(), 'SCALAR', '<u4', 5125)
    template = HAND['vertices']
    triangles = HAND['triangles'].astype(int)
    use = (template[triangles, 1] >= 1.).all(axis=1)
    new_ring = wrist_ring(triangles, use, template)
    used, remap = np.unique(triangles[use], return_inverse=True)
    tris = remap.reshape(-1,3).tolist()
    local = template[used].copy()
    # Match the deeper cross section of this sculpt just at the wrist.
    taper = np.clip(1-local[:,1]/10, 0, 1)
    local[:,2] += taper * (local[:,2]+1.4)*.42
    p = hand_points(local)
    # The two loops need not have the same number of vertices. Walk them
    # in polar order to stitch the donor wrist directly to the original skin.
    def ordered(points):
        # Preserve edge adjacency even when triangulation introduces small
        # concavities. Sorting vertices by angle can leave triangular holes.
        local = (points-points.mean(0)) @ FRAME
        order = np.arange(len(points))
        area = np.sum(local[:,0]*np.roll(local[:,2],-1)-local[:,2]*np.roll(local[:,0],-1))
        if area<0:
            order = order[::-1]
        theta = np.arctan2(local[order,2],local[order,0])
        order = np.roll(order,-np.argmin(np.abs(theta)))
        lengths = np.linalg.norm(np.diff(points[np.r_[order,order[0]]],axis=0),axis=1)
        arc = 2*np.pi*np.r_[0,np.cumsum(lengths[:-1])]/np.sum(lengths)
        return order,arc
    order, outer = ordered(vertices[old_ring])
    old_ring = old_ring[order]
    order, inner = ordered(p[np.searchsorted(used,new_ring)])
    new_ring = np.searchsorted(used, new_ring[order])
    start = len(p)
    p = np.vstack((p, vertices[old_ring]))
    i = j = 0
    while i < len(outer) or j < len(inner):
        a, b = start+i%len(outer), new_ring[j%len(inner)]
        next_outer = outer[(i+1)%len(outer)] + (2*np.pi if i+1>=len(outer) else 0)
        next_inner = inner[(j+1)%len(inner)] + (2*np.pi if j+1>=len(inner) else 0)
        if i < len(outer) and (j == len(inner) or next_outer <= next_inner):
            i += 1
            tri = [a,start+i%len(outer),b]
        else:
            j += 1
            tri = [a,new_ring[j%len(inner)],b]
        tris.append(tri)

    tris = np.asarray(tris)
    normals = np.zeros_like(p)
    face_norm = np.cross(p[tris[:,1]]-p[tris[:,0]], p[tris[:,2]]-p[tris[:,0]])
    for k in range(3):
        np.add.at(normals,tris[:,k],face_norm)
    normals /= np.maximum(np.linalg.norm(normals,axis=1,keepdims=True),1e-12)
    normals[start:] = read(body_attrs['NORMAL'])[old_ring]

    # Sample the actual Hunyuan wrist to match the material at the join.
    uv = read(body_attrs['TEXCOORD_0'])[old_ring]
    material = g['materials'][prim['material']]['pbrMetallicRoughness']
    def sample(texture):
        image = g['images'][g['textures'][material[texture]['index']]['source']]
        view = g['bufferViews'][image['bufferView']]
        offset = view.get('byteOffset',0)
        pixels = np.asarray(Image.open(BytesIO(data[offset:offset+view['byteLength']])).convert('RGB'))
        h,w = pixels.shape[:2]
        return pixels[np.clip((uv[:,1]*h).astype(int),0,h-1),np.clip((uv[:,0]*w).astype(int),0,w-1)]/255
    edge_colors = sample('baseColorTexture')
    base = np.median(edge_colors,axis=0)
    colors = np.clip(base * skin_colors()[used]/[255.,217.,187.],0,1)
    colors = np.vstack((colors,edge_colors))
    linear = np.where(colors<=.04045,colors/12.92,((colors+.055)/1.055)**2.4)
    mr = np.median(sample('metallicRoughnessTexture'),axis=0)
    g['materials'].append(dict(name='Hunyuan wrist skin',pbrMetallicRoughness=dict(
        metallicFactor=float(mr[2]),roughnessFactor=float(mr[1]))))
    lookup = [bone_names.index(str(n)) if str(n) in bone_names else bone_names.index('RForearm')
              for n in HAND['bones']]
    graft_joints = np.asarray(lookup)[HAND['indices'][used]]
    g['meshes'][0]['primitives'].append(dict(material=len(g['materials'])-1,
        indices=attribute(tris.ravel(),'SCALAR','<u4',5125), attributes=dict(
            POSITION=attribute(p,'VEC3',bounds=True),NORMAL=attribute(normals,'VEC3'),
            COLOR_0=attribute(linear,'VEC3'),
            JOINTS_0=attribute(np.vstack((graft_joints,joints[old_ring])),'VEC4','u1',5121),
            WEIGHTS_0=attribute(np.vstack((HAND['weights'][used],weights[old_ring])),'VEC4'))))
