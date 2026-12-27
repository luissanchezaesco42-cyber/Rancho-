"""Tres voces: N=ef_dora (marca), A=em_alex (Andrés), B=ef_dora más grave y lenta (abuela). Siempre limpiadas."""
import numpy as np, wave, json, sys, os, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lines import LINES, SPK, SAY
from kokoro_onnx import Kokoro
VOICES={"N":("ef_dora",1.03,""),"A":("em_alex",1.02,""),"B":("ef_dora",0.97,"asetrate=22560,aresample=24000,")}
CLEAN = ("highpass=f=80,afftdn=nr=16:nf=-48:tn=1,"
         "equalizer=f=220:t=q:w=1:g=1.5,equalizer=f=3500:t=q:w=1.2:g=-1.5,"
         "deesser=i=0.5:m=0.5:f=0.5:s=o,lowpass=f=10500,"
         "acompressor=threshold=-21dB:ratio=2.5:attack=8:release=120:makeup=3,alimiter=limit=0.9")
k=Kokoro(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","modelos","kokoro-v1.0.onnx"),os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","modelos","voices-v1.0.bin"))
info=[]
for i,(t,sp) in enumerate(zip(LINES,SPK)):
    say=" ".join(SAY.get(w.strip(".,:¿?¡!"),w) if w.strip(".,:¿?¡!") in SAY else w for w in t.split())
    v,speed,pre=VOICES[sp]
    s,sr=k.create(say,voice=v,speed=speed,lang="es"); s=np.asarray(s,float)
    idx=np.where(np.abs(s)>0.01)[0]; s=s[max(0,idx[0]-int(0.03*sr)):idx[-1]+int(0.08*sr)]
    raw=f"seg/raw{i}.wav"
    with wave.open(raw,"wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((np.clip(s,-1,1)*32767).astype(np.int16).tobytes())
    subprocess.run(["ffmpeg","-y","-loglevel","error","-i",raw,"-af",pre+CLEAN,"-ar","44100","-ac","1",f"seg/l{i}.wav"],check=True)
    with wave.open(f"seg/l{i}.wav") as w: d=w.getnframes()/w.getframerate(); r=w.getframerate()
    info.append({"i":i,"spk":sp,"text":t,"say":say,"dur":d,"sr":r}); print(i,sp,round(d,2),flush=True)
json.dump(info,open("seg/info.json","w"),ensure_ascii=False,indent=1)
