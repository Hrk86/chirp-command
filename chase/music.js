/* Chirp Chase · music.js
   The Chirp Command soundtrack, carried over note for note: the same sequencer, voices and echo.
   Three tracks. "polka": Ievan polkka, a traditional Finnish polka tune, arranged as a chiptune (title, Operations, Daily orbit).
   "orbit": Low Orbit, an original calm theme (hangar, most missions). "boss": Landfall, an original driving theme (the tense missions).
   The engine below is the Chirp Command code; only the hand-over of the audio context was added. */
(function () {
const CC = window.CC = window.CC || {};
/* ---------- music: SNES-style chiptune. Pulse lead, accordion pad, oom-pah bass, noise drums, SPC-style echo ---------- */
CC.MUS=(()=>{
 const hz=m=>440*Math.pow(2,(m-69)/12);
 const SC=[2,4,5,7,9,10,0];/* D natural minor */
 const dia=(m,k)=>{let x=m;for(let n=0;n<Math.abs(k);n++){do{x+=k<0?-1:1}while(!SC.includes(((x%12)+12)%12))}return x};
 const CH={Dm:[50,45,[62,65,69]],C:[48,43,[60,64,67]],A7:[45,40,[61,64,67]],F:[41,48,[60,65,69]],Bb:[46,41,[62,65,70]],Gm:[43,50,[62,67,70]],A:[45,40,[61,64,69]]};
 /* melody: [midi,16ths], 0 = rest */
 const bar=(...n)=>n;
 /* Ievan polkka: traditional Finnish polka tune (melody after the folk version "Finnish Polka"), arranged for this game. 2/4, 8 sixteenths per bar */
 const PA=[bar([74,2],[74,2],[74,2],[76,2]),bar([77,2],[74,2],[74,2],[77,2]),bar([76,2],[72,2],[72,2],[76,2]),bar([77,1],[76,1],[74,1],[72,1],[74,2],[69,2]),
  bar([74,2],[74,2],[74,2],[76,2]),bar([77,2],[74,2],[74,4]),bar([79,2],[81,1],[79,1],[77,2],[76,2]),bar([74,6],[0,2])];
 const PB=[bar([81,2],[77,2],[77,2],[81,2]),bar([79,2],[76,2],[76,2],[77,2]),bar([79,2],[81,1],[79,1],[77,2],[76,2]),bar([74,2],[76,2],[77,2],[79,2]),
  bar([81,2],[77,2],[77,2],[81,2]),bar([79,2],[76,2],[76,2],[77,2]),bar([79,2],[81,1],[79,1],[77,2],[76,2]),bar([74,6],[0,2])];
 const CA=['Dm','Dm','C','Dm','Dm','Dm','A7','Dm'],CB=['F','C','A7','Dm','F','C','A7','Dm'];
 /* sections: [melody bars, chords, harmony?] */
 const polka={spb:8,beat:4,intro:2,secs:[[PA,CA,0],[PA,CA,1],[PB,CB,0],[PB,CB,1]],style:'polka'};
 /* "Low Orbit": original, calm, 4/4 */
 const MM=[bar([69,4],[74,4],[76,2],[77,6]),bar([74,8],[0,4],[72,2],[70,2]),bar([69,6],[72,2],[77,8]),bar([76,4],[79,4],[76,4],[72,4]),
  bar([74,4],[77,4],[81,6],[79,2]),bar([77,8],[74,4],[70,4]),bar([79,4],[77,4],[74,4],[70,4]),bar([73,12],[0,4])];
 const MC=['Dm','Bb','F','C','Dm','Bb','Gm','A'];
 const orbit={spb:16,beat:4,intro:0,secs:[[MM.map(()=>[[0,16]]),MC,0],[MM,MC,0]],style:'orbit'};
 /* "Landfall": original, driving, 4/4 */
 const BM=[bar([74,2],[77,2],[81,2],[86,2],[84,4],[81,4]),bar([82,4],[81,4],[77,4],[74,4]),bar([82,2],[0,2],[82,2],[81,2],[79,4],[77,4]),bar([76,4],[73,4],[76,4],[81,4])];
 const BC=['Dm','Dm','Bb','C','Dm','Dm','Bb','A'];
 const REST=[[0,16]];
 const boss={spb:16,beat:4,intro:0,secs:[[[REST,REST,REST,REST,...BM],BC,0]],style:'boss'};
 const TR={polka,orbit,boss};
 /* flatten a track into per-step events */
 function build(t){const steps=[];let loopAt=0;
  const push=(m,ch,harm,isIntro)=>{const base=steps.length;for(let s=0;s<t.spb;s++)steps.push({ch,mel:null,harm:null,bs:s,intro:isIntro});let p=0;for(const [n,l] of m){if(n)steps[base+p].mel=[n,l],harm&&(steps[base+p].harm=[dia(n,-2),l]);p+=l}};
  for(let i=0;i<t.intro;i++)push(REST.map(x=>[0,t.spb]),'Dm',0,1);
  loopAt=steps.length;
  for(const [mb,ch,h] of t.secs)mb.forEach((m,i)=>push(m,ch[i],h,0));
  return {steps,loopAt}}
 for(const k in TR)Object.assign(TR[k],build(TR[k]));
 let host=null,cx=null,bus=null,cur=null,pos=0,nextT=0,bpm=140,timer=null,lvl=-1;
 function rig(ctx,dest){const W={};
  const pw=d=>{const n=32,re=new Float32Array(n),im=new Float32Array(n);for(let k=1;k<n;k++){re[k]=2*Math.sin(k*Math.PI*d)/(k*Math.PI)*Math.pow(.93,k)}return ctx.createPeriodicWave(re,im)};
  W.p12=pw(.125);W.p25=pw(.25);W.p50=pw(.5);
  const nb=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate),d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  const inp=ctx.createGain(),master=ctx.createGain(),soft=ctx.createBiquadFilter(),dl=ctx.createDelay(1),fb=ctx.createGain(),wet=ctx.createGain(),lp=ctx.createBiquadFilter();
  soft.type='lowpass';soft.frequency.value=7500;lp.type='lowpass';lp.frequency.value=2600;dl.delayTime.value=.192;fb.gain.value=.34;wet.gain.value=.26;master.gain.value=0;
  inp.connect(master);inp.connect(dl);dl.connect(lp);lp.connect(fb);fb.connect(dl);lp.connect(wet);wet.connect(master);master.connect(soft);soft.connect(dest);
  return {ctx,inp,master,W,nb}}
 function voice(R,w,m,t,dur,vol,o={}){const c=R.ctx,os=c.createOscillator(),gn=c.createGain();
  if(R.W[w])os.setPeriodicWave(R.W[w]);else os.type=w;os.frequency.setValueAtTime(hz(m),t);if(o.det)os.detune.value=o.det;
  if(o.vib){const l=c.createOscillator(),lg=c.createGain();l.frequency.value=5.5;lg.gain.setValueAtTime(0,t);lg.gain.linearRampToValueAtTime(hz(m)*.012,t+Math.min(.25,dur*.6));l.connect(lg);lg.connect(os.frequency);l.start(t);l.stop(t+dur+.1)}
  let out=gn;if(o.lp){const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=o.lp;gn.connect(f);out=f}
  const a=o.a||.006,r=o.r||.06;gn.gain.setValueAtTime(0,t);gn.gain.linearRampToValueAtTime(vol,t+a);gn.gain.setValueAtTime(vol*(o.s==null?.8:o.s),t+Math.max(a,dur-r));gn.gain.linearRampToValueAtTime(0,t+dur);
  os.connect(gn);out.connect(R.inp);os.start(t);os.stop(t+dur+.05)}
 function hit(R,kind,t,v=1){const c=R.ctx;
  if(kind==='k'){const o=c.createOscillator(),g2=c.createGain();o.frequency.setValueAtTime(140,t);o.frequency.exponentialRampToValueAtTime(42,t+.12);g2.gain.setValueAtTime(.16*v,t);g2.gain.exponentialRampToValueAtTime(.001,t+.16);o.connect(g2);g2.connect(R.inp);o.start(t);o.stop(t+.18);return}
  const s=c.createBufferSource(),f=c.createBiquadFilter(),g2=c.createGain();s.buffer=R.nb;
  if(kind==='s'){f.type='bandpass';f.frequency.value=1900;f.Q.value=.8;g2.gain.setValueAtTime(.11*v,t);g2.gain.exponentialRampToValueAtTime(.001,t+.11)}
  else{f.type='highpass';f.frequency.value=7000;g2.gain.setValueAtTime(.035*v,t);g2.gain.exponentialRampToValueAtTime(.001,t+.035)}
  s.connect(f);f.connect(g2);g2.connect(R.inp);s.start(t,Math.random()*.5);s.stop(t+.15)}
 function step(R,T,i,t,sd){const e=T.steps[i],cd=CH[e.ch],s=e.bs,st=T.style;
  if(e.mel){const [n,l]=e.mel,d=l*sd*.92;
   if(st==='polka')voice(R,'p25',n,t,d,.05,{vib:l>=4,r:.04});
   else if(st==='orbit')voice(R,'p25',n,t,d,.04,{vib:l>=4,a:.02,r:.12});
   else voice(R,'p50',n,t,d,.042,{vib:l>=4,r:.03})}
  if(e.harm){const [n,l]=e.harm;voice(R,'p50',n-12,t,l*sd*.9,.02,{lp:2200})}
  if(st==='polka'){
   if(s===0)voice(R,'triangle',cd[0],t,sd*1.8,.16,{r:.05});
   if(s===4)voice(R,'triangle',cd[1],t,sd*1.8,.16,{r:.05});
   if(s===2||s===6){cd[2].forEach((m,k)=>voice(R,'sawtooth',m,t,sd*1.5,.017,{lp:1500,det:k?7:-7,r:.04}));hit(R,s===2?'h':'s',t,s===2?1:.7)}
   if(s===0)hit(R,'k',t,.8)}
  else if(st==='orbit'){
   const tn=[cd[2][0],cd[2][1],cd[2][2],cd[2][0]+12],pat=[0,2,1,2,3,2,1,2];voice(R,'p12',tn[pat[s%8]]+12,t,sd*.9,.016,{lp:3500,r:.05});
   if(s===0||s===8)voice(R,'triangle',cd[0],t,sd*6,.14,{a:.02,r:.2});if(s===14)voice(R,'triangle',cd[1],t,sd*2,.12);
   if(s%4===2)hit(R,'h',t,.6);if(s===0)hit(R,'k',t,.5)}
  else{
   voice(R,'sawtooth',cd[0]-12+(s%2?12:0),t,sd*.85,.05,{lp:900,r:.03});
   if([0,3,6,10,12].includes(s))[cd[2][0]+12,cd[2][2]+12].forEach(m=>voice(R,'p50',m,t,sd*1.2,.018,{lp:2800}));
   if(s===0||s===6||s===8)hit(R,'k',t);if(s===4||s===12)hit(R,'s',t);if(s%2===0)hit(R,'h',t,.7)}}
 function tick(){if(!cx||!cur)return;const T=TR[cur],sd=60/bpm/(T.beat);
  if(nextT<cx.currentTime-.05)nextT=cx.currentTime+.03;
  while(nextT<cx.currentTime+.14){step(bus,T,pos,nextT,sd);nextT+=sd;pos++;if(pos>=T.steps.length)pos=T.loopAt}}
 return {
  /* Chirp Chase: the game hands over its audio context and its output bus, so mute and the focus-time filter apply to the music too */
  attach(ctx,out){if(!host)host={ctx,out}},
  play(name,tempo,level){if(!host)return;if(!cx){cx=host.ctx;bus=rig(cx,host.out);timer=setInterval(tick,25)}
   if(tempo)bpm=tempo;const want=level==null?1:level;
   if(name!==cur){cur=name;pos=0;nextT=cx.currentTime+.08}
   if(want!==lvl){lvl=want;bus.master.gain.setTargetAtTime(.45*want,cx.currentTime,.08)}},
  get now(){return cur&&{track:cur,bpm,lvl,step:pos}},
  stop(){if(bus){bus.master.gain.setTargetAtTime(0,cx.currentTime,.05);lvl=0}cur=null},
  /* render a track offline (for previews and tests) */
  async render(name,tempo,secs,rate=44100){const oc=new OfflineAudioContext(2,Math.ceil(secs*rate),rate),R=rig(oc,oc.destination);R.master.gain.value=.45;const T=TR[name],sd=60/tempo/T.beat;let p=0,t=.05;while(t<secs){step(R,T,p,t,sd);t+=sd;p++;if(p>=T.steps.length)p=T.loopAt}return oc.startRendering()}
 }})();
})();
