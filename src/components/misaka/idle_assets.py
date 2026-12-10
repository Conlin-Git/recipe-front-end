"""侧身抛接姿势。主图保留用户指定的手势与五官；同构图裁幅补全头顶和裙摆。"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

SCALE, DX, DY = .72, 9, 28


def idle_layers(original, size, polygon, cut, density=2):
    size=tuple(n*density for n in size)
    def xy(x,y):
        return ((DX+x*SCALE)*density,(DY+y*SCALE)*density)

    def shape(points):
        return polygon([xy(x,y) for x,y in points],size=size,blur=.5*density)

    # Keep the waist, skirt and upper thighs on their original continuous silhouette.
    full=original.copy()
    rows=np.indices((size[1],size[0]))[0]/density
    rgb=np.asarray(original.convert('RGB'),dtype=int)
    skin=(rgb[:,:,0]>150)&(rgb[:,:,0]-rgb[:,:,1]>15)&(rgb[:,:,0]-rgb[:,:,2]>24)
    exposed=Image.fromarray(((rows>308)&skin).astype('uint8')*255).filter(ImageFilter.MaxFilter(3))
    thighs=np.maximum(np.asarray(exposed)/255,(rows>349).astype(float))
    full.putalpha(Image.fromarray((np.asarray(full.getchannel('A'))*(1-thighs)).astype('uint8')))
    head=shape([(-4,-26),(230,-26),(227,131),(166,134),(151,126),(150,118),
                (140,121),(126,118),(111,117),(104,129),(90,137),(65,145),(-4,145)])
    arm=shape([(4,142),(57,141),(79,154),(91,149),(104,153),(114,169),(121,181),
               (119,204),(109,221),(101,237),(84,241),(72,245),(64,258),(57,277),(8,288)])
    skirt=shape([(66,318),(129,322),(145,322),(173,320),(201,320),(229,321),(245,327),
                 (260,337),(271,342),(314,370),(314,429),(66,429)])
    idle_head=cut(full,head)
    result={'idleArm':cut(full,arm),'idleSkirt':cut(full,skirt)}
    torso=cut(cut(cut(full,ImageOps.invert(head)),ImageOps.invert(arm)),ImageOps.invert(skirt))
    support=Image.new('RGBA',size)
    d=ImageDraw.Draw(support)
    for pts,color in [
        ([(80,157),(99,149),(112,151),(123,177),(120,208),(100,227),(84,216)],'#e3e5e5'),
        ([(98,213),(120,189),(116,218),(105,229)],'#a8b7c7'),
        ([(109,119),(143,116),(148,135),(130,143),(107,138)],'#e9c9ac'),
        ([(144,312),(234,317),(246,342),(146,342)],'#625c70')]:
        d.polygon([xy(*p) for p in pts],fill=color)
    support.alpha_composite(torso)
    # The hand resting on the far hip belongs only to the idle upper body.
    hand=shape([(231,297),(258,300),(262,330),(259,342),(249,339),(237,329)])
    on_skirt=np.minimum(np.asarray(hand),np.asarray(skirt))/255
    fingers=on_skirt*skin*(rows<279)
    hand_patch=full.copy()
    hand_patch.putalpha(Image.fromarray((np.asarray(full.getchannel('A'))*fingers).astype('uint8')))
    support.alpha_composite(hand_patch)
    result['idleSkirt'].paste('#716a82',(0,0,*size),hand_patch.getchannel('A'))
    result['idleTorso']=support
    for name,(cx,cy,rx,ry),eyeshape in [
        ('Left',(114,59,6.5,8),[(101,59),(103,54),(109,51),(117,50),(124,54),(125,58),(121,65),(115,69),(108,67),(103,64)]),
        ('Right',(159,55,5.6,7.7),[(149,55),(151,50),(156,47),(162,47),(169,51),(170,55),(167,61),(161,65),(155,64),(151,61)])]:
        mask=Image.new('L',size)
        ImageDraw.Draw(mask).ellipse([xy(cx-rx,cy-ry),xy(cx+rx,cy+ry)],fill=255)
        result['idle'+name+'Iris']=cut(full,mask.filter(ImageFilter.GaussianBlur(.28)))
        idle_head.paste('#f7dabe',(0,0,*size),shape(eyeshape).filter(ImageFilter.MaxFilter(3)))
    result['idleHead']=idle_head
    return result, full, thighs
