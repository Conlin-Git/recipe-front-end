"""Parametric surfaces fitted to the front, side and rear summer-uniform references."""
import numpy as np
from anime_head import grid_faces


def smooth(t):
    t=np.clip(t,0.,1.)
    return t*t*(3-2*t)


def rings(rows, columns=97):
    return np.meshgrid(np.linspace(-np.pi,np.pi,columns),np.linspace(0.,1.,rows))


def closed_surface(points, colors):
    rows,cols,_=points.shape
    indices=np.arange(cols-1)
    n=rows*cols
    caps=[]
    for row in (0,rows-1):
        k=row*cols+indices
        center=n+int(row!=0)
        cap=np.column_stack((k,k+1,np.full(len(k),center)))
        caps.append(cap[:,::-1] if row else cap)
    ends=points[[0,-1],:-1].mean(axis=1)
    shades=colors[[0,-1],:-1].mean(axis=1)
    return (np.vstack((points.reshape(-1,3),ends)),np.vstack([grid_faces(rows,cols),*caps]),
            np.vstack((colors.reshape(-1,3),shades)))


def neck_mesh():
    a,t=rings(16)
    y=97+38*t
    radius=np.interp(t,[0,.30,.68,1],[12.5,11.7,11.5,17.5])
    x=146+1.5*t+radius*np.sin(a)
    z=2-2*t+(radius*.9)*np.cos(a)
    shaded=(1-smooth((y-105)/16))*(.45+.55*np.cos(a)**2)
    color=np.array([250,210,184])-shaded[...,None]*[8,22,24]
    return closed_surface(np.stack((x,y,z),axis=-1),color)


BODICE_LEVELS=[119,124,133,142,153,170,190,211,231,249,262,267,275,277]

def bodice_radii(y):
    width=np.interp(y,BODICE_LEVELS,[14,22,35,43,46,44,41,37,36,40,42,39.5,40.2,38])
    depth=np.interp(y,BODICE_LEVELS,[12,17,22,27,31,33,30,25,24,28,31,30,30,28])
    return width,depth


def collar_leaf(sign):
    u,t=np.meshgrid(np.linspace(0,1,51),np.linspace(0,1,12))
    # Each folded leaf points down over the white shirt insert. Its outside
    # edge turns behind the neck and tapers into the back collar.
    a=sign*(.055+u*2.96)
    top=119+1.0*np.cos(a)
    hem=np.interp(u,[0,.13,.26,.44,.60,1],[130,145.5,132,129,126,125])
    y=top+(hem-top)*t
    width,depth=bodice_radii(y)
    fold=.75+1.15*np.sin(np.pi*t)+.55*t
    x=147+2*(y-119)/158+(width+fold)*np.sin(a)
    z=-2+(depth+fold)*np.cos(a)+2*np.maximum(0,np.cos(a))*np.exp(-((y-171)/17)**2)
    color=np.zeros((*t.shape,3))+[249,246,233]
    color-=np.exp(-((t-.965)/.065)**2)[...,None]*[17,20,21]
    points=np.stack((x,y,z),axis=-1)
    faces=grid_faces(*t.shape)
    return points.reshape(-1,3),faces if sign>0 else faces[:,::-1],color.reshape(-1,3)


