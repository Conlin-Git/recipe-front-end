"""Separate the vest and the hand on the hip in registered portrait coordinates."""
import numpy as np
from PIL import Image, ImageFilter


def garment_layers(source, collar, density):
    # Row landmarks follow the side seams, including the hidden fabric behind the palm.
    left = [(128,76),(135,71),(143,71),(153,73),(164,77),(175,81),
            (184,88),(193,93),(210,106),(220,108),(227,111),(244,105),
            (250,108),(254,113),(271,110)]
    right = [(128,142),(137,153),(150,156),(160,160),(173,164),
             (183,164),(201,171),(219,175),(233,183),(239,186),
             (248,188),(255,187),(263,186),(271,183)]
    def edge(y, profile):
        return np.interp(y,*zip(*profile))

    y,x=np.indices((source.height,source.width))/density
    original=np.asarray(source)
    vest=np.array(collar)
    rows=y>=133
    inside=(x>=edge(y,left)) & (x<=edge(y,right))
    hem=[(109,271),(116,266),(127,262),(140,259.5),(152,259),(167,260),(184,261.5),(189,263)]
    inside &= y<=edge(x,hem)
    # The original drawing contains fingers over the knit and background beyond
    # the side seam. Extend clean fabric from the same row beneath the hand.
    sample_x=np.minimum(x,edge(y,[(228,179),(238,183),(243,183),(247,179),(252,177),(262,176)]))
    sample_x=np.where(y>=231,sample_x,x)
    # Only sample cloth up to its inked side line. Outside it the source is
    # transparent or contains the other arm, even though the 3D vest continues.
    cloth_edge=[(180,162),(190,165),(200,169),(210,171.5),(220,174),
                (228,178),(234,181),(240,182),(244,181),(248,177.5),(263,175)]
    sample_x=np.where(y>=180,np.minimum(sample_x,edge(y,cloth_edge)),sample_x)
    colors=original[np.arange(source.height)[:,None],np.rint(sample_x*density).astype(int),:3].copy()
    # The inner short sleeve fills the armhole as the shoulder rotates. Give
    # this small area a continuous cloth tone up to the vest's original piping.
    binding=[(136,73),(139,77),(145,83),(150,88),(155,92),(161,95),
             (166,95.4),(172,94.6),(177,92.5),(181,90),(185,87.5)]
    insert=(y>=136)&(y<185)&(x<edge(y,binding))
    shade=np.clip((y-145)/39,0,1)
    lining=np.array([248,246,241])-shade[:,:,None]*[25,24,21]
    colors[insert]=lining[insert]
    vest[rows,:3]=colors[rows]
    vest[rows,3]=(255*inside[rows]).astype('uint8')
    top=(y<133) & ((x<edge(y,left)-8) | (x>edge(y,right)+7))
    # Preserve the collar silhouette above the armholes.
    vest[top & (y>=128),3]=0

    shoulder_seam=[(133,151),(138,153),(150,155.5),(158,159.5),(171,163),
                   (182,163.5),(193,168),(202,170.5)]
    sleeve=(y>=136) & (y<201.5) & (x>=edge(y,shoulder_seam))
    r,g,b=original[:,:,:3].astype('int16').transpose(2,0,1)
    skin=(r-g>22)&(g-b>21)&(original[:,:,3]>100)&(x>168)&(y>176)&(y<271)
    # Recover ink outlines between fingers without taking the skirt or ribbing with them.
    mask=Image.fromarray((skin*255).astype('uint8')).filter(ImageFilter.MaxFilter(5))
    mask=mask.filter(ImageFilter.MinFilter(3))
    alpha=np.minimum(original[:,:,3],np.maximum(np.asarray(mask),sleeve*255)).astype('uint8')
    # Reconstruct the sliver of wrist covered by the vest, so turning the
    # figure does not reveal a notch inherited from the two-dimensional pose.
    arm=np.array(source)
    for row in range(228*density,246*density):
        active=np.flatnonzero(alpha[row]>150)
        if len(active):
            inner=round(density*edge(row/density,[(228,182.5),(236,181),(243,180.5),(246,180.7)]))
            if inner<active[0]:
                arm[row,inner:active[0],:3]=[252,215,187]
                alpha[row,inner:active[0]]=255
    arm[:,:,3]=alpha
    return Image.fromarray(vest),Image.fromarray(arm)
