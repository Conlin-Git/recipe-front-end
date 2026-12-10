"""A round anime face in rig pixels. Angular UVs keep the artwork off the temples."""
import numpy as np
from PIL import Image, ImageDraw


FACE_TOP, FACE_BOTTOM = 23., 112.
UV_RADIUS = 38.
TURN = np.deg2rad(10)


def pose(points):
    x, y, z = np.moveaxis(points, -1, 0)
    return np.stack((145 + x*np.cos(TURN) + z*np.sin(TURN),
                     y, -2 - x*np.sin(TURN) + z*np.cos(TURN)), axis=-1)


def grid_faces(rows, cols):
    a = (np.arange(rows-1)[:, None]*cols + np.arange(cols-1)).ravel()
    return np.vstack((np.stack((a, a+cols, a+1), axis=1),
                      np.stack((a+1, a+cols, a+cols+1), axis=1)))


def face_section(y, levels, values):
    """Cubic interpolation avoids hard horizontal light bands across cheeks."""
    levels=np.asarray(levels);values=np.asarray(values)
    slopes=np.gradient(values,levels)
    i=np.clip(np.searchsorted(levels,y)-1,0,len(levels)-2)
    step=levels[i+1]-levels[i]
    t=np.clip((y-levels[i])/step,0,1)
    return ((2*t**3-3*t*t+1)*values[i]+(t**3-2*t*t+t)*step*slopes[i]
            +(-2*t**3+3*t*t)*values[i+1]+(t**3-t*t)*step*slopes[i+1])


def face_surface(theta, y):
    # Successive horizontal sections contract at the jaw and move forward at
    # the chin. The bridge, lips and brow are relief on the same skin surface.
    heights = [23, 27, 34, 44, 57, 68, 78, 85, 92, 98, 104, 109, 112]
    width = face_section(y, heights, [0, 17, 28, 35, 38, 38, 37, 35.6, 33.3, 29.5, 22.5, 13.5, 0])
    depth = face_section(y, heights, [0, 19, 30, 36, 39, 39, 37, 34, 31, 26, 20, 12, 0])
    middle = face_section(y, heights, [0, 0, 0, 0, -1, -1, 0, 2, 4, 7, 11.5, 16, 19.7])
    x = width*np.sin(theta)
    z = middle + depth*np.cos(theta)
    def bump(cx, cy, rx, ry):
        return np.exp(-((x-cx)/rx)**2 - ((y-cy)/ry)**2)
    relief = (2.6*bump(0, 74, 6.5, 9) + 4.2*bump(0, 81.5, 5.9, 4.9)
              - 1.6*bump(0, 85.5, 6, 2) + 2*bump(0, 93.8, 10, 3.5)
              + 2*bump(0, 102.5, 13, 5))
    for side in [-1, 1]:
        relief += 1*bump(side*17, 61, 14, 5) - .8*bump(side*16, 70, 10, 6)
        relief += 1.0*bump(side*22, 81, 12, 7)
        relief += 1.4*bump(side*16.5, 71, 9.6, 5.6)
    z += np.maximum(0, np.cos(theta))*relief
    jaw = np.clip((y-82)/25,0,1)*np.sin(theta)**2 * np.minimum(1,width/18)
    return pose(np.stack((x, y-3.3*jaw, z), axis=-1))


def face_mesh():
    theta, y = np.meshgrid(np.linspace(-np.pi, np.pi, 145), np.linspace(FACE_TOP, FACE_BOTTOM, 91))
    points = face_surface(theta, y)
    uv = np.stack((.5+theta/(2*np.pi), (y-FACE_TOP)/(FACE_BOTTOM-FACE_TOP)), axis=-1)
    # Close the eyelid by compressing its textured patch along the curved face.
    local_x = theta*UV_RADIUS
    eye = np.exp(-((abs(local_x)-17)/12.3)**8)
    displacement = (73-y)*np.exp(-((y-70)/10.4)**8)*eye
    closed = face_surface(theta, y+displacement*.96)
    return points.reshape(-1,3), grid_faces(*theta.shape), uv.reshape(-1,2), (closed-points).reshape(-1,3)