def vest_mesh():
    a,t=rings(108,161)
    f=np.cos(a)
    # Collar-to-hem sections follow the side drawing: chest, nipped waist
    # and a slightly loosened ribbed waistband over the top of the skirt.
    y=119+158*t
    rx,rz=bodice_radii(y)
    # Slight diagonal bunching at the hip. Each fold affects the silhouette
    # as well as its colour, including the reverse and oblique views.
    def fold(level,tilt,amplitude,width):
        d=(y-level-tilt*np.sin(a)-2.8*np.cos(2*a))/width
        return amplitude*d*np.exp(-d*d)
    folds=fold(207,13,2.2,5)+fold(236,-8,3.1,4)+fold(252,6,3.0,4)+fold(264,3,2.6,2.2)
    rx+=folds
    rz+=folds
    x=147+2*t+rx*np.sin(a)
    z=-2+rz*f+2.0*np.maximum(0,f)*np.exp(-((y-171)/17)**2)
    y+=2.2*np.sin(a)*t**4
    # The borders of the V are physically raised; the two collar leaves
    # sit inside the V with a narrow white placket below them.
    neckline=123+35*np.maximum(0,1-np.abs(a)/.93)+5*np.maximum(0,-f)**3
    delta=y-neckline
    rib=np.exp(-((delta-2.0)/1.65)**2)
    x+=.95*rib*np.sin(a); z+=.95*rib*f
    color=np.zeros((*t.shape,3))+[192,159,137]
    color+=(folds*.019)[...,None]*[104,91,84]
    band=smooth((y-265)/2)
    color+=band[...,None]*(np.cos(91*a)[...,None]*[2.7,2.2,2.1]-[5,5,4])
    color-=np.exp(-((delta-1.6)/1.2)**2)[...,None]*[47,43,34]
    color-=np.exp(-((delta-4.0)/.75)**2)[...,None]*[18,18,17]
    shirt=np.zeros_like(color)+[247,244,229]
    leaf=135+11*(1-np.abs(a)/.78)
    line=np.exp(-((y-leaf)/.95)**2)*(abs(a)<.80)
    shirt-=line[...,None]*[37,42,38]
    shirt-=(np.exp(-(a/.025)**2)*smooth((y-133)/7))[...,None]*[21,23,23]
    white=smooth(-delta/.8)
    color=color*(1-white[...,None])+shirt*white[...,None]
    return closed_surface(np.stack((x,y,z),axis=-1),color)


def crest_mesh():
    # School crest over the wearer's left chest: enamel edge, gold stitch
    # and a small stitched motif. Conform the patch to the chest.
    u,v=np.meshgrid(np.linspace(-1,1,25),np.linspace(0,1,31))
    w=np.interp(v,[0,.13,.52,.80,1],[.64,.99,.86,.52,.04])
    a=.56+.155*u*w
    y=159+12*v
    x=147.6+44.9*np.sin(a)
    z=-1.5+34.2*np.cos(a)+2*np.exp(-((y-171)/17)**2)*np.cos(a)
    edge=np.maximum(abs(u),abs(v-.5)*2)
    gold=(edge>.77)&(edge<.92)
    mark=(abs(abs(u)-(.10+.7*abs(v-.55)))<.10)&(v>.25)&(v<.77)
    color=np.zeros((*u.shape,3))+[146,69,41]
    color[gold|mark]=[224,175,96]
    return np.stack((x,y,z),axis=-1).reshape(-1,3),grid_faces(*u.shape),color.reshape(-1,3)


def leg_path(side,y):
    front=side=='R'
    heights=[294,328,365,412,438,469,505,543,550]
    cx=np.interp(y,heights,[131,130,132,137,137,139,141,143,143] if front else
                            [167,167,167,165,164,163,161,160,160])
    cz=np.interp(y,heights,[6,9,12,18,14,12,17,22,22] if front else
                            [-7,-9,-11,-4,-11,-22,-32,-40,-40])
    return cx,cz


