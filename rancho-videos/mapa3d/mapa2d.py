# Mapa 2D detallado de Colombia (1.122 municipios, DANE) + zoom al Atlántico. Salida: mapa2d_colombia.png, mapa2d_atlantico.png
import json, os, math, random, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
HERE=os.path.dirname(os.path.abspath(__file__)); GF=os.path.join(HERE,"..","assets","fonts")+os.sep
D=json.load(open(HERE+"/data/colombia.json",encoding="utf8"))
W,H,SS=1080,1920,2
GREEN=(27,46,31); ORANGE=(232,135,58); CREAM=(246,239,226); INK=(14,22,16); RED=(201,41,79)
def F(kind,size):
    p={"mono":"AnonymousPro-Bold.ttf","pop":"Poppins-Bold.ttf"}[kind]; return ImageFont.truetype(GF+p,int(size*SS))
def lerp(a,b,t): return tuple(int(a[i]+(b[i]-a[i])*t) for i in range(3))
# ---- colores por departamento (coloreado de grafo: vecinos distintos)
def dep_colors():
    owner={}
    for d in D["dep"]:
        for poly in d["g"]:
            for ring in poly:
                for p in ring: owner.setdefault(tuple(p),set()).add(d["dp"])
    adj={d["dp"]:set() for d in D["dep"]}
    for s in owner.values():
        for a in s:
            for b in s:
                if a!=b: adj[a].add(b)
    PAL=[(52,112,72),(86,138,70),(40,96,92),(122,150,78),(70,122,104),(150,160,86),(96,120,62)]
    col={}
    for dp in sorted(adj,key=lambda k:-len(adj[k])):
        used={col[n] for n in adj[dep] if n in col} if False else {col[n] for n in adj[dp] if n in col}
        col[dp]=next((i for i in range(len(PAL)) if i not in used),0)
    return {dp:PAL[i] for dp,i in col.items()}
COL=dep_colors()
def area(poly):
    xs=[p[0] for p in poly[0]]; ys=[p[1] for p in poly[0]]; return (max(xs)-min(xs))*(max(ys)-min(ys))
class View:
    def __init__(s,cx,cy,k,ox,oy): s.cx,s.cy,s.k,s.ox,s.oy=cx,cy,k,ox,oy      # km -> px (con SS)
    def p(s,x,y): return ((s.ox+(x-s.cx)*s.k)*SS,(s.oy-(y-s.cy)*s.k)*SS)
def bg():
    im=Image.new("RGB",(W*SS,H*SS),GREEN); d=ImageDraw.Draw(im)
    for y in range(0,H*SS,4):
        t=y/(H*SS); d.line([(0,y),(W*SS,y)],fill=lerp((14,38,44),(10,24,28),t),width=4)
    rng=random.Random(2)
    for k in range(40):
        y=rng.randint(380,1560)*SS; x=rng.randint(0,W)*SS; d.line([(x,y),(x+rng.randint(50,140)*SS,y)],fill=(34,74,82),width=2*SS)
    return im
def draw_land(im,v,muns,deps,dim=None,detail=True):
    mask=Image.new("L",im.size,0); md=ImageDraw.Draw(mask)
    for dd in deps:
        for poly in dd["g"]: md.polygon([v.p(*q) for q in poly[0]],fill=255)
    sh=mask.filter(ImageFilter.GaussianBlur(12*SS)).point(lambda x:int(x*0.65))
    black=Image.new("RGB",im.size,(0,0,0)); sh_off=Image.new("L",im.size,0); sh_off.paste(sh,(0,10*SS)); im.paste(black,(0,0),sh_off)
    d=ImageDraw.Draw(im,"RGBA")
    items=[]
    for m in muns:
        for poly in m["g"]: items.append((area(poly),m,poly))
    items.sort(key=lambda a:-a[0])
    for _,m,poly in items:
        base=COL[m["dp"]]; rnd=random.Random(m["cod"]).uniform(-0.10,0.12)
        c=lerp(base,(235,230,170),rnd) if rnd>0 else lerp(base,(14,40,30),-rnd)
        if dim and m["dp"] not in dim: c=lerp(c,(20,48,44),0.55)
        pts=[v.p(*q) for q in poly[0]]
        d.polygon(pts,fill=c+(255,))
        if detail: d.line(pts+[pts[0]],fill=(14,40,30,150),width=max(1,int(0.8*SS)),joint="curve")
    for dd in deps:
        for poly in dd["g"]:
            for ring in poly:
                pts=[v.p(*q) for q in ring]; d.line(pts+[pts[0]],fill=CREAM+(235,),width=int(2.4*SS),joint="curve")
    return d
