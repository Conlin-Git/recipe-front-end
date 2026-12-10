"""Reference poses in the common 299 × 608 coordinate system.

side-coin.png: https://www.pngmart.com/image/335330 (the specified side pose).
railgun-t.png: https://toaru-project.com/railgun_t/chara/mikoto.html (750 × 1500).
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

REF = Path(__file__).with_name('references')


def alpha_mask(im, factor):
    out=im.copy()
    opacity=np.asarray(im.getchannel('A'))*np.clip(factor,0,1)
    out.putalpha(Image.fromarray(opacity.astype('uint8')))
    return out


def register(side, size, density=2):
    """Keep the native line art until the final resampling in the model frame."""
    if side:
        im=Image.open(REF/'side-coin.png').convert('RGBA')
        scale=.72*.945*318/im.width
        dx,dy=5.4,17.2
        # Remove the printed token and the pale blue arcs above the actual hand.
        xy=lambda x,y:(x*im.width/318,y*im.width/318)
        ImageDraw.Draw(im).polygon([xy(x,y) for x,y in [(0,0),(99,0),(80,17),(71,43),(65,70),(52,93),(39,104),(37,137),(51,160),(53,172),(47,175),(0,178)]],fill=(0,0,0,0))
    else:
        im=Image.open(REF/'railgun-t.png').convert('RGBA')
        scale,dx,dy=299/im.width,0,0
    return im.transform(tuple(v*density for v in size),Image.Transform.AFFINE,
        (1/(scale*density),0,-dx/scale,0,1/(scale*density),-dy/scale),Image.Resampling.BICUBIC)


def paint_attack(parts, source):
    """Use original-resolution ink. Protect the covered uniform and animated eye openings."""
    h=source.height//parts['head'].height
    covers={
        'torso':[[(94,110),(106,101),(127,99),(151,122),(162,147),(161,173),(136,178),(122,153),(96,152)],
                 [(95,98),(164,98),(164,117),(142,120),(119,112),(101,117)],
                 [(107,246),(189,246),(199,275),(106,275)]],
        'head':[[(116,69),(133,66),(137,77),(134,84),(121,86),(115,80)],
                [(148,75),(164,74),(169,81),(166,92),(151,93),(147,85)]],
        'arm':[[(130,135),(140,131),(154,139),(155,157),(142,159),(132,151)]],
    }
    for name in ('head','locks','arm','thumb','torso','skirt','leftIris','rightIris'):
        base=parts[name].resize(source.size,Image.Resampling.BICUBIC)
        if name=='thumb':
            parts[name]=base
            continue
        protected=Image.new('L',source.size)
        for path in covers.get(name,[]):
            ImageDraw.Draw(protected).polygon([(x*h,y*h) for x,y in path],fill=255)
        protected=protected.filter(ImageFilter.GaussianBlur(1.1*h))
        rim=base.getchannel('A').filter(ImageFilter.MaxFilter(5))
        a=np.minimum(np.asarray(rim),np.asarray(source.getchannel('A')))
        native=source.copy()
        native.putalpha(Image.fromarray(a))
        if name in ('leftIris','rightIris'):
            native.putalpha(base.getchannel('A'))
        parts[name]=Image.composite(base,native,protected)
