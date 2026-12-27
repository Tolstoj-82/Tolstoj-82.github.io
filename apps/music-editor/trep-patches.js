'use strict';

// Preview a fixed-layout edit on a private copy. Never relocate lists or write
// executable routines. Re-read the result before offering it to TREP.
function trepAudioPatch(fx){
  if(!fx&&song.huge)return HugeDriver.patch(engine,romSong,song);
  const copy=Uint8Array.from(engine.data),writes=new Map();
  function requireFit(ok){
    if(!ok)throw Error('This change needs a different ROM layout. Export the assembly instead.');
  }
  function put(at,value){
    requireFit(Number.isInteger(at)&&at>=0x4000&&at<copy.length&&value>=0&&value<=255);
    if(writes.has(at)&&writes.get(at)!==value)
      throw Error('Repeated steps share a ROM address. Use matching values or export the assembly.');
    writes.set(at,value);
    copy[at]=value;
  }
  if(!fx)for(const [addr,bytes] of Object.entries(song.waveEdits??{})){
    requireFit(engine.waves.includes(+addr)&&bytes.length===16);
    bytes.forEach((b,i)=>put(+addr+i,b));
  }
  const trial={...engine,data:copy};
  let repeated=0,shared=[];
  if(fx){
    const {selected,drafts}=effectEditor.snapshot();
    const draft=new Map(drafts).get(selected);
    const id=effectEditor.romIndex();
    const original=readRomEffects(engine)[id];
    requireFit(original&&draft&&original.length===draft.steps.length+2);
    const [,base,...rows]=original;
    rows.forEach((old,i)=>{
      const s=draft.steps[i],c=old.channel??base,p=old.register;
      requireFit(c===(s.channel??draft.channel)&&old.frames===s.frames&&old.timed===s.timed);
      if(c===2){
        requireFit(draft.wave===3);
        put(p+2,(copy[p+2]&0x9f)|(s.level<<5));
        put(p+3,s.pitch&255);
        put(p+4,(copy[p+4]&248)|(s.pitch>>8));
        if(s.timed)put(p+1,s.length);
        return;
      }
      const env=s.volume*16+s.rise*8+s.pace;
      if(c===3){
        put(old.envAddr??p+1,env);
        put(old.polyAddr??p+2,s.clock*16+s.short*8+s.divider);
        return;
      }
      if(old.envAddr){
        requireFit(env!==0);
        put(old.envAddr,env);
        put(old.loAddr,s.pitch&255);
        return;
      }
      if(c===0)put(p-1,(copy[p-1]&128)|(s.sweep<<4)|(s.down<<3)|s.shift);
      put(p,(s.width<<6)|s.length);
      put(p+1,env);
      put(p+2,s.pitch&255);
      put(p+3,(copy[p+3]&248)|(s.pitch>>8));
    });
    const check=readRomEffects(trial)[id].slice(2);
    requireFit(check.length===rows.length);
    check.forEach((r,i)=>{
      for(const key of Object.keys(r)){
        if(key==='delta'||key==='register'||key.endsWith('Addr'))continue;
        requireFit(r[key]===draft.steps[i][key]);
      }
    });
  }else{
    const original=M.songAt(engine,romSong),compiled=compiledSong();
    const timing=M.timingPatch(engine,romSong,song.times);
    shared=timing.shared;
    for(const [at,value] of timing.writes)put(at,value);
    const moved=new Set();
    original.tracks.forEach((track,c)=>{
      const edited=compiled.tracks[c];
      if(track.loop!==edited.loop||track.events.length!==edited.events.length||
         track.events.some((e,i)=>e.prefix.length!==edited.events[i].prefix.length||
           (e.tempo!==edited.events[i].tempo&&e.prefix.at(-1)!==160+e.tempo))){
        moved.add(c);
        M.relocateTrack(trial,romSong,c,edited,put);
        return;
      }
      track.events.forEach((e,i)=>{
        const next=edited.events[i];
        if(e.code!==next.code)put(e.offset,next.code);
        if(e.tempo!==next.tempo){
          requireFit(e.prefix.at(-1)===160+e.tempo);
          put(e.offset-1,160+next.tempo);
        }
        if(e.prefix.join()!==next.prefix.join()){
          const at=e.offset-e.prefix.length;
          requireFit(e.prefix[0]===157&&next.prefix[0]===157&&
            e.prefix.length<=5&&next.prefix.length<=5&&copy[at]===157);
          for(let j=1;j<=3;j++)put(at+j,next.prefix[j]);
        }
      });
    });
    const result=M.songAt(trial,romSong);
    requireFit(result.times.every((v,i)=>v===song.times[i]));
    result.tracks.forEach((t,c)=>{
      requireFit(t.events.length===compiled.tracks[c].events.length&&t.loop===compiled.tracks[c].loop);
      t.events.forEach((e,i)=>{
        const expected=compiled.tracks[c].events[i];
        if(e.code!==expected.code||e.tempo!==expected.tempo||
            String(instrument(e,null))!==String(instrument(expected,null))){
          requireFit(!moved.has(c));
          repeated++;
        }
      });
    });
  }
  const changes=[...writes].filter(([address,value])=>engine.data[address]!==value)
    .map(([address,value])=>[address,engine.data[address],value]);
  return {changes,repeated,shared};
}
