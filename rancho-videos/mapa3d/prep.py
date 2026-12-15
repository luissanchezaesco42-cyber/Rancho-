# Proyecta los GeoJSON del DANE a un plano en km y escribe data/colombia.json (para 2D y 3D)
import json, math, os
HERE=os.path.dirname(os.path.abspath(__file__))
LON0,LAT0=-73.5,4.5
KX=111.32*math.cos(math.radians(LAT0)); KY=110.57
SHIFT=(2.6,0.0)   # San Andrés y Providencia (dpto 88): se acerca a la costa para que quepa en el cuadro
def proj(lon,lat,dp):
    if dp=="88": lon+=SHIFT[0]; lat+=SHIFT[1]
    return round((lon-LON0)*KX,2), round((lat-LAT0)*KY,2)
def polys(g):
    return g["coordinates"] if g["type"]=="MultiPolygon" else [g["coordinates"]]
def conv(g,dp):
    return [[[proj(x,y,dp) for x,y in ring] for ring in poly] for poly in polys(g)]
m=json.load(open(f"{HERE}/data/municipalities.geo.json",encoding="utf8"))
d=json.load(open(f"{HERE}/data/departments.geo.json",encoding="utf8"))
out={"mun":[],"dep":[]}
for f in m["features"]:
    p=f["properties"]; dp=p["DPTO_CCDGO"]
    out["mun"].append({"dp":dp,"cod":p["MPIO_CDPMP"],"name":p["MPIO_CNMBR"],"pop":p.get("STP27_PERS") or 0,
        "c":proj(p["LONGITUD"],p["LATITUD"],dp),"g":conv(f["geometry"],dp)})
for f in d["features"]:
    p=f["properties"]; dp=p["DPTO_CCDGO"]
    out["dep"].append({"dp":dp,"name":p["DPTO_CNMBR"],"pop":p.get("STP27_PERS") or 0,"c":proj(p["LONGITUD"],p["LATITUD"],dp),"g":conv(f["geometry"],dp)})
json.dump(out,open(f"{HERE}/data/colombia.json","w"),separators=(",",":"))
xs=[x for mm in out["mun"] for poly in mm["g"] for ring in poly for x,y in ring]; ys=[y for mm in out["mun"] for poly in mm["g"] for ring in poly for x,y in ring]
print("mun",len(out["mun"]),"dep",len(out["dep"]),"x",min(xs),max(xs),"y",min(ys),max(ys))
top=sorted(out["mun"],key=lambda a:-a["pop"])[:8]; print([(t["name"],t["pop"]) for t in top])
print(sorted(out["dep"],key=lambda a:a["dp"])[0]["name"], [ (x["dp"],x["name"]) for x in out["dep"]][:40])
