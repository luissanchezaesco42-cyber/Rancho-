import sys, math, json, random, functools, subprocess, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
sys.path.insert(0, os.path.dirname(__file__))
from lines import LINES, SAY, SPK

W, H, FPS = 1080, 1920, 30
HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, "..", "assets")
GF = os.path.join(ASSETS, "fonts") + os.sep
GREEN=(27,46,31); GREEN2=(19,33,23); ORANGE=(232,135,58); CREAM=(246,239,226); RED=(201,41,79); INK=(14,22,16)
YEL=(250,205,60); YEL_D=(205,150,28); BROWN=(96,60,24)

@functools.lru_cache(None)
def font(kind, size):
    if kind=="lora":
        f=ImageFont.truetype(GF+"Lora-Variable.ttf",size); f.set_variation_by_name("Bold"); return f
    if kind=="lorai":
        f=ImageFont.truetype(GF+"Lora-Italic-Variable.ttf",size)
        try: f.set_variation_by_name("Bold Italic")
        except Exception: f.set_variation_by_name("Italic")
        return f
    if kind=="mono": return ImageFont.truetype(GF+"AnonymousPro-Bold.ttf",size)
    return ImageFont.truetype(GF+"Poppins-Bold.ttf",size)

# ---------------- timeline ----------------
INFO=json.load(open(os.path.join(os.path.dirname(__file__),"seg/info.json")))
SCENES=[(i,i) for i in range(11)]      # grupos de líneas
SC_OF={}; 
for si,(a,b) in enumerate(SCENES):
    for i in range(a,b+1): SC_OF[i]=si
PRE,POST=0.15,0.32
STARTS=[];DURS=[];VST=[];acc=0.0
for i,inf in enumerate(INFO):
    first=SCENES[SC_OF[i]][0]==i
    lead=0.35 if first else 0.0
    d=lead+PRE+inf["dur"]+POST+(1.3 if i==len(INFO)-1 else 0)
    STARTS.append(acc);DURS.append(d);VST.append(acc+lead+PRE);acc+=d
TOTAL=acc
T_SC=[(STARTS[a],STARTS[b]+DURS[b]-STARTS[a]) for a,b in SCENES]
def cur_scene(t):
    for si,(s,d) in enumerate(T_SC):
        if s<=t<s+d: return si
    return len(SCENES)-1
def cur_line(t):
    for i in range(len(INFO)):
        if STARTS[i]<=t<STARTS[i]+DURS[i]: return i
    return len(INFO)-1

import wave
def load_env(i):
    with wave.open(os.path.join(os.path.dirname(__file__),f"seg/l{i}.wav")) as w:
        a=np.frombuffer(w.readframes(w.getnframes()),dtype=np.int16).astype(float)/32768; sr=w.getframerate()
    hop=int(sr/FPS); n=len(a)//hop
    e=np.sqrt((a[:n*hop].reshape(n,hop)**2).mean(1))
    e=e/(np.percentile(e,95)+1e-9)
    return np.clip(e,0,1.2)
ENV=[load_env(i) for i in range(len(INFO))]
def mouth(t):
    """apertura 0..1 del hablante actual en el instante t (solo si habla)"""
    i=cur_line(t); k=int((t-VST[i])*FPS)
    if 0<=k<len(ENV[i]): return i,min(1.0,float(ENV[i][k:k+2].mean())*1.1)
    return i,0.0

def word_times(i):
    words=LINES[i].split()
    ws=[]
    for w in words:
        c=w.strip(".,:¿?¡!")
        base=len(SAY.get(c,c))+1
        if w.endswith((",",":")): base+=3
        if w.endswith((".","?","!")): base+=6
        ws.append(base)
    tot=sum(ws); vs=VST[i]; out=[]; cum=0
    for w,b in zip(words,ws):
        out.append((w,vs+INFO[i]["dur"]*cum/tot, vs+INFO[i]["dur"]*(cum+b)/tot)); cum+=b
    return out
WT=[word_times(i) for i in range(len(LINES))]
def tword(i,k): return WT[i][k][1]
def twhere(i,needle):
    for k,(w,a,b) in enumerate(WT[i]):
        if needle in w: return a
    raise KeyError(needle)

# ---------------- easing ----------------
def clamp(x): return max(0.0,min(1.0,x))
def eo(x): x=clamp(x); return 1-(1-x)**3
def eb(x):
    x=clamp(x); c1=1.70158; c3=c1+1
    return 1+c3*(x-1)**3+c1*(x-1)**2

# ---------------- sprites ----------------
def paste(img, sp, cx, cy, scale=1.0, rot=0.0, alpha=1.0):
    if alpha<=0.004 or scale<=0.004: return
    if scale!=1.0: sp=sp.resize((max(1,int(sp.width*scale)),max(1,int(sp.height*scale))),Image.BICUBIC)
    if rot: sp=sp.rotate(rot,resample=Image.BICUBIC,expand=True)
    a=sp.getchannel("A")
    if alpha<1.0: a=a.point(lambda v:int(v*alpha))
    img.paste(sp.convert("RGB"),(int(cx-sp.width/2),int(cy-sp.height/2)),a)

