import sys, math, json, random, functools, subprocess, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
sys.path.insert(0, os.path.dirname(__file__))
from lines import LINES, SAY, SPK

W, H, FPS = 1080, 1920, 30
GF = "/usr/share/fonts/truetype/google-fonts/"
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
    if kind=="mono": return ImageFont.truetype(GF+"ofl/anonymouspro/AnonymousPro-Bold.ttf",size)
    return ImageFont.truetype(GF+"Poppins-Bold.ttf",size)

# ---------------- timeline ----------------
INFO=json.load(open(os.path.join(os.path.dirname(__file__),"seg/info.json")))
SCENES=[(0,10),(11,11),(12,14),(15,15)]      # grupos de líneas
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

LOGO=Image.open(os.path.join(os.path.dirname(__file__),"logo.png")); LOGO.load()
BIRD=Image.open(os.path.join(os.path.dirname(__file__),"bird.png")); BIRD.load()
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

# ---------------- sfx events ----------------
SFX=[]
def sfx(t,kind,g=1.0): SFX.append((t,kind,g))
def sa(lt,d,fi=0.35,fo=0.30): return min(eo(lt/fi),eo((d-lt)/fo))
W_=twhere
E={}
E["tray"]=W_(1,"pollo"); E["super"]=W_(1,"supermercado")
E["q"]=tword(2,0); E["hen"]=W_(2,"gallina")
E["eq"]=W_(3,"mismo")
E["joven"]=W_(4,"joven"); E["vivio"]=W_(4,"vivió"); E["firme"]=W_(4,"firme")
E["f1"]=W_(5,"firme"); E["f2"]=W_(5,"dura")
E["desp"]=W_(6,"despacio"); E["sab"]=W_(6,"sabor")
E["man"]=W_(7,"mañana")
E["yuca"]=W_(8,"Yuca"); E["pla"]=W_(8,"plátano"); E["maz"]=W_(8,"mazorca"); E["papa"]=W_(8,"papa"); E["dom"]=W_(8,"domingo")
E["fil"]=W_(9,"filas"); E["esc"]=W_(9,"escoger")
E["ran"]=W_(10,"Rancho"); E["wa"]=W_(10,"WhatsApp"); E["llev"]=W_(10,"llevan")
E["g1"]=W_(11,"gallina"); E["g2"]=W_(11,"gallo"); E["dir"]=W_(11,"directo"); E["wa2"]=W_(11,"WhatsApp"); E["bq"]=W_(11,"Barranquilla")
E["olor"]=W_(12,"olor"); E["tiem"]=W_(13,"tiempo"); E["prox"]=W_(14,"próxima")
for s,d in T_SC: sfx(s,"whoosh",0.9)
sfx(STARTS[1]+0.1,"pop"); sfx(E["tray"],"pop"); sfx(E["q"],"pop"); sfx(E["hen"],"pop"); sfx(E["eq"],"pluck",0.6)
sfx(E["joven"],"pop"); sfx(E["vivio"],"pop"); sfx(E["firme"],"stamp",0.7)
sfx(E["f1"],"pop",0.7); sfx(E["f2"],"pop",0.7)
sfx(E["desp"],"pop")
for k in range(6): sfx(E["desp"]+0.5+0.7*k,"tick",0.35)
sfx(E["sab"],"chime",0.7)
for k in range(10): sfx(E["man"]-0.3+0.16*k,"tick",0.35)
for k in ("yuca","pla","maz","papa"): sfx(E[k],"pop")
sfx(E["dom"],"chime",0.6)
for k in range(5): sfx(E["fil"]+0.15*k,"tick",0.4)
sfx(E["ran"],"pop"); sfx(E["wa"],"pop"); sfx(E["llev"],"pop")
sfx(E["g1"],"pop"); sfx(E["g2"],"pop"); sfx(E["dir"],"chime",0.6); sfx(E["wa2"],"pop"); sfx(E["bq"],"pop")
sfx(E["olor"],"sparkle",0.8); sfx(E["tiem"],"pop"); sfx(E["prox"],"pop"); sfx(E["prox"]+0.3,"chime",0.6)
sfx(T_SC[3][0]+0.25,"sparkle")

