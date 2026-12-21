/* Bank 1 song layout. Addresses follow the project's gbpuzzlemode.sym.
   Song header: flags, timing pointer, then four little-endian list pointers.
   Lists contain section pointers, $0000 stops the song, $ffff redirects the list. */
const TetrisMusic = (() => {
  const names = ['Sq1','Sq2','Wav','Noise'];
  const notes = 'C C# D D# E F F# G G# A A# B'.split(' ');
  const fps = 4194304 / 70224;
  const hex = (n,len=2) => '$'+n.toString(16).toUpperCase().padStart(len,'0');
  function check(ok,msg){ if(!ok) throw Error(msg); }
  function word(data,p){ return data[p] | data[p+1]<<8; }
  function address(p){ check(p>=0x4000 && p<0x8000,'Invalid bank 1 pointer '+hex(p,4)); return p; }
  const emptyTrack = () => ({events:[],loop:null});
  const empty = () => ({flags:0,times:[3,6,9,12,15,18,21,24,27,30,33,36,39,42,45,48],tracks:names.map(emptyTrack)});
  function tables(data){
    check(data.length>=32768,'Expected a Game Boy Tetris .gb file of at least 32 KiB.');
    // Locate the table even when a hack reorders the 11-byte headers.
    let index=0;
    for(let i=0x4000;i<=0x7fde;i++){
      const header=p=>p>=0x6f3f&&p<=0x6fef&&(p-0x6f3f)%11===0;
      if(!header(word(data,i)))continue;
      if(Array.from({length:17},(_,j)=>word(data,i+2*j)).every(header)){index=i;break;}
    }
    check(index,'No matching Game Boy Tetris song table. Use the original World v1.1 sound engine.');
    const hz=Array.from({length:72},(_,i)=>131072/(2048-(word(data,0x6e04+i*2)&2047)));
    return {data,index,hz,base:Math.round(69+12*Math.log2(hz[0]/440))};
  }
  function pitch(code,engine){
    const midi=(engine?.base??36)+code/2-1;
    return notes[midi%12]+(Math.floor(midi/12)-1);
  }
  function decode(bytes,ch,track){
    let prefix=[],tempo=track.events.at(-1)?.tempo;
    for(let i=0;i<bytes.length;){
      const b=bytes[i++];
      if(b===0){
        check(!prefix.length,'Dangling command before end of section.');
        return;
      }
      if(b===0x9d){
        check(i+3<=bytes.length,'Incomplete $9D instrument command.');
        prefix.push(b,...bytes.slice(i,i+3));i+=3;continue;
      }
      if((b&240)===0xa0){
        check(bytes[i]!==157 && (bytes[i]&240)!==160,'A tempo command must immediately precede a note or rest.');
        tempo=b&15;prefix.push(b);continue;
      }
      check(tempo!==undefined,'Set a tempo before the first note.');
      check(ch===3 ? [1,6,11,16].includes(b) : b===1 || (!(b&1)&&b<=144),
        'Unsupported '+names[ch]+' byte '+hex(b)+'.');
      track.events.push({code:b,tempo,prefix});
      check(track.events.length<=4096,'Channel exceeds 4096 events.');
      prefix=[];
    }
    throw Error('Missing $00 section terminator.');
  }
  function readSong(data,addr){
    const song=empty();
    song.flags=data[address(addr)];
    const timing=address(word(data,addr+1));
    song.times=Array.from(data.slice(timing,timing+16),v=>v||256);
    song.tracks.forEach((track,ch)=>{
      let ptr=word(data,addr+3+2*ch);
      if(!ptr)return;
      const seen=new Map();
      let steps=0;
      while(!seen.has(ptr)){
        check(++steps<=512,'Channel list is too long.');
        const section=word(data,address(ptr));
        if(!section)return;
        if(section===65535){ptr=word(data,ptr+2);continue;}
        seen.set(ptr,track.events.length);
        decode(data.subarray(address(section),0x8000),ch,track);
        ptr+=2;
      }
      track.loop=seen.get(ptr);
      check(track.loop<track.events.length,'Empty channel loop.');
    });
    check(song.tracks.some(t=>t.events.length),'No playable channels.');
    return song;
  }
  function songAt(engine,n){
    check(Number.isInteger(n)&&n>=1&&n<=17,'Select a song from 1 to 17.');
    return readSong(engine.data,word(engine.data,engine.index+(n-1)*2));
  }
  function encode(song){
    const lines=['; Game Boy Tetris - place in bank 1 and point the song table here.',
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
        else if(!i||i===loop||events[i-1].tempo!==e.tempo)prefix.push(160+e.tempo);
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
  return {empty,names,fps,hex,tables,pitch,songAt,decode,encode,parse};
})();
if(typeof module!=='undefined')module.exports=TetrisMusic;
