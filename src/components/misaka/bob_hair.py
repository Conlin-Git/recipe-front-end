"""Swept chestnut bob with a common crown, pointed fringe and separate temple locks."""
import numpy as np

from anime_head import grid_faces, pose

# Valleys along the hairline and the tip of the lock between consecutive valleys.
# The short front sections open over the eyes; the rear ends brush the collar.
SPLITS = np.array([-3.142,-2.76,-2.29,-1.92,-1.58,-1.31,-1.01,-.76,-.50,
                   -.19,.12,.36,.62,.88,1.16,1.43,1.77,2.13,2.54,2.90,3.142])
VALLEYS = [96,104,98,96,77,69,60,53,51,49,38,35,39,54,72,87,100,94,99,101,96]
TIPS = [110,119,111,116,91,96,77,68,62,65,58,47,62,75,99,109,120,110,116,111]


def envelope(y):
    levels = [16,17,19,23,29,38,49,62,75,88,101,111,120,126]
    width = np.interp(y,levels,[0,10,17,25,33,40,44,45.5,45,43,41.5,40,40.5,41.5])
    depth = np.interp(y,levels,[0,11,18,26,35,42,46,48,48,46,43.5,41,39,38])
    return width, depth


def sweep(angle, t):
    # Side part above her left brow; locks arc away from it as they descend.
    part = .37
    front = np.maximum(0,np.cos(angle))
    flow = np.sin(angle-part)
    return (angle + .36*(1-t)*np.cos(angle)
            + (.19*flow-.07*front)*t**2 + .10*np.sin(3*angle+.4)*t**3)


def hair_point(theta, y, lift=0):
    width, depth = envelope(y)
    # Off-centre crown and wind-swept, alternating lower locks.
    crown = np.clip((52-y)/36,0,1)**1.6
    ends = np.clip((y-74)/43,0,1)**2
    ripple = 2.3*ends*np.sin(4*theta+.6)
    x = 7*crown + (width+lift+ripple)*np.sin(theta) - 1.8*ends
    z = (depth+lift+ripple)*np.cos(theta) - 2 + 5*crown - 3*ends
    return np.stack((x,y,z),axis=-1)


def bob_mesh():
    # Sample every lock on its own interval, keeping the shared boundaries.
    steps = 16
    angles = np.r_[np.concatenate([np.linspace(a,b,steps,endpoint=False)
                           for a,b in zip(SPLITS[:-1],SPLITS[1:])]),SPLITS[-1]]
    a,t = np.meshgrid(angles,np.linspace(0,1,43))
    group = np.clip(np.searchsorted(SPLITS,a,side='right')-1,0,len(TIPS)-1)
    u = np.clip((a-SPLITS[group])/(SPLITS[group+1]-SPLITS[group]),0,1)
    tip_at = .57+.15*np.sin(group*1.9)
    tip = np.where(u<tip_at,u/tip_at,(1-u)/(1-tip_at))
    valleys=np.asarray(VALLEYS)
    edge=(1-u)*valleys[group]+u*valleys[group+1]
    end=edge+(np.asarray(TIPS)[group]-edge)*tip**.78
    end+=8*np.clip(-np.cos(a)+.27,0,1)
    # Little secondary points break up the nape silhouette without cutting
    # holes between layers. The root of each tuft remains continuous.
    nape=np.clip((-np.cos(a)+.28)*1.4,0,1)
    end+=nape*(3.8*np.exp(-((u-.24)/.11)**2)-2.1*np.exp(-((u-.38)/.10)**2))
    y=16+(end-16)*t
    theta=sweep(a,t) + .14*t**4*np.sin(a*4+.7)
    fullness=(1-np.cos(2*np.pi*u))*.5
    lift=(.8*fullness+1.6*t**5*tip)*np.minimum(1,(y-16)/18)
    outer=hair_point(theta,y,lift)
    # Tuck the underside back into the hair mass; its colour reads as the
    # shadow between the outer locks and neck when viewed from below.
    inside=outer.copy()
    inside[...,[0,2]]*=.96
    inside[...,1]=16+(y-16)*.984
    outer_faces=grid_faces(*a.shape)
    count=a.size
    cols=a.shape[1]
    last=np.arange(count-cols,count-1)
    rim=np.vstack((np.stack((last,last+count,last+1),axis=1),
                   np.stack((last+1,last+count,last+1+count),axis=1)))
    faces=np.vstack((outer_faces,outer_faces[:,::-1]+count,rim))
    # Pigment follows the part and each lock; the broken highlight sits at a
    # common height across the crown, separate from the darker tapered ends.
    groove=np.exp(-((u-.035)/.085)**2)+np.exp(-((u-.99)/.07)**2)
    groove*=np.clip((y-25)/40,0,1)
    # Broad warm planes and fine tapered ink under overlapping hair clumps.
    # Bake the cel colours so a moving light cannot turn each lock into a tube.
    light_side = .5+.5*np.cos(theta+.68)
    underside = np.clip((y-52-9*np.sin(theta*2))/48,0,1)
    shade = .91+.09*light_side-.11*underside+.022*fullness-.20*groove
    root = np.clip((50-y)/32,0,1)
    shade += .05*root
    streak = np.clip(1-abs(y-39-3*np.sin(theta*3))/(1.8+1.8*fullness),0,1)
    glint = streak**.65 * np.clip((fullness-.12)/.72,0,1)
    fibre=np.exp(-((u-.77-.055*np.sin(t*4))/.065)**2)
    shade-=.047*fibre*np.clip((y-49)/29,0,1)
    colors=np.array([152,94,72])*shade[...,None]+glint[...,None]*[15,13,10]
    points=np.concatenate((outer.reshape(-1,3),inside.reshape(-1,3)))
    painted=np.concatenate((colors.reshape(-1,3),(colors*.70).reshape(-1,3)))
    return pose(points),faces,painted