# ---------------- escena ----------------
def steam(img,cx,cy,t,a,n=4,sz=40):
    for k in range(n):
        ph=(t*0.55+k/n)%1.0; x=cx+(k-n/2+0.5)*34+math.sin(ph*6+k)*16; y=cy-ph*190
        lay=Image.new("RGBA",(sz*2,sz*2),(0,0,0,0)); ImageDraw.Draw(lay).ellipse((4,4,sz*2-4,sz*2-4),fill=(240,240,236,150))
        lay=lay.filter(ImageFilter.GaussianBlur(5)); paste(img,lay,x,y,scale=0.7+ph*0.7,alpha=a*(1-ph)*0.9)

def draw_char(img,kind,cx,cy,t,tin,a):
    i,mo=mouth(t); speaking=(SPK[i]==kind)
    lvl=0
    if speaking: lvl=0 if mo<0.12 else 1 if mo<0.3 else 2 if mo<0.55 else 3 if mo<0.8 else 4
    ph=0.0 if kind=="A" else 1.3
    bl=1 if ((t+ph)%3.1)<0.13 else 0
    sc=0.98; sy=0; rot=0
    if speaking: sy=-6*abs(math.sin(t*9)) if lvl else 0; rot=1.8*math.sin(t*5)
    else: rot=0.8*math.sin(t*1.6+ph)
    e=eb((t-tin)/0.6)
    if t<tin: return
    paste(img,char(kind,lvl,bl,420),cx,cy+sy+(1-e)*520,scale=sc,rot=rot,alpha=a)

def panel_in(img,t,t0,a):
    paste(img,panel_sprite(),540,615,scale=eb((t-t0)/0.5),alpha=a)

