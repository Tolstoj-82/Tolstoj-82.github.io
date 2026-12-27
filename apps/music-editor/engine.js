/* Bank 1 song layout. Addresses follow the project's gbpuzzlemode.sym.
   Song header: flags, timing pointer, then four little-endian list pointers.
   Lists contain section pointers, $0000 stops the song, $ffff redirects the list. */
const GBMusicEngine = (() => {
  const names = ['Sq1','Sq2','Wav','Noise'];
  const notes = 'C C# D D# E F F# G G# A A# B'.split(' ');
  const fps = 4194304 / 70224;
  const hex = (n,len=2) => '$'+n.toString(16).toUpperCase().padStart(len,'0');
  function check(ok,msg){ if(!ok) throw Error(msg); }
  function word(data,p){ return data[p] | data[p+1]<<8; }
  function address(p){ check(p>=0x4000 && p<0x8000,'Invalid bank 1 pointer '+hex(p,4)); return p; }
  const emptyTrack = () => ({events:[],loop:null});
  const empty = () => ({flags:0,times:[3,6,9,12,15,18,21,24,27,30,33,36,39,42,45,48],tracks:names.map(emptyTrack)});
  function timeline(song){
    const tracks=song.tracks.map(track=>{
      let end=0;
      const starts=track.events.map(e=>{
        const start=end;
        end+=song.times[e.tempo];
        return start;
      });
      const intro=starts[track.loop]??end;
      return {end,starts,intro,period:end-intro};
    });
    const gcd=(a,b)=>b?gcd(b,a%b):a;
    let cycle=0,lead=0,once=0;
    for(const {period,intro,end} of tracks){
      if(!period){once=Math.max(once,end);continue;}
      lead=Math.max(lead,intro);
      cycle=cycle?cycle/gcd(cycle,period)*period:period;
    }
    const length=cycle?lead+cycle*Math.max(1,Math.ceil((once-lead)/cycle)):once;
    return {tracks,length,lead,cycle};
  }
  const driver=typeof module!=='undefined'?require('./huge.js'):HugeDriver;
  function tables(data,metadata={}){
    const detected=driver.detect(data,metadata);
    if(detected)return detected;
    const layout={};
    if(metadata.freeRanges)layout.freeRanges=metadata.freeRanges;
    if(metadata.songTitles)layout.songTitles=metadata.songTitles;
    for(const key of ['songTable','pitchTable','noiseTable','effectTable','defaultWave','alternateWave','clearWave','gameOverWave']){
      if(metadata[key]===undefined)continue;
      const n=metadata[key];
      const p=typeof n==='number'?n:/^(0x)?[a-f0-9]+$/i.test(n)?parseInt(n,16):NaN;
      check(Number.isInteger(p)&&p>=0x4000&&p<0x8000,'Invalid audio address for '+key);
      layout[key]=p;
    }
    check(data.length>=32768,'Expected a compatible .gb file of at least 32 KiB.');
    const inBank=(p,size)=>Number.isInteger(p)&&p>=0x4000&&p+size<=0x8000;
    function header(p){
      if(!inBank(p,11)||!inBank(word(data,p+1),16))return false;
      let active=false;
      for(let c=0;c<4;c++){
        const ptr=word(data,p+3+2*c);
        if(!ptr)continue;
        if(!inBank(ptr,2)||(word(data,ptr)!==65535&&!inBank(word(data,ptr),1)))return false;
        active=true;
      }
      return active;
    }
    function songsAt(p){
      if(!inBank(p,34))return false;
      for(let i=0;i<17;i++)if(!header(word(data,p+i*2)))return false;
      return true;
    }
    let index=layout.songTable;
    if(index===undefined){
      if(songsAt(0x64b0))index=0x64b0;
      else for(let i=0x4000;i<=0x7fde;i++)if(songsAt(i)){index=i;break;}
    }
    // A compatible effect bank can still be present without a song list.
    const delta=(layout.effectTable??0x6480)-0x6480;
    const hasEffects=word(data,0x6480+delta)===0x65aa+delta&&word(data,0x64a0+delta)===0x67d4+delta;
    check(inBank(index,34)||(!index&&hasEffects),'No compatible song table found in this .gb file.');
    // Read the driver's operands rather than assuming data follows its code.
    const ptr=(at,fallback)=>data[at+delta-1]===0x21&&inBank(word(data,at+delta),16)?word(data,at+delta):fallback;
    const pitchTable=layout.pitchTable??(ptr(0x6cab,0x6e02)+2);
    const noiseTable=layout.noiseTable??(ptr(0x6cc1,0x6e94)+1);
    const waves=[layout.defaultWave??ptr(0x6904,0x6ee9),layout.alternateWave??ptr(0x6909,0x6ec9),
      layout.clearWave??ptr(0x686c,0x6ea9),layout.gameOverWave??ptr(0x6801,0x6ed9)];
    check(inBank(pitchTable,164)&&inBank(noiseTable,20)&&waves.every(p=>inBank(p,16)),
      'Audio data falls outside bank 1.');
    const hz=Array.from({length:72},(_,i)=>131072/(2048-(word(data,pitchTable+i*2)&2047)));
    return {data,index,hz,layout,pitchTable,noiseTable,waves,base:Math.round(69+12*Math.log2(hz[0]/440))};
  }
  // The extra wave lookup in song 6 is just above the lowest key.
  function keyCode(code){return code===0xa4?2:code;}
  // The driver copies five bytes to $D864, then writes them to
  // NR41..NR44 in the order length, envelope, polynomial, control.
  const drums=[
    [0,0,0,0,0xc0],[0xa1,0,0x3a,0,0xc0],
    [0xb1,0,0x29,1,0xc0],[0x61,0,0x3a,0,0xc0]
  ];
  function noiseHit(code,engine){
    const addr=(engine?.noiseTable??0x6e95)+code-1;
    const [env,,length,poly,control]=engine?.data.subarray(addr,addr+5)??drums[(code-1)/5];
    return {env,poly,limit:control&64?(64-(length&63))/256:Infinity};
  }
  // Integrate all noise-clock transitions within each audio sample.
  // Taking only the last bit aliases the high-rate percussion presets.
  function noiseGenerator(poly,rate){
    let shift,ticks;
    function configure(value){
      poly=value;shift=value>>4;
      ticks=524288/((value&7)||.5)/2**(shift+1)/rate;
    }
    configure(poly);
    let bits=0x7fff,remaining=1;
    return (value=poly)=>{
      if(value!==poly)configure(value);
      if(shift>=14)return 0;
      let sum=0,left=ticks;
      while(left>0){
        const width=Math.min(left,remaining);
        sum+=(bits&1?-width:width);
        left-=width;
        remaining-=width;
        if(!remaining){
          const feedback=(bits^(bits>>1))&1;
          bits=(bits>>1)|(feedback<<14);
          if(poly&8)bits=(bits&~64)|(feedback<<6);
          remaining=1;
        }
      }
      return sum/ticks;
    };
  }
  function pitch(code,engine){
    code=keyCode(code);
    const midi=(engine?.base??36)+code/2-1;
    return notes[midi%12]+(Math.floor(midi/12)-1);
  }
  function decode(bytes,ch,track,state){
    let prefix=state?.prefix??[],tempo=track.events.at(-1)?.tempo;
    for(let i=0;i<bytes.length;){
      if(state&&state.frame>=state.end)return;
      let b=bytes[i++];
      if(b===0){
        // Instrument setup can occupy a section by itself.
        if(state)state.prefix=prefix;
        else check(!prefix.length,'Dangling command before end of section.');
        return;
      }
      if(b===0x9d){
        check(i+3<=bytes.length,'Incomplete $9D instrument command.');
        prefix.push(b,...bytes.slice(i,i+3));i+=3;continue;
      }
      if((b&240)===0xa0){
        // The driver consumes the next byte directly, without dispatching
        // another command. Song 6 uses $A2 $A4 on the wave channel.
        tempo=b&15;prefix.push(b);
        b=bytes[i++];
        check(b!==undefined&&b!==0,'Expected a note after the tempo command.');
      }
      check(tempo!==undefined,'Set a tempo before the first note.');
      check(ch===3 ? [1,6,11,16].includes(b) : b===1 || (!(b&1)&&b<=144) || (ch===2&&b===0xa4&&(prefix.at(-1)&240)===160),
        'Unsupported '+names[ch]+' byte '+hex(b)+'.');
      const event={code:b,tempo,prefix};
      // Source offsets belong to the ROM reader, never to serialized songs.
      if(state)Object.defineProperty(event,'offset',{value:bytes.byteOffset-state.base+i-1});
      track.events.push(event);
      if(state)state.frame+=state.times[tempo];
      check(track.events.length<=4096,'Channel exceeds 4096 events.');
      prefix=[];
    }
    throw Error('Missing $00 section terminator.');
  }
  function readSong(data,addr,fromRom=false){
    const song=empty();
    song.flags=data[address(addr)];
    const timing=address(word(data,addr+1));
    song.times=Array.from(data.slice(timing,timing+16),v=>v||256);
    // A zero list pointer stops the whole song. Other voices can run
    // directly into unrelated data, with no terminator of their own.
    let end=Infinity;
    function readTrack(track,ch,limit=Infinity){
      const state={base:data.byteOffset,times:song.times,frame:0,end:limit,prefix:[]};
      let ptr=word(data,addr+3+2*ch);
      if(!ptr)return;
      const seen=new Map();
      let steps=0;
      while(!seen.has(ptr)){
        check(++steps<=512,'Channel list is too long.');
        const section=word(data,address(ptr));
        if(!section){
          if(state.frame)end=Math.min(end,state.frame);
          return;
        }
        if(section===65535){ptr=word(data,ptr+2);continue;}
        seen.set(ptr,track.events.length);
        decode(data.subarray(address(section),0x8000),ch,track,state);
        if(state.frame>=limit)return;
        ptr+=2;
      }
      track.loop=seen.get(ptr);
      check(track.loop<track.events.length,'Empty channel loop.');
    }
    const deferred=[];
    song.tracks.forEach((track,ch)=>{
      try{readTrack(track,ch);}
      catch(error){
        if(!fromRom)throw error;
        deferred.push({track,ch,error});
      }
    });
    for(const {track,ch,error} of deferred){
      if(!Number.isFinite(end))throw error;
      track.events=[];track.loop=null;
      readTrack(track,ch,end);
    }
    check(song.tracks.some(t=>t.events.length),'No playable channels.');
    return song;
  }
  // One-based playback IDs in the original ROM.
  const titles=[
    null,'High Scores','Success!','Title Screen','Game Over','A-Type (Korobeiniki)',
    'B-Type','C-Type (French Suite No. 3)','Tor\u00e9ador Song','2-Player End of Round',
    'Trepak 1','Trepak 2','Trepak 3','Trepak 4','Trepak 5','Trepak 6',
    'Rocket Blastoff','2-Player Results'
  ];
  function songTitle(engine,n){
    if(engine.huge)return engine.layout.songTitles?.[engine.huge[n-1].p]||'hUGE '+n;
    const header=engine.index && word(engine.data,engine.index+(n-1)*2);
    return engine.layout.songTitles?.[header] || titles[n] || 'Song '+n;
  }
  function songAt(engine,n){
    if(engine.huge)return driver.read(engine,n);
    check(Number.isInteger(n)&&n>=1&&n<=17,'Select a song from 1 to 17.');
    check(engine.index,'No compatible song table.');
    return readSong(engine.data,word(engine.data,engine.index+(n-1)*2),true);
  }
  // RGBDS EMPTY ranges are half-open here. Only use clean padding or
  // a block previously allocated by this editor for the same channel.
  function relocateTrack(engine,n,c,track,put){
    const {data,index,layout}=engine;
    const field=address(word(data,index+2*(n-1))+3+2*c);
    const current=word(data,field);
    const pair=v=>[v&255,v>>8];
    const parts=[[]];
    let tempo;
    track.events.forEach((event,i)=>{
      if(i&&track.loop===i){parts.push([]);tempo=undefined;}
      const bytes=parts.at(-1);
      for(let j=0;event.prefix[j]===157;j+=4)bytes.push(...event.prefix.slice(j,j+4));
      if(tempo!==event.tempo||event.code===164)bytes.push(160+event.tempo);
      tempo=event.tempo;
      bytes.push(event.code);
    });
    const listSize=parts.length*2+(track.loop===null?2:4);
    const size=8+listSize+parts.reduce((s,p)=>s+p.length+1,0);
    const gaps=[];
    for(const [lo,hi] of layout.freeRanges??[]){
      check(Number.isInteger(lo)&&Number.isInteger(hi)&&lo>=0x4000&&lo<hi&&hi<=0x8000,'Invalid free range.');
      let a=lo;
      while(a+8<=hi&&data[a]===84&&data[a+1]===82&&data[a+2]===80){
        const length=word(data,a+5);
        if(length<8||a+length>hi)break;
        if(current===a+8&&word(data,a+3)===field&&data[a+7]===1){
          if(length>=size)gaps.push({a,capacity:length,owned:true});
          else if(a+size<=hi&&data.subarray(a+length,hi).every(b=>b===0||b===255))
            gaps.push({a,capacity:size,owned:true});
        }
        a+=length;
      }
      if(hi-a>=size&&[0,255].includes(data[a])&&data.subarray(a,hi).every(b=>b===data[a]))
        gaps.push({a,capacity:size,owned:false});
    }
    const gap=gaps.find(g=>g.owned)??gaps[0];
    check(gap,'This channel needs '+size+' bytes of contiguous free space in bank 1. Load the matching RGBDS .map file or export assembly.');
    const {a,capacity}=gap,base=a+8;
    let ptr=base+listSize;
    const out=[84,82,80,...pair(field),...pair(capacity),1];
    for(const part of parts){out.push(...pair(ptr));ptr+=part.length+1;}
    if(track.loop===null)out.push(0,0);
    else out.push(255,255,...pair(base+2*(parts.length-1)));
    for(const part of parts)out.push(...part,0);
    out.forEach((v,i)=>put(a+i,v));
    pair(base).forEach((v,i)=>put(field+i,v));
  }
  function scaledTimes(song,ratio){
    check(Number.isFinite(ratio)&&ratio>0,'Choose a positive tempo.');
    if(song.huge){
      const exact=song.times[0]/ratio,t=Math.round(exact);
      check(t>=1&&t<=32,'Choose a tempo between 1 and 32 ticks per row.');
      return {times:driver.timings(t),rounded:t!==exact};
    }
    const used=new Set(song.tracks.flatMap(track=>track.events.map(e=>e.tempo)));
    let rounded=false;
    const times=song.times.map((frames,i)=>{
      if(!used.has(i))return frames;
      const exact=frames/ratio,value=Math.round(exact);
      check(value>=1&&value<=256,'This tempo needs a note outside the 1 to 256 frame range. Choose a speed closer to 1x.');
      if(Math.abs(value-exact)>1e-8)rounded=true;
      return value;
    });
    return {times,rounded};
  }

  function timingPatch(engine,n,times){
    const table=id=>address(word(engine.data,address(word(engine.data,engine.index+(id-1)*2))+1));
    const base=table(n),writes=[],shared=[];
    times.forEach((value,i)=>{
      check(Number.isInteger(value)&&value>=1&&value<=256,'Invalid frame count.');
      if(engine.data[base+i]!==value%256)writes.push([address(base+i),value%256]);
    });
    if(writes.length)for(let id=1;id<=17;id++){
      if(id===n)continue;
      let start;
      try{start=table(id);}catch{continue;}
      const slots=writes.map(([at])=>at-start).filter(i=>i>=0&&i<16);
      if(!slots.length)continue;
      try{
        const other=songAt(engine,id);
        if(!other.tracks.some(t=>t.events.some(e=>slots.includes(e.tempo))))continue;
      }catch{
        // Unreadable songs with overlapping tables may still use the changed slots.
      }
      shared.push(songTitle(engine,id));
    }
    return {writes,shared};
  }

  function encode(song){
    const lines=['; Place in bank 1 and point the song table here.',
      'EditorSong:', '    db '+hex(song.flags),'    dw .Timing',
      '    dw '+song.tracks.map((t,c)=>t.events.length?'.'+names[c]:'0').join(', '),
      '.Timing:', '    db '+song.times.map(v=>hex(v%256)).join(', ')];
    song.tracks.forEach(({events,loop},ch)=>{
      if(!events.length)return;
      const id='.'+names[ch];
      lines.push('',id+':');
      if(loop===null)lines.push('    dw '+id+'Notes, 0');
      else{
        if(loop)lines.push('    dw '+id+'Notes');
        lines.push(id+'Repeat:', '    dw '+id+'Loop, $FFFF, '+id+'Repeat');
      }
      events.forEach((e,i)=>{
        if(i===loop){if(i)lines.push('    db $00');lines.push(id+'Loop:');}
        else if(!i)lines.push(id+'Notes:');
        const prefix=e.prefix.slice();
        // Keep parameter bytes opaque, even when they resemble a tempo opcode.
        let last=-1;
        for(let j=0;j<prefix.length;)if(prefix[j]===157)j+=4;else last=j++;
        if(last>=0)prefix[last]=160+e.tempo;
        else if(e.code===0xa4||!i||i===loop||events[i-1].tempo!==e.tempo)prefix.push(160+e.tempo);
        lines.push('    db '+[...prefix,e.code].map(v=>hex(v)).join(', '));
      });
      lines.push('    db $00');
    });
    return lines.join('\n')+'\n';
  }
  function parse(text,engine,channel=0){
    const labels=new Map(),parts=[],data=new Uint8Array(32768);
    let pos=0x4000;
    function number(token){
      const s=token.trim();
      if(labels.has(s))return labels.get(s);
      if(/^\$[\da-f]+$/i.test(s))return parseInt(s.slice(1),16);
      if(/^%[01]+$/.test(s))return parseInt(s.slice(1),2);
      if(/^\d+$/.test(s))return Number(s);
      throw Error('Unknown number or label '+s);
    }
    function emit(size,args,line){
      parts.push({pos,size,args,line});pos+=args.length*size;
      check(pos<=0x8000,'Song exceeds the size of one cartridge bank.');
    }
    text.split(/\r?\n/).forEach((raw,i)=>{
      const line=i+1;
      let s=raw.split(';')[0].trim();
      const label=s.match(/^([.\w]+)::?/);
      if(label){
        check(!labels.has(label[1]),'Duplicate label '+label[1]);
        labels.set(label[1],pos);s=s.slice(label[0].length).trim();
      }
      if(!s)return;
      const [op,...rest]=s.split(/\s+/),args=rest.join('').split(',');
      try{
        switch(op.toLowerCase()){
          case 'db':case 'dw':emit(op.toLowerCase()==='db'?1:2,args,line);break;
          case 'usetempo':{
            const n=number(args[0]);check(n<16,'Tempo index must be 0–15.');
            emit(1,[String(160+n)],line);break;
          }
          case 'playnote':{
            const note=args[0].replace(/note$/i,'').replace(/sharp$/i,'#').toUpperCase();
            const key=notes.indexOf(note);
            const idx=(number(args[1])+1)*12+key-(engine?.base??36);
            check(key>=0&&idx>=0&&idx<72,'Note outside the pitch table.');
            emit(1,[String(2+2*idx)],line);break;
          }
          case 'playnoise':{
            const n=number(args[0]);check(n<=3,'Noise index must be 0–3.');
            emit(1,[String(1+n*5)],line);break;
          }
          case 'disableenvelope':emit(1,['1'],line);break;
          case 'endsection':emit(1,['0'],line);break;
          default:throw Error('Unsupported command '+op+'. Use db or dw for raw data.');
        }
      }catch(e){throw Error('Line '+line+'. '+e.message);}
    });
    check(parts.length,'Paste a song or channel section first.');
    for(const part of parts){
      let p=part.pos;
      for(const token of part.args){
        try{
          const n=number(token);
          check(n<2**(8*part.size),'Value too large for directive.');
          data[p++]=n;if(part.size===2)data[p++]=n>>8;
        }catch(e){throw Error('Line '+part.line+'. '+e.message);}
      }
    }
    if(parts.some(p=>p.size===2))return readSong(data,0x4000);
    const song=empty();
    song.section=true;
    const section=data.slice(0x4000,pos+1);
    for(let i=0;i<pos-0x4000;i++){
      if(section[i]===157)i+=3;
      else if(section[i]===0)check(i===pos-0x4000-1,'Import one section at a time or include a song header and channel lists.');
    }
    decode(section,channel,song.tracks[channel]);
    check(song.tracks[channel].events.length,'No notes in this section.');
    return song;
  }
  // Work on unique physical note bytes, including shared pattern rows.
  // Group songs sharing physical note bytes so a transpose never splits a pattern.
  function pitchGroups(engine){
    const groups=[],owners=new Map();
    for(let n=1;n<=(engine.huge?.length??17);n++){
      let song;
      try{song=songAt(engine,n);}catch{continue;}
      const addresses=new Set();
      song.tracks.forEach((t,c)=>{
        if(!engine.huge&&c===3)return;
        for(const e of t.events)if(e.code!==1)addresses.add(engine.huge?e.at:e.offset);
      });
      const group={numbers:[n],addresses};
      for(const a of addresses){
        const other=owners.get(a);
        if(!other||other===group)continue;
        group.numbers.push(...other.numbers);
        groups.splice(groups.indexOf(other),1);
        for(const offset of other.addresses){addresses.add(offset);owners.set(offset,group);}
      }
      for(const a of addresses)owners.set(a,group);
      group.numbers.sort((a,b)=>a-b);
      groups.push(group);
    }
    return groups.map(g=>g.numbers);
  }
  function pitchPlan(engine,{shifts,range,seed}){
    check(shifts||[2,4,9].includes(range),'Invalid pitch range.');
    if(shifts)for(const group of pitchGroups(engine)){
      const value=shifts[group[0]];
      check(Number.isInteger(value)&&Math.abs(value)<=24&&group.every(n=>shifts[n]===value),'Invalid song shift.');
    }
    // Replay the preview exactly when TREP validates the working bank.
    let state=seed>>>0;
    return randomizePitches(engine,()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296),range,shifts);
  }
  function randomizePitches(engine,random=Math.random,range=5,shifts=null){
    const seen=new Map(),songs=[];
    const count=engine.huge?.length??17;
    for(let n=1;n<=count;n++){
      let song;
      try{song=songAt(engine,n);}catch{continue;}
      songs.push(n);
      song.tracks.forEach((track,c)=>{
        if(!engine.huge&&c===3)return; // Classic drum IDs are not pitches.
        for(const event of track.events){
          if(event.code===1)continue;
          const at=engine.huge?event.at:event.offset;
          if(seen.has(at))continue;
          const pitch=keyCode(event.code)/2-1;
          if(shifts){
            if(!shifts[n])continue;
            const next=Math.min(71,Math.max(0,pitch+shifts[n]));
            if(next!==pitch)seen.set(at,engine.huge?next:2*(next+1));
            continue;
          }
          const lo=Math.max(0,pitch-range),hi=Math.min(71,pitch+range);
          let next=lo+Math.floor(random()*(hi-lo));
          if(next>=pitch)next++;
          seen.set(at,engine.huge?next:2*(next+1));
        }
      });
    }
    if(!shifts)check(seen.size,'No editable pitches found.');
    const data=Uint8Array.from(engine.data);
    const changes=Array.from(seen,([at,v])=>{
      address(at);
      data[at]=v;
      return [at,engine.data[at],v];
    });
    for(const n of songs)songAt({...engine,data},n);
    return changes;
  }
  return {pitchGroups,pitchPlan,randomizePitches,empty,relocateTrack,scaledTimes,timingPatch,timeline,names,fps,hex,tables,noiseHit,noiseGenerator,keyCode,pitch,songTitle,songAt,decode,encode,parse};
})();
if(typeof module!=='undefined')module.exports=GBMusicEngine;
