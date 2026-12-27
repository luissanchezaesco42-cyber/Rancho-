"""Narradora única ef_dora (marca), con prosodía más natural:
frases sintetizadas por separado, velocidad que varía un poco, pausas de respiración
y limpieza cálida (sin reductor de ruido agresivo, que vuelve metálica una voz sintética)."""
import numpy as np, wave, json, sys, os, subprocess, re, hashlib
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE)
from lines import LINES, SPK, SAY
from kokoro_onnx import Kokoro
OUT=os.environ.get("VOZ_OUT","seg"); os.makedirs(OUT,exist_ok=True)
BASE=1.03
CLEAN=("highpass=f=70,"
       "equalizer=f=150:t=h:w=1:g=2.5,equalizer=f=240:t=q:w=1.2:g=1.0,"
       "equalizer=f=3200:t=q:w=1.4:g=-1.5,equalizer=f=5200:t=q:w=1.5:g=-2.0,"
       "deesser=i=0.45:m=0.5:f=0.5:s=o,lowpass=f=11000,"
       "acompressor=threshold=-22dB:ratio=2:attack=15:release=180:makeup=3,"
       "aecho=0.85:0.9:28:0.10,alimiter=limit=0.9")
k=Kokoro(os.path.join(HERE,"..","modelos","kokoro-v1.0.onnx"),os.path.join(HERE,"..","modelos","voices-v1.0.bin"))
def trim(s,sr):
    idx=np.where(np.abs(s)>0.01)[0]
    return s[max(0,idx[0]-int(0.02*sr)):idx[-1]+int(0.05*sr)] if len(idx) else s
def chunks(t):
    parts=re.findall(r"[^.!?:;]+[.!?:;]?",t); out=[]
    for p in parts:
        p=p.strip()
        if not p: continue
        if out and len(p)<14: out[-1]+=" "+p   # frases muy cortas se pegan a la anterior
        else: out.append(p)
    return out
info=[]
for i,t in enumerate(LINES):
    ch=chunks(t); segs=[]; sr=24000
    for j,c in enumerate(ch):
        say=" ".join(SAY.get(w.strip(".,:¿?¡!;"),w) if w.strip(".,:¿?¡!;") in SAY else w for w in c.split())
        h=int(hashlib.md5(f"{i}-{j}".encode()).hexdigest(),16)%7   # variación determinista
        sp=BASE+(h-3)*0.008
        if c.endswith("?"): sp-=0.02            # las preguntas, un poco más pausadas
        if j==len(ch)-1 and len(ch)>1: sp-=0.015 # la última frase cae con calma
        s,sr=k.create(say,voice="ef_dora",speed=sp,lang="es"); s=trim(np.asarray(s,float),sr)
        n=int(0.008*sr); s[:n]*=np.linspace(0,1,n); s[-n:]*=np.linspace(1,0,n)
        segs.append(s)
        if j<len(ch)-1:
            gap=0.20 if c.endswith("?") else (0.15 if c[-1] in ".:;!" else 0.08)
            segs.append(np.zeros(int(gap*sr)))
    a=np.concatenate(segs); raw=f"{OUT}/raw{i}.wav"
    with wave.open(raw,"wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((np.clip(a,-1,1)*32767).astype(np.int16).tobytes())
    subprocess.run(["ffmpeg","-y","-loglevel","error","-i",raw,"-af",CLEAN,"-ar","44100","-ac","1",f"{OUT}/l{i}.wav"],check=True)
    with wave.open(f"{OUT}/l{i}.wav") as w: d=w.getnframes()/w.getframerate(); r=w.getframerate()
    info.append({"i":i,"spk":SPK[i],"text":t,"say":t,"dur":d,"sr":r}); print(i,round(d,2),flush=True)
json.dump(info,open(f"{OUT}/info.json","w"),ensure_ascii=False,indent=1)