def draw_scene(img,si,t):
    s,d=T_SC[si]; lt=t-s; a=sa(lt,d); cx=W//2
    if si==0:
        paste(img,chip_sprite("SANCOCHO DE DOMINGO"),cx,420,alpha=a)
        # sol
        sun=Image.new("RGBA",(260,260),(0,0,0,0)); ImageDraw.Draw(sun).ellipse((30,30,230,230),fill=(250,190,70,70)); sun=sun.filter(ImageFilter.GaussianBlur(14))
        # cocina: mostrador
        t_in=STARTS[1]+0.05
        paste(img,char("A",0,0,420),-9999,-9999) if False else None
        draw_char(img,"A",300,1020,t,t_in,a); draw_char(img,"B",780,1020,t,t_in+0.15,a)
        ctr=Image.new("RGBA",(W,120),(0,0,0,0)); cd=ImageDraw.Draw(ctr)
        cd.rectangle((0,0,W,120),fill=(96,62,34,255)); cd.rectangle((0,0,W,16),fill=(150,106,62,255))
        for xx in range(0,W,190): cd.line([(xx,16),(xx,120)],fill=(78,50,28,255),width=4)
        paste(img,ctr,cx,1295,alpha=a)
        # olla
        pa=eb((lt-0.3)/0.6)
        paste(img,pot(250),cx,1155,scale=pa,alpha=a)
        steam(img,cx,1040,t,a*(0.55 if t<E["desp"] else 1.0),4 if t<E["desp"] else 6)
        if t>=E["desp"] and t<E["man"]+2.4:
            paste(img,flame(60),cx-60,1262,scale=1+0.08*math.sin(t*14),alpha=a); paste(img,flame(60),cx+60,1262,scale=1+0.08*math.sin(t*14+2),alpha=a)
        # bandeja
        if t>=E["tray"]: paste(img,tray(220),300,1145,scale=eb((t-E["tray"])/0.5),alpha=a*(1-eo((t-W_(10,"Pídela"))/0.4)))
        # panel
        if lt<STARTS[1]-s+0.1:   # línea 0: título
            tt=eb((lt-0.45)/0.6)
            paste(img,text_sprite("Sancocho","lora",112,CREAM),cx,820,scale=tt,alpha=a)
            paste(img,text_sprite("de gallina criolla","lorai",86,ORANGE),cx,950,scale=eb((lt-0.8)/0.6),alpha=a)
        else:
            panel_in(img,t,STARTS[1],a)
            i=cur_line(t); pcx=540; pcy=615
            if i==1:
                if t<E["tray"]: paste(img,text_sprite("SUPERMERCADO","mono",54,ORANGE,track=8),pcx,pcy,alpha=a*eo((t-E["super"])/0.3))
                else: 
                    paste(img,tray(220),pcx,pcy+4,scale=eb((t-E["tray"])/0.5),alpha=a)
                    paste(img,text_sprite("POLLO","mono",46,CREAM,track=8),pcx+330,pcy,alpha=a*eo((t-E["tray"]-0.3)/0.3))
            elif i==2:
                paste(img,tray(200),340,pcy+6,alpha=a*(1-eo((t-E["hen"])/0.3)))
                paste(img,text_sprite("?","poppins",170,RED,stroke=8),340,pcy,scale=eb((t-E["q"])/0.4),alpha=a*(1-eo((t-E["hen"])/0.3)))
                paste(img,hen(230),pcx+10,pcy+4,scale=eb((t-E["hen"])/0.5),alpha=a)
                paste(img,text_sprite("GALLINA CRIOLLA","mono",44,ORANGE,track=6),pcx+10,pcy+112,alpha=a*eo((t-E["hen"]-0.3)/0.3))
            elif i==3:
                paste(img,tray(210),270,pcy+6,alpha=a); paste(img,hen(220),810,pcy+4,alpha=a)
                paste(img,text_sprite("¿ = ?","poppins",110,ORANGE,stroke=6),pcx,pcy,scale=eb((t-E["eq"])/0.4),alpha=a)
            elif i==4:
                paste(img,tray(190),190,pcy-14,alpha=a); paste(img,hen(200),880,pcy-14,alpha=a)
                paste(img,text_sprite("POLLO","mono",40,CREAM,track=6),190,pcy+96,alpha=a)
                paste(img,text_sprite("GALLINA","mono",40,CREAM,track=6),880,pcy+96,alpha=a)
                paste(img,text_sprite("joven","lorai",58,(150,215,150)),250,pcy+44,alpha=a*eo((t-E["joven"])/0.3)) if False else None
                paste(img,text_sprite("joven","lorai",60,(160,220,160)),540,pcy-20,alpha=a*eo((t-E["joven"])/0.3)*(1-eo((t-E["vivio"]+0.1)/0.3)))
                paste(img,text_sprite("ya vivió más","lorai",56,ORANGE),540,pcy-20,alpha=a*eo((t-E["vivio"])/0.3)*(1-eo((t-E["firme"]+0.2)/0.3)))
                if t>=E["firme"]:
                    k=t-E["firme"]; sc=1+max(0,1-k/0.18)*1.1
                    paste(img,text_sprite("CARNE FIRME","poppins",56,ORANGE,stroke=6),540,pcy+10,scale=sc,rot=-4,alpha=a)
            elif i==5:
                paste(img,text_sprite("¿FIRME?","poppins",100,CREAM,stroke=7),300,pcy,scale=eb((t-E["f1"])/0.4),alpha=a)
                paste(img,text_sprite("¿DURA?","poppins",100,ORANGE,stroke=7),790,pcy,scale=eb((t-E["f2"])/0.4),alpha=a)
            elif i==6:
                paste(img,clock_sprite(190,max(0,t-STARTS[6])*40+30),250,pcy,scale=eb((t-STARTS[6]-0.2)/0.5),alpha=a)
                paste(img,text_sprite("FUEGO","mono",50,ORANGE,track=8),700,pcy-34,alpha=a*eo((t-E["desp"])/0.3))
                paste(img,text_sprite("LENTO","mono",50,ORANGE,track=8),700,pcy+26,alpha=a*eo((t-E["desp"]-0.2)/0.3))
                if t>=E["sab"]-0.2:
                    paste(img,text_sprite("¡SABOR!","poppins",84,YEL,stroke=7),pcx+170,pcy+8,scale=eb((t-E["sab"]+0.2)/0.5),alpha=a*(1-eo((t-E["sab"]-1.4)/0.3)) if False else a)
            elif i==7:
                paste(img,clock_sprite(200,(t-E["man"]+0.8)*420),260,pcy,alpha=a)
                paste(img,text_sprite("TODA LA","mono",50,CREAM,track=8),720,pcy-34,alpha=a)
                paste(img,text_sprite("MAÑANA","mono",50,ORANGE,track=8),720,pcy+26,alpha=a*eo((t-E["man"])/0.3))
            elif i==8:
                if t<E["dom"]:
                    for (k,sp,x,nm) in (("yuca",yuca(180),170,"YUCA"),("pla",banana_sprite(170,(150,182,70),(100,132,45)),410,"PLÁTANO"),("maz",mazorca(110),650,"MAZORCA"),("papa",papa(130),880,"PAPA")):
                        paste(img,sp,x,pcy-20,scale=eb((t-E[k])/0.45),alpha=a)
                        paste(img,text_sprite(nm,"mono",32,ORANGE,track=4),x,pcy+82,alpha=a*eo((t-E[k]-0.2)/0.3))
                else:
                    for k,x in enumerate((330,540,750)): paste(img,person(100,(244,140,160) if k==0 else (120,190,236) if k==1 else ORANGE),x,pcy-34,scale=eb((t-E["dom"]-0.15*k)/0.4),alpha=a)
                    paste(img,text_sprite("DOMINGO DE FAMILIA","mono",42,CREAM,track=5),pcx,pcy+78,alpha=a*eo((t-E["dom"]-0.3)/0.3))
            elif i==9:
                paste(img,text_sprite("EL MERCADO","mono",46,CREAM,track=8),pcx,pcy-90,alpha=a*(1-eo((t-E["fil"]+0.1)/0.2)))
                for k in range(7):
                    paste(img,person(88,ORANGE if k==6 else GRAYP),120+k*133,pcy-20+math.sin(t*3+k)*3,scale=eb((t-E["fil"]-0.12*k)/0.35),alpha=a)
                paste(img,text_sprite("FILAS","mono",46,ORANGE,track=10),pcx,pcy+80,alpha=a*eo((t-E["fil"])/0.3))
            elif i==10:
                paste(img,text_sprite("RANCHO RUISEÑOR","mono",44,ORANGE,track=6),pcx,pcy-90,alpha=a*eo((t-E["ran"])/0.3))
                paste(img,wa_bubble(130),300,pcy+20,scale=eb((t-E["wa"])/0.5),alpha=a)
                paste(img,pin(100),780,pcy+16,scale=eb((t-E["llev"])/0.5),alpha=a)
                paste(img,text_sprite("TU CASA","mono",38,CREAM,track=6),780,pcy+98,alpha=a*eo((t-E["llev"]-0.2)/0.3))
    elif si==1:
        paste(img,chip_sprite("RANCHO RUISEÑOR"),cx,420,alpha=a)
        paste(img,hen(330),290,700,scale=eb((t-E["g1"])/0.6),alpha=a)
        paste(img,hen(360,True),790,690,scale=eb((t-E["g2"])/0.6),alpha=a)
        paste(img,text_sprite("GALLINA CRIOLLA","mono",36,ORANGE,track=4),290,905,alpha=a*eo((t-E["g1"]-0.3)/0.3))
        paste(img,text_sprite("GALLO CRIOLLO","mono",36,ORANGE,track=4),790,905,alpha=a*eo((t-E["g2"]-0.3)/0.3))
        paste(img,text_sprite("Directo del campo","lorai",80,CREAM),cx,1040,scale=eb((t-E["dir"])/0.5),alpha=a)
        paste(img,wa_bubble(130),220,1170,scale=eb((t-E["wa2"])/0.5),alpha=a)
        paste(img,text_sprite("319 427 5785","poppins",46,CREAM),430,1170,alpha=a*eo((t-E["wa2"]-0.3)/0.3))
        paste(img,pin(100),790,1165,scale=eb((t-E["bq"])/0.5),alpha=a)
        paste(img,text_sprite("BARRANQUILLA","mono",32,ORANGE,track=4),930,1140,alpha=a*eo((t-E["bq"]+0.1)/0.3)) if False else None
        paste(img,text_sprite("BARRANQUILLA","mono",30,ORANGE,track=3),915,1148,alpha=a*eo((t-E["bq"])/0.3)) if False else None
        paste(img,text_sprite("BARRANQUILLA","mono",32,ORANGE,track=3),cx+10,1270,alpha=a*eo((t-E["bq"])/0.3))
        paste(img,text_sprite("Y EL ATLÁNTICO","mono",32,ORANGE,track=3),cx+10,1312,alpha=a*eo((t-E["bq"]+0.0)/0.5)) if False else None
    elif si==2:
        paste(img,chip_sprite("A LA MESA"),cx,420,alpha=a)
        t_in=T_SC[2][0]
        draw_char(img,"A",300,1020,t,t_in,a); draw_char(img,"B",780,1020,t,t_in+0.1,a)
        ctr=Image.new("RGBA",(W,120),(0,0,0,0)); cd=ImageDraw.Draw(ctr)
        cd.rectangle((0,0,W,120),fill=(96,62,34,255)); cd.rectangle((0,0,W,16),fill=(150,106,62,255))
        for xx in range(0,W,190): cd.line([(xx,16),(xx,120)],fill=(78,50,28,255),width=4)
        paste(img,ctr,cx,1295,alpha=a)
        paste(img,pot(250),cx,1155,alpha=a); steam(img,cx,1040,t,a,6)
        paste(img,bowl(190),300,1190,alpha=a); paste(img,bowl(190),780,1190,alpha=a)
        steam(img,300,1120,t+0.3,a*0.8,3,30); steam(img,780,1120,t+0.6,a*0.8,3,30)
        panel_in(img,t,T_SC[2][0]+0.1,a)
        i=cur_line(t); pcy=615
        if i==12:
            paste(img,bowl(250),540,pcy+28,scale=eb((t-STARTS[12])/0.5),alpha=a)
            steam(img,540,pcy-20,t,a*0.9,4,26)
            paste(img,text_sprite("¡Qué rico!","lorai",72,ORANGE),540,pcy-96,alpha=a*eo((t-E["olor"])/0.3))
        elif i==13:
            paste(img,clock_sprite(190,(t-STARTS[13])*60+90),270,pcy,alpha=a)
            paste(img,text_sprite("Lo bueno","lorai",74,CREAM),700,pcy-40,alpha=a)
            paste(img,text_sprite("toma tiempo","lorai",74,ORANGE),700,pcy+40,alpha=a*eo((t-E["tiem"]+0.6)/0.4))
        else:
            paste(img,hen(200),300,pcy+4,scale=eb((t-STARTS[14]-0.1)/0.5),alpha=a)
            paste(img,wa_bubble(120),780,pcy+8,scale=eb((t-E["prox"])/0.5),alpha=a)
            paste(img,heart(70),560,pcy-20+math.sin(t*5)*6,scale=eb((t-E["prox"]-0.2)/0.5),alpha=a)
    else:
        la=min(eo(lt/0.5),1.0)
        paste(img,logo_sprite(760),cx,740,scale=eb((lt-0.1)/0.8),alpha=la)
        paste(img,text_sprite("Cuida lo que comes,","lora",70,CREAM),cx,1200,alpha=eo((lt-0.9)/0.5))
        paste(img,text_sprite("come de forma real.","lorai",80,ORANGE),cx,1295,alpha=eo((lt-1.2)/0.5))
        pill=Image.new("RGBA",(760,120),(0,0,0,0)); pd=ImageDraw.Draw(pill)
        pd.rounded_rectangle((2,2,757,117),radius=60,fill=ORANGE+(255,))
        tx=text_sprite("ranchoruiseñor.com","poppins",52,INK); pill.alpha_composite(tx,((760-tx.width)//2,(120-tx.height)//2))
        paste(img,pill,cx,1450,scale=(1+0.025*math.sin(lt*5)),alpha=eo((lt-1.6)/0.5))
        paste(img,text_sprite("WhatsApp 319 427 5785","mono",42,CREAM,track=3),cx,1550,alpha=eo((lt-1.9)/0.5))
        paste(img,text_sprite("@ranchoruisenor","mono",42,ORANGE,track=5),cx,1615,alpha=eo((lt-2.1)/0.5))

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
