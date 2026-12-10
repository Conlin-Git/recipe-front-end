"""Bind the selected Hunyuan V3.6 mesh for the interactive viewer.

Prepare the input with gltfpack -si 0.07 -sp -noq, then run
python rig_hunyuan.py simplified.glb output.glb (requires NumPy and Pillow).
All landmarks are in the exported mesh's original Y-up coordinates.
"""

import argparse
import json
import struct
from pathlib import Path

import numpy as np

from hunyuan_hand import WRIST, FRAME, DIGITS, INDEX_PAD, fit_hand, hand_landmarks, unit


def smooth(lo, hi, value):
    t = np.clip((value - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def turn(axis, radians):
    return np.r_[np.asarray(axis) * np.sin(radians / 2), np.cos(radians / 2)]


def rotate(q, v):
    return v + 2 * np.cross(q[:3], np.cross(q[:3], v) + q[3] * v)


def between(a, b):
    a = a / np.linalg.norm(a)
    b = b / np.linalg.norm(b)
    q = np.r_[np.cross(a, b), 1 + np.dot(a, b)]
    return q / np.linalg.norm(q)


def compose(q,r):
    return np.r_[q[3]*r[:3]+r[3]*q[:3]+np.cross(q[:3],r[:3]), q[3]*r[3]-np.dot(q[:3],r[:3])]


def inverse(q):
    return q * [-1,-1,-1,1]


def finger_rotations(pos, peace, charge, release, palm_rotation):
    rotations = {}
    # Each finger curls around its own knuckle towards the palm.
    for digit,angles in [('Index',(37,54,28)), ('Middle',(62,80,48)),
                         ('Ring',(66,84,49)), ('Little',(70,82,45))]:
        for seg,angle in enumerate(angles,1):
            name = f'R{digit}{seg}'
            direction = pos[f'R{digit}2']-pos[f'R{digit}1']
            axis = unit(np.cross(direction,-FRAME[:,2]))
            if peace and digit in ('Index','Middle'):
                angle = 4
            elif digit=='Index':
                angle += 10*charge+release*(28 if seg==1 else 15)
            else:
                angle += 5*charge+4*release
            q = turn(axis,np.radians(angle))
            if seg==1 and peace and digit in ('Index','Middle'):
                q = compose(turn(FRAME[:,2],np.radians(11 if digit=='Index' else -11)),q)
            rotations[name] = q
    rest = pos['RThumbTip']-pos['RThumb1']
    aim = FRAME @ (np.array([2.,18.,-11.]) if not peace else np.array([-4.,14.,-14.]))
    aim = (1-release)*unit(aim)+release*rotate(inverse(palm_rotation),unit(np.array([.14,.98,.06])))
    rotations['RThumb1'] = between(rest,aim)
    for seg in (2,3):
        rotations[f'RThumb{seg}'] = turn(FRAME[:,0],np.radians((4+9*charge)*(1-release)))
    if not peace and release<1:
        # Bring the index pad to the visible lower rim. Solve in wrist space,
        # so the pads stay together while the forearm changes direction.
        thumb = pos['RThumbTip'] - pos['RThumb3']
        for j in (3,2,1):
            name = f'RThumb{j}'
            parent = f'RThumb{j-1}' if j>1 else 'RHand'
            thumb = rotate(rotations[name],thumb) + pos[name] - pos[parent]
        target = thumb + rotate(inverse(palm_rotation),np.array([-.007,.0035,.005]))
        names = ['RIndex1','RIndex2','RIndex3']
        seed = [rotations[k].copy() for k in names]
        for _ in range(5):
            for j in (2,1,0):
                root = pos[names[0]]-pos['RHand']
                orientation = np.array([0.,0.,0.,1.])
                for i,name in enumerate(names):
                    if i==j:
                        pivot, parent_q = root, orientation
                    orientation = compose(orientation,rotations[name])
                    end = pos[names[i+1]] if i<2 else INDEX_PAD
                    root = root + rotate(orientation,end-pos[name])
                correction = between(rotate(inverse(parent_q),root-pivot),
                                     rotate(inverse(parent_q),target-pivot))
                rotations[names[j]] = compose(correction,rotations[names[j]])
        for name,rest in zip(names,seed):
            rotations[name] = unit((1-release)*rotations[name]+release*rest)
    return rotations


def bind(source, destination):
    with source.open('rb') as f:
        f.seek(12)
        length, _ = struct.unpack('<II', f.read(8))
        g = json.loads(f.read(length))
        f.read(8)
        data = bytearray(f.read())

    def attribute(values, shape, dtype='<f4', component=5126, bounds=False):
        a = np.asarray(values, dtype=dtype)
        data.extend(bytes(-len(data) % 4))
        desc = dict(buffer=0, byteOffset=len(data), byteLength=a.nbytes)
        data.extend(a.tobytes())
        g['bufferViews'].append(desc)
        acc = dict(bufferView=len(g['bufferViews']) - 1, type=shape,
                   componentType=component, count=len(a))
        if bounds:
            acc.update(min=np.atleast_1d(a.min(0)).tolist(), max=np.atleast_1d(a.max(0)).tolist())
        g['accessors'].append(acc)
        return len(g['accessors']) - 1

    roots = g['scenes'][g.get('scene', 0)]['nodes']
    mesh_node = g['nodes'][roots[0]]
    attrs = g['meshes'][mesh_node['mesh']]['primitives'][0]['attributes']
    acc = g['accessors'][attrs['POSITION']]
    view = g['bufferViews'][acc['bufferView']]
    vertices = np.ndarray((acc['count'], 3), '<f4', buffer=data,
                          offset=view.get('byteOffset', 0) + acc.get('byteOffset', 0),
                          strides=(view.get('byteStride', 12), 4)).copy()
    landmarks = {
        'Hips': (None, [0, .63, 0]), 'Chest': ('Hips', [0, .72, -.013]),
        'Head': ('Chest', [-.006, .946, -.02]),
        'RUpperArm': ('Chest', [-.068, .905, -.013]),
        'RForearm': ('RUpperArm', [-.126, .763, -.008]),
        'RHand': ('RForearm', WRIST),
    }
    landmarks.update(hand_landmarks())
    pos = {k: np.array(p) for k, (_, p) in landmarks.items()}
    nodes = {}
    inverses = []
    for name, (parent, _) in landmarks.items():
        nodes[name] = len(g['nodes'])
        g['nodes'].append(dict(name=name, translation=(pos[name] - (pos[parent] if parent else 0)).tolist()))
        if parent:
            g['nodes'][nodes[parent]].setdefault('children', []).append(nodes[name])
        else:
            roots.append(nodes[name])
        m = np.eye(4)
        m[:3, 3] = -pos[name]
        inverses.append(m.T.flatten())

    x, y, _ = vertices.T
    # The raised forearm runs beside the head. Bound the head and shoulder
    # regions separately so turning the head cannot pull the peace-sign hand.
    head = smooth(.929, .956, y) * smooth(-.162, -.118, x)
    edge = np.interp(y, [.735, .77, .815, .86, .907, .938],
                     [-.107, -.079, -.063, -.055, -.061, -.106])
    min_y = np.interp(x, [-.29, -.155, -.13, -.08, -.04], [.79, .746, .733, .762, .85])
    arm = (1 - smooth(edge - .019, edge + .018, x)) * smooth(min_y - .012, min_y + .007, y)
    arm *= 1 - smooth(.945, .963, y)
    upper_dir = pos['RForearm'] - pos['RUpperArm']
    fore_dir = pos['RHand'] - pos['RForearm']
    # A plane through the elbow bisects the incoming and outgoing segments.
    def along(name, axis):
        return np.sum((vertices - pos[name]) * (axis / np.linalg.norm(axis)), axis=1)
    elbow_axis = upper_dir / np.linalg.norm(upper_dir) + fore_dir / np.linalg.norm(fore_dir)
    fore = smooth(-.020, .020, along('RForearm', elbow_axis))
    hand = smooth(-.014, .014, along('RHand', fore_dir))
    chest = smooth(.626, .774, y)
    body = (1 - head) * (1 - arm)
    limb = (1 - head) * arm
    weights = np.array([body*(1-chest), body*chest, head, limb*(1-fore),
                        limb*fore*(1-hand), limb*fore*hand]).T
    joint_ids = np.argsort(-weights, axis=1)[:, :4]
    weights = np.take_along_axis(weights, joint_ids, axis=1)
    weights /= weights.sum(axis=1, keepdims=True)
    attrs['JOINTS_0'] = attribute(joint_ids, 'VEC4', 'u1', 5121)
    attrs['WEIGHTS_0'] = attribute(weights, 'VEC4')
    g['skins'] = [dict(joints=list(nodes.values()), skeleton=nodes['Hips'],
                       inverseBindMatrices=attribute(inverses, 'MAT4'))]
    fit_hand(g, data, attribute, vertices, attrs, joint_ids, weights, list(landmarks))
    mesh_node.update(skin=0, name='Mikoto_Hunyuan')

    # A separate, closed metal token follows the hand and then a ballistic arc.
    ring = np.arange(32) * 2 * np.pi / 32
    ring_xy = np.stack([.013*np.cos(ring), .013*np.sin(ring)], axis=1)
    coin_positions, normals, indices = [], [], []
    for side in (-1, 1):
        start = len(coin_positions)
        coin_positions.append([0, 0, side*.0012])
        coin_positions.extend([*xy, side*.0012] for xy in ring_xy)
        normals.extend([[0, 0, side]] * 33)
        for i in range(32):
            tri = [start, start+1+i, start+1+(i+1)%32]
            indices.extend(tri if side == 1 else tri[::-1])
    start = len(coin_positions)
    for xy in ring_xy:
        for side in (-1, 1):
            coin_positions.append([*xy, side*.0012])
            normals.append([*(xy/.013), 0])
    for i in range(32):
        a, b = start+2*i, start+2*((i+1)%32)
        indices.extend([a,b,b+1,a,b+1,a+1])
    stamp = (Path(__file__).resolve().parents[3]/'public/misaka/layers/coin.png').read_bytes()
    data.extend(bytes(-len(data)%4))
    g['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=len(stamp)))
    data.extend(stamp)
    g['images'].append(dict(mimeType='image/png',bufferView=len(g['bufferViews'])-1))
    g['textures'].append(dict(source=len(g['images'])-1))
    g['materials'].append(dict(name='Silver arcade token', pbrMetallicRoughness=dict(
        baseColorTexture=dict(index=len(g['textures'])-1),baseColorFactor=[.78,.80,.82,1],metallicFactor=.27,roughnessFactor=.57)))
    coin_uv = np.asarray(coin_positions)[:,:2] * [ .49/.013, -.49/.013 ] + .5
    g['meshes'].append(dict(primitives=[dict(
        attributes=dict(POSITION=attribute(coin_positions,'VEC3',bounds=True),
                        NORMAL=attribute(normals,'VEC3'), TEXCOORD_0=attribute(coin_uv,'VEC2')),
        indices=attribute(indices,'SCALAR','<u2',5123), material=len(g['materials'])-1)]))
    coin = len(g['nodes'])
    g['nodes'].append(dict(name='Arcade_Token', mesh=len(g['meshes'])-1, translation=pos['RThumbTip'].tolist()))
    roots.append(coin)
    g['animations'] = []
    for clip, duration in [('Portrait_Peace',2.76), ('Idle_Toss',2.76), ('Railgun',1.)]:
        times = np.linspace(0, duration, round(duration*40)+1)
        source_time = attribute(times,'SCALAR',bounds=True)
        anim = dict(name=clip, channels=[], samplers=[])
        def track(node, path, values):
            kind = 'VEC4' if path == 'rotation' else 'VEC3'
            chan = len(anim['samplers'])
            anim['samplers'].append(dict(input=source_time, output=attribute(values,kind), interpolation='LINEAR'))
            anim['channels'].append(dict(sampler=chan,target=dict(node=node,path=path)))

        rotations = {k: [] for k in ['Chest','Head','RUpperArm','RForearm','RHand']}
        for digit in DIGITS:
            for segment in range(1,4):
                rotations[f'R{digit}{segment}'] = []
        coins, spins, sizes = [], [], []
        for t in times:
            wave = np.sin(2*np.pi*t/duration)
            reach = smooth(0,.19,t)*(1-smooth(.66,1.,t)) if clip == 'Railgun' else 0
            toss = np.clip((t-.52)/.94,0,1) if clip == 'Idle_Toss' else 0
            flick = np.sin(np.pi*np.clip((t-.36)/.29,0,1)) if clip == 'Idle_Toss' else 0
            chest_q = turn([0,1,0], .013*wave+.10*reach)
            upper_q = between(upper_dir, (1-reach)*upper_dir+reach*np.array([-.08,.008,.132]))
            fore_world = between(fore_dir, (1-reach)*fore_dir+reach*np.array([-.066,.018,.103]))
            # Compute elbow rotation in the rotated upper arm's coordinates.
            target = rotate(fore_world,fore_dir)
            fore_q = between(fore_dir, rotate(upper_q*np.array([-1,-1,-1,1]),target))
            charge = smooth(0,.095,t)*(1-smooth(.115,.185,t)) if clip=='Railgun' else 0
            release = (smooth(.112,.194,t)*(1-smooth(.64,.86,t)) if clip=='Railgun'
                       else np.sin(np.pi*np.clip((t-.43)/.21,0,1)) if clip=='Idle_Toss' else 0)
            # Rotate the wrist independently of the straightening elbow. At release
            # the thumb side is upright and the folded fingers remain in profile.
            hand_world = compose(turn([0,0,1], .66*reach-.16*charge),
                                 turn(FRAME[:,1], -.48*reach+.22*charge))
            hand_q = compose(inverse(fore_world),hand_world)
            hand_q = compose(hand_q,turn([0,0,1],-.16*flick))
            digit_pose = finger_rotations(pos, clip=='Portrait_Peace', charge, release,
                                         compose(chest_q,compose(fore_world,hand_q)))
            for name,q in zip(('Chest','Head','RUpperArm','RForearm','RHand'),
                              (chest_q,turn([0,1,0],-.025*wave),upper_q,fore_q,hand_q)):
                rotations[name].append(q)
            for name,q in digit_pose.items():
                rotations[name].append(q)
            # Bind the token to the animated skin at the thumb pad.
            tip = pos['RThumbTip'] - pos['RThumb3']
            for i in (3,2,1):
                name = f'RThumb{i}'
                tip = rotate(digit_pose[name],tip)+pos[name]-pos[landmarks[name][0]]
            tip = rotate(hand_q,tip)
            tip = rotate(fore_q,fore_dir+tip)
            tip = rotate(upper_q,upper_dir+tip)
            tip = pos['Chest']+rotate(chest_q,pos['RUpperArm']-pos['Chest']+tip)
            tilt = -.30*(1-release)
            rise = .013*np.cos(tilt)+.0012*abs(np.sin(tilt))
            flight = smooth(.20,.37,t) if clip=='Railgun' else 0
            coins.append(tip + [0,rise+.19*4*toss*(1-toss),0] + np.array([-.22,.13,.65])*flight*(1-smooth(.72,.79,t)))
            spins.append(turn([1,0,0],tilt+4*np.pi*(toss+flight)))
            scale = 1.
            if clip=='Portrait_Peace':
                scale = 0.
            if clip=='Railgun' and t>=.20:
                scale = 1-smooth(.32,.36,t)+smooth(.79,.91,t)
            sizes.append([scale]*3)
        for name, values in rotations.items():
            track(nodes[name],'rotation',values)
        track(coin,'translation',coins)
        track(coin,'rotation',spins)
        track(coin,'scale',sizes)
        g['animations'].append(anim)

    g['asset']['extras'] = dict(source='Tencent Hunyuan 3D V3.6', visualReference='Misaka Mikoto by Usman Hayat')
    g['buffers'][0]['byteLength'] = len(data)
    doc = json.dumps(g,separators=(',',':')).encode()
    doc += b' ' * (-len(doc)%4)
    data.extend(bytes(-len(data)%4))
    with destination.open('wb') as f:
        f.write(struct.pack('<4sIIII',b'glTF',2,28+len(doc)+len(data),len(doc),0x4e4f534a))
        f.write(doc)
        f.write(struct.pack('<I4s',len(data),b'BIN\0'))
        f.write(data)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('destination',type=Path)
    args = parser.parse_args()
    bind(args.source,args.destination)
