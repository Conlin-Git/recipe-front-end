"""Build an opaque front, back and rim from the registered illustration outline."""
from collections import Counter
import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def contour_mesh(alpha, density, step):
    # Trace a subpixel contour on a triangular lattice. A shared intersection
    # cache gives neighbouring triangles the exact same boundary vertices.
    pad = 6
    image = Image.new('L',(alpha.width+2*pad,alpha.height+2*pad))
    image.paste(alpha,(pad,pad))
    solid=image.point(lambda n:255 if n>120 else 0)
    # Each registered body part is one shell. Remove detached matte specks and
    # fill enclosed holes in the artwork before tracing its external contour.
    sy,sx=np.nonzero(np.asarray(solid))
    row=int(np.median(sy))
    pixels=np.flatnonzero(np.asarray(solid)[row])
    if not len(pixels):row=int(sy[np.argmin(abs(sy-row))]);pixels=np.flatnonzero(np.asarray(solid)[row])
    ImageDraw.floodfill(solid,(int(pixels[len(pixels)//2]),row),128)
    solid=solid.point(lambda n:255 if n==128 else 0)
    ImageDraw.floodfill(solid,(0,0),128)
    solid=solid.point(lambda n:0 if n==128 else 255)
    field = np.asarray(solid.filter(ImageFilter.GaussianBlur(.85)))
    yy,xx = np.mgrid[:image.height:step,:image.width:step]
    values=field[yy,xx].astype(float).ravel()-127.51
    points=np.column_stack((xx.ravel()-pad,yy.ravel()-pad)).astype(float)/density
    vertices=list(points)
    crossings={}
    triangles=[]
    def cross(a,b):
        edge=(min(a,b),max(a,b))
        if edge not in crossings:
            t=values[a]/(values[a]-values[b])
            crossings[edge]=len(vertices)
            vertices.append(points[a]+t*(points[b]-points[a]))
        return crossings[edge]
    cols=xx.shape[1]
    grid=field[yy,xx]
    visible=np.maximum.reduce((grid[:-1,:-1],grid[1:,:-1],grid[:-1,1:],grid[1:,1:]))>=128
    for row,col in zip(*np.nonzero(visible)):
        a=row*cols+col
        # Clockwise in image coordinates becomes front-facing after flipping Y.
        for tri in [(a,a+cols,a+1),(a+1,a+cols,a+cols+1)]:
            polygon=[]
            for i,b in enumerate(tri):
                c=tri[(i+1)%3]
                if values[b]>0:polygon.append(b)
                if (values[b]>0)!=(values[c]>0):polygon.append(cross(b,c))
            for i in range(1,len(polygon)-1):
                triangles.append((polygon[0],polygon[i],polygon[i+1]))
    used,idx=np.unique(triangles,return_inverse=True)
    faces=idx.reshape(-1,3)
    edges=Counter((a,b) for tri in faces for a,b in zip(tri,np.roll(tri,-1)))
    rim=[(a,b) for a,b in edges if (b,a) not in edges]
    return np.array(vertices)[used],faces,rim


def arm_profile(x,y,mask,box,density):
    # Local widths from the drawing. Smooth the cross-sections along the limb
    # so an individual hair tip or clothing crease does not flatten an entire slice.
    limits=[]
    for row in mask:
        xs=np.flatnonzero(row>115)
        limits.append((xs[0],xs[-1]) if len(xs) else (np.nan,np.nan))
    limits=np.array(limits)
    rows=np.arange(len(mask))
    good=np.isfinite(limits[:,0])
    def smooth(column):
        width=9
        samples=np.interp(rows,rows[good],limits[good,column])
        samples=np.convolve(np.pad(samples,width,mode='edge'),np.ones(2*width+1)/(2*width+1),'valid')
        return (np.interp(y*density-box[1],rows,samples)+box[0])/density
    lo,hi=smooth(0),smooth(1)
    half=np.maximum(1,(hi-lo)/2)
    center=(hi+lo)/2
    shape=lambda c,r:np.sqrt(np.maximum(0,1-((x-c)/np.maximum(1,r))**2))
    def curve(ys,vs):return np.interp(y,ys,vs)
    side=shape(center,half)
    mid=curve([136,180,207,228,245,261,270],[-6,-8,-5,3,16,20,20])
    f=b=np.minimum(half*1.05,curve([137,175,195,211,239,255,270],[12,14,12,11,8,6,4]))
    return mid+1.1+f*side,mid-1.1-b*side
