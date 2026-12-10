"""Loft body sections along the pose with a single circumferential UV map."""
import numpy as np
from PIL import Image, ImageDraw
from anime_head import grid_faces


def smooth(t):
    t=np.clip(t,0,1)
    return t*t*(3-2*t)


def round_surface(image, density, style, offset):
    base=np.asarray(image)
    active=base[:,:,3]>128
    # Mask layers may contain detached ink below a loafer. Only the connected
    # garment determines the path of the loft.
    mask=Image.fromarray(active.astype('uint8')*255).copy()
    ys,xs=np.nonzero(active)
    seed=len(ys)//2
    ImageDraw.floodfill(mask,(int(xs[seed]),int(ys[seed])),128)
    active=np.asarray(mask)==128
    ys,xs=np.nonzero(active)
    y0,y1=ys.min()/density,ys.max()/density
    left=np.argmax(active,axis=1)/density
    right=(active.shape[1]-1-np.argmax(active[:,::-1],axis=1))/density
    rows=np.flatnonzero(active.any(axis=1))/density
    radius_y0=y0
    radius_y1=y1
    if style=='torso':
        # The hem slopes down at the near hip. Its leftmost tip must not
        # collapse the radius of the entire bottom ring.
        radius_y1=257
        y1=262
    if style=='sock':
        radius_y0=y0+12
        radius_y1=y1-5
        y0-=23  # extend into the skirt even when looking up at the hem
    def interpolate_edges(heights):
        heights=np.clip(heights,radius_y0,radius_y1)
        active_rows=(rows*density).astype(int)
        def filtered(values):
            samples=values[active_rows]
            samples=np.convolve(np.pad(samples,3,mode='edge'),np.ones(7)/7,'valid')
            return np.interp(heights,rows,samples)
        return filtered(left),filtered(right)

    def section(a,t):
        y=y0+t*(y1-y0)
        lo,hi=interpolate_edges(y)
        radius=np.maximum(.8,(hi-lo)*.5)
        cx=(lo+hi)*.5
        if style=='torso':
            levels=[110,119,133,148,165,181,203,222,244,259,270]
            front=np.interp(y,levels,[7,15,23,29,35,35,28,24,27,29,27])
            back=np.interp(y,levels,[9,18,29,34,36,34,29,25,30,32,28])
            mid=np.interp(y,levels,[-3,-3,-4,-5,-5,-3,-1,1,-1,-3,-2])
            y=y + t**7*(2-4*np.sin(a)+1.2*np.cos(2*a))
        elif style=='sock':
            # Inside the skirt the thigh angles in towards its hip. The far
            # thigh would otherwise exit the narrowing cone above the hem.
            hip=smooth((radius_y0-y)/32)
            cx += (149-cx)*.50*hip
            radius *= 1-.37*hip
            levels=[300,340,375,410,429,453,479,507,532,580]
            front=np.interp(y,levels,[18,19,17,14,13,15,15,13,10,8])
            back=np.interp(y,levels,[22,22,19,13,15,19,18,14,11,8])
            front*=1-.28*hip
            back*=1-.28*hip
            mid=offset+np.interp(y,levels,[-3,-3,2,8,7,2,-2,-5,-6,-5])
        elif style=='shoe':
            # Keep the heel under the ankle as the toe extends forwards. The
            # outsole runs the whole length of the shoe and meets a flat cap.
            front=np.interp(t,[0,.22,.45,.72,.91,1],[7,13,28,45,51,49])
            back=np.interp(t,[0,.22,.55,.90,1],[11,17,19,19,17])
            mid=offset-5
            sole_left,sole_right=interpolate_edges(y0+(y1-y0)*.70)
            radius=np.maximum(radius,(sole_right-sole_left)*.45*smooth(t/.5))
        else:
            mid=offset
            front=back=np.minimum(radius,9)
        cosine=np.cos(a)
        z=mid + .5*(front-back) + .5*(front+back)*cosine
        return cx+radius*np.sin(a),y,z

    samples=max(20,round((y1-y0)/2)+1)
    a,t=np.meshgrid(np.linspace(-np.pi,np.pi,73),np.linspace(0,1,samples))
    points=np.stack(section(a,t),axis=-1).reshape(-1,3)
    uv=np.stack((a/(2*np.pi)+.5,t),axis=-1).reshape(-1,2)
    faces=grid_faces(*a.shape)
    # Hide both cut ends, including views below the skirt and the shoe sole.
    caps=[]
    for row in [0,samples-1]:
        ring=np.arange(a.shape[1])+row*a.shape[1]
        middle=len(points)
        points=np.vstack((points,points[ring[:-1]].mean(axis=0)))
        uv=np.vstack((uv,[.5,row/(samples-1)]))
        fan=np.stack((ring[:-1],ring[1:],np.full(len(ring)-1,middle)),axis=1)
        caps.append(fan[:,::-1] if row else fan)

    a,t=np.meshgrid(np.linspace(-np.pi,np.pi,513),np.linspace(0,1,max(96,int((y1-y0)*3))))
    x,y,_=section(a,t)
    sy=np.clip(np.rint(y*density).astype(int),0,base.shape[0]-1)
    sx=np.clip(np.rint(x*density).astype(int),0,base.shape[1]-1)
    ink=base[sy,sx,:3].astype(float)
    opacity=base[sy,sx,3]/255
    if style=='torso':
        cloth=np.array([214,183,164])
        # Remove chestnut pixels left by the source portrait across the collar.
        hair_ink=(ink[...,0]>ink[...,1]*1.28)&(ink[...,1]<154)&(y<129)
        opacity=np.where(hair_ink,0,opacity)
        collar=1-smooth((y-126-12*(1-np.cos(a)))/2.3)
        folds=.045*smooth((y-199)/34)*np.cos(y*.27+.8*np.cos(2*a))
        rib=.035*smooth((y-247)/5)*np.cos(a*95)
        rear=cloth*(1+folds+rib)[...,None]
        rear=rear*(1-collar[...,None])+np.array([239,236,226])*collar[...,None]
    elif style=='sock':
        # Classify the cuff once per source row. Wrinkles below the calf are
        # painted around the sock instead of extending knee ink round the skin.
        pixels=base[:,:,:3].astype(float)
        white=((pixels[:,:,0]-pixels[:,:,2])<33) & active
        fraction=white.sum(1)/np.maximum(1,active.sum(1))
        fraction=np.convolve(np.pad(fraction,3,mode='edge'),np.ones(7)/7,'valid')
        is_sock=smooth((fraction[sy]-.20)/.60)
        cuff_y=rows[np.argmax(fraction[(rows*density).astype(int)]>.63)]
        is_sock=np.where(y<cuff_y-7,0,np.where(y>cuff_y+8,1,is_sock))
        folds=.038*(.5+.5*np.cos(2*a))*(np.cos((y-cuff_y)*.22+2*np.sin(a))**5)
        rear=(np.array([247,211,186])*(1-is_sock[...,None])
              +np.array([232,230,225])*(is_sock*(1+folds))[...,None])
        opacity*=smooth((y-radius_y0)/8)
    elif style=='shoe':
        sole=smooth((t-.77-.11*np.cos(a))/.055)
        heel=.09*np.exp(-((t-.35-.1*np.cos(a))/.035)**2)
        rear=np.array([112,77,70])*(1-.35*sole-heel)[...,None]
    else:
        rear=np.full((*y.shape,3),[239,204,177])
    blend=smooth((np.cos(a)-.04)/.55)*opacity
    rgb=ink*blend[...,None]+rear*(1-blend[...,None])
    atlas=Image.fromarray(np.clip(rgb,0,255).astype('uint8'))
    return points,np.vstack([faces,*caps]),uv,atlas