def face_paint():
    scale = 6
    w, h = round(2*np.pi*UV_RADIUS*scale), round((FACE_BOTTOM-FACE_TOP)*scale)
    yy, xx = np.mgrid[:h, :w]
    x = (xx-w/2)/scale
    y = yy/scale+FACE_TOP
    cheeks = np.exp(-((abs(x)-21)/10)**2-((y-81)/4)**2)
    side = np.clip((abs(x)-22)/40,0,1)
    rgb = (np.array([255,221,193]) - cheeks[...,None]*[1,12,8]
           - side[...,None]*[4,10,11])
    # Painted cheek and jaw planes keep the face readable at portrait size.
    jaw_shadow = np.clip((abs(x)-22)/17+(y-101)/15,0,1)*np.clip((y-79)/15,0,1)
    temple = np.clip((abs(x)-25)/25,0,1)
    nose = np.exp(-((x-1.3)/2.3)**2-((y-82.5)/2.9)**2)
    bridge = np.exp(-((x+1.5)/2.1)**2-((y-81)/2.5)**2)
    rgb += bridge[...,None]*[0,5,7]
    rgb -= jaw_shadow[...,None]*[7,18,19]+temple[...,None]*[3,7,7]+nose[...,None]*[10,20,21]
    # Paint the original-sized amber eyes on the angular surface. The upper
    # lashes taper at both corners and cast a narrow shadow on the sclera.
    for sign in (-1,1):
        local=sign*x-17.2
        u=np.clip(local/12.5,-1,1)
        arc=np.sqrt(np.maximum(0,1-u*u))
        mid=71.4-1.9*u
        upper=mid-8.1*arc
        lower=mid+8.5*arc
        white=(abs(local)<12.5)&(y>=upper)&(y<=lower)
        iris_x=local+.4
        iris_y=y-71.25
        rr=np.sqrt((iris_x/7.8)**2+(iris_y/9.05)**2)
        shadow=np.exp(-np.maximum(0,y-upper)/2.2)
        sclera=np.array([255,248,235])-shadow[...,None]*[54,54,48]
        rgb[white]=sclera[white]
        iris=white&(rr<1)
        low=np.clip((iris_y+7)/16,0,1)
        pigment=np.array([92,52,40])+low[...,None]*[101,74,40]
        ring=np.clip((rr-.81)/.18,0,1)
        pigment-=ring[...,None]*[58,40,29]
        pupil=(iris_x/3.5)**2+((iris_y+.9)/5.4)**2
        pigment=np.where((pupil<1)[...,None],[52,36,31],pigment)
        sheen=np.exp(-((iris_y-5.1)/1.7)**2)*(1-np.clip(abs(iris_x)/7,0,1))
        pigment+=sheen[...,None]*[31,23,14]
        rgb[iris]=pigment[iris]
        for dx,dy,r in [(-sign*2.9,-4.6,1.95),(sign*3.25,4.1,.92)]:
            glint=iris&((iris_x-dx)**2+(iris_y-dy)**2<r*r)
            rgb[glint]=[255,252,239]
        thickness=(1.05+.85*(u+1))*arc
        top=(abs(local)<12.5)&(y<upper+.65)&(y>upper-thickness)
        bottom=(abs(local)<12.5)&(y>lower-.62)&(y<lower+.25)&(u>-.42)
        rgb[top]=[55,36,33];rgb[bottom]=[91,60,51]
        wing=(local>11.3)&(local<14.2)&(abs(y-(69.5-(local-11.3)*.95))<(14.2-local)*.42)
        rgb[wing]=[55,36,33]
    atlas=Image.fromarray(np.clip(rgb,0,255).astype('uint8'))
    draw = ImageDraw.Draw(atlas)
    def ink(points, color):
        draw.polygon([(round(w/2+u*scale),round((v-FACE_TOP)*scale)) for u,v in points],fill=color)
    for sign in [-1,1]:
        ink([(sign*u,v) for u,v in [(6.8,61.8),(10,59.5),(16,57.3),(21,56.9),(26.2,57.8),
                                       (21,58.4),(16,58.9),(11,60.4)]], '#714539')
    ink([(-8,93.1),(-5.5,93.9),(-1,94),(5.5,93.4),(9,92.7),(7.8,93.8),(2,94.5),(-3.5,94.8),(-6.3,94.3)],'#946c57')
    ink([(-1.8,83.8),(.3,84.4),(1.7,83.7),(.6,85.8)],'#bd876a')
    return atlas

def ear_mesh(sign):
    angle,radius = np.meshgrid(np.linspace(0,2*np.pi,49),[0,.36,.6,.82,1.,.92,.0])
    y = 82 + radius*(9.5*np.sin(angle) - 1.4*np.cos(angle))
    z = 3 + radius*(5.4*np.cos(angle) - 2*np.sin(angle))
    relief = np.array([.8,1.1,3.1,3.8,1.6,0,-1.2])[:,None]
    x = sign*(37.8+relief + radius*np.cos(angle)*.5)
    pts=pose(np.stack((x,y,z),axis=-1))
    colors=np.array([[212,149,121],[233,176,144],[250,205,170],[255,219,185],
                     [241,194,158],[216,157,134],[216,157,134]])
    faces=grid_faces(*x.shape)
    if sign<0:faces=faces[:,::-1]
    return pts.reshape(-1,3),faces,np.broadcast_to(colors[:,None,:],pts.shape).reshape(-1,3)