def tw(d,txt,font): b=d.textbbox((0,0),txt,font=font); return b[2]-b[0],b[3]-b[1]
def label(d,x,y,txt,font,fill=CREAM,stroke=INK,anchor="mm",sw=3):
    d.text((x,y),txt,font=font,fill=fill,anchor=anchor,stroke_width=sw*SS,stroke_fill=stroke)
def chip(d,txt,y):
    f=F("mono",30); w=tw(d,txt,f)[0]+70*SS; x0=W*SS/2-w/2
    d.rounded_rectangle((x0,(y-26)*SS,x0+w,(y+26)*SS),radius=26*SS,fill=INK+(255,),outline=ORANGE+(255,),width=3*SS)
    d.text((W*SS/2,y*SS),txt,font=f,fill=ORANGE,anchor="mm")
def bird(im):
    b=Image.open(HERE+"/../assets/bird.png").convert("RGBA"); w=130*SS; b=b.resize((w,int(b.height*w/b.width)),Image.LANCZOS); im.paste(b,(int(W*SS/2-w/2),int(240*SS-b.height/2)),b)
def pin(d,x,y,s=1.0,col=ORANGE):
    r=16*SS*s
    d.polygon([(x,y),(x-r*0.8,y-r*1.7),(x+r*0.8,y-r*1.7)],fill=col+(255,)); d.ellipse((x-r,y-r*3,x+r,y-r),fill=col+(255,),outline=INK+(255,),width=3*SS)
    d.ellipse((x-r*0.4,y-r*2.4,x+r*0.4,y-r*1.6),fill=INK+(255,))
# =================== 1) Colombia completa ===================
def colombia():
    im=bg(); bird(im)
    k=0.566; v=View(-4,-8,k,W/2,1000)
    d=draw_land(im,v,D["mun"],D["dep"])
    fd=F("pop",17)
    off={"BOGOTÁ, D.C.":None,"ATLÁNTICO":None,"QUINDIO":None,"RISARALDA":None,"ARCHIPIÉLAGO DE SAN ANDRÉS, PROVIDENCIA Y SANTA CATALINA":None}
    for dd in D["dep"]:
        n=dd["name"]
        if n in off: continue
        x,y=v.p(*dd["c"]); ox_,oy_={"NORTE DE SANTANDER":(-10,-34),"CESAR":(10,0),"MAGDALENA":(-6,8),"BOLÍVAR":(8,14)}.get(n,(0,0)); x+=ox_*SS; y+=oy_*SS; label(d,x,y,n.replace("NORTE DE SANTANDER","N. DE SANTANDER").replace("VALLE DEL CAUCA","VALLE"),fd,fill=(250,244,228),sw=3)
    # ciudades
    cities={"BOGOTÁ, D.C.":(24,-6),"MEDELLÍN":(62,-14),"CALI":(-44,22),"CARTAGENA DE INDIAS":(-30,-16),"SAN JOSÉ DE CÚCUTA":(58,16)}
    fc=F("mono",19)
    for m in D["mun"]:
        if m["name"] in cities:
            x,y=v.p(*m["c"]); dx,dy=cities[m["name"]]; d.ellipse((x-5*SS,y-5*SS,x+5*SS,y+5*SS),fill=(255,255,255,255),outline=INK+(255,),width=2*SS)
            label(d,x+dx*SS,y+dy*SS,m["name"].replace("SAN JOSÉ DE ","").replace(" DE INDIAS","").replace(", D.C.",""),fc,fill=(255,240,200),sw=3)
    for m in D["mun"]:
        if m["name"]=="BARRANQUILLA": x,y=v.p(*m["c"]); pin(d,x,y,0.9)
    # recuadro San Andrés
    sa=[m for m in D["mun"] if m["dp"]=="88"]; xs=[q[0] for m in sa for poly in m["g"] for q in poly[0]]; ys=[q[1] for m in sa for poly in m["g"] for q in poly[0]]
    x0,y0=v.p(min(xs)-35,max(ys)+30); x1,y1=v.p(max(xs)+35,min(ys)-30)
    d.rounded_rectangle((x0,y0,x1,y1),radius=10*SS,outline=(150,206,236,200),width=2*SS)
    label(d,(x0+x1)/2,y1+14*SS,"SAN ANDRÉS Y PROVIDENCIA",F("mono",15),fill=(150,206,236),sw=2)
    chip(d,"COLOMBIA · 1.122 MUNICIPIOS",420)
    label(d,W*SS/2,1585*SS,"33 departamentos · 1.122 municipios",F("mono",24),fill=CREAM,sw=3)
    label(d,W*SS/2,1625*SS,"Fuente: DANE · MGN 2018",F("mono",20),fill=(170,190,170),sw=2)
    return im.resize((W,H),Image.LANCZOS)