def leg_mesh(side):
    a,t=rings(79)
    y=294+182*t
    cx,cz=leg_path(side,y)
    levels=[294,317,333,351,383,405,414,426,444,466,488,510,545]
    w=np.interp(y,levels,[13,18.2,19,18.6,15.4,12.9,12.8,11.9,13.8,15,12.5,9.3,8])
    d=np.interp(y,levels,[15,21,21.3,20,17,13.4,14,12.3,14.5,16,13,10.3,9])
    # The planted thigh passes behind an inset front pleat. Keep the hidden
    # upper section within the lining, blending out across the moving hem.
    under_skirt=1-smooth((y-324)/17)
    d*=1-.24*under_skirt
    w*=1-.10*under_skirt
    cz*=1-.52*under_skirt
    # Taper the hidden end into the sock so bent knees never expose a skin island.
    reduction=1-.25*smooth((y-439)/22)
    w*=reduction; d*=reduction
    patella=np.exp(-((y-414)/8)**2)*np.maximum(np.cos(a),0)**5
    z=cz+d*np.cos(a)+1.6*patella
    color=np.zeros((*y.shape,3))+[245,207,178]
    color-=patella[...,None]*[2,9,8]
    return closed_surface(np.stack((cx+w*np.sin(a),y,z),axis=-1),color)


def sock_mesh(side):
    a,t=rings(75)
    top=454 if side=='R' else 442
    y=top+((562 if side=='R' else 558)-top)*t
    cx,cz=leg_path(side,y)
    w=np.interp(t,[0,.025,.055,.09,.22,.46,.61,.74,.86,1],
                   [15.5,16.1,16,14.9,16.4,16,15,14,13.3,9.8])
    fold=np.zeros_like(y)
    for h,tilt,strength,thickness in [(.46,.044,1.1,.065),(.62,-.055,2.4,.045),
               (.74,.055,3,.043),(.85,-.057,3.1,.040),(.94,.018,2.2,.035)]:
        pos=(t-h-tilt*np.sin(a)-.02*np.cos(2*a))/thickness
        fold+=strength*np.exp(-pos**2)*(1+.25*np.cos(a+6*h))
    r=w+fold
    x=cx+r*np.sin(a); z=cz+(r*.96)*np.cos(a)
    y-=2.6*np.cos(a-.5)*(1-t)**5
    shade=1+.016*fold-.065*np.exp(-((t-.061)/.01)**2)
    color=shade[...,None]*[238,236,223]
    return closed_surface(np.stack((x,y,z),axis=-1),color)


def shoe_mesh(side):
    # Sweep closed transverse sections along the foot rather than extruding
    # the ankle down to the sole. The instep falls into a shallow toe box.
    a,t=rings(77)
    cx,cz=leg_path(side,545)
    z=cz-17+t*66
    levels=[0,.025,.075,.16,.28,.41,.53,.64,.77,.89,.96,.99,1]
    width=np.interp(t,levels,[1,6.4,9.2,11.5,12.2,13,13.6,14.2,14,12,8.5,4.5,.9])
    top=np.interp(t,levels,[575,563,556,554,555,555,558,565,570,573,575,577,579])
    bottom=588-3.4*smooth((t-.29)/.09)*(1-smooth((t-.52)/.18))-2.1*smooth((t-.83)/.17)
    # A rounded rectangular cross-section gives the welt a crisp edge.
    u=np.sin(a); v=np.cos(a)
    x=cx+width*np.sign(u)*abs(u)**.76
    y=(bottom+top)/2-(bottom-top)/2*np.sign(v)*abs(v)**.60
    if side=='L':y-=3.4*(1-t)
    height=bottom-y
    upper=smooth((height-3.2)/1)
    strap=np.exp(-((t-.53-.026*np.sin(a)**2)/.068)**6)*smooth((v+.22)/.42)
    x+=(.80*strap)*u; y-=.88*strap*np.maximum(v,0)
    leather=np.zeros((*t.shape,3))+[92,60,51]
    leather+=strap[...,None]*[13,9,7]
    apron=np.exp(-((abs(u)-(.77-.28*smooth((t-.78)/.17)))/.045)**2)
    leather-=(apron*smooth((t-.56)/.055)*(1-smooth((t-.88)/.09))*smooth((v-.12)/.22))[...,None]*[19,15,12]
    color=leather*upper[...,None]+np.array([60,44,39])*(1-upper[...,None])
    points,faces,colors=closed_surface(np.stack((x,y,z),axis=-1),color)
    return points,faces,colors
