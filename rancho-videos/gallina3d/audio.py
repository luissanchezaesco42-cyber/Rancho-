import json, wave, numpy as np
from scipy.signal import resample_poly, butter, lfilter
SR=44100
tl=json.load(open("timeline.json")); info=json.load(open("seg/info.json"))
T=tl["total"]; N=int(T*SR)+SR
rng=np.random.default_rng(5)
def lp(x,fc,order=2): b,a=butter(order,fc/(SR/2),"low"); return lfilter(b,a,x)
def hp(x,fc,order=2): b,a=butter(order,fc/(SR/2),"high"); return lfilter(b,a,x)
def tt(d): return np.arange(int(d*SR))/SR
def whoosh():
    d=0.7; t=tt(d); n=rng.standard_normal(len(t))
    env=np.sin(np.pi*t/d)**2
    x=hp(lp(n,3500),300)*env
    return x*0.5
def pop():
    d=0.14; t=tt(d); f=700*np.exp(-t*18)+180
    return np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*30)*0.7
def tick():
    d=0.06; t=tt(d); return np.sin(2*np.pi*1500*t)*np.exp(-t*90)*0.5
def pluck():
    d=0.35; t=tt(d); f=machine=660
    return (np.sin(2*np.pi*f*t)+0.3*np.sin(2*np.pi*2*f*t))*np.exp(-t*12)*0.35
def chime():
    d=1.2; t=tt(d); x=0
    for f,g in ((1318,1),(1760,0.6),(2637,0.3)): x=x+g*np.sin(2*np.pi*f*t)
    return x*np.exp(-t*3.2)*0.3
def stamp():
    d=0.6; t=tt(d); f=120*np.exp(-t*9)+40
    x=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*7)
    n=lp(rng.standard_normal(len(t)),1800)*np.exp(-t*28)*0.8
    return (x+n)*0.95
def alarm():
    d=1.6; t=tt(d); x=np.zeros(len(t))
    for k in range(4):
        s=int(k*0.4*SR); e=s+int(0.22*SR); tk=np.arange(e-s)/SR
        x[s:e]+=np.sin(2*np.pi*(780 if k%2==0 else 980)*tk)*np.exp(-tk*8)*0.5
    return x
def sparkle():
    d=1.6; t=tt(d); x=np.zeros(len(t))
    for k,f in enumerate((784,988,1175,1568,1976)):
        s=int(k*0.09*SR); tk=np.arange(len(t)-s)/SR
        x[s:]+=np.sin(2*np.pi*f*tk)*np.exp(-tk*4)*0.25
    return x
GEN={"whoosh":whoosh,"pop":pop,"tick":tick,"pluck":pluck,"chime":chime,"stamp":stamp,"alarm":alarm,"sparkle":sparkle}
sfx=np.zeros(N)
for t,kind,g in tl["sfx"]:
    x=GEN[kind]()*g; s=int(t*SR); e=min(N,s+len(x)); sfx[s:e]+=x[:e-s]
# voice
voice=np.zeros(N)
for i,inf in enumerate(info):
    with wave.open(f"seg/l{i}.wav") as w:
        a=np.frombuffer(w.readframes(w.getnframes()),dtype=np.int16).astype(float)/32768; sr=w.getframerate()
    a=resample_poly(a,SR,sr); s=int(tl["vstarts"][i]*SR); e=min(N,s+len(a)); voice[s:e]+=a[:e-s]
voice=hp(voice,70,1); voice*=0.9/np.abs(voice).max()
# music: warm bed, Am pentatonic plucks + pad
mus=np.zeros(N); t=np.arange(N)/SR
for f in (110.0,164.81,220.0): mus+=0.05*np.sin(2*np.pi*f*t)*(0.75+0.25*np.sin(2*np.pi*0.2*t+f))
notes=[220,261.63,329.63,392,329.63,261.63,293.66,246.94]
step=0.6
for k in range(int(T/step)):
    f=notes[k%8]; s=int(k*step*SR); L=int(1.0*SR); tk=np.arange(L)/SR
    x=(np.sin(2*np.pi*f*tk)+0.25*np.sin(2*np.pi*2*f*tk))*np.exp(-tk*5)*0.10
    e=min(N,s+L); mus[s:e]+=x[:e-s]
mus*=np.minimum(1,t/1.5)*np.minimum(1,np.clip((T-t)/2.0,0,1))
# duck music under voice
env=lp(np.abs(voice),8,1); env=np.clip(env/ (env.max()+1e-9)*3,0,1)
mus*=(1-0.55*env)
mix=voice*1.0+sfx*0.40+mus*0.75
p=np.abs(mix).max()
mix=mix*(0.95/p) if p>0.95 else mix
mix=mix[:int(T*SR)]
with wave.open("mix.wav","wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(mix,-1,1)*32767).astype(np.int16).tobytes())
print("ok",T)
