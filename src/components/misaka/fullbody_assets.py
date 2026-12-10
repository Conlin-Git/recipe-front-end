"""把官网全身图的小腿、堆袜和鞋面接到指定侧身立绘的原始大腿。"""
import numpy as np
from PIL import Image, ImageFilter


def register_uniform(parts, skeleton, source, density=2):
    hi=source.size
    rows,cols=np.indices((hi[1],hi[0]))/density
    for side,source_knee,source_ankle in [('near',(102,395),(70,534)),('far',(183,397),(191,537))]:
        knee,ankle=skeleton[side][1:]
        leg=source.copy()
        corridor=(cols<143) if side=='near' else (cols>=143)
        leg.putalpha(Image.fromarray(np.where(corridor&(rows>340),np.asarray(leg.getchannel('A')),0).astype('uint8')))
        scan=int((knee[1]-15)*density)
        sy=(source_ankle[1]-source_knee[1])/(ankle[1]-knee[1])
        def edges(im,y):
            xs=np.flatnonzero(np.asarray(im.getchannel('A'))[int(y)]>120)
            return xs[0]/density,xs[-1]/density
        left,right=edges(parts[side+'Thigh'],scan)
        src_y=source_knee[1]+(scan/density-knee[1])*sy
        l,r=edges(leg,src_y*density)
        ratio=(right-left)/(r-l)
        src_center_at_join=(l+r)/2
        target_center_at_join=(left+right)/2

        def row_map(v):
            y=v/density
            t=np.clip((y-knee[1]+15)/(ankle[1]-knee[1]+15),0,1)
            t=t*t*(3-2*t)
            scale=ratio*(1-t)+t
            bias=(src_center_at_join-target_center_at_join)*(1-t)+(source_ankle[0]-ankle[0])*t
            center=target_center_at_join*(1-t)+ankle[0]*t
            u0=center+bias-center/scale
            # Below the ankle translation alone keeps the original toe direction and shape.
            sy_at=source_knee[1]+(y-knee[1])*sy if y<ankle[1] else source_ankle[1]+y-ankle[1]
            return u0*density,u0*density+hi[0]/scale,sy_at*density
        mesh=[]
        for top in range(0,hi[1],6):
            bottom=min(hi[1],top+6)
            a,b,c=row_map(top);d,e,f=row_map(bottom)
            mesh.append(((0,top,hi[0],bottom),(a,c,d,f,e,f,b,c)))
        registered=leg.transform(hi,Image.Transform.MESH,mesh,Image.Resampling.BICUBIC)
        alpha=np.asarray(registered.getchannel('A'))
        thigh=registered.copy()
        thigh.putalpha(Image.fromarray(np.where(rows<knee[1]+3,alpha,0).astype('uint8')))
        blend=Image.fromarray((np.clip((rows-knee[1]+22)/13,0,1)*255).astype('uint8'))
        parts[side+'Thigh']=Image.composite(thigh,parts[side+'Thigh'],blend)
        rgb=np.asarray(registered.convert('RGB'),dtype=int)
        leather=(rows>ankle[1]-11)&(alpha>0)&(rgb[:,:,0]>rgb[:,:,2]+7)&(rgb[:,:,0]<188)
        sole=np.asarray(Image.fromarray((leather*255).astype('uint8')).filter(ImageFilter.MaxFilter(3)))/255
        shoe=registered.copy()
        shoe.putalpha(Image.fromarray((alpha*sole).astype('uint8')))
        shin=registered.copy()
        shin.putalpha(Image.fromarray((alpha*(rows>knee[1]-3)*(1-sole)).astype('uint8')))
        parts[side+'Shoe']=shoe
        parts[side+'Shin']=shin
