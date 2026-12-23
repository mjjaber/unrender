"""How loud each effect stays on a phone speaker (nothing below ~350 Hz)."""
import json, os, subprocess, numpy as np, scipy.signal as sg
O=os.environ.get('OUT','../../site/assets/sound/'); SR=44100; M=json.load(open(O+'fx.json'))
x=np.frombuffer(subprocess.run(['ffmpeg','-loglevel','error','-i',O+'fx.mp3','-f','f32le','-ac','1','-ar',str(SR),'-'],capture_output=True).stdout,'<f4')
k=int(np.argmax(np.abs(x[:int(.4*SR)])>.4)); print('click at',round(k/SR,4),'expected .12'); off=k/SR-.12
b=sg.butter(4,350,'hp',fs=SR,output='sos'); y=sg.sosfilt(b,x); w=int(.05*SR); f=lambda s:10*np.log10(np.convolve(s**2,np.ones(w)/w,'valid').max()+1e-9)
r=[]
for n,L in M.items(): a,d=L[0]; i=int((a+off)*SR); j=i+max(int(d*SR),w+10); r.append((f(y[i:j]),f(x[i:j]),n))
for p,q,n in sorted(r): print(f'{n:9s} phone {p:6.1f} dB   full {q:6.1f} dB   lost {q-p:5.1f}')
