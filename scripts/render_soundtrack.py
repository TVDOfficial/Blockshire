"""Original Blockshire themes. Mathematical partials only; no samples or third-party recordings."""
import io, sys, wave
import numpy as np
SR=24000
SCORES={
'morning-at-the-mill':(94,4,56,[(50,57,62,66),(47,54,59,62),(43,50,55,59),(45,52,57,61),(50,57,62,66),(42,49,54,57),(43,50,55,59),(45,52,57,64)], [[(0,74,.75),(.75,78,.5),(1.5,81,.75),(2.5,78,.5),(3.25,76,.55)],[(0,74,.7),(1,71,.6),(2,73,.55),(3,76,.7)],[(0,79,1.05),(1.5,78,.75),(2.5,74,1.15)],[(0,76,.75),(1,73,.65),(2,69,.65),(3,73,.65)]], 'string','flute'),
'lanterns-by-the-river':(72,3,56,[(45,52,57,60),(41,48,53,57),(48,55,60,64),(43,50,55,59),(45,52,57,64),(38,45,50,53),(41,48,53,57),(40,47,52,56)], [[(0,69,1.25),(1.5,72,.5),(2,76,.8)],[(0,77,1.4),(1.75,72,1.05)],[(0,76,.8),(1,74,.8),(2,72,.7)],[(0,71,1.3),(1.75,67,1.05)]], 'keys','bell'),
'across-the-meadow':(116,6,48,[(43,50,55,59),(50,57,62,66),(45,52,57,60),(48,55,60,64),(43,50,55,59),(40,47,52,55),(48,55,60,64),(50,57,62,69)], [[(0,79,1.2),(1.5,81,.55),(2.25,83,.5),(3,86,1.25),(4.5,83,1)],[(0,81,1),(1.5,78,.65),(3,74,1.15),(4.5,78,1.05)],[(0,76,1.3),(1.5,79,.6),(2.5,84,.7),(3.5,81,.55),(4.5,76,1.1)],[(0,79,1.25),(1.5,76,1.1),(3,72,1.05),(4.5,76,1.15)]], 'pluck','reed'),
'embers-in-the-hall':(86,4,56,[(40,47,52,55),(43,50,55,59),(38,45,50,54),(45,52,57,60),(40,47,52,59),(48,55,60,64),(43,50,55,59),(47,54,59,63)], [[(.5,76,1.05),(1.75,79,.45),(2.5,83,1.13)],[(.5,81,.6),(1.5,79,.6),(2.5,74,1.35)],[(0,78,.8),(1.25,76,.65),(2.25,74,1.45)],[(0,72,.8),(1.25,74,.8),(2.5,76,1.25)]], 'keys','reed'),
}
slug=sys.argv[1]
bpm,beats,bars,harmony,phrases,accomp,lead=SCORES[slug]
beat=60/bpm; barlen=beats*beat; duration=bars*barlen+2.1
out=np.zeros((int(SR*duration),2),dtype=np.float32)
def play(pitch,start,length,amp,kind,pan=0):
 f=440*2**((pitch-69)/12)
 attack=.10 if kind in ('flute','reed','bass') else .010
 tail={'string':.44,'keys':.74,'pluck':.25,'flute':.24,'bell':.65,'reed':.19,'bass':.42}[kind]
 k=int(start*SR);n=min(len(out)-k,int((length+tail)*SR))
 if n<=0:return
 t=np.arange(n)/SR
 phase=2*np.pi*f*t
 if kind in ('flute','reed'):
  phase+=.48*np.sin(t*2*np.pi*(4.8 if kind=='flute' else 5.6))*np.minimum(1,t/.25)
 partials={'string':[(1,.79),(2,.39),(3,.17),(4,.09)],'keys':[(1,.91),(2,.22),(3,.12),(5,.035)],'pluck':[(1,.55),(2,.53),(3,.23),(4,.13)],'flute':[(1,.98),(2,.15),(3,.015)],'bell':[(1,.9),(2.01,.20),(2.73,.13),(5.1,.036)],'reed':[(1,.75),(2,.13),(3,.23),(5,.07)],'bass':[(1,.93),(2,.24),(3,.08)]}[kind]
 tone=sum(v*np.sin(phase*h)*np.exp(-t*(h-1)*(.65 if kind in ('flute','reed') else 2.6)) for h,v in partials)
 env=np.minimum(1,t/attack)*np.minimum(1,np.maximum(0,1-(t-length)/tail))**2
 if kind in ('keys','string','pluck','bell'):env*=np.exp(-t*{'keys':1.2,'string':2.0,'pluck':4.1,'bell':1.3}[kind])
 signal=tone*env*amp
 out[k:k+n,0]+=signal*np.sqrt((1-pan)/2)
 out[k:k+n,1]+=signal*np.sqrt((1+pan)/2)
for i in range(bars):
 t=i*barlen;j=i%8
 section=i//8
 if i==bars-1:j=0
 chord=harmony[j]
 soften=1 if section<5 else .8
 play(chord[0]-12,t,barlen*.75,.14*soften,'bass',-.12)
 if beats==6:
  pattern=[(0,1),(1,2),(2,3),(3,1),(4,3),(5,2)]
 elif beats==3:
  pattern=[(0,1),(1,2),(1.54,3),(2.47,2)]
 elif slug=='embers-in-the-hall':
  pattern=[(0,1),(.65,3),(1.5,2),(2.5,1),(3.2,3)]
 else:
  pattern=[(0,1),(.5,2),(1.25,3),(2,1),(2.75,3),(3.5,2)]
 for off,degree in pattern:
  if i==bars-1 and off>=2:continue
  play(chord[degree]+(12 if accomp=='pluck' and degree>1 else 0),t+off*beat,(.67 if accomp=='keys' else .43)*beat,.088*soften,accomp,(-.35 if degree%2==1 else .18))
 if section not in (0,4) or i%8>=2:
  phrase=phrases[j%4]
  if section%3==2:phrase=[(off,pitch+(12 if n==1 and lead=='bell' else 0),d*.9) for n,(off,pitch,d) in enumerate(phrase)]
  if j>=4 and i!=bars-1:phrase=[(off,pitch+({4:0,5:-2,6:2,7:-2}[j]),d) for off,pitch,d in phrase]
  if i==bars-1:phrase=[(0,chord[2]+12,beats*.70)]
  for off,pitch,d in phrase:
   play(pitch,t+(off+.027)*beat,d*beat,.095*soften,lead,.31)
   if section in (3,5) and off==0 and i<bars-1:play(chord[3]+12,t+(off+.48)*beat,.55*beat,.039,'bell',-.36)
d1=int(SR*.084);d2=int(SR*.147)
out[d1:,0]+=.13*out[:-d1,1].copy()
out[d2:,1]+=.11*out[:-d2,0].copy()
fadein=int(SR*.65);fadeout=int(SR*1.9)
out[:fadein]*=np.linspace(0,1,fadein)[:,None]
out[-fadeout:]*=np.linspace(1,0,fadeout)[:,None]
out*=.66/max(.01,np.abs(out).max())
buf=io.BytesIO()
with wave.open(buf,'wb') as f:
 f.setnchannels(2);f.setsampwidth(2);f.setframerate(SR);f.writeframes((out*32767).astype('<i2').tobytes())
sys.stdout.buffer.write(buf.getvalue())