@functools.lru_cache(None)
def text_sprite(txt, kind, size, fill, stroke=0, strokefill=INK, track=0):
    f=font(kind,size); pad=stroke+8
    if track:
        ws=[f.getlength(c)+track for c in txt]; w=int(sum(ws))+2*pad
    else: w=int(f.getlength(txt))+2*pad
    h=int(size*1.5)+2*pad
    im=Image.new("RGBA",(w,h),(0,0,0,0)); d=ImageDraw.Draw(im)
    if track:
        x=pad
        for c,cw in zip(txt,ws):
            d.text((x,h//2),c,font=f,fill=fill+(255,),anchor="lm",stroke_width=stroke,stroke_fill=strokefill+(255,)); x+=cw
    else:
        d.text((w//2,h//2),txt,font=f,fill=fill+(255,),anchor="mm",stroke_width=stroke,stroke_fill=strokefill+(255,))
    return im

@functools.lru_cache(None)
def chip_sprite(txt):
    t=text_sprite(txt,"mono",40,ORANGE,track=5)
    w=t.width+70; h=92
    im=Image.new("RGBA",(w,h),(0,0,0,0)); d=ImageDraw.Draw(im)
    d.rounded_rectangle((2,2,w-3,h-3),radius=46,fill=(14,26,18,255),outline=ORANGE+(255,),width=4)
    im.alpha_composite(t,((w-t.width)//2,(h-t.height)//2))
    return im

LOGO=Image.open(os.path.join(ASSETS,"logo.png")); LOGO.load()
BIRD=Image.open(os.path.join(ASSETS,"bird.png")); BIRD.load()
@functools.lru_cache(None)
def bird_sprite(w):
    return BIRD.resize((w,int(BIRD.height*w/BIRD.width)),Image.LANCZOS)

@functools.lru_cache(None)
def logo_sprite(w):
    h=int(LOGO.height*w/LOGO.width)
    lg=LOGO.resize((w,h),Image.LANCZOS)
    a=lg.getchannel("A").filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(10))
    glow=Image.new("RGBA",(w+60,h+60),(0,0,0,0))
    g=Image.new("RGBA",(w+60,h+60),CREAM+(0,)); ga=Image.new("L",(w+60,h+60),0); ga.paste(a.point(lambda v:int(v*0.55)),(30,30)); g.putalpha(ga)
    glow.alpha_composite(g); glow.alpha_composite(lg,(30,30))
    return glow

@functools.lru_cache(None)
def banana_sprite(w, body, shade, tip=BROWN):
    S=2; cw=w*S; ch=int(cw*0.78)
    im=Image.new("RGBA",(cw,ch),(0,0,0,0)); d=ImageDraw.Draw(im)
    R=cw*0.43; cx=cw/2; cy=ch*0.18; t0,t1=math.radians(22),math.radians(158)
    n=60; outer=[];inner=[]; mid=[]
    for k in range(n+1):
        u=k/n; th=t0+(t1-t0)*u
        th_=th
        wd=cw*0.19*(math.sin(math.pi*u)**0.55)+cw*0.012
        outer.append((cx+(R+wd/2)*math.cos(th_),cy+(R+wd/2)*math.sin(th_)))
        inner.append((cx+(R-wd/2)*math.cos(th_),cy+(R-wd/2)*math.sin(th_)))
        mid.append((cx+R*math.cos(th_),cy+R*math.sin(th_)))
    poly=outer+inner[::-1]
    d.polygon(poly,fill=body+(255,))
    # shade band along outer edge
    band=[(cx+(R+(o[0]-cx)*0)*0+o[0],o[1]) for o in outer]
    d.line(outer,fill=shade+(255,),width=int(cw*0.016),joint="curve")
    d.line(inner,fill=shade+(255,),width=int(cw*0.016),joint="curve")
    d.line(mid[4:-4],fill=shade+(160,),width=int(cw*0.008),joint="curve")
    # tips
    p0=mid[0];p1=mid[-1]
    d.ellipse((p0[0]-cw*0.022,p0[1]-cw*0.022,p0[0]+cw*0.022,p0[1]+cw*0.022),fill=tip+(255,))
    sx,sy=p1; d.rounded_rectangle((sx-cw*0.03,sy-cw*0.075,sx+cw*0.03,sy+cw*0.01),radius=int(cw*0.012),fill=tip+(255,))
    bb=im.getbbox(); im=im.crop(bb)
    return im.resize((max(1,im.width//S),max(1,im.height//S)),Image.LANCZOS)

random.seed(11)
SEEDS=[]
while len(SEEDS)<16:
    r=random.uniform(0.28,0.74); a=random.uniform(0,6.2832); p=(r*math.cos(a),r*math.sin(a))
    if all((p[0]-q[0])**2+(p[1]-q[1])**2>0.035 for q in SEEDS): SEEDS.append(p)
# ---------------- background ----------------
yy=np.linspace(0,1,H)[:,None,None]
BGA=(np.array(GREEN,float)*(1-yy)+np.array(GREEN2,float)*yy)*np.ones((H,W,3))
gx=np.linspace(0,1,W)[None,:]; gy=np.linspace(0,1,H)[:,None]
glow=np.exp(-(((gx-0.12)/0.55)**2+((gy-0.10)/0.30)**2))
BGA=BGA+glow[...,None]*np.array([70,48,10],float)*0.9
BG=np.clip(BGA,0,255).astype(np.uint8)
random.seed(3)
PARTS=[(random.random()*W,random.random()*H,random.uniform(2,5),random.uniform(15,45),random.random()*6.28) for _ in range(30)]
def background(t):
    img=Image.fromarray(BG)
    ov=Image.new("RGBA",(W,H),(0,0,0,0)); d=ImageDraw.Draw(ov)
    for x,y,r,sp,ph in PARTS:
        py=(y-sp*t)%H; px=x+math.sin(t*0.6+ph)*14; a=int(55+40*math.sin(t*1.5+ph))
        d.ellipse((px-r,py-r,px+r,py+r),fill=ORANGE+(max(8,a),))
    ov=ov.filter(ImageFilter.GaussianBlur(1.0))
    img.paste(ov.convert("RGB"),(0,0),ov.getchannel("A"))
    return img

# ---------------- pictograms ----------------
GRAYP=(188,196,184); GREENW=(37,211,102)
def ell(cx,cy,rx,ry,rot=0,n=28):
    c,s_=math.cos(rot),math.sin(rot); pts=[]
    for k in range(n):
        th=2*math.pi*k/n; x=rx*math.cos(th); y=ry*math.sin(th)
        pts.append((cx+x*c-y*s_, cy+x*s_+y*c))
    return pts
def mk(w,h,fn,S=2):
    im=Image.new("RGBA",(w*S,h*S),(0,0,0,0)); fn(ImageDraw.Draw(im),w*S,h*S)
    return im.resize((w,h),Image.LANCZOS)
def lerpc(a,b,t): t=clamp(t); return tuple(int(a[k]+(b[k]-a[k])*t) for k in range(3))

@functools.lru_cache(None)
def person(w,col):
    def f(d,W_,H_):
        d.ellipse((W_*0.25,0,W_*0.75,W_*0.5),fill=col+(255,))
        d.rounded_rectangle((W_*0.08,W_*0.58,W_*0.92,H_),radius=int(W_*0.32),fill=col+(255,))
    return mk(w,int(w*1.9),f)
def clock_sprite(size,ang):
    def f(d,W_,H_):
        c=W_/2; d.ellipse((2,2,W_-2,H_-2),fill=(26,40,30,255),outline=CREAM+(255,),width=int(W_*0.035))
        for k in range(12):
            a=2*math.pi*k/12; r1=c*0.80; r2=c*(0.68 if k%3 else 0.62)
            d.line([(c+r1*math.sin(a),c-r1*math.cos(a)),(c+r2*math.sin(a),c-r2*math.cos(a))],fill=CREAM+(255,),width=int(W_*0.02))
        a=math.radians(ang); d.line([(c,c),(c+c*0.62*math.sin(a),c-c*0.62*math.cos(a))],fill=ORANGE+(255,),width=int(W_*0.03))
        a2=math.radians(ang/12); d.line([(c,c),(c+c*0.4*math.sin(a2),c-c*0.4*math.cos(a2))],fill=CREAM+(255,),width=int(W_*0.04))
        d.ellipse((c-W_*0.04,c-W_*0.04,c+W_*0.04,c+W_*0.04),fill=ORANGE+(255,))
    return mk(size,size,f)
@functools.lru_cache(None)
def tomato(w,bad):
    def f(d,W_,H_):
        c=W_/2; col=(222,56,48) if not bad else (150,72,52)
        d.ellipse((W_*0.06,W_*0.14,W_*0.94,W_*0.96),fill=col+(255,))
        if not bad:
            d.polygon(ell(W_*0.34,W_*0.38,W_*0.10,W_*0.05,-0.7),fill=(255,255,255,120))
            gc=(74,150,60)
        else:
            for (x,y,r) in ((0.30,0.5,0.09),(0.62,0.62,0.12),(0.5,0.35,0.06),(0.72,0.38,0.07)):
                d.ellipse((W_*(x-r),W_*(y-r),W_*(x+r),W_*(y+r)),fill=(60,34,26,255))
            d.ellipse((W_*0.55,W_*0.25,W_*0.78,W_*0.42),fill=(112,132,72,255))
            gc=(120,110,50)
        for k in range(5):
            a=2*math.pi*k/5-1.57; d.polygon([(c,W_*0.2),(c+math.cos(a)*W_*0.2,W_*0.2+math.sin(a)*W_*0.1),(c+math.cos(a+0.5)*W_*0.08,W_*0.2+math.sin(a+0.5)*W_*0.04)],fill=gc+(255,))
    return mk(w,w,f)
@functools.lru_cache(None)
def carrot(w,bad):
    def f(d,W_,H_):
        body=(240,132,30) if not bad else (196,134,70)
        if not bad:
            d.polygon([(W_*0.28,H_*0.22),(W_*0.72,H_*0.22),(W_*0.52,H_*0.98),(W_*0.48,H_*0.98)],fill=body+(255,))
            for k in range(5): y=H_*(0.34+0.12*k); d.line([(W_*0.38+k*0.02*W_,y),(W_*0.50,y+H_*0.012)],fill=(205,100,20,255),width=int(W_*0.02))
            gl=(72,152,60)
            for dx in (-0.16,0,0.16): d.polygon([(W_*0.5,H_*0.24),(W_*(0.5+dx*1.6),H_*0.0),(W_*(0.5+dx*0.4+0.07),H_*0.24)],fill=gl+(255,))
        else:
            d.polygon([(W_*0.26,H_*0.24),(W_*0.70,H_*0.20),(W_*0.58,H_*0.60),(W_*0.78,H_*0.97),(W_*0.70,H_*0.98),(W_*0.44,H_*0.62)],fill=body+(255,))
            d.polygon([(W_*0.48,H_*0.24),(W_*0.30,H_*0.10),(W_*0.20,H_*0.20),(W_*0.40,H_*0.26)],fill=(130,120,50,255))
            d.polygon([(W_*0.55,H_*0.22),(W_*0.78,H_*0.12),(W_*0.82,H_*0.22),(W_*0.58,H_*0.26)],fill=(110,100,45,255))
    return mk(w,int(w*2.2),f)
@functools.lru_cache(None)
def lettuce(w,bad):
    def f(d,W_,H_):
        cols=[(70,160,60),(96,182,74),(54,132,52)] if not bad else [(130,128,60),(150,140,70),(110,100,48)]
        for k in range(7):
            a=2*math.pi*k/7; r=W_*0.2
            d.polygon(ell(W_/2+math.cos(a)*r,W_/2+math.sin(a)*r,W_*0.26,W_*0.17,a),fill=cols[k%3]+(255,))
        d.ellipse((W_*0.28,W_*0.28,W_*0.72,W_*0.72),fill=cols[1]+(255,))
        if bad:
            for (x,y) in ((0.3,0.45),(0.6,0.3),(0.55,0.62),(0.4,0.7)): d.ellipse((W_*(x-0.05),W_*(y-0.04),W_*(x+0.05),W_*(y+0.04)),fill=(70,50,30,255))
    return mk(w,w,f)
@functools.lru_cache(None)
def paper_bag(w):
    def f(d,W_,H_):
        d.polygon([(W_*0.08,H_*0.22),(W_*0.92,H_*0.22),(W_*0.86,H_),(W_*0.14,H_)],fill=(190,142,92,255))
        d.polygon([(W_*0.08,H_*0.22),(W_*0.92,H_*0.22),(W_*0.90,H_*0.30),(W_*0.10,H_*0.30)],fill=(166,120,74,255))
        d.polygon([(W_*0.5,H_*0.30),(W_*0.92,H_*0.22),(W_*0.86,H_),(W_*0.5,H_)],fill=(178,132,84,255))
    return mk(w,int(w*0.95),f)
@functools.lru_cache(None)
def clear_bag(w):
    def f(d,W_,H_):
        d.rounded_rectangle((W_*0.05,H_*0.10,W_*0.95,H_*0.97),radius=int(W_*0.08),fill=(255,255,255,48),outline=CREAM+(255,),width=int(W_*0.012))
        d.polygon([(W_*0.05,H_*0.10),(W_*0.95,H_*0.10),(W_*0.95,H_*0.02),(W_*0.05,H_*0.02)],fill=CREAM+(255,))
        rnd=random.Random(4)
        cols=[(240,132,30),(250,150,50),(88,168,70),(222,56,48),(250,205,60)]
        for k in range(46):
            x=W_*rnd.uniform(0.14,0.86); y=H_*rnd.uniform(0.28,0.9); r=W_*rnd.uniform(0.03,0.05)
            d.rounded_rectangle((x-r,y-r,x+r,y+r),radius=int(r*0.3),fill=rnd.choice(cols)+(255,))
        d.rounded_rectangle((W_*0.28,H_*0.42,W_*0.72,H_*0.66),radius=int(W_*0.03),fill=(30,48,34,235))
    return mk(w,int(w*0.72),f)
@functools.lru_cache(None)
def blender(w):
    def f(d,W_,H_):
        d.polygon([(W_*0.18,H_*0.08),(W_*0.82,H_*0.08),(W_*0.70,H_*0.72),(W_*0.30,H_*0.72)],fill=(230,236,226,150),outline=CREAM+(255,))
        d.polygon([(W_*0.235,H_*0.34),(W_*0.765,H_*0.34),(W_*0.70,H_*0.72),(W_*0.30,H_*0.72)],fill=(236,120,40,255))
        d.polygon([(W_*0.25,H_*0.34),(W_*0.40,H_*0.28),(W_*0.55,H_*0.36),(W_*0.75,H_*0.30),(W_*0.765,H_*0.34),(W_*0.235,H_*0.34)],fill=(88,168,70,255))
        d.rounded_rectangle((W_*0.14,H_*0.02,W_*0.86,H_*0.10),radius=int(W_*0.03),fill=(60,48,40,255))
        d.rounded_rectangle((W_*0.22,H_*0.72,W_*0.78,H_*0.98),radius=int(W_*0.05),fill=(70,60,52,255))
        d.ellipse((W_*0.46,H_*0.80,W_*0.54,H_*0.88),fill=ORANGE+(255,))
    return mk(w,int(w*1.25),f)
@functools.lru_cache(None)
def pot(w):
    def f(d,W_,H_):
        d.rounded_rectangle((W_*0.12,H_*0.36,W_*0.88,H_*0.92),radius=int(W_*0.08),fill=(96,104,100,255))
        d.rounded_rectangle((W_*0.08,H_*0.30,W_*0.92,H_*0.40),radius=int(W_*0.04),fill=(130,138,132,255))
        for sgn in (0,1): 
            x=W_*0.02 if sgn==0 else W_*0.90; d.rounded_rectangle((x,H_*0.44,x+W_*0.08,H_*0.52),radius=int(W_*0.03),fill=(70,76,72,255))
        d.polygon(ell(W_/2,H_*0.32,W_*0.36,H_*0.045),fill=(236,120,40,255))
        d.polygon(ell(W_/2,H_*0.32,W_*0.30,H_*0.03),fill=(250,150,60,255))
    return mk(w,int(w*0.8),f)
@functools.lru_cache(None)
def wa_bubble(w):
    def f(d,W_,H_):
        d.ellipse((0,0,W_,H_),fill=GREENW+(255,))
        d.ellipse((W_*0.2,W_*0.2,W_*0.8,W_*0.78),fill=(255,255,255,255))
        d.polygon([(W_*0.22,W_*0.72),(W_*0.20,W_*0.88),(W_*0.40,W_*0.76)],fill=(255,255,255,255))
        for k in range(3): x=W_*(0.36+0.14*k); d.ellipse((x-W_*0.04,W_*0.49-W_*0.04,x+W_*0.04,W_*0.49+W_*0.04),fill=GREENW+(255,))
    return mk(w,w,f)
@functools.lru_cache(None)
def pin(w):
    def f(d,W_,H_):
        d.polygon(ell(W_/2,W_*0.38,W_*0.34,W_*0.34),fill=RED+(255,))
        d.polygon([(W_*0.18,W_*0.52),(W_*0.82,W_*0.52),(W_*0.5,H_*0.98)],fill=RED+(255,))
        d.ellipse((W_*0.37,W_*0.25,W_*0.63,W_*0.51),fill=(250,240,230,255))
    return mk(w,int(w*1.25),f)
@functools.lru_cache(None)
def xmark(w):
    def f(d,W_,H_):
        d.ellipse((0,0,W_,H_),fill=RED+(255,))
        d.line([(W_*0.3,W_*0.3),(W_*0.7,W_*0.7)],fill=(255,255,255,255),width=int(W_*0.11))
        d.line([(W_*0.7,W_*0.3),(W_*0.3,W_*0.7)],fill=(255,255,255,255),width=int(W_*0.11))
    return mk(w,w,f)
@functools.lru_cache(None)
def check(w):
    def f(d,W_,H_):
        d.ellipse((0,0,W_,H_),fill=GREENW+(255,))
        d.line([(W_*0.27,W_*0.52),(W_*0.44,W_*0.68),(W_*0.74,W_*0.34)],fill=(255,255,255,255),width=int(W_*0.11),joint="curve")
    return mk(w,w,f)


# ---------------- personajes ----------------
SKIN_B=(168,112,78); SKIN_A=(214,160,116)
@functools.lru_cache(None)
def char(kind,mo,bl,w):
    """busto 420x540. kind 'B' abuela, 'A' Andrés. mo 0..4 apertura de boca, bl parpadeo."""
    S=2; Wc,Hc=420,540
    im=Image.new("RGBA",(Wc*S,Hc*S),(0,0,0,0)); d=ImageDraw.Draw(im)
    def E(cx,cy,rx,ry,fill,**k): d.ellipse(((cx-rx)*S,(cy-ry)*S,(cx+rx)*S,(cy+ry)*S),fill=fill+(255,) if len(fill)==3 else fill,**k)
    def R(x0,y0,x1,y1,r,fill): d.rounded_rectangle((x0*S,y0*S,x1*S,y1*S),radius=r*S,fill=fill+(255,))
    def L(pts,col,wd): d.line([(x*S,y*S) for x,y in pts],fill=col+(255,),width=int(wd*S),joint="curve")
    abu=(kind=="B"); skin=SKIN_B if abu else SKIN_A; dark=tuple(int(c*0.8) for c in skin)
    shirt=(176,64,98) if abu else (74,144,196)
    if abu: E(210,52,64,50,(208,208,202))                        # moño
    R(12,338,408,560,95,shirt)
    if abu: d.polygon([(x*S,y*S) for x,y in ((140,340),(280,340),(210,430))],fill=CREAM+(255,))
    else:   d.polygon([(x*S,y*S) for x,y in ((150,340),(270,340),(210,410))],fill=(240,240,236,255))
    R(172,282,248,360,24,dark)
    E(210,150,126,124,(208,208,202) if abu else (34,26,22))   # pelo atrás
    E(106,222,16,24,dark); E(314,222,16,24,dark)                # orejas
    E(210,205,108,124,skin)                                     # cara
    if abu:
        E(210,92,112,52,(208,208,202)); E(210,118,96,22,skin)   # flequillo
        L([(100,128),(130,100),(210,86),(290,100),(320,128)],(208,208,202),22)
    else:
        E(210,96,112,56,(34,26,22)); E(210,124,98,22,skin)
        d.polygon([(x*S,y*S) for x,y in ((98,110),(322,110),(300,70),(120,70))],fill=YEL+(255,))
        R(112,60,308,112,36,YEL)                                # gorra
        d.polygon([(x*S,y*S) for x,y in ((100,106),(320,106),(350,128),(70,128))],fill=YEL_D+(255,))
    # cejas y ojos
    bc=(150,150,146) if abu else (30,22,18)
    L([(120,172),(178,166)],bc,8); L([(242,166),(300,172)],bc,8)
    for ex in (150,270):
        if bl: L([(ex-18,208),(ex+18,208)],(40,28,24),6)
        else:
            E(ex,208,17,19,(255,255,255)); E(ex+2,210,9,11,(40,26,20)); E(ex+5,205,3,3,(255,255,255))
    if abu:
        for ex in (150,270): d.ellipse(((ex-34)*S,(208-34)*S,(ex+34)*S,(208+34)*S),outline=(110,72,40,255),width=5*S)
        L([(184,206),(236,206)],(110,72,40),5)
    E(210,256,15,11,dark)                                       # nariz
    E(118,268,22,13,tuple(int(c*0.86+120*0.14) for c in (skin[0],skin[1]*0.8,skin[2]*0.8))); E(302,268,22,13,tuple(int(c*0.86+120*0.14) for c in (skin[0],skin[1]*0.8,skin[2]*0.8)))
    my=300
    if mo==0:
        d.arc((184*S,(my-18)*S,236*S,(my+12)*S),20,160,fill=(120,50,50,255),width=7*S)
    else:
        ry=4+mo*5.5; E(210,my,26,ry,(104,32,38)); 
        if mo>=2: E(210,my+ry*0.45,18,ry*0.5,(214,90,100))
        if mo>=1: d.rectangle(((210-20)*S,(my-ry)*S,(210+20)*S,(my-ry+5)*S),fill=(250,250,246,255)) if mo>=2 else None
    if abu:
        for yy_ in (232,242): L([(96,yy_),(112,yy_+4)],dark,3); L([(324,yy_),(308,yy_+4)],dark,3)
    sp=im.resize((Wc*S//S,Hc*S//S),Image.LANCZOS)
    return sp.resize((int(Wc*w/420),int(Hc*w/420)),Image.LANCZOS)

@functools.lru_cache(None)
def hen(w,rooster=False):
    def f(d,W_,H_):
        u=W_/100.0
        def E_(cx,cy,rx,ry,col,rot=0): d.polygon([(x*u,y*u) for x,y in ell(cx,cy,rx,ry,rot,40)],fill=col+(255,))
        body=(176,92,44) if not rooster else (186,70,30); brk=(205,125,60) if not rooster else (230,150,40)
        tails=((20,34,34,56,(30,52,46)),(14,40,30,52,(42,78,66)),(22,24,28,50,(30,52,46)),(10,50,24,50,(120,60,30)))
        if rooster:
            for k,(a,b) in enumerate(((10,6),(4,16),(0,30),(2,44))): E_(a+12,b+34,16,34-k*4,(34+k*18,70+k*16,58+k*12),0.9-k*0.25)
        else:
            for tx,ty,rx,ry,c in tails: E_(tx,ty+20,rx*0.55,ry*0.55,c,-0.9)
        E_(46,56,34,25,body); E_(60,62,20,17,brk)
        E_(44,52,20,13,tuple(int(c*0.72) for c in body),-0.35)
        for k in range(4): d.line([(30*u+k*6*u,50*u+k*u),(38*u+k*6*u,58*u)],fill=(110,54,26,255),width=max(1,int(u*1.0)))
        E_(72,40,11,19,body,0.2); E_(79,26,11,11,(214,150,70) if not rooster else (230,160,50))
        cb=3 if not rooster else 5
        for k in range(cb): E_(72+k*4,15-(1.5 if rooster and k==1 else 0),4.2 if not rooster else 5.2,4.2 if not rooster else 6.5,(214,40,50))
        d.polygon([(89*u,24*u),(101*u,28.5*u),(89*u,32*u)],fill=(238,170,40,255))
        E_(87,36,3,5.5,(214,40,50))
        E_(83,24,2.3,2.3,(20,16,14)); E_(83.8,23.2,0.8,0.8,(255,255,255))
        for lx in (46,58):
            d.line([(lx*u,78*u),(lx*u,94*u)],fill=(232,180,50,255),width=int(u*3))
            d.line([(lx*u-3*u,95*u),(lx*u+6*u,95*u)],fill=(232,180,50,255),width=int(u*2.4))
    return mk(w,int(w*0.98),f)

@functools.lru_cache(None)
def tray(w):
    S=2; Wc=w*S; Hc=int(w*0.95)*S; u=Wc/100.0
    im=Image.new("RGBA",(Wc,Hc),(0,0,0,0)); d=ImageDraw.Draw(im)
    def E_(cx,cy,rx,ry,col,rot=0): d.polygon([(x*u,y*u) for x,y in ell(cx,cy,rx,ry,rot,40)],fill=col+(255,))
    d.rounded_rectangle((2*u,36*u,98*u,92*u),radius=int(8*u),fill=(238,234,222,255),outline=(200,196,184,255),width=int(1.4*u))
    E_(50,62,34,19,(244,214,160)); E_(46,56,22,10,(252,232,186))
    for sx in (-1,1):
        E_(50+sx*30,70,7,13,(236,196,134),sx*0.7); E_(50+sx*37,80,3.6,3.6,(255,252,244))
    ov=Image.new("RGBA",(Wc,Hc),(0,0,0,0)); od=ImageDraw.Draw(ov)
    od.rounded_rectangle((6*u,30*u,94*u,88*u),radius=int(10*u),fill=(255,255,255,50))
    od.polygon([(12*u,34*u),(30*u,34*u),(14*u,64*u),(10*u,64*u)],fill=(255,255,255,90))
    im.alpha_composite(ov); d=ImageDraw.Draw(im)
    d.rounded_rectangle((68*u,40*u,92*u,56*u),radius=int(2*u),fill=(214,40,50,255))
    for k in range(2): d.line([(71*u,45*u+k*5*u),(89*u,45*u+k*5*u)],fill=(255,255,255,255),width=int(1.4*u))
    return im.resize((w,int(w*0.95)),Image.LANCZOS)

@functools.lru_cache(None)
def mazorca(w):
    def f(d,W_,H_):
        d.polygon([(W_*0.30,H_*0.55),(W_*0.5,H_*0.98),(W_*0.7,H_*0.55)],fill=(88,158,70,255))
        d.rounded_rectangle((W_*0.28,H_*0.02,W_*0.72,H_*0.66),radius=int(W_*0.2),fill=(246,200,60,255))
        for r in range(8):
            for c in range(4): d.ellipse((W_*(0.31+c*0.1),H_*(0.07+r*0.07),W_*(0.31+c*0.1+0.075),H_*(0.07+r*0.07+0.055)),fill=(255,226,110,255))
        d.polygon([(W_*0.18,H_*0.30),(W_*0.40,H_*0.92),(W_*0.5,H_*0.5)],fill=(108,176,84,255))
        d.polygon([(W_*0.82,H_*0.30),(W_*0.60,H_*0.92),(W_*0.5,H_*0.5)],fill=(74,140,60,255))
    return mk(w,int(w*1.5),f)
@functools.lru_cache(None)
def yuca(w):
    def f(d,W_,H_):
        d.polygon([(W_*0.04,H_*0.30),(W_*0.30,H_*0.06),(W_*0.98,H_*0.58),(W_*0.92,H_*0.80),(W_*0.30,H_*0.96),(W_*0.04,H_*0.62)],fill=(150,106,66,255))
        d.polygon(ell(W_*0.17,H_*0.46,W_*0.13,H_*0.30),fill=(246,240,226,255))
        for k in range(4): x=W_*(0.38+0.14*k); d.line([(x,H_*(0.4+0.05*k)),(x+W_*0.05,H_*(0.62+0.03*k))],fill=(110,74,44,255),width=int(W_*0.018))
    return mk(w,int(w*0.62),f)
@functools.lru_cache(None)
def papa(w):
    def f(d,W_,H_):
        d.polygon(ell(W_/2,H_/2,W_*0.47,H_*0.43,-0.2),fill=(206,164,104,255))
        for (x,y) in ((0.32,0.4),(0.58,0.34),(0.64,0.6),(0.42,0.64)): d.ellipse((W_*(x-0.03),H_*(y-0.03),W_*(x+0.03),H_*(y+0.03)),fill=(140,102,60,255))
    return mk(w,int(w*0.82),f)
@functools.lru_cache(None)
def bowl(w):
    def f(d,W_,H_):
        d.polygon(ell(W_/2,H_*0.36,W_*0.46,H_*0.17),fill=(236,226,206,255))
        d.polygon(ell(W_/2,H_*0.37,W_*0.41,H_*0.13),fill=(238,176,64,255))
        for (x,y,c) in ((0.3,0.34,(246,200,60)),(0.5,0.40,(150,106,66)),(0.66,0.35,(246,200,60)),(0.42,0.33,(88,158,70)),(0.58,0.31,(206,164,104))):
            d.polygon(ell(W_*x,H_*y,W_*0.05,H_*0.035),fill=c+(255,))
        d.pieslice((W_*0.04,H_*0.04,W_*0.96,H_*1.44),0,180,fill=(236,226,206,255))
        d.rounded_rectangle((W_*0.30,H_*0.86,W_*0.70,H_*0.98),radius=int(W_*0.03),fill=(210,198,176,255))
    return mk(w,int(w*0.62),f)
@functools.lru_cache(None)
def flame(w):
    def f(d,W_,H_):
        d.polygon([(W_*0.5,0),(W_*0.92,H_*0.62),(W_*0.78,H_*0.98),(W_*0.22,H_*0.98),(W_*0.08,H_*0.62)],fill=(240,120,40,255))
        d.polygon([(W_*0.5,H_*0.3),(W_*0.76,H_*0.7),(W_*0.66,H_*0.98),(W_*0.34,H_*0.98),(W_*0.24,H_*0.7)],fill=(252,200,70,255))
    return mk(w,int(w*1.15),f)
def heart(w,col=RED):
    def f(d,W_,H_):
        d.polygon(ell(W_*0.3,W_*0.32,W_*0.24,W_*0.24),fill=col+(255,)); d.polygon(ell(W_*0.7,W_*0.32,W_*0.24,W_*0.24),fill=col+(255,))
        d.polygon([(W_*0.07,W_*0.42),(W_*0.93,W_*0.42),(W_*0.5,W_*0.95)],fill=col+(255,))
    return mk(w,w,f)
heart=functools.lru_cache(None)(heart)

@functools.lru_cache(None)
def panel_sprite():
    im=Image.new("RGBA",(940,285),(0,0,0,0)); d=ImageDraw.Draw(im)
    d.rounded_rectangle((2,2,937,282),radius=40,fill=(12,22,15,225),outline=ORANGE+(255,),width=4)
    return im
SPKCOL={"A":(120,190,236),"B":(244,140,160)}
SPKNAME={"A":"ANDRÉS","B":"LA ABUELA"}


@functools.lru_cache(None)
def egg(w):
    def f(d,W_,H_):
        d.polygon(ell(W_/2,H_*0.52,W_*0.42,H_*0.46),fill=(238,208,166,255))
        d.polygon(ell(W_*0.38,H_*0.36,W_*0.09,H_*0.15,0.5),fill=(252,238,212,255))
    return mk(w,int(w*1.25),f)
@functools.lru_cache(None)
def queso(w):
    def f(d,W_,H_):
        d.polygon([(W_*0.08,H_*0.38),(W_*0.60,H_*0.38),(W_*0.60,H_*0.86),(W_*0.08,H_*0.86)],fill=(246,242,230,255))
        d.polygon([(W_*0.08,H_*0.38),(W_*0.60,H_*0.38),(W_*0.92,H_*0.16),(W_*0.40,H_*0.16)],fill=(255,252,244,255))
        d.polygon([(W_*0.60,H_*0.38),(W_*0.92,H_*0.16),(W_*0.92,H_*0.64),(W_*0.60,H_*0.86)],fill=(214,206,184,255))
        for (x,y) in ((0.2,0.55),(0.4,0.7),(0.32,0.48)): d.ellipse((W_*(x-0.025),H_*(y-0.025),W_*(x+0.025),H_*(y+0.025)),fill=(214,206,184,255))
    return mk(w,int(w*0.9),f)


# =============== ESCENARIOS ===============
def grad(top,bot,y0=0,y1=None):
    y1=H if y1 is None else y1
    yy_=np.clip((np.arange(H)[:,None]-y0)/max(1,(y1-y0)),0,1)
    a=np.array(top,float)[None,None,:]*(1-yy_[...,None])+np.array(bot,float)[None,None,:]*yy_[...,None]
    return Image.fromarray(np.clip(np.repeat(a,W,axis=1),0,255).astype(np.uint8))
GRAD=functools.lru_cache(None)(grad)

@functools.lru_cache(None)
def hills(seed,ybase,amp,col,jag=1.0):
    rng=random.Random(seed); y0=int(ybase-amp*1.7); h=H-y0
    im=Image.new("RGBA",(W+400,h),(0,0,0,0)); d=ImageDraw.Draw(im)
    ph=[rng.uniform(0,6.28) for _ in range(3)]; fr=[rng.uniform(.004,.008),rng.uniform(.012,.02),rng.uniform(.03,.05)]
    pts=[]
    for x in range(0,W+401,8):
        v=0.55*math.sin(x*fr[0]+ph[0])+0.3*math.sin(x*fr[1]+ph[1])+0.15*math.sin(x*fr[2]+ph[2])*jag
        pts.append((x,amp*0.85-amp*0.8*v))
    d.polygon(pts+[(W+400,h),(0,h)],fill=col+(255,))
    return im,y0

@functools.lru_cache(None)
def jungle(seed,ybase,hmin,hmax,cols,n,palm=False):
    rng=random.Random(seed); top=int(ybase-hmax-120); h=H-top
    im=Image.new("RGBA",(W+400,h),(0,0,0,0)); d=ImageDraw.Draw(im)
    yb=ybase-top
    d.rectangle((0,yb,W+400,h),fill=cols[0]+(255,))
    for k in range(n):
        x=rng.uniform(0,W+400); th=rng.uniform(hmin,hmax); lean=rng.uniform(-30,30)
        tw=int(th*0.05)+5; c=cols[k%len(cols)]
        d.line([(x,yb+4),(x+lean,yb-th*0.78)],fill=tuple(int(v*0.7) for v in c)+(255,),width=tw)
        tx,ty=x+lean,yb-th*0.78
        if palm:
            for a in range(-70,71,28):
                ang=math.radians(a-90); L=th*0.42
                ex,ey=tx+math.cos(ang)*L,ty+math.sin(ang)*L*0.8+L*0.25*(abs(a)/70)
                d.line([(tx,ty),((tx+ex)/2,(ty+ey)/2-14),(ex,ey)],fill=c+(255,),width=max(4,int(th*0.04)),joint="curve")
        else:
            for j in range(6):
                rx=th*rng.uniform(0.16,0.26); ry=rx*rng.uniform(0.6,0.85)
                ox=rng.uniform(-rx*0.9,rx*0.9); oy=rng.uniform(-ry*0.7,ry*0.5)
                cc=cols[(k+j)%len(cols)]
                d.ellipse((tx+ox-rx,ty+oy-ry,tx+ox+rx,ty+oy+ry),fill=cc+(255,))
    return im,top

@functools.lru_cache(None)
def glow_sprite(r,col,peak=255):
    n=r*2; yy_,xx_=np.mgrid[0:n,0:n]; d_=np.sqrt((xx_-r)**2+(yy_-r)**2)/r
    a=np.clip(1-d_,0,1)**2.2*peak
    im=Image.new("RGBA",(n,n),col+(0,)); im.putalpha(Image.fromarray(a.astype(np.uint8)))
    return im
@functools.lru_cache(None)
def disc(r,col):
    S=2; im=Image.new("RGBA",(r*2*S,r*2*S),(0,0,0,0)); ImageDraw.Draw(im).ellipse((0,0,r*2*S-1,r*2*S-1),fill=col+(255,))
    return im.resize((r*2,r*2),Image.LANCZOS)
def layer(img,L,dx):
    im,y0=L; img.paste(im.convert("RGB"),(int(-200+dx),y0),im.getchannel("A"))

@functools.lru_cache(None)
def scrim():
    a=np.clip((np.arange(H)[:,None]-1290)/260.0,0,1)*205
    return Image.fromarray(np.repeat(a,W,axis=1).astype(np.uint8))
SCRIM=scrim(); BLACK=Image.new("RGB",(W,H),(6,12,8))

# ---------- sprites nuevos ----------
@functools.lru_cache(None)
def yucac(w,body=(150,106,66),cut=(246,240,226)):
    def f(d,W_,H_):
        d.polygon([(W_*0.04,H_*0.30),(W_*0.30,H_*0.06),(W_*0.98,H_*0.58),(W_*0.92,H_*0.80),(W_*0.30,H_*0.96),(W_*0.04,H_*0.62)],fill=body+(255,))
        d.polygon(ell(W_*0.17,H_*0.46,W_*0.13,H_*0.30),fill=cut+(255,))
        dk=tuple(int(c*0.72) for c in body)
        for k in range(4): x=W_*(0.38+0.14*k); d.line([(x,H_*(0.4+0.05*k)),(x+W_*0.05,H_*(0.62+0.03*k))],fill=dk+(255,),width=int(W_*0.018))
    return mk(w,int(w*0.62),f)
@functools.lru_cache(None)
def plant(w,g):
    """mata de yuca: tallo con hojas palmeadas; g 0..10 crecimiento"""
    Wc,Hc=w,int(w*1.5); S=2; im=Image.new("RGBA",(Wc*S,Hc*S),(0,0,0,0)); d=ImageDraw.Draw(im)
    k=g/10.0; bx=Wc*S/2; by=Hc*S*0.98; th=Hc*S*0.62*k+4
    d.line([(bx,by),(bx+Wc*S*0.02,by-th)],fill=(122,92,60,255),width=int(Wc*S*0.045))
    for j in range(1,5):
        yy_=by-th*j/5; d.ellipse((bx-8,yy_-8,bx+8,yy_+8),fill=(96,70,44,255))
    def leaf(cx,cy,ang,L):
        for a in range(-60,61,20):
            aa=math.radians(ang+a); ex,ey=cx+math.cos(aa)*L,cy+math.sin(aa)*L
            pts=ell((cx+ex)/2,(cy+ey)/2,L*0.5,L*0.10,aa,20)
            d.polygon(pts,fill=(58,150,66,255) if a%40 else (76,172,80,255))
        d.line([(cx,cy),(cx+math.cos(math.radians(ang))*L*0.15,cy+math.sin(math.radians(ang))*L*0.15)],fill=(96,120,60,255),width=5)
    if k>0.25:
        for (j,ang,L) in ((2,-150,0.30),(3,-30,0.30),(4,-165,0.36),(4,-15,0.36),(5,-90,0.40)):
            if k*5>=j-0.2:
                yy_=by-th*min(j,5)/5; sc=min(1,(k*5-j+1)); leaf(bx,yy_,ang,Wc*S*L*sc)
    return im.resize((Wc,Hc),Image.LANCZOS)
@functools.lru_cache(None)
def withered(w):
    Wc,Hc=w,int(w*1.3); S=2; im=Image.new("RGBA",(Wc*S,Hc*S),(0,0,0,0)); d=ImageDraw.Draw(im)
    bx=Wc*S/2; by=Hc*S*0.98
    pts=[(bx,by),(bx+10,by-Hc*S*0.35),(bx+Wc*S*0.18,by-Hc*S*0.55),(bx+Wc*S*0.30,by-Hc*S*0.45)]
    d.line(pts,fill=(150,116,62,255),width=int(Wc*S*0.05),joint="curve")
    for (x,y,a) in ((bx-6,by-Hc*S*0.3,200),(bx+Wc*S*0.1,by-Hc*S*0.5,-20)):
        e=ell(x-Wc*S*0.12,y+Hc*S*0.03,Wc*S*0.15,Wc*S*0.035,math.radians(25),20); d.polygon(e,fill=(170,132,70,255))
    return im.resize((Wc,Hc),Image.LANCZOS)
@functools.lru_cache(None)
def warn(w):
    def f(d,W_,H_):
        d.polygon([(W_/2,H_*0.04),(W_*0.97,H_*0.92),(W_*0.03,H_*0.92)],fill=(240,190,40,255),outline=(60,40,10,255))
        d.line([(W_/2,H_*0.32),(W_/2,H_*0.62)],fill=(40,28,10,255),width=int(W_*0.09))
        d.ellipse((W_*0.46,H_*0.7,W_*0.54,H_*0.78),fill=(40,28,10,255))
    return mk(w,w,f)
@functools.lru_cache(None)
def ship(w):
    def f(d,W_,H_):
        d.polygon([(W_*0.08,H_*0.62),(W_*0.92,H_*0.62),(W_*0.78,H_*0.92),(W_*0.22,H_*0.92)],fill=(120,74,38,255))
        d.rectangle((W_*0.08,H_*0.6,W_*0.92,H_*0.65),fill=(86,52,26,255))
        d.line([(W_*0.5,H_*0.62),(W_*0.5,H_*0.04)],fill=(80,54,30,255),width=int(W_*0.02))
        d.polygon([(W_*0.52,H_*0.08),(W_*0.86,H_*0.50),(W_*0.52,H_*0.56)],fill=(246,239,226,255))
        d.polygon([(W_*0.48,H_*0.16),(W_*0.18,H_*0.50),(W_*0.48,H_*0.56)],fill=(236,226,204,255))
        d.polygon([(W_*0.5,H_*0.04),(W_*0.64,H_*0.09),(W_*0.5,H_*0.14)],fill=ORANGE+(255,))
    return mk(w,int(w*0.75),f)
@functools.lru_cache(None)
def canoe(w):
    def f(d,W_,H_):
        d.polygon([(0,H_*0.35),(W_,H_*0.35),(W_*0.86,H_*0.9),(W_*0.14,H_*0.9)],fill=(132,84,42,255))
        d.ellipse((W_*0.42,H_*0.0,W_*0.58,H_*0.28),fill=(214,160,116,255)); d.rounded_rectangle((W_*0.40,H_*0.26,W_*0.60,H_*0.5),radius=int(W_*0.04),fill=ORANGE+(255,))
    return mk(w,int(w*0.42),f)
@functools.lru_cache(None)
def casabe(w):
    def f(d,W_,H_):
        d.polygon(ell(W_/2,H_/2,W_*0.48,H_*0.48),fill=(222,184,116,255)); d.polygon(ell(W_/2,H_/2,W_*0.42,H_*0.42),fill=(238,206,142,255))
        for k in range(-3,4):
            d.line([(W_*0.15,H_*(0.5+k*0.1)),(W_*0.85,H_*(0.5+k*0.1))],fill=(214,172,104,255),width=int(W_*0.012))
            d.line([(W_*(0.5+k*0.1),H_*0.15),(W_*(0.5+k*0.1),H_*0.85)],fill=(214,172,104,255),width=int(W_*0.012))
        for (x,y) in ((0.3,0.35),(0.62,0.3),(0.7,0.62),(0.38,0.7),(0.5,0.5)): d.ellipse((W_*(x-0.03),H_*(y-0.03),W_*(x+0.03),H_*(y+0.03)),fill=(190,140,76,255))
    return mk(w,w,f)
@functools.lru_cache(None)
def bollo(w):
    def f(d,W_,H_):
        d.rounded_rectangle((W_*0.05,H_*0.12,W_*0.95,H_*0.88),radius=int(W_*0.18),fill=(92,150,70,255))
        for k in range(6): d.line([(W_*(0.12+k*0.15),H_*0.14),(W_*(0.12+k*0.15),H_*0.86)],fill=(70,120,54,255),width=int(W_*0.02))
        d.ellipse((W_*0.02,H_*0.2,W_*0.2,H_*0.8),fill=(246,226,160,255))
        for x in (0.42,0.7): d.rectangle((W_*x,H_*0.1,W_*(x+0.04),H_*0.9),fill=(196,160,100,255))
    return mk(w,int(w*0.62),f)
@functools.lru_cache(None)
def enyucado(w):
    def f(d,W_,H_):
        d.polygon([(W_*0.06,H_*0.42),(W_*0.94,H_*0.42),(W_*0.94,H_*0.92),(W_*0.06,H_*0.92)],fill=(240,208,142,255))
        d.polygon([(W_*0.04,H_*0.20),(W_*0.96,H_*0.20),(W_*0.94,H_*0.46),(W_*0.06,H_*0.46)],fill=(178,104,44,255))
        for (x,y) in ((0.2,0.6),(0.4,0.72),(0.62,0.6),(0.78,0.74),(0.5,0.84),(0.3,0.82)): d.ellipse((W_*(x-0.025),H_*(y-0.02),W_*(x+0.025),H_*(y+0.02)),fill=(150,92,40,255))
        for (x,y) in ((0.3,0.3),(0.55,0.28),(0.75,0.32)): d.ellipse((W_*(x-0.03),H_*(y-0.015),W_*(x+0.03),H_*(y+0.015)),fill=(246,226,180,255))
    return mk(w,int(w*0.7),f)

# ---------- mapas ----------
SA=[(12,-71.5),(11,-74),(10.5,-75.5),(9,-76),(8,-77),(7,-77.5),(4,-77.5),(1.5,-79),(-2,-80.5),(-4,-81),(-6,-81),(-9,-79.5),(-13,-76.5),(-17,-72),(-20,-70.2),(-26,-70.5),(-33,-71.6),(-37,-73.5),(-42,-73.8),(-47,-75),(-52,-74),(-54,-71),(-55,-67),(-52.5,-68.5),(-50,-69),(-46,-67.5),(-42,-65),(-39,-62),(-38.5,-57.5),(-35,-57),(-34.5,-54),(-32,-52),(-29,-49.5),(-26,-48.5),(-23.5,-45),(-23,-42),(-21.5,-40),(-18,-39),(-13,-38.5),(-9,-35),(-5.5,-35),(-3,-40),(-2.5,-44),(-1,-48),(0,-50),(2,-50),(4.5,-52),(6,-55),(7,-58),(8.5,-60),(10.5,-62),(10.7,-64),(10.5,-67),(11,-70)]
AF=[(35.8,-5.9),(33,-8),(30,-9.8),(28,-12),(24,-15.5),(21,-17),(16,-16.5),(12.5,-17),(9,-13.5),(6,-10.5),(4.5,-7.5),(5,-2),(4.5,1.5),(6,3.5),(4.3,6.5),(4,9),(1,9.5),(-2,9.5),(-6,12),(-10,13.5),(-15,12),(-20,13),(-25,14.5),(-29,16.5),(-34,18.4),(-34.8,20),(-34,25),(-31,30),(-26,32.8),(-21,35.5),(-16,39.5),(-10.5,40.5),(-5,39.3),(-1,41),(4,47.5),(8,50.5),(11.8,51.2),(12,43.3),(15,40),(18,38),(22,36.8),(27,34),(30,32.5),(31.3,32),(31,29.5),(32.5,23),(33,15),(33,11),(37,10),(37,3),(36.5,-1)]
AMAZON=[(-4,-73.5),(-3.7,-70),(-3.1,-67),(-3.3,-64),(-3.2,-60),(-2.6,-57),(-2,-54),(-1.6,-51),(-0.2,-50)]
MADEIRA=[(-14,-65),(-11.5,-65.3),(-9,-64),(-6,-61.5),(-3.4,-59.2)]
def mproj(cx_lon,cy_lat,sc,ox,oy):
    return lambda lat,lon:(ox+(lon-cx_lon)*sc, oy+(cy_lat-lat)*sc)
MAP_SA=mproj(-58,-22,13,540,880)
MAP_AT=mproj(-15,-9,7.5,540,880)
@functools.lru_cache(None)
def land(kind):
    S=2; im=Image.new("RGBA",(W*S,H*S),(0,0,0,0)); d=ImageDraw.Draw(im)
    def poly(pts,P,fill,line):
        pp=[tuple(v*S for v in P(la,lo)) for la,lo in pts]
        d.polygon(pp,fill=fill+(255,)); d.line(pp+[pp[0]],fill=line+(255,),width=5*S,joint="curve")
    if kind=="sa": poly(SA,MAP_SA,(52,108,68),(132,190,120))
    else:
        poly(SA,MAP_AT,(52,108,68),(132,190,120)); poly(AF,MAP_AT,(88,106,62),(170,196,120))
    return im.resize((W,H),Image.LANCZOS)
def polyline_part(pts,P,f):
    pp=[P(la,lo) for la,lo in pts]
    ln=[math.dist(pp[i],pp[i+1]) for i in range(len(pp)-1)]; tot=sum(ln); tgt=tot*clamp(f); out=[pp[0]]; acc=0
    for i,L in enumerate(ln):
        if acc+L<=tgt: out.append(pp[i+1]); acc+=L
        else:
            r=(tgt-acc)/L; out.append((pp[i][0]+(pp[i+1][0]-pp[i][0])*r,pp[i][1]+(pp[i+1][1]-pp[i][1])*r)); break
    return out

# ---------- fondos por escena ----------
def sway(t,spd,amp=90): return amp*math.sin(t*spd)
# =============== PERSONAJES Y OBJETOS: POLLITOS ===============
@functools.lru_cache(None)
def chick(w,clump=0,sad=False):
    def f(d,W_,H_):
        u=W_/100.0
        def E_(cx,cy,rx,ry,col,rot=0): d.polygon([(x*u,y*u) for x,y in ell(cx,cy,rx,ry,rot,40)],fill=col+(255,))
        Y=(250,205,70); YD=(232,170,40)
        for a in (-0.5,0.0,0.5): E_(17,52+a*8,7,3.2,YD,a-0.2)
        E_(48,60,31,25,Y); E_(76,38,16,16,Y); E_(52,62,17,11,YD,-0.25)
        E_(70,50,9,6,(252,226,130),0.3)
        d.polygon([(90*u,36*u),(102*u,40*u),(90*u,44*u)],fill=(236,130,50,255))
        E_(81,34,2.6,2.6,(30,20,14)); E_(81.8,33.2,0.9,0.9,(255,255,255))
        E_(86,41,2.6,1.6,(244,150,130))
        if sad: d.line([(76*u,28*u),(85*u,31*u)],fill=(80,50,20,255),width=max(2,int(u*1.2)))
        for lx in (44,58):
            d.line([(lx*u,82*u),(lx*u,95*u)],fill=(236,130,50,255),width=int(u*2.4))
            d.line([(lx*u-3*u,96*u),(lx*u+5*u,96*u)],fill=(236,130,50,255),width=int(u*2.2))
        if clump>0:
            c=clump/5.0; rx=2.5+8*c; ry=2.5+7*c
            E_(18,60,rx,ry,(120,82,46)); E_(16.5,62,rx*0.6,ry*0.55,(86,56,30)); E_(20,57.5,rx*0.35,ry*0.3,(150,108,64))
    return mk(w,int(w*1.0),f)
def tail_of(cx,cy,w): return (cx-w*0.5+0.18*w, cy-w*0.5+0.60*w)

@functools.lru_cache(None)
def magn(w):
    def f(d,W_,H_):
        d.line([(W_*0.62,W_*0.62),(W_*0.95,W_*0.95)],fill=(120,80,46,255),width=int(W_*0.1))
        d.ellipse((W_*0.04,W_*0.04,W_*0.68,W_*0.68),outline=CREAM+(255,),width=int(W_*0.07))
    return mk(w,w,f)
@functools.lru_cache(None)
def thermo(w,level=0.7,col=(214,50,50)):
    def f(d,W_,H_):
        tw=W_*0.34; x0=W_/2-tw/2; bulb=W_*0.62
        d.rounded_rectangle((x0,0,x0+tw,H_-bulb*0.5),radius=int(tw/2),fill=(246,240,228,255),outline=(90,100,92,255),width=int(W_*0.03))
        d.ellipse((W_/2-bulb/2,H_-bulb,W_/2+bulb/2,H_),fill=col+(255,))
        top=(H_-bulb)*(1-level)+W_*0.1
        d.rounded_rectangle((W_/2-tw*0.2,top,W_/2+tw*0.2,H_-bulb*0.5),radius=int(tw*0.2),fill=col+(255,))
        for k in range(6):
            y=W_*0.15+k*(H_-bulb-W_*0.2)/5; d.line([(x0+tw+W_*0.03,y),(x0+tw+W_*0.14,y)],fill=(90,100,92,255),width=int(W_*0.025))
    return mk(w,int(w*3.1),f)
def thermo_q(w,level,col): return thermo(w,round(level*20)/20,col)
@functools.lru_cache(None)
def sack(w):
    def f(d,W_,H_):
        d.polygon([(W_*0.1,H_*0.16),(W_*0.9,H_*0.16),(W_*0.96,H_*0.96),(W_*0.04,H_*0.96)],fill=(206,164,100,255))
        d.polygon([(W_*0.1,H_*0.16),(W_*0.9,H_*0.16),(W_*0.84,H_*0.04),(W_*0.16,H_*0.04)],fill=(180,138,80,255))
        d.rectangle((W_*0.06,H_*0.5,W_*0.94,H_*0.76),fill=(250,238,206,255))
        for k in range(3):
            x=W_*(0.32+0.18*k); d.polygon(ell(x,H_*0.63,W_*0.05,H_*0.07,0.4),fill=(214,160,50,255))
        d.line([(W_*0.5,H_*0.42),(W_*0.5,H_*0.82)],fill=(120,90,40,255),width=max(2,int(W_*0.02)))
    return mk(w,int(w*1.15),f)
@functools.lru_cache(None)
def crate(w):
    def f(d,W_,H_):
        for x,y in ((0.3,0.22),(0.5,0.16),(0.7,0.22)):
            d.polygon(ell(W_*x,H_*y,W_*0.09,W_*0.09),fill=(250,205,70,255)); d.polygon([(W_*(x+0.07),H_*(y)-3),(W_*(x+0.13),H_*y),(W_*(x+0.07),H_*y+3)],fill=(236,130,50,255))
        d.rounded_rectangle((W_*0.04,H_*0.3,W_*0.96,H_*0.96),radius=int(W_*0.04),fill=(176,130,78,255),outline=(110,74,40,255),width=int(W_*0.02))
        for k in range(5): d.rounded_rectangle((W_*(0.12+k*0.17),H_*0.46,W_*(0.2+k*0.17),H_*0.64),radius=int(W_*0.03),fill=(60,38,22,255))
    return mk(w,int(w*0.8),f)
@functools.lru_cache(None)
def snow(w):
    def f(d,W_,H_):
        c=W_/2; col=(190,232,255,255)
        for k in range(6):
            a=math.pi*k/3; ex,ey=c+c*0.92*math.cos(a),c+c*0.92*math.sin(a)
            d.line([(c,c),(ex,ey)],fill=col,width=int(W_*0.07))
            for s_ in (0.55,0.8):
                px,py=c+c*s_*math.cos(a),c+c*s_*math.sin(a)
                for sg in (-1,1):
                    b=a+sg*0.7; d.line([(px,py),(px+c*0.22*math.cos(b),py+c*0.22*math.sin(b))],fill=col,width=int(W_*0.045))
    return mk(w,w,f)
@functools.lru_cache(None)
def drop(w,col=(110,190,240)):
    def f(d,W_,H_):
        d.polygon([(W_*0.5,0),(W_*0.86,H_*0.58),(W_*0.14,H_*0.58)],fill=col+(255,))
        d.polygon(ell(W_*0.5,H_*0.68,W_*0.37,H_*0.3),fill=col+(255,))
        d.polygon(ell(W_*0.36,H_*0.66,W_*0.07,H_*0.12,0.4),fill=(255,255,255,170))
    return mk(w,int(w*1.25),f)
@functools.lru_cache(None)
def lamp(w):
    def f(d,W_,H_):
        d.line([(W_*0.5,0),(W_*0.5,H_*0.2)],fill=(60,60,60,255),width=int(W_*0.04))
        d.pieslice((W_*0.08,H_*0.14,W_*0.92,H_*0.14+W_*0.84),180,360,fill=(176,184,176,255))
        d.rectangle((W_*0.08,H_*0.14+W_*0.42-2,W_*0.92,H_*0.14+W_*0.46),fill=(120,128,120,255))
        d.polygon(ell(W_*0.5,H_*0.14+W_*0.5,W_*0.17,W_*0.13),fill=(255,176,60,255))
        d.polygon(ell(W_*0.5,H_*0.14+W_*0.5,W_*0.09,W_*0.07),fill=(255,236,170,255))
    return mk(w,int(w*0.76),f)
@functools.lru_cache(None)
def bowlw(w):
    def f(d,W_,H_):
        d.pieslice((W_*0.04,H_*0.1,W_*0.96,H_*1.5),0,180,fill=(236,226,206,255))
        d.polygon(ell(W_*0.5,H_*0.3,W_*0.46,H_*0.2),fill=(110,190,240,255))
        d.polygon(ell(W_*0.4,H_*0.28,W_*0.12,H_*0.05,0.1),fill=(190,228,250,255))
    return mk(w,int(w*0.62),f)
@functools.lru_cache(None)
def cloth(w):
    def f(d,W_,H_):
        d.rounded_rectangle((0,W_*0.1,W_,H_*0.94),radius=int(W_*0.1),fill=(150,206,236,255))
        for k in range(1,4): d.line([(W_*0.05,H_*(0.16+k*0.2)),(W_*0.95,H_*(0.16+k*0.2))],fill=(236,246,252,255),width=int(W_*0.03))
        d.polygon([(W_*0.72,H_*0.94),(W_,H_*0.94),(W_,H_*0.7)],fill=(112,172,206,255))
    return mk(w,int(w*0.8),f)
@functools.lru_cache(None)
def calendar(w):
    def f(d,W_,H_):
        d.rounded_rectangle((0,H_*0.08,W_,H_),radius=int(W_*0.08),fill=(250,244,230,255))
        d.rounded_rectangle((0,H_*0.08,W_,H_*0.3),radius=int(W_*0.08),fill=RED+(255,)); d.rectangle((0,H_*0.2,W_,H_*0.3),fill=RED+(255,))
        for x in (0.25,0.75): d.rounded_rectangle((W_*(x-0.04),0,W_*(x+0.04),H_*0.18),radius=int(W_*0.04),fill=(80,80,80,255))
    return mk(w,int(w*1.05),f)
@functools.lru_cache(None)
def vetcross(w):
    def f(d,W_,H_):
        d.rounded_rectangle((0,0,W_,H_),radius=int(W_*0.22),fill=(250,244,230,255))
        d.rounded_rectangle((W_*0.38,W_*0.14,W_*0.62,W_*0.86),radius=int(W_*0.05),fill=GREENW+(255,))
        d.rounded_rectangle((W_*0.14,W_*0.38,W_*0.86,W_*0.62),radius=int(W_*0.05),fill=GREENW+(255,))
    return mk(w,w,f)

# =============== ESCENARIOS ===============
@functools.lru_cache(None)
def barn_wall(base,seed=1):
    rng=random.Random(seed); im=Image.new("RGB",(W,H),base); d=ImageDraw.Draw(im)
    for x in range(0,W,108):
        k=rng.uniform(0.86,1.1); d.rectangle((x,0,x+104,H),fill=tuple(min(255,int(c*k)) for c in base))
        d.line([(x+104,0),(x+104,H)],fill=tuple(int(c*0.55) for c in base),width=4)
        for _ in range(3):
            y=rng.randint(100,1700); d.line([(x+20,y),(x+20,y+rng.randint(60,200))],fill=tuple(int(c*0.8) for c in base),width=3)
    return im
@functools.lru_cache(None)
def straw_floor(y0,seed=2):
    rng=random.Random(seed); im=Image.new("RGBA",(W,H),(0,0,0,0)); d=ImageDraw.Draw(im)
    d.rectangle((0,y0,W,H),fill=(196,152,76,255))
    for _ in range(900):
        x=rng.uniform(0,W); y=rng.uniform(y0,H); L=rng.uniform(30,90); a=rng.uniform(-0.5,0.5)
        c=rng.choice([(232,196,108),(170,126,58),(216,170,86)])
        d.line([(x,y),(x+L*math.cos(a),y+L*math.sin(a))],fill=c+(255,),width=4)
    return im
@functools.lru_cache(None)
def vignette():
    yy_,xx_=np.mgrid[0:H//4,0:W//4]; d_=np.sqrt(((xx_-W/8)/(W/8))**2+((yy_-H/8)/(H/8))**2)
    a=np.clip((d_-0.55)/0.9,0,1)**1.5*150
    return Image.fromarray(a.astype(np.uint8)).resize((W,H),Image.BILINEAR)
def put_floor(img,y0,seed=2):
    f=straw_floor(y0,seed); img.paste(f.convert("RGB"),(0,0),f.getchannel("A"))
def glowat(img,x,y,r,col,peak=200):
    r=int(r); peak=int(peak//10*10); g=glow_sprite(r//10*10,col,peak); r=r//10*10; img.paste(g.convert("RGB"),(int(x-r),int(y-r)),g.getchannel("A"))
def sway(t,spd,amp=90): return amp*math.sin(t*spd)

def backdrop(si,t,lt):
    if si==0:
        img=GRAD((250,196,128),(255,236,184),0,1100).copy()
        glowat(img,780,520,500,(255,224,150),210)
        layer(img,hills(51,1060,70,(150,190,112)),sway(t,0.2,30)); layer(img,hills(52,1220,60,(110,160,84)),sway(t,0.3,50))
        fence=Image.new("RGBA",(W,200),(0,0,0,0)); fd=ImageDraw.Draw(fence)
        for x in range(10,W,120): fd.rectangle((x,40,x+26,200),fill=(128,86,48,255))
        fd.rectangle((0,70,W,92),fill=(150,104,60,255)); fd.rectangle((0,130,W,152),fill=(150,104,60,255))
        img.paste(fence.convert("RGB"),(0,1130),fence.getchannel("A"))
        put_floor(img,1330,5); return img
    if si==1:
        img=barn_wall((88,56,38),3).copy(); glowat(img,540,900,700,(255,190,110),120)
        img.paste(Image.new("RGB",(W,H),(0,0,0)),(0,0),vignette()); put_floor(img,1350,6); return img
    if si==2:
        img=GRAD((250,236,200),(236,208,150),0,1500).copy()
        rng=random.Random(9)
        for k in range(14):
            x=(rng.uniform(0,W)+20*math.sin(t*0.6+k))%W; y=rng.uniform(300,1500); r=rng.randint(50,130)
            glowat(img,x,y,r,(255,246,214),90)
        put_floor(img,1380,7); return img
    if si==3:
        img=GRAD((26,10,18),(66,24,34),0,1500).copy()
        glowat(img,400,1030,520+30*math.sin(t*5),(220,50,70),130+40*math.sin(t*5))
        img.paste(Image.new("RGB",(W,H),(0,0,0)),(0,0),vignette()); return img
    if si==4:
        img=GRAD((58,66,120),(244,172,124),0,1250).copy()
        glowat(img,300,1180,420,(255,206,140),170)
        layer(img,hills(61,1090,70,(60,70,110)),sway(t,0.2,30)); layer(img,hills(62,1230,60,(40,52,84)),sway(t,0.3,50))
        rd=Image.new("RGB",(W,380),(52,54,64)); d=ImageDraw.Draw(rd)
        for k in range(-1,8): x=(k*190+t*220)%(W+190)-190; d.rectangle((x,170,x+100,184),fill=(240,226,170))
        img.paste(rd,(0,1330)); return img
    if si==5:
        img=barn_wall((128,76,40),4).copy(); glowat(img,540,560,760,(255,170,70),220+30*math.sin(t*3))
        img.paste(Image.new("RGB",(W,H),(0,0,0)),(0,0),vignette()); put_floor(img,1380,8); return img
    if si==6:
        img=GRAD((246,238,220),(222,204,172),0,1300).copy()
        wd=Image.new("RGB",(320,280),(190,226,244)); d=ImageDraw.Draw(wd); d.rectangle((156,0,164,280),fill=(250,250,250)); d.rectangle((0,136,320,144),fill=(250,250,250))
        img.paste(wd,(700,500)); glowat(img,860,640,400,(255,248,214),110)
        tb=Image.new("RGB",(W,640),(164,112,66)); d=ImageDraw.Draw(tb); d.rectangle((0,0,W,22),fill=(196,142,86))
        for x in range(0,W,230): d.line([(x,22),(x,640)],fill=(140,94,52),width=4)
        img.paste(tb,(0,1280)); return img
    if si==7:
        img=GRAD((34,22,18),(122,70,34),0,1500).copy()
        cone=Image.new("RGBA",(W,H),(0,0,0,0)); cd=ImageDraw.Draw(cone)
        cd.polygon([(500,640),(580,640),(960,1500),(120,1500)],fill=(255,190,90,int(70+14*math.sin(t*4))))
        img.paste(cone.convert("RGB"),(0,0),cone.getchannel("A"))
        glowat(img,540,680,420,(255,180,70),200); put_floor(img,1400,9); return img
    if si==8:
        img=barn_wall((100,66,40),5).copy(); glowat(img,540,1000,700,(255,200,120),90)
        img.paste(Image.new("RGB",(W,H),(0,0,0)),(0,0),vignette()); put_floor(img,1370,10); return img
    if si==9:
        img=GRAD((196,230,228),(238,248,246),0,1400).copy()
        pl=Image.new("RGBA",(W,H),(0,0,0,0)); d=ImageDraw.Draw(pl)
        for r in range(0,H,220):
            for c in range(-110 if (r//220)%2 else 0,W,220):
                d.rectangle((c+98,r+80,c+112,r+140),fill=(255,255,255,120)); d.rectangle((c+80,r+98,c+130,r+112),fill=(255,255,255,120))
        img.paste(pl.convert("RGB"),(0,0),pl.getchannel("A"))
        fl=Image.new("RGB",(W,540),(170,206,204)); d=ImageDraw.Draw(fl); d.rectangle((0,0,W,16),fill=(120,160,158)); img.paste(fl,(0,1380)); return img
    return None

# ---------- eventos ----------
SFX=[]
def sfx(t,kind,g=1.0): SFX.append((t,kind,g))
def sa(lt,d,fi=0.35,fo=0.30): return min(eo(lt/fi),eo((d-lt)/fo))
W_=twhere
E={}
E["colita"]=W_(0,"colita"); E["pollitos"]=W_(0,"pollitos")
E["nada"]=W_(1,"nada,"); E["grave"]=W_(1,"grave.")
E["tapada"]=W_(2,"tapada:"); E["heces"]=W_(2,"heces"); E["secan"]=W_(2,"secan"); E["pegan"]=W_(2,"pegan"); E["salida"]=W_(2,"salida.")
E["queda"]=W_(3,"queda"); E["bano"]=W_(3,"baño."); E["ayuda"]=W_(3,"ayuda,"); E["morir"]=W_(3,"morir.")
E["estres"]=W_(4,"estrés:"); E["viaje"]=W_(4,"viaje,"); E["frio"]=W_(4,"frío,"); E["temp"]=W_(4,"temperatura"); E["alim"]=W_(4,"alimento.")
E["agua"]=W_(5,"agua"); E["fria"]=W_(5,"fría,"); E["mala"]=W_(5,"mala"); E["calor"]=W_(5,"calor,"); E["deshi"]=W_(5,"deshidrata.")
E["calma"]=W_(6,"calma:"); E["pano"]=W_(6,"paño"); E["tibio"]=W_(6,"tibio"); E["zona"]=W_(6,"zona,"); E["mojar"]=W_(6,"mojar")
E["secalo"]=W_(7,"Sécalo"); E["devu"]=W_(7,"devuélvelo"); E["calor7"]=W_(7,"calor,"); E["regulan"]=W_(7,"regulan"); E["enfrian"]=W_(7,"enfrían")
E["crian"]=W_(8,"criadora:"); E["treinta"]=W_(8,"treinta"); E["grados"]=W_(8,"grados"); E["agua8"]=W_(8,"agua"); E["alim8"]=W_(8,"alimento")
E["dos"]=W_(9,"dos"); E["sem"]=W_(9,"semanas"); E["varios"]=W_(9,"varios"); E["vet"]=W_(9,"veterinario.")
E["atl"]=W_(10,"Atlántico.")
for s,d in T_SC: sfx(s,"whoosh",0.9)
for k in ("colita","grave","tapada","secan","pegan","bano","ayuda","viaje","frio","temp","alim","fria","mala","calor","pano","zona","mojar","secalo","calor7","treinta","agua8","alim8","dos","varios","vet"): sfx(E[k],"pop",0.7)
sfx(E["bano"],"stamp",0.6); sfx(E["morir"],"alarm",0.35); sfx(E["zona"],"chime",0.5); sfx(E["alim8"],"chime",0.6); sfx(E["vet"],"chime",0.6)
sfx(T_SC[10][0]+0.25,"sparkle")

def poptxt(img,txt,kind,size,col,x,y,t0,t,a,stroke=0,rot=0):
    paste(img,text_sprite(txt,kind,size,col,stroke=stroke),x,y,scale=eb((t-t0)/0.45),rot=rot,alpha=a*eo((t-t0)/0.2))
def fadetxt(img,txt,kind,size,col,x,y,t0,t,a,track=0,stroke=0):
    paste(img,text_sprite(txt,kind,size,col,track=track,stroke=stroke),x,y,alpha=a*eo((t-t0)/0.3))
def card(img,sp,x,y,label,t0,t,a,col=ORANGE,dy=0):
    paste(img,sp,x,y,scale=eb((t-t0)/0.55),alpha=a)
    paste(img,text_sprite(label,"mono",34,col,track=4,stroke=6),x,y+sp.height//2+40+dy,alpha=a*eo((t-t0-0.25)/0.3))

def draw_scene(img,si,t):
    s,d=T_SC[si]; lt=t-s; a=sa(lt,d); cx=W//2
    bd=backdrop(si,t,lt)
    if bd is not None: img.paste(bd,(0,0))
    bob=6*math.sin(lt*3)
    if si==0:
        paste(img,chip_sprite("COLITA TAPADA"),cx,420,alpha=a)
        poptxt(img,"¿Ya revisaste","lora",92,INK,cx,640,s+0.4,t,a,stroke=0)
        poptxt(img,"su colita?","lorai",150,(214,96,28),cx,790,E["colita"]-0.1,t,a)
        paste(img,chick(560),cx,1090+bob,scale=eb((t-s-0.2)/0.6),alpha=a)
        tx,ty=tail_of(cx,1090,560); k=eb((t-E["pollitos"]+0.3)/0.5)
        paste(img,magn(210),tx-10+8*math.sin(lt*2),ty+40,scale=k,rot=-10,alpha=a)
    elif si==1:
        paste(img,chip_sprite("OJO CON ESTO"),cx,420,alpha=a)
        paste(img,chick(430),cx-60,1080+bob,alpha=a)
        poptxt(img,"un detalle","lora",84,CREAM,cx,650,E["nada"]-0.5,t,a,stroke=6)
        poptxt(img,"de nada","lorai",110,CREAM,cx,770,E["nada"]-0.1,t,a,stroke=6)
        paste(img,warn(230),780,1000,scale=eb((t-E["grave"])/0.45),rot=math.sin(lt*7)*5 if t>E["grave"] else 0,alpha=a)
        poptxt(img,"¡GRAVE!","poppins",110,RED,cx,1250,E["grave"]+0.1,t,a,stroke=9)
    elif si==2:
        paste(img,chip_sprite("QUÉ ES"),cx,420,alpha=a)
        poptxt(img,"Colita tapada","lorai",110,(160,70,20),cx,640,E["tapada"]-0.4,t,a)
        c=int(5*clamp((t-E["secan"])/(E["pegan"]-E["secan"]+0.5)))
        paste(img,chick(640,c),cx+50,1060+bob*0.5,alpha=a)
        tx,ty=tail_of(cx+50,1060,640)
        k=eo((t-E["heces"])/0.4)
        if k>0:
            od=ImageDraw.Draw(img); od.line([(tx-30,ty+60),(tx-120,ty+170)],fill=(160,70,20),width=8)
        fadetxt(img,"HECES SECAS","mono",36,(120,50,14),tx-130,ty+205,E["heces"],t,a,track=4)
        paste(img,pin(110),tx-24,ty-90-8*math.sin(lt*4),scale=eb((t-E["salida"])/0.45),alpha=a)
        fadetxt(img,"SALIDA","mono",38,RED,tx+70,ty-170,E["salida"]+0.15,t,a,track=5,stroke=0)
    elif si==3:
        paste(img,chip_sprite("EL RIESGO"),cx,420,alpha=a)
        paste(img,chick(440,5,True),cx-40,1020+bob*0.5,alpha=a)
        paste(img,xmark(150),850,960,scale=eb((t-E["bano"])/0.4),alpha=a)
        poptxt(img,"NO PUEDE","poppins",96,CREAM,cx,660,E["queda"],t,a,stroke=9)
        poptxt(img,"hacer del baño","lorai",84,(255,150,160),cx,770,E["bano"]-0.5,t,a,stroke=6)
        poptxt(img,"SIN AYUDA","poppins",70,YEL,cx,1275,E["ayuda"],t,a,stroke=8)
    elif si==4:
        paste(img,chip_sprite("EL ESTRÉS"),cx,420,alpha=a)
        poptxt(img,"Casi siempre,","lorai",84,CREAM,cx,590,E["estres"]-1.2,t,a,stroke=6)
        poptxt(img,"estrés","lora",100,YEL,cx,690,E["estres"]-0.3,t,a,stroke=7)
        card(img,crate(250),290,860,"EL VIAJE",E["viaje"],t,a)
        card(img,snow(200),790,860,"EL FRÍO",E["frio"],t,a)
        card(img,thermo_q(80,0.35+0.4*math.sin(lt*2)**2,(214,50,50)),290,1170,"CAMBIOS DE TEMP.",E["temp"],t,a,dy=30)
        card(img,sack(190),790,1160,"EL ALIMENTO",E["alim"],t,a)
    elif si==5:
        paste(img,chip_sprite("TAMBIÉN INFLUYEN"),cx,420,alpha=a)
        card(img,drop(170),290,800,"AGUA MUY FRÍA",E["fria"]-0.3,t,a,col=(170,226,255))
        paste(img,snow(90),370,720,scale=eb((t-E["fria"]+0.2)/0.4),alpha=a)
        card(img,sack(190),790,800,"ALIMENTO MALO",E["mala"],t,a)
        paste(img,xmark(80),880,730,scale=eb((t-E["mala"]-0.5)/0.4),alpha=a)
        paste(img,lamp(250),cx,1010,scale=eb((t-E["calor"]+0.1)/0.5),alpha=a)
        fadetxt(img,"EXCESO DE CALOR","mono",36,(255,226,150),cx,1160,E["calor"],t,a,track=4,stroke=6)
        poptxt(img,"DESHIDRATA","poppins",76,YEL,cx,1260,E["deshi"]-0.2,t,a,stroke=8)
    elif si==6:
        paste(img,chip_sprite("CÓMO LIMPIARLO"),cx,420,alpha=a)
        paste(img,chick(520,3),350,1060+bob*0.5,alpha=a)
        tx,ty=tail_of(350,1060,520)
        u=eo((t-E["pano"])/1.6)
        px=800+(tx+30-800)*u; py=980+(ty+20-980)*u
        paste(img,cloth(230),px,py+8*math.sin(lt*5)*u,rot=-12*u,scale=eb((t-E["pano"]+0.3)/0.4),alpha=a)
        if t>=E["tibio"]:
            for k in range(3):
                ph=((t-E["tibio"])*0.7+k/3)%1.0; lay=Image.new("RGBA",(60,60),(0,0,0,0)); ImageDraw.Draw(lay).ellipse((8,8,52,52),fill=(255,255,255,120))
                paste(img,lay,px+(k-1)*40+10*math.sin(ph*6+k),py-60-ph*170,alpha=a*(1-ph))
        fadetxt(img,"PAÑO TIBIO Y HÚMEDO","mono",36,(110,50,14),cx,860,E["pano"],t,a,track=3)
        k=eb((t-E["zona"])/0.5)
        if k>0:
            ring=Image.new("RGBA",(200,200),(0,0,0,0)); ImageDraw.Draw(ring).ellipse((10,10,190,190),outline=GREENW+(255,),width=12)
            paste(img,ring,tx,ty,scale=k*(1+0.05*math.sin(lt*6)),alpha=a)
            fadetxt(img,"SOLO LA ZONA","mono",36,(24,120,64),tx,ty+170,E["zona"]+0.1,t,a,track=4)
        paste(img,xmark(100),850,1190,scale=eb((t-E["mojar"])/0.4),alpha=a)
        fadetxt(img,"NO LO MOJES TODO","mono",30,RED,850,1280,E["mojar"]+0.15,t,a,track=3)
    elif si==7:
        paste(img,chip_sprite("SECO Y CON CALOR"),cx,420,alpha=a)
        paste(img,lamp(250),cx,640,alpha=a)
        paste(img,chick(460),cx,1130+bob*0.5,scale=eb((t-E["devu"]+0.3)/0.5),alpha=a)
        if t>=E["calor7"]:
            for k in range(6):
                ph=((t-E["calor7"])*0.5+k/6)%1.0; paste(img,heart(54,(255,120,140)),cx-170+k*68+math.sin(ph*5+k)*14,1020-ph*260,alpha=a*(1-ph))
        fadetxt(img,"LOS POLLITOS NO REGULAN","mono",32,(255,226,150),cx,830,E["regulan"],t,a,track=3,stroke=6)
        fadetxt(img,"SU TEMPERATURA","mono",32,(255,226,150),cx,880,E["regulan"]+0.2,t,a,track=3,stroke=6)
        if t>=E["enfrian"]: paste(img,snow(90),cx+250,1000,scale=eb((t-E["enfrian"])/0.4),alpha=a*(0.7+0.3*math.sin(lt*6)))
    elif si==8:
        paste(img,chip_sprite("LA CRIADORA"),cx,420,alpha=a)
        lvl=0.25+0.55*eo((t-E["treinta"]+0.2)/1.4)
        paste(img,thermo_q(110,lvl,(224,70,50)),210,1010,scale=eb((t-E["crian"])/0.5),alpha=a)
        poptxt(img,"35 °C","poppins",96,YEL,cx+10,690,E["treinta"],t,a,stroke=8)
        fadetxt(img,"AL EMPEZAR","mono",34,CREAM,cx+10,780,E["grados"],t,a,track=5,stroke=6)
        card(img,bowlw(240),480,1020,"AGUA TIBIA",E["agua8"],t,a,col=(170,226,255))
        card(img,sack(190),850,1010,"BUEN ALIMENTO",E["alim8"],t,a)
        paste(img,check(80),850,880,scale=eb((t-E["alim8"]-0.5)/0.4),alpha=a)
    elif si==9:
        paste(img,chip_sprite("VETERINARIO"),cx,420,alpha=a)
        paste(img,calendar(280),290,860,scale=eb((t-E["dos"]+0.2)/0.5),alpha=a)
        paste(img,text_sprite("14","poppins",120,INK),290,905,alpha=a*eo((t-E["dos"])/0.3))
        fadetxt(img,"DÍAS","mono",40,INK,290,1040,E["sem"],t,a,track=6)
        for k in range(3): paste(img,chick(190,5 if k!=1 else 3),250+k*190,1210+4*math.sin(lt*3+k),scale=eb((t-E["varios"]-0.15*k)/0.5),alpha=a)
        paste(img,vetcross(250),800,880,scale=eb((t-E["vet"]+0.2)/0.5),rot=math.sin(lt*3)*3,alpha=a)
        poptxt(img,"VETERINARIO","poppins",62,(20,100,90),800,1060,E["vet"],t,a,stroke=0)
    else:
        la=min(eo(lt/0.5),1.0)
        paste(img,logo_sprite(760),cx,720,scale=eb((lt-0.1)/0.8),alpha=la)
        paste(img,text_sprite("Cuida lo que comes,","lora",70,CREAM),cx,1180,alpha=eo((lt-0.9)/0.5))
        paste(img,text_sprite("come de forma real.","lorai",80,ORANGE),cx,1270,alpha=eo((lt-1.2)/0.5))
        paste(img,text_sprite("Envíos a Barranquilla y a todo el Atlántico.","mono",30,CREAM,track=1),cx,1345,alpha=eo((lt-1.5)/0.5))
        pill=Image.new("RGBA",(760,120),(0,0,0,0)); pd=ImageDraw.Draw(pill)
        pd.rounded_rectangle((2,2,757,117),radius=60,fill=ORANGE+(255,))
        tx=text_sprite("ranchoruiseñor.com","poppins",52,INK); pill.alpha_composite(tx,((760-tx.width)//2,(120-tx.height)//2))
        paste(img,pill,cx,1450,scale=(1+0.025*math.sin(lt*5)),alpha=eo((lt-1.7)/0.5))
        paste(img,text_sprite("WhatsApp 319 427 5785","mono",42,CREAM,track=3),cx,1550,alpha=eo((lt-2.0)/0.5))
        paste(img,text_sprite("@ranchoruisenor","mono",42,ORANGE,track=5),cx,1615,alpha=eo((lt-2.2)/0.5))



def draw_captions(img,t):
    i=cur_line(t)
    if i==len(LINES)-1: return
    if t<VST[i]-0.02: return
    words=WT[i]
    groups=[];cur=[]
    for k,(w,a_,b_) in enumerate(words):
        cur.append(k)
        if len(cur)>=3 or w.endswith((",",".",":","?","!")):
            groups.append(cur);cur=[]
    if cur: groups.append(cur)
    act=groups[0]
    for g in groups:
        if t>=words[g[0]][1]-0.02: act=g
    shown=[words[k][0] for k in act]
    fs=88
    while fs>50 and sum(font("poppins",fs).getlength(w)+34 for w in shown)-34>960: fs-=4
    f=font("poppins",fs)
    widths=[f.getlength(w)+34 for w in shown]; total=sum(widths)-34
    x=W/2-total/2; y=1455
    sp=SPK[i]
    if sp in SPKNAME:
        paste(img,text_sprite(SPKNAME[sp],"mono",38,SPKCOL[sp],track=8,stroke=4),W//2,1395)
    for k,w,wd in zip(act,shown,widths):
        on=words[k][1]<=t<words[k][2] or (k==act[-1] and t>=words[k][1])
        spr=text_sprite(w,"poppins",fs,ORANGE if on else CREAM,stroke=9,strokefill=INK)
        pop=1.0+(0.10*eb((t-words[k][1])/0.18) if on else 0)
        paste(img,spr,x+f.getlength(w)/2,y,scale=pop)
        x+=wd

def frame_img(t):
    img=background(t)
    draw_scene(img,cur_scene(t),t)
    if cur_scene(t)<len(SCENES)-1: img.paste(BLACK,(0,0),SCRIM)
    if cur_scene(t)<len(SCENES)-1:
        paste(img,bird_sprite(118),W//2,240,alpha=0.95)
    draw_captions(img,t)
    g=min(clamp(t/0.3),clamp((TOTAL-t)/0.6))
    if g<1: img=Image.blend(Image.new("RGB",(W,H),INK),img,g)
    return img

def frame_bytes(n): return frame_img(n/FPS).tobytes()

if __name__=="__main__":
    mode=sys.argv[1]
    print("TOTAL",round(TOTAL,2),[round(s,2) for s in STARTS])
    if mode=="preview":
        ts=[float(x) for x in sys.argv[2:]]
        ims=[frame_img(t).resize((360,640)) for t in ts]
        sheet=Image.new("RGB",(360*len(ims),640))
        for k,im in enumerate(ims): sheet.paste(im,(360*k,0))
        sheet.save("preview.png")
    elif mode=="video":
        from multiprocessing import Pool
        out=sys.argv[2]; n=int(TOTAL*FPS)
        p=subprocess.Popen(["ffmpeg","-y","-loglevel","error","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{H}","-r",str(FPS),"-i","-",
            "-c:v","libx264","-crf","18","-preset","veryfast","-pix_fmt","yuv420p",out],stdin=subprocess.PIPE)
        with Pool(os.cpu_count() or 2) as pool:
            for b in pool.imap(frame_bytes,range(n),chunksize=6): p.stdin.write(b)
        p.stdin.close(); p.wait(); print("frames",n)
    elif mode=="sfx":
        json.dump({"total":TOTAL,"sfx":SFX,"starts":STARTS,"vstarts":VST},open("timeline.json","w"))
