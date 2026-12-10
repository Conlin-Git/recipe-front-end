"""python3 src/components/misaka/prepare_assets.py /path/to/pj  (Pillow, NumPy).
The articulated masks are registered to the two matching poses in this reference set.
"""
import argparse
import json
from pathlib import Path
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

FEATURE = Path(__file__).resolve().parent
ROOT = FEATURE.parents[2] / 'public/misaka'
SIZE = (299, 608)


def select(directory):
    """Score uninterrupted margins above/below a subject, with contrast as a tie breaker."""
    candidates = []
    for p in sorted(directory.iterdir()):
        if p.suffix.lower() not in {'.jpg', '.jpeg', '.png', '.webp'}:
            continue
        im = ImageOps.exif_transpose(Image.open(p)).convert('RGB')
        a = np.asarray(im.resize((100, 140))).astype(float)
        bg = np.median(a[:, :3], axis=(0, 1))
        fg = np.linalg.norm(a-bg, axis=2) > 81
        white_ground = bg.min() > 195
        full = not fg[-1].any() and not fg[0].any() and fg[-12:].any()
        clarity = np.abs(np.diff(a, axis=0)).mean()
        candidates.append((10*full+white_ground+clarity/100, p, im))
    if not candidates:
        raise ValueError('参考图目录中没有可读取的图片')
    _, base, full = max(candidates, key=lambda v:v[0])
    # This composition has a higher-resolution, black-backed crop of the same pose.
    matches = [(p, im) for _, p, im in candidates if im.size == (299, 400)
               and np.asarray(im)[0,0].max() < 32]
    if full.size != (250,331) or not matches:
        raise ValueError('找不到与全身骨架和前伸手臂相符的两张参考图')
    print(f'扫描 {len(candidates)} 张。全身 {base.name}；上半身 {matches[0][0].name}')
    return full, matches[0][1]


def polygon(points, size=SIZE, blur=.55):
    mask = Image.new('L',(size[0]*3,size[1]*3))
    ImageDraw.Draw(mask).polygon([(round(x*3),round(y*3)) for x,y in points],fill=255)
    mask = mask.resize(size, Image.Resampling.LANCZOS)
    return mask.filter(ImageFilter.GaussianBlur(blur)) if blur else mask


def cut(im, mask):
    out = im.copy()
    out.putalpha(Image.fromarray((np.asarray(im.getchannel('A'),dtype=float)*np.asarray(mask)/255).round().astype('uint8')))
    return out


def plate(im, mask, color):
    patch = Image.new('RGBA',SIZE,color)
    patch.putalpha(mask)
    patch.alpha_composite(im)
    return patch


def register(full, detail):
    # Compare grey-level structure on the face, vest and skirt; omit both backgrounds.
    b = np.asarray(detail.convert('L'),dtype=float)
    y,x = np.mgrid[40:309:3,102:171:3]
    keep = (b[y,x]>43)&(b[y,x]<239)
    y,x = y[keep],x[keep]
    target=b[y,x]; target=(target-target.mean())/target.std()
    a = np.asarray(full.convert('L'),dtype=float)
    best=(-2,None)
    for s in np.arange(1.72,1.82,.01):
        for tx in range(-86,-74):
            for ty in range(4,13):
                q=a[np.rint((y-ty)/s).astype(int),np.rint((x-tx)/s).astype(int)]
                score=np.mean((q-q.mean())*target)/(q.std() or 1)
                if score>best[0]: best=(score,(s,tx,ty))
    return best[1]


