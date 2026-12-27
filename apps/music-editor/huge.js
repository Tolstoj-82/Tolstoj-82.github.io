'use strict';

// Fixed bank hUGEDriver data. Both descriptor variants point directly at
// the order byte count. Instrument tables are shared by the two pulse voices.
const HugeDriver=(()=>{
  const word=(d,p)=>d[p]|d[p+1]<<8;
  const inside=(p,size)=>p>=0x4000&&p+size<=0x8000;
  function descriptor(d,p){
    const count=word(d,p+1),bytes=d[count];
    if(![19,21].includes(count-p)||!bytes||bytes%2||bytes>128)return;
    const sample=word(d,count-2),tables=[11,11,13,15].map(i=>word(d,p+i));
    if(!inside(sample,16)||tables.some(a=>!inside(a,1)))return;
    const rows=[],voices={};
    for(let c=0;c<4;c++){
      const order=word(d,p+3+c*2),track=[];
      if(!inside(order,bytes))return;
      for(let i=0;i<bytes;i+=2){
        const start=word(d,order+i);
        if(!inside(start,192))return;
        for(let j=start;j<start+192;j+=3){
          if(d[j]>71&&d[j]!==90)return;
          track.push(j);
          const id=d[j+1]>>4;
          if(!id)continue;
          const a=tables[c]+6*(id-1);
          if(!inside(a,6))return;
          const wave=sample+16*d[a+2];
          if(c===2&&!inside(wave,16))return;
          voices[a]={c,id,wave};
        }
      }
      rows.push(track);
    }
    if(Object.keys(voices).length)return {p,rows,voices,tables,sample};
  }
  // Locate the driver's period lookup, checking all 72 register values
  // so a different frequency table elsewhere in the ROM cannot match.
  function periodsFor(data){
    const fallback=Array.from({length:72},(_,i)=>Math.round(2048-131072/(65.406391*2**(i/12))));
    for(let a=0;a<=Math.min(data.length,0x8000)-144;a++){
      if(Math.abs(word(data,a)-fallback[0])>2)continue;
      if(fallback.every((v,i)=>Math.abs(word(data,a+2*i)-v)<=2))
        return fallback.map((_,i)=>word(data,a+2*i));
    }
    return fallback;
  }

  // hUGEDriver get_note_poly works in 8-bit registers, including the
  // direct divisor range at the top of the noise keyboard.
  function noiseRegister(pitch,flags){
    const n=(63-pitch)&255;
    const shift=(n>>2)-1;
    const poly=n<7?n:((shift<<4)&240)|(shift>>4)|4|(n&3);
    return poly|((flags&128)>>4);
  }

  // Instrument subpatterns advance every driver tick, independent of the
  // song row rate. The high pitch bit extends the four-bit jump field.
  function instrumentTicks(engine,voice,c,pitch,frames){
    const result=[],d=engine.data;
    const at=Number(voice);
    if(!inside(at,6))return result;
    const base=word(d,at+(c===3?1:3));
    if(!inside(base,96))return result;
    let row=0,period=engine.periods[pitch];
    for(let tick=0;tick<frames&&row<32;tick++){
      const p=base+3*row,relative=d[p]&127,cmd=d[p+1]&15,arg=d[p+2];
      const jump=(d[p+1]>>4)|((d[p]&128)>>3);
      row=jump?jump-1:row+1;
      let note=pitch;
      if(relative!==90){
        note=pitch+relative-36;
        if(c!==3&&engine.periods[note]!==undefined)period=engine.periods[note];
      }
      if(cmd===1||cmd===2)period=(period+(cmd===1?arg:-arg))&2047;
      const step={};
      if(c===3&&relative!==90)step.poly=noiseRegister(note,d[at+3]);
      if(c!==3&&(relative!==90||cmd===1||cmd===2))step.period=period;
      if(cmd===14&&arg===0)step.cut=true;
      result.push(step);
    }
    return result;
  }
  // Chris and Triss stops post-game music when the driver's order/row
  // counter wraps. Its descriptors alone look just like looping songs.
  function postGameCues(data,huge){
    const result=new Set();
    const matches=(p,bytes)=>bytes.every((b,i)=>data[p+i]===b);
    const guard=[0xb8,0x38,10,0x20,18,0xfa];
    let guarded=false;
    for(let p=0;p<0x4000;p++){
      if(matches(p,guard)&&matches(p+8,[0xb9,0x38,2,0x20,10,0x78,0xea])&&
         matches(p+17,[0x79,0xea,data[p+6],data[p+7],0x18,7,0xcd])){
        guarded=true;break;
      }
    }
    if(!guarded)return result;
    // Four LD HL,descriptor branches converge on the same load/init calls.
    for(let p=0;p<0x4000-26;p++){
      if(!matches(p,[0x21])||!matches(p+3,[0x18,13,0x21])||
         !matches(p+8,[0x18,8,0x21])||!matches(p+13,[0x18,3,0x21])||
         data[p+18]!==0xcd||data[p+21]!==0xcd)continue;
      const list=[1,6,11,16].map(i=>word(data,p+i));
      if(list.every(addr=>huge.some(h=>h.p===addr)))list.forEach(addr=>result.add(addr));
    }
    return result;
  }
  function detect(data,layout={}){
    if(data.length<32768)return;
    const huge=[];
    for(let p=0x4000;p<0x7fec;p++){
      if(!data[p]||data[p]>32)continue;
      const h=descriptor(data,p);
      if(h)huge.push(h);
    }
    if(!huge.length)return;
    // Some builds share a small external sample bank and include stale
    // instrument indices. Never let an index alone authorize a sample write.
    const once=postGameCues(data,huge);
    const slots=new Set();
    for(const h of huge){
      h.once=once.has(h.p);
      slots.add(h.sample);
      const end=huge.find(other=>other.p>h.sample)?.p;
      if(end&&h.sample>h.p&&end-h.sample<=256&&(end-h.sample)%16===0){
        for(let a=h.sample;a<end;a+=16)slots.add(a);
      }
      for(const a of layout.waveSlots??[]){
        if(a>=h.sample&&a<h.sample+256&&(a-h.sample)%16===0&&inside(a,16))slots.add(a);
      }
    }
    const waves=[...slots];
    const periods=periodsFor(data);
    return {huge,data,layout,waves,periods,base:48,hz:periods.map(p=>131072/(2048-p))};
  }
  const timings=t=>Array.from({length:16},(_,i)=>t*(i+1));
  function read(engine,n){
    const h=engine.huge[n-1],d=engine.data;
    if(!h)throw Error('Missing hUGE descriptor.');
    const instruments={};
    for(const [key,{c,id,wave}] of Object.entries(h.voices)){
      const a=+key;
      const params=c===2?[wave&255,wave>>8,d[a+1]]:c===3?[d[a],0,d[a+3]]:[d[a+2],d[a],d[a+1]];
      instruments[a]={id,params,length:c===2?d[a]:0,timed:!!(d[a+(c===3?3:5)]&64),type:Math.max(1,c)};
    }
    const tracks=h.rows.map((rows,c)=>{
      const events=[];
      let voice=0;
      for(let i=0;i<rows.length;i++){
        const at=rows[i],id=d[at+1]>>4;
        if(id)voice=h.tables[c]+6*(id-1);
        const code=d[at]===90?1:2*(d[at]+1);
        const cut=(d[at+1]&15)===14?d[at+2]:null;
        const last=events.at(-1);
        if(code===1&&!id&&cut===null&&last&&last.tempo<15&&i%64&&last.cut===null){
          last.tempo++;continue;
        }
        events.push({at,code,tempo:0,voice,cut,prefix:[]});
      }
      return {events,loop:h.once?null:0};
    });
    return {huge:true,instruments,tracks,times:timings(d[h.p]),flags:0};
  }
  // Replay insertions on a private bank before diffing ordinary edits.
  // Shift complete cells so an effect and its parameter travel with the note.
  function shift(engine,n,{channel,position}){
    const rows=engine.huge[n-1].rows[channel];
    const start=rows?.[position],end=rows?.[position|63],d=engine.data;
    if(!Number.isInteger(position)||!start||!end||end-start!==3*(63-position%64))
      throw Error('Select a row inside a pattern.');
    if(d[end]!==90||d[end+1]||d[end+2])
      throw Error('The last row contains a note or effect. Inserting here would remove it.');
    d.copyWithin(start+3,start,end);
    d.set([90,0,0],start);
  }
  function insert(engine,n,song,channel,position){
    const trial={...engine,data:Uint8Array.from(engine.data)};
    for(const [a,,v] of patch(engine,n,song).changes)trial.data[a]=v;
    const op={channel,position};
    shift(trial,n,op);
    const next=read(trial,n);
    // Keep the inserted row selectable even when it borders sustained notes.
    const events=next.tracks[channel].events;
    let begin=0;
    for(let i=0;i<events.length;i++){
      const e=events[i],end=begin+e.tempo+1;
      if(position<end){
        const cells=[];
        if(position>begin)cells.push({...e,tempo:position-begin-1});
        cells.push({code:1,voice:e.voice,cut:null,tempo:0,prefix:[]});
        if(end>position+1)cells.push({code:1,voice:e.voice,cut:null,tempo:end-position-2,prefix:[]});
        events.splice(i,1,...cells);
        break;
      }
      begin=end;
    }
    next.shifts=[...(song.shifts??[]),op];
    next.instruments=song.instruments;
    if(song.waveEdits)next.waveEdits=song.waveEdits;
    const changes=patch(engine,n,next).changes;
    const check=Uint8Array.from(engine.data);
    for(const [a,,v] of changes)check[a]=v;
    if(check.some((v,i)=>v!==trial.data[i]))throw Error('Unable to preserve all edits while shifting this pattern.');
    return next;
  }
  function patch(engine,n,song){
    if(song.shifts?.length){
      const trial={...engine,data:Uint8Array.from(engine.data)};
      for(const op of song.shifts)shift(trial,n,op);
      const result=patch(trial,n,{...song,shifts:null});
      for(const [a,,v] of result.changes)trial.data[a]=v;
      result.changes=[];
      for(let i=0x4000;i<0x8000;i++)if(engine.data[i]!==trial.data[i])
        result.changes.push([i,engine.data[i],trial.data[i]]);
      return result;
    }
    const h=engine.huge[n-1],d=engine.data,writes=new Map(),original=read(engine,n);
    const check=(ok,msg)=>{if(!ok)throw Error(msg||'Invalid hUGE data.');};
    function put(at,v){
      check(inside(at,1)&&Number.isInteger(v)&&v>=0&&v<=255);
      if(d[at]===v)return;
      check(!writes.has(at)||writes.get(at)===v,'Conflicting edits to a shared pattern.');
      writes.set(at,v);
    }
    check(song.times[0]>0&&song.times[0]<=32&&String(song.times)===String(timings(song.times[0])),'Use Tempo to change the hUGE row speed.');
    put(h.p,song.times[0]);
    for(const [key,old] of Object.entries(original.instruments)){
      const a=+key,v=song.instruments[key],[x,y,z]=v.params;
      if(old.type===2){
        put(a,v.length);
        put(a+5,(d[a+5]&191)|(v.timed?64:0));
      }
      if(old.type===2&&String(old.params)!==String(v.params)){
        const wave=x+256*y;
        check((wave===old.params[0]+256*old.params[1]||engine.waves.includes(wave))&&wave>=h.sample&&(wave-h.sample)%16===0);
        put(a+2,(wave-h.sample)/16);put(a+1,z);
      }else if(old.type===3){
        put(a,x);put(a+3,(z&191)|(v.timed?64:0));
      }else if(old.type===1){
        put(a,y);put(a+1,z);put(a+2,x);
        put(a+5,(d[a+5]&191)|(v.timed?64:0));
      }
    }
    h.rows.forEach((rows,c)=>{
      let i=0;
      const t=song.tracks[c];
      const originalVoices=new Map(original.tracks[c].events.map(e=>[e.at,e.voice]));
      check(t.loop===0,'hUGE loop points are controlled by pattern effects.');
      for(const e of t.events){
        check(i+e.tempo<rows.length,'The edit exceeds the hUGE pattern length.');
        check(e.code===1||e.code>=2&&e.code<=144&&!(e.code%2));
        const at=rows[i];
        put(at,e.code===1?90:e.code/2-1);
        if(e.code!==1&&!e.voice&&d[at]===90)throw Error('Select a hUGE instrument for the new note.');
        if(e.code!==1&&e.voice){
          const v=original.instruments[e.voice];
          check(v&&v.type===Math.max(c,1));
          if(d[at+1]>>4||d[at]!==e.code/2-1||originalVoices.get(at)!==e.voice)put(at+1,v.id*16+(d[at+1]&15));
        }
        for(let k=0;k<e.tempo;k++)put(rows[++i],90);
        i++;
      }
      while(i<rows.length)put(rows[i++],90);
    });
    for(const [addr,bytes] of Object.entries(song.waveEdits??{})){
      check(engine.waves.includes(+addr)&&bytes.length===16);
      bytes.forEach((b,i)=>put(+addr+i,b));
    }
    const changes=Array.from(writes,([a,v])=>[a,d[a],v]);
    const repeated=h.rows.flat().filter(a=>writes.has(a)).length-changes.filter(([a])=>h.rows.some(r=>r.includes(a))).length;
    return {changes,repeated,shared:[]};
  }
  return {detect,read,patch,timings,insert,noiseRegister,instrumentTicks};
})();
if(typeof module!=='undefined')module.exports=HugeDriver;
