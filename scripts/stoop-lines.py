# Takes the thick black lines of the house drawing down (owner, Dec 2026: the bushes' stroke was much thicker than the furniture's; then the house a bit too).
# Lines that were already thin (ivy, branches) stay. house-original.png (+ street.png) -> house-thin.png, house-yard.png. Then run: node scripts/stoop-house.cjs
import numpy as np, os
from PIL import Image
from scipy import ndimage as N
A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../src/components/stoop-art/')
S=3; HK=4.6; BK=4.2   # half width a 6.5 px half-stroke comes down to: house, bushes
def go(side):
    p=Image.open(A+'house-original.png').convert('RGBA')
    if side: p.alpha_composite(Image.open(A+'street.png').convert('RGBA').crop((0,0,746,688)),(1300,0))
    base=p.convert('RGB'); w,h=base.size
    b=np.array(base.resize((w*S,h*S),Image.BICUBIC)).astype(np.float32)
    r,g,u=b[...,0],b[...,1],b[...,2]; dark=b.max(2)<62
    yy,xx=np.mgrid[0:h*S,0:w*S].astype(np.float32); X=xx/S; Y=yy/S
    green=(~dark)&(g>r+18)&(g>u+50)&(g>85); lab,n=N.label(N.binary_erosion(green,iterations=2)); ids=set()
    for x,y in [(383,560),(735,570),(800,600),(905,500),(990,600),(1300,600),(1475,630),(1640,590)]:
        c=lab[(y-22)*S:(y+22)*S,(x-22)*S:(x+22)*S]; ids|=set(i for i in np.unique(c) if i)
    seed=np.isin(lab,list(ids)); d=N.distance_transform_edt(~seed)/S
    pad=np.pad(dark,1,mode='edge'); dt=N.distance_transform_edt(np.pad(dark,20,mode='edge'))[20:-20,20:-20]/S
    H=np.zeros_like(dt)                                  # how thick the line is here: the widest circle that fits inside it over this spot
    for t in np.arange(3,7,.3): H[N.distance_transform_edt(dt<t)/S<t]=t
    q=N.distance_transform_edt(~dark,return_distances=False,return_indices=True); H=N.gaussian_filter(np.minimum(H[q[0],q[1]],6.3),3*S)
    e=np.clip((20-d)/8,0,1); e=np.where((Y>640)&(Y<680)&(X>790)&(X<1700),1,e)
    keep=HK*(1-e)+BK*e
    cut=np.clip(H-3,0,None)*(6.5-keep)/3.5
    far=N.distance_transform_edt(~dark)/S
    fill=np.zeros_like(b); todo=np.ones(dark.shape,bool)       # the color that takes the line's place: the nearest one clear of the old line's soft edge
    for clear,reach in ((3.4,8.5),(2.2,8),(1,99)):
        dd,ix=N.distance_transform_edt(far<=clear,return_indices=True); t=todo&(dd/S<=reach); fill[t]=b[ix[0][t],ix[1][t]]; todo&=~t
    lawn=(r>140)&(g>180)&(u<100)&(Y>655)&(Y<684); ly=np.where(lawn.any(0),lawn.argmax(0),0)
    inm=(X>822)&(X<1652)&(Y>655)&(yy<ly[None]-2.5*S)&(fill[...,1]>fill[...,0]+18)&(fill[...,2]<110)
    # under a bush the mulch shows, not lawn or leaves: only below the bush's own line (its middle)
    inm&=(d>5)
    fill[inm]=(107,56,28)
    fill=N.gaussian_filter(fill,(1.2,1.2,0))
    f=N.gaussian_filter((dt-far)-cut,1.1*S)
    line=np.clip(f*S+.5,0,1)[...,None]          # the new line, soft edge
    new=fill*(1-line)+b*line*dark[...,None]
    w8=np.clip((cut-.25)/.5,0,1)*(far<=3.4)
    m=w8[...,None]
    o=b*(1-m)+new*m
    return Image.fromarray(o.clip(0,255).astype('uint8')).resize((w,h),Image.BOX)
q=go(1); q.save(A+'house-yard.png',optimize=True); go(0).save(A+'house-thin.png',optimize=True)