def separate(full, upper):
    scale, tx, ty = register(full,upper)
    # Feather the leg contours without thresholding the white socks against white paper.
    legs = [
        [(109,160),(132,168),(126,181),(119,198),(111,219),(106,232),(101,244),(103,248),(100,256),(97,267),(96,279),(97,285),(93,294),(92,302),(93,313),(91,318),(87,322),(82,322),(77,319),(76,315),(76,309),(78,294),(78,283),(77,277),(80,269),(82,256),(83,248),(86,242),(89,232),(97,213),(101,195)],
        [(132,165),(153,164),(155,178),(155,209),(157,219),(161,228),(162,244),(164,249),(163,269),(163,281),(164,286),(161,298),(160,314),(158,322),(155,326),(149,327),(144,324),(143,319),(145,306),(146,298),(144,294),(144,285),(146,279),(145,264),(144,249),(147,245),(145,234),(142,222),(139,207),(135,187)]]
    def aligned(im):
        return im.transform(SIZE,Image.Transform.AFFINE,(1/scale,0,-tx/scale,0,1/scale,-ty/scale),Image.Resampling.BICUBIC)
    parts={}
    for k,path in zip(['near','far'],legs):
        outline=polygon(path,full.size,.25)
        a=np.asarray(outline,dtype=float)/255
        inner=np.asarray(outline.filter(ImageFilter.MinFilter(11)),dtype=float)/255
        rgb=np.asarray(full,dtype=float)
        # The white ground leaks into the rough contour around shins and shoes.
        # Use local contrast only on its outer band; preserve the white sock interiors.
        contrast=np.clip((245-rgb.min(axis=2))/50,0,1)
        a*=np.maximum(inner,contrast)
        clean=np.clip(250-(250-rgb)/np.maximum(a[:,:,None],.03),0,255)
        leg=aligned(Image.fromarray(np.dstack((clean,a*255)).astype('uint8')))
        knee=(218 if k=='near' else 221)*scale+ty
        parts[k+'Shin']=cut(leg,polygon([(0,knee-3),(299,knee-3),(299,608),(0,608)]))
        parts[k+'Thigh']=cut(leg,polygon([(0,0),(299,0),(299,knee+3),(0,knee+3)]))
    # A coarse contour rejects the printed lightning outside the character.
    silhouette=[(65,89),(69,78),(74,70),(72,62),(87,59),(96,46),(108,28),(123,17),(151,14),(169,18),(182,32),(188,48),(189,81),(183,99),(173,112),(180,134),(185,148),(202,181),(196,193),(224,246),(233,267),(243,281),(259,296),(257,307),(249,307),(254,312),(244,311),(235,299),(236,309),(229,308),(224,292),(219,307),(212,308),(214,298),(216,280),(217,263),(198,231),(187,217),(193,237),(191,247),(190,255),(194,274),(207,311),(194,318),(181,321),(171,325),(158,322),(147,325),(134,323),(111,315),(90,301),(88,285),(85,267),(97,258),(115,250),(118,243),(113,237),(115,226),(120,218),(120,207),(108,185),(101,169),(98,152),(93,136),(93,112),(101,104),(82,109),(84,98),(77,105),(78,92),(69,100)]
    raw=Image.new('RGBA',SIZE); raw.paste(upper,(0,0))
    color=np.asarray(raw); intensity=color[:,:,:3].max(axis=2).astype(float)
    black=Image.fromarray(np.clip((intensity-13)*255/34,0,255).astype('uint8'))
    # Fill small dark interior regions (pupils, lines); retain clear gaps between locks.
    filled=black.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
    interior=np.asarray(filled.filter(ImageFilter.MinFilter(9)))
    matte=np.maximum(np.asarray(black),interior)
    alpha=np.minimum(np.asarray(polygon(silhouette)),matte)
    rgb=np.asarray(raw,dtype=float)[:,:,:3]
    # Undo the black matte on antialiased exterior strands.
    rgb=np.clip(rgb/np.maximum(matte[:,:,None]/255,.05),0,255)
    raw=Image.fromarray(np.dstack((rgb,alpha)).astype('uint8'))
    raw.putalpha(Image.fromarray(alpha))
    arm=polygon([(100,116),(105,108),(117,105),(128,109),(138,116),(146,125),(152,133),(154,142),(157,149),(155,161),(150,170),(141,171),(134,167),(130,157),(126,149),(121,144),(110,147),(101,148),(96,143),(94,131),(95,120)])
    head=polygon([(55,0),(210,0),(201,98),(184,100),(176,119),(172,129),(166,130),(168,111),(158,119),(155,113),(157,104),(150,111),(139,117),(133,115),(124,111),(119,106),(115,104),(110,105),(106,105),(101,112),(94,112),(81,115),(64,108)])
    skirt=polygon([(82,247),(113,246),(120,249),(142,252),(166,256),(188,255),(191,254),(211,316),(182,334),(132,333),(79,314)])
    hair=polygon([(60,59),(92,59),(101,54),(109,51),(105,70),(106,84),(103,99),(111,103),(105,108),(90,117),(61,112)])
    parts['skirt']=cut(raw,skirt)
    head_img=cut(raw,head)
    parts['locks']=cut(head_img,hair)
    parts['head']=cut(head_img,ImageOps.invert(hair.filter(ImageFilter.MinFilter(5))))
    parts['arm']=cut(raw,arm)
    torso=cut(cut(cut(raw,ImageOps.invert(head)),ImageOps.invert(arm)),ImageOps.invert(skirt))
    # Covered colour plates move behind their neighbouring sprites at the shoulder,
    # neck and waistband so a small joint separation cannot expose the background.
    covered=polygon([(104,113),(120,104),(139,107),(156,122),(161,153),(157,172),(132,176),(111,155),(99,148),(97,122)])
    shirt=Image.new('RGBA',SIZE)
    draw=ImageDraw.Draw(shirt)
    draw.polygon([(97,102),(163,103),(164,175),(99,177)],fill='#d7c0b5')
    draw.polygon([(96,111),(121,103),(118,121),(115,138),(107,154),(95,152)],fill='#e2e1df')
    draw.line([(119,108),(121,121),(117,134),(111,149)],fill='#a6a8aa',width=2)
    draw.polygon([(121,105),(139,103),(157,118),(161,142),(151,134),(146,147),(135,134)],fill='#ece8de')
    draw.line([(124,110),(146,144),(150,134)],fill='#a49791',width=2)
    draw.polygon([(113,147),(128,155),(126,174),(109,165)],fill='#bd9f93')
    draw.line([(137,147),(143,159),(145,174)],fill='#c6a99c',width=2)
    shirt=cut(shirt,covered)
    shirt.alpha_composite(torso)
    torso=shirt
    torso=plate(torso,polygon([(120,242),(184,248),(188,268),(121,264)]),'#837780')
    parts['torso']=torso
    thumbmask=polygon([(133,138),(137,134),(142,134),(148,139),(151,146),(149,152),(143,155),(137,151),(134,146)])
    parts['thumb']=cut(parts['arm'],thumbmask)
    # Repaint the printed, stationary coin on the fingers with adjacent skin tones.
    d=ImageDraw.Draw(parts['thumb'])
    d.rounded_rectangle((137,143,150,154),radius=4,fill='#d6b19f')
    d.line([(138,146),(141,143),(145,143),(148,145)],fill='#ebcbb6',width=2)
    d.arc((134,139,150,154),12,94,fill='#a98073',width=1)
    parts['arm']=cut(parts['arm'],ImageOps.invert(thumbmask))
    parts['arm']=plate(parts['arm'],polygon([(133,140),(142,136),(149,141),(151,150),(145,156),(136,151)]),'#e0bdab')
    parts['thumb']=cut(parts['thumb'],thumbmask)
    # Original iris pixels remain independent; reconstruct the small region under each lid.
    for k,(x,y,rx,ry),shape in [
        ('left',(126.4,76.7,4.6,5.2),[(118.1,74.6),(121,71.2),(126,70.8),(131,72),(134,75.3),(133,79.2),(129,82.1),(124,82.5),(120,80.6)]),
        ('right',(157.6,82.4,4.4,5),[(150.4,80.7),(153,77.8),(158,77.3),(163,79),(166,82.5),(164,86),(161,88.3),(155.4,88.7),(152,86.4)])]:
        m=Image.new('L',SIZE);ImageDraw.Draw(m).ellipse((x-rx,y-ry,x+rx,y+ry),fill=255)
        parts[k+'Iris']=cut(raw,m.filter(ImageFilter.GaussianBlur(.32)))
        # Keep the original fringe and eyelashes immediately outside the opening.
        opening=polygon(shape,blur=.22)
        parts['head'].paste('#f1cdb8',(0,0,*SIZE),opening.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(.35)))
    skeleton={}
    for k,coords in {'near':[(118,170),(103,218),(84,298)],'far':[(143,170),(150,221),(153,299)]}.items():
        skeleton[k]=[[round(x*scale+tx,2),round(y*scale+ty,2)] for x,y in coords]
    parts['leftIris'].crop(parts['leftIris'].getbbox()).save(ROOT/'pupil.png')
    return parts,skeleton