def temple_lock(root, bend, tip, start, end, width, flick=0):
    """A tapered oval section peels off the cap, exposing a curved pointed end."""
    t,section=np.meshgrid(np.linspace(0,1,29),np.linspace(-np.pi,np.pi,17),indexing='ij')
    y=start+(end-start)*t
    theta=(1-t)**2*root+2*(1-t)*t*bend+t**2*tip
    taper=np.sin(np.pi*t)**.65
    theta+=width*taper*np.sin(section)
    lift=-1.8+4*np.sin(np.pi*t)+(6+flick)*t**3+2*taper*np.cos(section)
    pts=hair_point(theta,y,lift)
    shade=.82+.12*np.cos(section)+.06*np.sin(np.pi*t)
    shade-=.11*np.exp(-((np.sin(section)-.85)/.13)**2)*taper
    colors=shade[...,None]*np.array([145,88,65])
    return pose(pts.reshape(-1,3)),grid_faces(*t.shape),colors.reshape(-1,3)


def clip_flower(angle, y, size):
    # Two small ivory flowers on the character's right temple, sitting flush
    # with the curved hair. The centre and the petals share a watertight rim.
    ring, r=np.meshgrid(np.linspace(0,2*np.pi,61),[.0,.27,.48,.78,1.,.92,.0],indexing='xy')
    scallop=.79+.21*np.cos(5*ring+.3)
    arc=angle+size*r*scallop*np.cos(ring)/43
    height=y+size*r*scallop*np.sin(ring)
    lift=np.broadcast_to(np.array([4.7,4.8,4.2,4.1,3.7,2.5,2.4])[:,None],r.shape)
    pts=hair_point(arc,height,lift)
    colors=np.broadcast_to(np.array([[244,196,86],[245,201,96],[254,247,227],
                                      [255,250,239],[231,223,218],[173,158,158],[173,158,158]])[:,None,:],
                                      (*r.shape,3))
    # Radius grows outwards in the local tangent plane; reverse for the petal face.
    return pose(pts.reshape(-1,3)),grid_faces(*r.shape)[:,::-1],colors.reshape(-1,3)


def swept_fringe(root, bow, tip, start_y, end_y, width):
    """A curved leaf-shaped bang, with a broad painted plane and a thin shaded edge."""
    t, phi = np.meshgrid(np.linspace(0,1,33),np.linspace(-np.pi,np.pi,25),indexing='ij')
    bend = (1-t)**2*root + 2*t*(1-t)*bow + t**2*tip
    spread = np.sin(np.pi*t**.82)**.83
    across = np.sin(phi)
    angle = bend + width*spread*across
    height = start_y + (end_y-start_y)*t + 2.2*spread*across
    depth = -2.2 + 5.5*spread - 1.6*t**4 + 1.8*spread*np.cos(phi)
    points=hair_point(angle,height,depth)
    # One tapered stroke on the shadow edge, fading back into the crown.
    line = np.exp(-((across-.88)/.14)**2)*np.sin(np.pi*t)**.8
    plane = .96 + .025*np.cos(phi) - .07*across - .16*line - .07*t
    shine = np.exp(-((height-41-2.7*across)/2)**2)*spread*(1-across**2)
    colors = np.array([152,92,68])*plane[...,None] + shine[...,None]*[18,16,13]
    return pose(points.reshape(-1,3)),grid_faces(*t.shape),colors.reshape(-1,3)


def curved_forelock():
    """The long hooked lock crosses the shorter forehead fringe and turns back up."""
    t,phi=np.meshgrid(np.linspace(0,1,51),np.linspace(-np.pi,np.pi,23),indexing='ij')
    control=np.array([[-17,24],[-21,47],[-4,64],[21,60]])
    pos=((1-t)**3)[...,None]*control[0]+(3*t*(1-t)**2)[...,None]*control[1]
    pos+=(3*t*t*(1-t))[...,None]*control[2]+(t**3)[...,None]*control[3]
    tangent=((1-t)**2)[...,None]*(control[1]-control[0])
    tangent+=(2*t*(1-t))[...,None]*(control[2]-control[1])+(t*t)[...,None]*(control[3]-control[2])
    tangent/=np.linalg.norm(tangent,axis=-1)[...,None]
    span=4.7*np.sin(np.pi*t)**.77
    across=span*np.sin(phi)
    x=pos[...,0]-tangent[...,1]*across
    y=pos[...,1]+tangent[...,0]*across
    width,_=envelope(y)
    crown=np.clip((52-y)/36,0,1)**1.6
    lift=-1.8+4.6*np.sin(np.pi*t)**.62+1.45*np.sin(np.pi*t)*np.cos(phi)+1.7*t
    theta=np.arcsin(np.clip((x-7*crown)/(width+lift),-.96,.96))
    pts=hair_point(theta,y,lift)
    shade=.97+.055*np.cos(phi)-.065*np.sin(phi)
    color=shade[...,None]*[148,91,69]
    # The curve is expressed in the image plane rather than in polar section order.
    faces=grid_faces(*t.shape)
    i=25*t.shape[1]+t.shape[1]//2
    flat=pts.reshape(-1,3)
    normal=np.cross(flat[i+t.shape[1]]-flat[i],flat[i+1]-flat[i])
    if normal[2]>0:faces=faces[:,::-1]
    return pose(flat),faces,color.reshape(-1,3)