# =================== 2) Zoom Atlántico ===================
def atlantico():
    muns=[m for m in D["mun"] if m["dp"]=="08"]; dep=[d for d in D["dep"] if d["dp"]=="08"]
    xs=[q[0] for m in muns for poly in m["g"] for q in poly[0]]; ys=[q[1] for m in muns for poly in m["g"] for q in poly[0]]
    cx,cy=(min(xs)+max(xs))/2,(min(ys)+max(ys))/2; k=min(880/(max(xs)-min(xs)),980/(max(ys)-min(ys)))
    v=View(cx,cy,k,W/2,980)
    im=bg(); bird(im)
    near=[m for m in D["mun"] if m["dp"] in ("47","13","08")]
    d=draw_land(im,v,near,[x for x in D["dep"] if x["dp"] in ("47","13","08")],dim={"08"})
    placed=[]; f=F("pop",19); fb=F("pop",30)
    def free(r): return all(r[2]<=p[0] or r[0]>=p[2] or r[3]<=p[1] or r[1]>=p[3] for p in placed)
    ms=sorted(muns,key=lambda m:-m["pop"])
    for m in ms:
        x,y=v.p(*m["c"]); bq=m["name"]=="BARRANQUILLA"
        d.ellipse((x-5*SS,y-5*SS,x+5*SS,y+5*SS),fill=ORANGE+(255,) if bq else (255,255,255,255),outline=INK+(255,),width=2*SS)
        if bq: placed.append((x-30*SS,y-110*SS,x+30*SS,y+4*SS))
    for m in ms:
        x,y=v.p(*m["c"]); nm=m["name"].title().replace(" De "," de ").replace("De Indias","")
        bq=m["name"]=="BARRANQUILLA"; ft=fb if bq else f
        w,h=tw(d,nm,ft); h+=8*SS
        spots=[(0,-24),(0,26),(-w*0.62,-4),(w*0.62,-4),(0,-50),(0,52),(-w*0.7,-30),(w*0.7,-30),(-w*0.7,30),(w*0.7,30),(0,-76),(0,78)]
        if bq: spots=[(40*SS,30*SS),(-w*0.5-20*SS,40*SS),(0,56*SS)]
        for dx,dy in spots:
            if not bq: dy=dy*SS
            lx,ly=x+dx,y+dy; r=(lx-w/2-6*SS,ly-h/2-4*SS,lx+w/2+6*SS,ly+h/2+4*SS)
            if free(r): placed.append(r); label(d,lx,ly,nm,ft,fill=(255,236,170) if bq else CREAM,sw=4 if bq else 3); break
        if bq: pin(d,x,y-6*SS,1.2)
    chip(d,"ATLÁNTICO · 23 MUNICIPIOS",420)
    label(d,W*SS/2,1585*SS,"Envíos a Barranquilla y a todo el Atlántico.",F("mono",24),fill=ORANGE,sw=3)
    label(d,W*SS/2,1625*SS,"Fuente: DANE · MGN 2018",F("mono",20),fill=(170,190,170),sw=2)
    return im.resize((W,H),Image.LANCZOS)
if __name__=="__main__":
    colombia().save(HERE+"/mapa2d_colombia.png"); print("colombia ok")
    atlantico().save(HERE+"/mapa2d_atlantico.png"); print("atlantico ok")