def coin():
    size=160; y,x=np.mgrid[:size,:size];r=np.hypot(x-79.5,y-79.5)
    band=(x*.72+y*.28)/size
    levels=np.interp(band,[0,.22,.37,.51,.65,.8,1],[125,248,152,255,164,237,113])
    rgb=np.stack([levels-6,levels+1,levels+8,np.clip((78.5-r)*255,0,255)],axis=2)
    im=Image.fromarray(rgb.clip(0,255).astype('uint8'));d=ImageDraw.Draw(im)
    for rad,col,w in [(76,'#506279',3),(71,'#f6ffff',3),(64,'#8797a8',2),(56,'#f1fafc',2)]:
        d.ellipse((80-rad,80-rad,80+rad,80+rad),outline=col,width=w)
    for angle in range(0,360,8):
        t=np.deg2rad(angle);d.line([(80+np.cos(t)*67,80+np.sin(t)*67),(80+np.cos(t)*70,80+np.sin(t)*70)],fill='#687a8d',width=2)
    poly=[(88,34),(53,87),(76,85),(68,124),(108,67),(85,71)]
    d.polygon(poly,fill='#8397a9',outline='#526477',width=2)
    d.line(poly[:3],fill='#fbffff',width=3)
    return im


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory',type=Path,nargs='?',help='参考图目录；默认检查 ./pj 和 ~/Desktop/pj')
    directory=parser.parse_args().directory
    if directory is None:
        directory=next((p for p in (Path('pj'),Path.home()/'Desktop/pj') if p.is_dir()),Path('pj'))
    full,upper=select(directory)
    ROOT.mkdir(parents=True,exist_ok=True)
    layers=ROOT/'layers'; layers.mkdir(exist_ok=True)
    # The compatibility launcher uses runpy, so include this feature's directory.
    import sys
    if str(FEATURE) not in sys.path:
        sys.path.insert(0,str(FEATURE))
    from idle_assets import idle_layers
    from fullbody_assets import register_uniform
    from registered_art import register, alpha_mask, paint_attack
    parts,skeleton=separate(full,upper)
    firing=register(False,SIZE)
    paint_attack(parts,firing)
    original=register(True,SIZE)
    idle,side_portrait,thigh_mask=idle_layers(original,SIZE,polygon,cut)
    parts.update(idle)
    # These hips and knee centres follow the actual diverging thighs in the side reference.
    idle_skeleton={'near':[[131,323],[128,412],[90,534]],
                   'far':[[184,324],[200,411],[208,542]]}
    rows,cols=np.indices((original.height,original.width))/2
    lower={}
    for side in idle_skeleton:
        mid=np.interp(rows,[320,416],[157,165])
        mask=(cols<mid) if side=='near' else (cols>=mid)
        lower[side+'Thigh']=alpha_mask(original,mask*thigh_mask)
    register_uniform(lower,idle_skeleton,firing,2)
    poster=Image.new('RGBA',side_portrait.size)
    for key in ['farShoe','nearShoe','farShin','nearShin','farThigh','nearThigh']:
        poster.alpha_composite(lower[key])
        parts[key]=lower[key]
    poster.alpha_composite(side_portrait)
    poster.save(ROOT/'misaka_body.png',optimize=True)
    # The folded idle elbow and the foreshortened firing elbow have opposite silhouettes.
    # Keep the forearm separate so the hand can pass the shoulder without flattening.
    for base,forearm,contour in [
        ('idleArm','idleForearm',[(34,126),(67,126),(66,140),(70,155),(66,164),(64,175),
            (60,191),(56,205),(53,217),(47,226),(26,230),(21,207),(41,188),(50,174),(49,163),(33,155)]),
        ('arm','forearm',[(121,145),(121,137),(127,130),(133,126),(153,130),
            (166,144),(165,178),(128,179)])]:
        im=parts[base];ratio=im.width/SIZE[0]
        m=polygon([(x*ratio,y*ratio) for x,y in contour],im.size,blur=.5*ratio)
        parts[forearm]=cut(im,m)
        parts[base]=cut(im,ImageOps.invert(m.filter(ImageFilter.MinFilter(5))))
    parts['skirt']=parts.pop('idleSkirt')
    parts['coin']=coin()
    assets={}
    for name,im in parts.items():
        box=im.getbbox()
        density=im.width/SIZE[0] if name!='coin' else 1
        sprite=im.crop(box)
        if name!='coin':
            rgb=sprite.convert('RGB').filter(ImageFilter.UnsharpMask(radius=.75*density,percent=75,threshold=4))
            rgb=Image.composite(rgb,sprite.convert('RGB'),sprite.getchannel('A').filter(ImageFilter.MinFilter(5)))
            rgb.putalpha(sprite.getchannel('A'));sprite=rgb
        sprite.save(layers/(name+'.png'),optimize=True)
        assets[name]=[v/density for v in (box[0],box[1],sprite.width,sprite.height)]
    (FEATURE/'rig.json').write_text(json.dumps({'parts':assets,'legs':skeleton,'idleLegs':idle_skeleton},indent=2)+'\n')
    subprocess.run([sys.executable, str(FEATURE/'build_model.py')], check=True)
    subprocess.run(['node', str(FEATURE/'build-page.mjs')], check=True)
    print('已更新',len(assets),'个图层及独立立绘页面')



if __name__=='__main__':
    main()
