'use strict';

// The music and effects tables are independent. Require the matching
// effect dispatch layout before interpreting any of the register tables.
function readRomEffects(engine,divider=0){
  if(engine.huge)return [];
  const d=engine.data;
  const shift=(engine.layout?.effectTable??0x6480)-0x6480;
  if(0x6900+shift>0x8000)return [];
  const word=p=>d[shift+p]|d[shift+p+1]<<8;
  const init=[0x65aa,0x65c6,0x66fc,0x6628,0x6734,0x66af,0x65f1,0x6654];
  const noiseInit=[0x67d4,0x67dc,0x679d,0x67a5];
  if(init.some((v,i)=>word(0x6480+2*i)!==v+shift)||
      noiseInit.some((v,i)=>word(0x64a0+2*i)!==v+shift))return [];
  const envelope=b=>({volume:b>>4,rise:(b>>3)&1,pace:b&7});
  function pulse(p,frames,second=false){
    const sweep=second?0:d[shift+p++];
    const high=d[shift+p+3];
    return {register:p,frames,sweep:(sweep>>4)&7,down:(sweep>>3)&1,shift:sweep&7,
      width:d[shift+p]>>6,length:d[shift+p]&63,timed:!!(high&64),
      ...envelope(d[shift+p+1]),pitch:word(p+2)&2047};
  }
  function pattern(p,delay,env,lo,hi,count){
    const first=pulse(p,delay),steps=[first];
    for(let i=0;i<count&&d[shift+env+i];i++)
      steps.push({...first,envAddr:env+i,loAddr:lo+i,...envelope(d[shift+env+i]),pitch:((hi&7)<<8)+d[shift+lo+i],timed:!!(hi&64)});
    return steps;
  }
  function noise(p,frames,env=d[shift+p+1],poly=d[shift+p+2]){
    return {register:p,frames,...envelope(env),clock:poly>>4,short:(poly>>3)&1,divider:poly&7,
      length:d[shift+p]&63,timed:!!(d[shift+p+3]&64)};
  }
  function wave(p,frames,addr,delta){
    return {register:p,frames,waveAddr:addr,level:(d[shift+p+2]>>5)&3,pitch:word(p+3)&2047,
      length:d[shift+p+1],timed:!!(d[shift+p+4]&64),delta};
  }
  // The driver samples DIV at trigger time and again on each frame.
  // Freeze one timer phase for matching playback and assembly export.
  const gameFrames=d[shift+0x6833]||30;
  let low=(d[shift+0x680c]+(divider&31))&255;
  const fall=[0];
  for(let f=1;f<gameFrames;f++){
    low=(low+(f<14?2:-3))&255;
    const div=divider+Math.floor(f*70224/256);
    fall.push(((low&240)|(div&15))-d[shift+0x67fe]);
  }
  const ramp=(n,step)=>Array.from({length:n},(_,i)=>i*step);
  const effects=[
    ['Move selection',0,pulse(0x659b,d[shift+0x65ab]),pulse(0x65a0,d[shift+0x65ab])],
    ['Confirm or enter letter',0,pulse(0x65a5,d[shift+0x65c7])],
    ['Rotate piece',0,...pattern(0x66ec,d[shift+0x670d],0x66f1,0x66f7,d[shift+0x6731],5)],
    ['Move piece',0,pulse(0x6623,d[shift+0x6639])],
    ['Rows fall (pulse)',0,pulse(0x6740,d[shift+0x6739])],
    ['Clear lines',0,...pattern(0x6695,d[shift+0x66bc],0x669a,0x66a5,d[shift+0x66e0],10)],
    ['Clear four lines',0,
      ...[4,7,4,9].map((n,i)=>({...pulse(i%2?0x65ec:0x65e7,n),channel:0})),
      ...[9,10,4,9].map((n,i)=>({...wave(0x6857+i*5,n,engine.waves?.[2]??0x6ea9,ramp(n,[2,0,2,-2][i])),channel:2}))],
    ['Level up',0,...[0,1,2,3,0].map(i=>pulse(0x6640+5*i,d[shift+0x6659]))],
    ['Rows fall (noise)',3,noise(0x6749,d[shift+0x67d5])],
    ['Piece lands',3,noise(0x6745,d[shift+0x67dd])],
    ['Rocket gas',3,noise(0x674d,d[shift+0x679e])],
    ['Rocket fire',3,noise(0x6751,d[shift+0x67a6]),...Array.from({length:36},(_,i)=>
      ({...noise(0x6751,d[shift+0x67a6],d[shift+0x6779+i],d[shift+0x6755+i]),envAddr:0x6779+i,polyAddr:0x6755+i}))],
    ['Pause',1,...[0,1,0,1].map(i=>pulse(0x657b+i*4,8,true))],
    ['Game over',2,wave(0x67fb,gameFrames,engine.waves?.[3]??0x6ed9,fall)]
  ];
  if(shift)for(const effect of effects)for(const step of effect.slice(2))
    for(const key of ['register','envAddr','loAddr','polyAddr'])if(step[key]!==undefined)step[key]+=shift;
  return effects;
}
if(typeof module!=='undefined')module.exports=readRomEffects;
