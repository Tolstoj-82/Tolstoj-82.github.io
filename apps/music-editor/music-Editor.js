'use strict';
const M=GBMusicEngine, $=id=>document.getElementById(id);
const titles=['Square 1','Square 2','Wave','Noise'];
let engine=null, song=M.empty(), channel=0, row=0, dirty=false;
let context, timer, startTime, playing=false, voices=[], buses=[], speed=1;
const cells=[], mix=[];
function message(text,error=false){
  notifyEditor(text,error);
}
function storageWarning(text){
  $('status').textContent=text;
  $('status').classList.add('error');
}
function report(e){message(e.message,true);}
function initial(c){
  if(c===2){const addr=engine?.waves[0]??0x6ee9;return [addr&255,addr>>8,0x20];}
  return c===3?[]:[0x92,0,c===0?0x80:0x40];
}
function instrument(e,prev){
  if(song.instruments?.[e.voice])return song.instruments[e.voice].params;
  let params=prev;
  for(let i=0;i<e.prefix.length;){
    if(e.prefix[i++]===157){params=e.prefix.slice(i,i+3);i+=3;}
  }
  return params;
}
function makeEvent(c,i,code,tempo=1){
  return {code,tempo,prefix:!i&&c!==3?[157,...(song.tracks[c].defaults??initial(c))]:[]};
}
function example(){
  const s=M.empty();
  const lines=[[50,58,64,74,68,64,58,54],[34,1,42,1,38,1,34,1],[26,26,34,34,30,30,22,22],[6,1,11,1,6,16,11,1]];
  lines.forEach((line,c)=>{
    s.tracks[c].events=line.map((v,i)=>makeEvent(c,i,v,3));
    s.tracks[c].loop=0;
  });
  return s;
}
function sound(c,b){
  if(b===1)return 'Rest';
  if(b===0xa4)return M.pitch(b,engine)+' ($A4)';
  return c===3&&!song.huge?'Hit '+((b-1)/5):M.pitch(b,engine);
}
function assignVoice(c,event){
  if(!song.huge||event.voice||event.code===1)return;
  const type=Math.max(1,c);
  const fallback=Object.keys(song.instruments).find(a=>song.instruments[a].type===type);
  event.voice=song.tracks[c].events.find(e=>e.voice)?.voice??Number(fallback);
}
function duration(e){return song.times[e.tempo];}
function current(){return song.tracks[channel];}
function paramsAtRow(){
  let params=initial(channel);
  for(let i=0;i<=row;i++)params=instrument(current().events[i],params);
  return current().events[row]?.noteSound??params;
}
function noteCodes(c){
  return c===3&&!song.huge?[1,6,11,16]:[1,...Array.from({length:72},(_,k)=>2*k+2)];
}
function noteCell(c,i){
  const t=song.tracks[c],e=t.events[i];
  const cell=document.createElement('div'),picker=document.createElement('select');
  cell.className=e?'slot event':'slot';
  picker.setAttribute('aria-label',titles[c]+', note '+(i+1));
  picker.add(new Option(e?sound(c,e.code):'+',e?.code??''));
  // Populate only the opened cell so long songs don't need thousands of option lists.
  function activate(){
    if(channel!==c||row!==i)select(c,i);
    if(picker.options.length>1)return;
    const codes=noteCodes(c);
    if(e?.code===0xa4)codes.push(e.code);
    const options=codes.map(code=>new Option(sound(c,code),code));
    if(!e)options.unshift(new Option('+',''));
    picker.replaceChildren(...options);
    picker.value=e?.code??'';
  }
  picker.onpointerdown=picker.onfocus=activate;
  picker.onchange=()=>{
    if(!picker.value)return;
    if(channel!==c||row!==i)select(c,i);
    const code=Number(picker.value);
    if(e){e.code=code;assignVoice(c,e);}
    else t.events.push(makeEvent(c,i,code,Number($('tempo').value)));
    changed();
    cells[i][c].querySelector('select').focus({preventScroll:true});
    audition();
  };
  cell.append(picker);
  if(e){
    const time=document.createElement('button');
    time.textContent=duration(e);
    time.classList.toggle('loop-start',t.loop===i);
    time.title='Change note length';
    time.setAttribute('aria-label',titles[c]+', event '+(i+1)+', '+duration(e)+' frames'+(t.loop===i?', loop start':''));
    time.onclick=()=>{
      select(c,i);
      $('tempo').focus();
    };
    cell.append(time);
  }
  return cell;
}
function inspector(){
  const t=current(),e=t.events[row];
  $('selected').textContent=titles[channel]+'  /  '+(e?'Event '+(row+1):'Add event');
  const tempo=$('tempo');
  tempo.replaceChildren(...song.times.map((n,i)=>new Option(`${i} (${n} ${n===1?'frame':'frames'})`,i)));
  tempo.value=e?.tempo??t.events.at(-1)?.tempo??1;
  $('frames').disabled=!!song.huge;
  $('frames').value=song.times[tempo.value];
  $('start').textContent=(t.events.slice(0,row).reduce((a,v)=>a+duration(v),0)/M.fps).toFixed(2)+' s';
  $('loop').checked=t.loop===row;
  for(const id of ['delete','loop','audition','insert'])$(id).disabled=!e;
  $('target').value=channel;
}
// Selection is per track. Rendering and switching channels must not reset it.
const keySounds=new WeakMap();
function select(c,i,remember=true){
  const track=song.tracks[c],event=track.events[i];
  if(remember&&event&&event.code!==1)keySounds.set(track,{event});
  cells[row]?.[channel]?.removeAttribute('aria-pressed');
  channel=c;row=i;
  refreshMix();
  if($('roll').hidden)rememberSelection([i],i);
  cells[i][c].setAttribute('aria-pressed','true');
  inspector();
}
function render(){
  $('tick-setting').hidden=!song.huge;
  $('tick-count').value=song.times[0];
  const body=document.querySelector('tbody'),frag=document.createDocumentFragment();
  cells.length=0;
  const count=Math.max(...song.tracks.map(t=>t.events.length));
  for(let i=0;i<=count;i++){
    const tr=document.createElement('tr');
    tr.insertCell().textContent=i+1;
    cells[i]=[];
    song.tracks.forEach((t,c)=>{
      const td=tr.insertCell();
      if(i>t.events.length)return;
      cells[i][c]=noteCell(c,i);
      td.append(cells[i][c]);
    });
    frag.append(tr);
  }
  body.replaceChildren(frag);
  select(channel,Math.min(row,current().events.length),false);
  roll.draw();
  $('save').dispatchEvent(new Event('songrender'));
}
// Keep one checkpoint per committed edit, never per drag preview.
const undoStack=[],redoStack=[];
function updateHistoryButtons(){
  $('undo-note').disabled=!undoStack.length;
  $('redo-note').disabled=!redoStack.length;
}
let checkpoint,cleanSong;
function resetUndo(){
  undoStack.length=redoStack.length=0;
  checkpoint={beat:$('beat-length').value,data:JSON.stringify(song),channel,row,indices:[row],anchor:row};
  cleanSong=dirty?null:checkpoint.data;
  updateHistoryButtons();
}
function rememberSelection(indices,anchor){
  if(checkpoint)Object.assign(checkpoint,{channel,row,indices,anchor});
}
function restoreEdit(redo=false){
  const from=redo?redoStack:undoStack;
  if(!from.length)return;
  stop();
  (redo?undoStack:redoStack).push(checkpoint);
  const previous=checkpoint;
  checkpoint=from.pop();
  if(previous.beat!==checkpoint.beat){
    $('beat-length').value=checkpoint.beat;
    syncTempo();
  }
  song=JSON.parse(checkpoint.data);
  dirty=checkpoint.data!==cleanSong;
  channel=checkpoint.channel;
  row=checkpoint.row;
  roll.restoreSelection(checkpoint.indices,checkpoint.anchor);
  render();
  updateHistoryButtons();
  message('');
}
$('undo-note').onclick=()=>restoreEdit();
$('redo-note').onclick=()=>restoreEdit(true);
document.addEventListener('keydown',e=>{
  const key=e.key.toLowerCase();
  if(!(e.ctrlKey||e.metaKey)||e.altKey||!['z','y'].includes(key))return;
  if($('music-workspace').hidden||document.querySelector('dialog[open]')||
     e.target.closest('input,textarea,[contenteditable=true]'))return;
  e.preventDefault();
  restoreEdit(e.shiftKey||key==='y');
});
function changed(preview){
  const data=JSON.stringify(song);
  if(data!==checkpoint.data){
    undoStack.push(checkpoint);
    if(undoStack.length>50)undoStack.shift();
    redoStack.length=0;
    updateHistoryButtons();
    checkpoint={beat:$('beat-length').value,data,channel,row,indices:[row],anchor:row};
  }
  stop(preview);dirty=data!==cleanSong;render();
  message('');
}
async function canLeaveSong(switching=false){
  if(!dirty)return true;
  const apply=window.applyTrepSong;
  const action=apply?'Apply to ROM':'Export';
  const choice=await editorDialog('Unsaved changes',
    switching?'What would you like to do with your edits to '+M.songTitle(engine,romSong)+'?':
      'What would you like to do with your current edits?',
    action+(switching?' and switch':' and continue'),
    switching?'Discard and switch':'Discard and continue',Boolean(apply));
  if(choice==='discard')return true;
  if(choice!=='accepted')return false;
  try{
    if(apply)return await apply();
    exportSong(true);
    return !dirty;
  }catch(error){report(error);return false;}
}
function firstNote(track){
  return track.events.findIndex(event=>event.code!==1);
}
function replace(s,c,detect=true){
  stop();roll.seek(0);
  if(s.huge||song.huge){
    $('beat-length').value=s.huge?s.times[0]*4:30;
    $('speed').value=1;
    syncTempo();
  }
  if(s.huge||song.huge)$('repeat').checked=s.tracks.some(t=>t.loop!=null);
  song=s;dirty=false;
  channel=c??Math.max(0,s.tracks.findIndex(track=>firstNote(track)>=0));
  row=Math.max(0,firstNote(current()));
  resetUndo();
  if(detect)roll.detectScale();
  if(c===undefined)$('roll-scroll').scrollLeft=0;
  render();roll.center();
}
function changeTempo(){
  const e=current().events[row],index=Number($('tempo').value);
  $('frames').value=song.times[index];
  if(e){e.tempo=index;changed();}
}
$('tempo').onchange=changeTempo;
const presets=[
  ['Rounded pluck',0x92,2],['Bright pluck',0x92,1],['Short blip',0xb1,0],
  ['Sustained lead',0x90,1],['Full bass',0xb0,2],['Slow fade',0xc6,2],['Soft swell',0x2b,2],
  ['Hollow bass',0xd3,1],['Bell',0xf3,0],['Soft pad',0x1d,3],['Sharp click',0x51,0],
  ['Muted bass',0x82,2],['Thin lead',0x90,0],['Long chime',0xe6,1]
];
const waves=new Map([[0x6ee9,'Default'],[0x6ec9,'Alternate'],[0x6ea9,'Four lines'],[0x6ed9,'Game over']]);
const duty=$('duty'),volume=$('volume'),sweep=$('sweep');
const widths=[12.5,25,50,75];
const dutyNames=['Thin','Bright','Full','Wide'];
function populateDuty(container){
widths.forEach((width,i)=>{
  const button=document.createElement('button');
  button.title=dutyNames[i]+' pulse';
  const x=width*.32;
  button.innerHTML='<svg viewBox="0 0 64 18" aria-hidden="true"><path stroke="currentColor" fill="none" stroke-width="2" d="M1 16V2H'+x+'V16H32V2H'+(32+x)+'V16H64"/></svg>'+width+'%';
  container.append(button);
});
}
populateDuty(duty);

function drawSound(c,bytes,step=null,data=null){
  const prefix=step?'fx-':'';
  const duration=step?step.frames/M.fps:1;
  const limit=step?.timed?Math.min(duration,((c===2?256:64)-step.length)/256):duration;
  const wave=c===2;
  $(prefix+'graph-name').textContent=wave?'Waveform':'Volume envelope';
  $(prefix+'graph-scale').textContent=wave?'32 samples':step?Math.round(duration*1000)+' ms':'0 to 1 second';
  let path='';
  if(wave){
    const address=bytes[0]+256*bytes[1];
    const level=step?[0,1,.5,.25][(bytes[2]>>5)&3]:1;
    for(let i=0;i<32;i++){
      const b=data?data[i>>1]:engine?.data[address+(i>>1)];
        const sample=b===undefined?1-4*Math.abs(i/32-.5):((i&1?b&15:b>>4)-7.5)/7.5;
      path+=(i?'V':'M0 ')+(50-46*sample*level)+'h12.5';
    }
  }else{
    const env=bytes[0],period=env&7;
    let v=env>>4;
    path='M0 '+(95-v*6);
    for(let t=period;t && t<64*limit && v!==(env&8?15:0);t+=period){
      v=Math.max(0,Math.min(15,v+(env&8?1:-1)));
      path+='H'+(t*6.25/duration)+'V'+(95-v*6);
    }
    if(limit<duration)path+='H'+(400*limit/duration)+'V95';
    path+='H400';
  }
  $((step?'fx':'sound')+'-line').setAttribute('d',path);
  $((step?'fx':'sound')+'-fill').setAttribute('d',path+(wave?'V50H0Z':'V100H0Z'));
}

// Keep overrides attached to notes while editing. Emit the driver's persistent
// instrument command only where the desired sound actually changes.
function soundTrack(track,c){
  if(!track.events.some(e=>e.noteSound))return track;
  let base=initial(c),active=base;
  const events=track.events.map((e,i)=>{
    const original=instrument(e,null);
    base=original??base;
    const desired=e.code===1?base:e.noteSound??base;
    const needsReset=i===track.loop && !original && !!track.events.at(-1)?.noteSound;
    if(!needsReset && String(desired)===String(original??active)){
      active=desired;
      return e;
    }
    active=desired;
    const prefix=e.prefix.slice();
    if(original){
      let last=0;
      while(prefix[last+4]===157)last+=4;
      prefix.splice(last+1,3,...desired);
    }else prefix.unshift(157,...desired);
    return {...e,prefix};
  });
  return {...track,events};
}
function compiledSong(){
  return {...song,tracks:song.tracks.map(soundTrack)};
}
$('note-sound').onclick=()=>openSound(channel,true);
function openSound(c,notesOnly=false,selectedVoice=null){
  stop();
  const track=song.tracks[c],events=track.events;
  const scope=$('scope'),params=$('params');
  const indices=notesOnly?roll.selectedNotes():[];
  if(notesOnly&&!indices.length)return;
  const picked=new Set(indices);
  let base=initial(c);
  const bases=events.map(e=>base=instrument(e,base));
  $('inherit-sound').hidden=!notesOnly;
  $('sound-export').hidden=true;
  const starts=events.flatMap((e,i)=>i===0||instrument(e,null)?[i]:[]);
  $('instrument-title').textContent=notesOnly?(indices.length===1?'Note sound':'Sound for '+indices.length+' notes'):titles[c]+' sound';
  $('advanced').open=false;
  $('wave-controls').hidden=c!==2;
  $('pulse-controls').hidden=c===2;
  duty.hidden=duty.previousElementSibling.hidden=c===3;
  $('noise-width-label').hidden=c!==3;
  $('noise-width').onchange=()=>{bytes[2]=(bytes[2]&127)|+$('noise-width').value;syncControls();};
  let bytes;
  const keys=$('sample-keys'),octave=$('sample-octave');
  const firstOctave=Math.floor((engine?.base??36)/12)-1;
  const counts=Array(6).fill(0);
  for(const event of events){
    if(event.code!==1)counts[Math.floor((M.keyCode(event.code)-2)/24)]++;
  }
  octave.replaceChildren(...counts.map((_,i)=>new Option(firstOctave+i,i)));
  const common=Math.max(...counts);
  octave.value=common?counts.indexOf(common):4-firstOctave;
  const previewCode=i=>2*(12*Number(octave.value)+i+1);
  function drawKeys(){
    keys.replaceChildren();
    let white=0;
    for(let i=0;i<12;i++){
      const key=document.createElement('button');
      key.type='button';
      key.setAttribute('aria-label',sound(0,previewCode(i)));
      const sharp=[1,3,6,8,10].includes(i);
      key.className=sharp?'sharp':'natural';
      key.style.left=(100*white/7)+'%';
      if(!sharp)white++;
      if(!i)key.textContent=key.getAttribute('aria-label');
      key.onpointerdown=event=>{
        if(event.button!==0)return;
        key.setPointerCapture(event.pointerId);
        key.classList.add('pressed');
        playSample(i);
      };
      key.onlostpointercapture=()=>key.classList.remove('pressed');
      key.onclick=event=>{if(!event.detail)playSample(i);};
      keys.append(key);
    }
  }
  octave.onchange=drawKeys;
  drawKeys();
  let waveLength=0;
  const hexInput=$('wave-hex');
  const showWave=data=>{hexInput.value=Array.from(data??[],v=>M.hex(v).slice(1)).join('');hexInput.setCustomValidity('');};
  hexInput.oninput=()=>{
    if(!/^[a-f0-9]{32}$/i.test(hexInput.value)){
      hexInput.setCustomValidity('Enter 32 hexadecimal samples.');return;
    }
    hexInput.setCustomValidity('');
    draft[address()]=hexInput.value.match(/../g).map(s=>parseInt(s,16));
    drawSound(2,bytes,null,draft[address()]);
  };
  const pool=Object.entries(song.instruments??{}).filter(([,v])=>v.type===Math.max(1,c));
  const draft=structuredClone(song.waveEdits??{});
  const graph=$('sound-graph'),address=()=>bytes[0]+256*bytes[1];
  const samples=()=>draft[address()]??engine?.data.slice(address(),address()+16);
  graph.classList.toggle('drawable',c===2);
  let last=null;
  function paint(e){
    if(!graph.hasPointerCapture(e.pointerId))return;
    const rect=graph.getBoundingClientRect();
    const x=Math.max(0,Math.min(31,Math.floor(32*(e.clientX-rect.left)/rect.width)));
    const y=Math.max(0,Math.min(15,Math.round(15*(.96-(e.clientY-rect.top)/rect.height)/.92)));
    const data=draft[address()]??=Array.from(samples()??new Uint8Array(16));
    const start=last?.x??x;
    for(let i=Math.min(start,x);i<=Math.max(start,x);i++){
      const value=start===x?y:Math.round(last.y+(y-last.y)*(i-start)/(x-start));
      data[i>>1]=i&1?(data[i>>1]&240)|value:(data[i>>1]&15)|(value<<4);
    }
    last={x,y};showWave(data);drawSound(c,bytes,null,data);
  }
  graph.onpointerdown=e=>{
    if(c!==2||e.button!==0)return;
    if(song.huge&&!waves.has(address()))return;
    last=null;graph.setPointerCapture(e.pointerId);paint(e);
  };
  graph.onpointermove=c===2?paint:null;
  $('pitch-sweep').hidden=!song.huge||c!==0;
  $('length-controls').hidden=!song.huge;
  $('length-limit').max=c===2?255:63;
  $('advanced').hidden=!!song.huge;
  $('scope-label').title=song.huge?'Changes affect every use of this instrument.':'';
  $('inherit-sound').hidden=!!song.huge||!notesOnly;
  $('length-limit').oninput=()=>{if(c===2)waveLength=+$('length-limit').value;else bytes[2]=(bytes[2]&192)|+$('length-limit').value;syncControls();};
  for(const id of ['sweep-time','sweep-direction','sweep-shift']){
    $(id).onchange=()=>{
      bytes[1]=(bytes[1]&128)|(+$('sweep-time').value<<4)|+$('sweep-direction').value|+$('sweep-shift').value;
      syncControls();
    };
  }
  function syncControls(updateText=true){
    params.setCustomValidity('');
    if(!song.huge && notesOnly && window.applyTrepSong && romSong){
      const trial={...track,events:events.map((e,i)=>picked.has(i)?{...e,noteSound:String(bytes)===String(bases[i])?null:bytes}:e)};
      $('sound-export').hidden=soundTrack(trial,c).events.every((e,i)=>e.prefix.length===events[i].prefix.length);
    }
    if(c===3)$('noise-width').value=bytes[2]&128;
    drawSound(c,bytes,null,c===2?samples():null);
    $('length-limit').value=c===2?waveLength:bytes[2]&63;
    $('length-ms').value=Math.round(((c===2?256:64)-Number($('length-limit').value))*1000/256)+' ms';
    $('sweep-time').value=(bytes[1]>>4)&7;
    $('sweep-direction').value=bytes[1]&8;
    $('sweep-shift').value=bytes[1]&7;
    if(updateText)params.value=bytes.map(v=>M.hex(v).slice(1)).join(' ');
    if(c===2){
      const address=bytes[0]+256*bytes[1];
      const choices=new Map(waves);
      const blocked=song.huge&&!choices.has(address);
      graph.classList.toggle('drawable',!blocked);
      hexInput.readOnly=!!blocked;showWave(samples());
      if(!choices.has(address))choices.set(address,blocked?'Unverified slot (read only)':'Imported wave '+M.hex(address,4));
      $('waveform').replaceChildren(...Array.from(choices,([addr,name])=>new Option(name,addr)));
      $('waveform').value=address;
      $('level').selectedIndex=(bytes[2]>>5)&3;
      return;
    }
    const env=bytes[0],period=env&7;
    Array.from(duty.children).forEach((button,i)=>button.setAttribute('aria-pressed',String(i===(bytes[2]>>6))));
    volume.value=env>>4;
    $('volume-value').value=volume.value+' / 15';
    sweep.value=period;
    $('fade-direction').value=env&8;
    $('fade-direction').disabled=!period;
    $('sweep-value').value=period?Math.round(period*1000/64)+' ms per step':'Steady';
  }
  duty.onclick=e=>{
    const button=e.target.closest('button');
    if(!button)return;
    const i=Array.from(duty.children).indexOf(button);
    bytes[2]=(bytes[2]&63)|(i<<6);
    syncControls();browse();
  };
  volume.oninput=()=>{bytes[0]=(bytes[0]&15)|(Number(volume.value)<<4);syncControls();};
  $('fade-direction').onchange=sweep.oninput=()=>{
    bytes[0]=(bytes[0]&240)|+$('fade-direction').value|+sweep.value;
    syncControls();browse();
  };
  $('waveform').onchange=()=>{
    const addr=Number($('waveform').value);
    bytes[0]=addr&255;bytes[1]=addr>>8;syncControls();
  };
  $('level').onchange=()=>{bytes[2]=(bytes[2]&0x9f)|($('level').selectedIndex<<5);syncControls();};
  scope.replaceChildren(new Option('Entire channel','all'));
  $('scope-label').hidden=notesOnly||starts.length<2;
  if(starts.length>1){
    starts.forEach((start,k)=>{
      scope.add(new Option('Events '+(start+1)+' to '+(starts[k+1]??events.length),start));
    });
    scope.value=starts.filter(start=>start<=(channel===c?row:0)).at(-1);
  }
  if(song.huge){
    if(!pool.length)return message('No instruments assigned to this channel.',true);
    $('scope-label').hidden=false;
    scope.replaceChildren(...pool.map(([a,v])=>new Option('Shared instrument '+v.id,a)));
    const active=selectedVoice||(!notesOnly&&keySounds.get(track)?.voice)||events[indices[0]??row]?.voice||events.find(e=>e.voice)?.voice;
    if(pool.some(([a])=>+a===active))scope.value=active;
    if(c===2){
      waves.clear();
      const table=engine.huge[romSong-1].sample;
      engine.waves.filter(a=>a>=table&&a<table+256&&(a-table)%16===0).forEach(a=>waves.set(a,'Wave '+((a-table)/16)));
    }
  }
  scope.onchange=()=>{
    if(song.huge){
      const v=song.instruments[scope.value];
      waveLength=v.length;bytes=v.params.slice();$('timed').checked=v.timed;
      syncControls();return;
    }
    const e=events[Number(scope.value)||0];
    const first=indices[0];
    bytes=notesOnly?[...(events[first].noteSound??bases[first])]:[...(e?instrument(e,initial(c)):track.defaults??initial(c))];
    syncControls();
  };
  scope.onchange();
  params.oninput=()=>{
    const parts=params.value.trim().split(/[ ,]+/);
    if(parts.length!==3||!parts.every(s=>/^\$?[a-f0-9]{2}$/i.test(s))){
      params.setCustomValidity('Enter three hexadecimal bytes, for example 92 00 80.');
      return;
    }
    bytes=parts.map(s=>parseInt(s.replace('$',''),16));
    syncControls(false);
  };
  function valid(){
    if(c===2&&!hexInput.reportValidity())return false;
    if(!params.validity.valid)$('advanced').open=true;
    return params.reportValidity();
  }
  const search=$('sound-search'), list=$('sound-list');
  const bank=new Map();
  function collect(s,label){
    s.tracks.forEach((t,index)=>{
      if(index===3||(index===2)!==(c===2))return;
      for(const event of t.events){
        const data=event.noteSound??instrument(event,null);
        if(!data)continue;
        const key=data.join(',');
        if(!bank.has(key))bank.set(key,{data,labels:new Set()});
        bank.get(key).labels.add(label);
      }
    });
  }
  if(!song.huge)collect(song,'Current');
  if(engine&&!song.huge)for(const option of $('song').options){
    if(!option.disabled)collect(M.songAt(engine,Number(option.value)),option.text);
  }
  function browse(){
    list.replaceChildren();
    function choice(name,data,tags=''){
      if(!(name+' '+tags).toLowerCase().includes(search.value.trim().toLowerCase()))return;
      const button=document.createElement('button');
      button.textContent=name;
      button.title='Preview '+name;
      button.setAttribute('aria-pressed',String(bytes.join()===data().join()));
      button.onclick=()=>{
        bytes=data();
        syncControls();
        for(const other of list.children)other.setAttribute('aria-pressed',other===button);
        playSample();
      };
      list.append(button);
    }
    if(c===2){
      for(const [addr,name] of waves)choice(name,()=>[addr&255,addr>>8,32],'wave');
    }else if(c===3){
      for(const [a,v] of pool)choice('Instrument '+v.id,()=>v.params.slice(),'noise');
    }else presets.forEach(([name,env,width])=>{
      choice(name,()=>[env,bytes[1],(bytes[2]&63)|(width<<6)],dutyNames[width]+' '+widths[width]+'%'+' '+(env&7?env&8?'swell':'fade':'steady'));
    });
    let i=0;
    for(const {data,labels} of bank.values()){
      const description=c===2?'Wave '+M.hex(data[0]+256*data[1],4):widths[data[2]>>6]+'%';
      choice([...labels].join(', ')+' ('+(++i)+') '+description,()=>data.slice());
    }
    if(!list.childElementCount)list.textContent='No matching sounds';
  }
  for(const control of [scope,volume,sweep,$('waveform'),$('level'),params]){
    const event=control===volume||control===sweep||control===params?'oninput':'onchange';
    const original=control[event];
    control[event]=()=>{original?.();browse();};
  }
  search.value='';
  search.oninput=browse;
  browse();
  function playSample(key=0){
    if(!valid())return;
    stop();
    try{
      audio();
      const note={code:previewCode(key)};
      const fx=c===2?{wave:samples()}:null;
      tone(c,{...note,voice:+scope.value},bytes,context.currentTime,1.25,true,fx);
      updateTransport();
    }catch(e){report(e);}
  };
  function setNotes(value){
    if(!value)keySounds.set(track,{event:events[indices[0]]});
    for(const i of indices){
      if(value && String(value)!==String(bases[i]))events[i].noteSound=value.slice();
      else delete events[i].noteSound;
    }
    $('instrument').close();
    changed();
  }
  $('inherit-sound').onclick=()=>setNotes(null);
  $('apply-params').onclick=()=>{
    if(!valid())return;
    keySounds.set(track,song.huge?{voice:+scope.value}:{params:bytes.slice()});
    if(Object.keys(draft).length)song.waveEdits=draft;
    if(song.huge){
      const v=song.instruments[scope.value];
      if(c===3)bytes[2]=(bytes[2]&191)|($('timed').checked?64:0);
      v.params=bytes;if(c===2)v.length=waveLength;v.timed=$('timed').checked;
      if(notesOnly)for(const i of indices)events[i].voice=+scope.value;
      $('instrument').close();changed();return;
    }
    if(notesOnly)return setNotes(bytes);
    const targets=scope.value==='all'?starts:[Number(scope.value)];
    if(scope.value==='all')track.defaults=bytes;
    for(const i of targets){
      events[i].prefix=[157,...bytes,160+events[i].tempo];
      const end=starts[starts.indexOf(i)+1]??events.length;
      for(let j=i;j<end;j++)delete events[j].noteSound;
    }
    $('instrument').close();
    changed();
  };
  $('instrument').showModal();
}
$('instrument').onclose=stop;
$('cancel-params').onclick=()=>$('instrument').close();
$('frames').onchange=()=>{
  const value=Number($('frames').value);
  if(!Number.isInteger(value)||value<1||value>256){$('frames').value=song.times[$('tempo').value];return;}
  const index=$('tempo').value;
  song.times[index]=value;changed();$('tempo').value=index;$('frames').value=value;
};
$('insert-row').onclick=$('insert').onclick=()=>{
  if(!current().events[row])return message('Select a note or rest first.',true);
  if(song.huge){
    try{
      const position=current().events.slice(0,row).reduce((sum,e)=>sum+e.tempo+1,0);
      song=HugeDriver.insert(engine,romSong,song,channel,position);
      let cursor=0;
      row=current().events.findIndex(e=>(cursor+=e.tempo+1)>position);
      changed();
    }catch(error){report(error);}
    return;
  }
  const t=current(),e=t.events[row];
  if(t.loop!==null&&t.loop>row)t.loop++;
  t.events.splice(row,0,{code:1,tempo:e.tempo,prefix:e.prefix});
  e.prefix=[];changed();
};
$('delete').onclick=()=>{
  const t=current(),[removed]=t.events.splice(row,1);
  if(t.events[row]){
    const params=instrument(removed,null);
    if(params)t.events[row].prefix.unshift(157,...params);
  }
  if(t.loop!==null){
    if(t.loop>row)t.loop--;
    if(t.loop>=t.events.length)t.loop=null;
  }
  changed();
};
$('loop').onchange=()=>{current().loop=$('loop').checked?row:null;changed();};
$('new').onclick=async()=>{if(await canLeaveSong()){replace(M.empty());message('');}};
$('load').onclick=()=>$('rom').click();
let romSong=0;
function loadRom(next,filename,selected=0){
  const options=[],failures=new Map();
  for(let n=1;n<=(next.huge?.length??17);n++){
    try{M.songAt(next,n);options.push(n);}catch(error){failures.set(n,error.message);}
  }
  if(!options.length&&!readRomEffects(next).length)throw Error('No readable songs found. Check the game revision.');

  engine=next;
  waves.clear();
  next.waves.forEach((addr,i)=>waves.set(addr,['Default','Alternate','Four lines','Game over'][i]));
  effectEditor.loadRom(next,filename);romSong=options.includes(selected)?selected:(options[0]??0);
  $('song').replaceChildren(...Array.from({length:next.huge?.length??17},(_,i)=>{
    const option=new Option(M.songTitle(engine,i+1),i+1);
    option.disabled=failures.has(i+1);
    if(option.disabled)option.title=failures.get(i+1);
    return option;
  }));
  $('song').disabled=!romSong;$('song').value=romSong;
  $('source').textContent=filename;
  return options.length;
}
$('rom').onchange=async()=>{
  const files=Array.from($('rom').files);
  const file=files.find(f=>/\.gb$/i.test(f.name));
  const metadata=files.find(f=>/\.trep\.json$/i.test(f.name));
  $('rom').value='';
  try{
    const sym=files.find(f=>/\.sym$/i.test(f.name));
    const map=files.find(f=>/\.map$/i.test(f.name));
    if(!file||files.length!==[file,metadata,sym,map].filter(Boolean).length)
      throw Error('Choose a .gb file and at most one companion of each type.');
    const symbols=parseRgbdsSymbols(await sym?.text(),await map?.text());
    const layout=audioLayoutFromSymbols(symbols);
    if(metadata){
      const settings=JSON.parse(await metadata.text());
      for(const [key,value] of Object.entries(settings.audio??{}))layout[key]=symbols.get(value)??value;
    }
    const next=M.tables(new Uint8Array(await file.slice(0,32768).arrayBuffer()),layout);
    if(!await canLeaveSong())return;
    const count=loadRom(next,file.name);

    if(!count){replace(M.empty());$('fx-mode').click();message('No compatible songs. Sound fx loaded.');return;}
    replace(M.songAt(engine,romSong));
    message(next.huge?count+' hUGE songs loaded.':count+' of 17 songs readable.');
  }catch(e){report(e);}
};
$('song').onchange=async()=>{
  const next=Number($('song').value);
  $('song').value=romSong;
  if(!await canLeaveSong(true))return;
  romSong=next;
  $('song').value=next;
  replace(M.songAt(engine,romSong));message('');
};
const source=$('import-textarea');
$('open').onclick=()=>$('asmfile').click();
$('asmfile').onchange=async()=>{
  const file=$('asmfile').files[0];if(!file)return;
  $('asmfile').value='';
  try{
    source.value=await file.text();
    $('extension').value=/\.s$/i.test(file.name)?'.s':'.asm';
    message('Source loaded.');
  }catch(e){report(e);}
};
$('import-button').onclick=async()=>{
  try{
    const c=Number($('target').value),next=M.parse(source.value,engine,c);
    if(next.section){
      if(song.tracks[c].events.length&&!await editorDialog('Replace '+titles[c]+'?', 'This section will replace the notes in this channel.', 'Replace'))return;
      const first=next.tracks[c].events[0];
      if(c!==3&&!instrument(first,null))first.prefix.unshift(157,...initial(c));
      song.tracks[c]=next.tracks[c];channel=c;row=0;roll.detectScale();changed();
      message('Section imported into '+titles[c]+'.');
    }else if(await canLeaveSong()){replace(next);message('Song imported.');}
  }catch(e){report(e);}
};
function exportSong(save){
  if(!song.tracks.some(t=>t.events.length)){message('Add a note first.',true);return;}
  let text;
  try{
    text=song.huge?'':M.encode(compiledSong());
    const changes=song.huge?HugeDriver.patch(engine,romSong,song).changes:
      Object.entries(song.waveEdits??{}).flatMap(([a,bytes])=>bytes.map((v,i)=>[+a+i,0,v]));
    if(song.huge&&!changes.length)return message('No hUGE changes to export.');
    for(const [a,,v] of changes){
      text+='\nSECTION "Edit'+a+'", ROMX['+M.hex(a,4)+'], BANK[1]\n  db '+M.hex(v)+'\n';
    }
  }catch(error){return report(error);}
  if(!save){source.value=text;message('Assembly updated from the grid.');return;}
  downloadAssembly('EditorSong',text);
  cleanSong=checkpoint.data;dirty=false;
}
function downloadAssembly(name,text){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));
  a.download=name+$('extension').value;
  window.dispatchEvent(new CustomEvent('assemblydownload',{detail:a.download}));
  a.click();message('Exported '+a.download+'.');setTimeout(()=>URL.revokeObjectURL(a.href),1000);

}
$('export').onclick=()=>exportSong(false);
$('save').onclick=()=>exportSong(true);
// Generate each voice at the audio device sample rate. The scheduler uses the
// audio clock, independent of how fast the browser repaints the tracker.
function channelGain(c){
  const {enabled,level,solo}=mix[c];
  return enabled.checked && (solo || !mix.some(entry=>entry.solo))?Number(level.value)/100:0;
}

function refreshMix(){
  mix.forEach(({pick,mute,isolate,enabled,solo},c)=>{
    pick.setAttribute('aria-pressed',String(c===channel));
    mute.setAttribute('aria-pressed',String(!enabled.checked));
    isolate.setAttribute('aria-pressed',String(solo));
  });
  buses.forEach((bus,c)=>bus.gain.setTargetAtTime(channelGain(c),context.currentTime,.01));
}

function addChannel(c,title,enabled,level){
  const group=document.createElement('div');
  group.dataset.channel=c;
  function button(text,label,action){
    const b=document.createElement('button');
    b.textContent=text;
    b.title=label+' '+title;
    b.setAttribute('aria-label',b.title);
    b.onclick=action;
    group.append(b);
    return b;
  }
  const pick=button(title,'Edit',()=>{
    select(c,Math.max(0,firstNote(song.tracks[c])),false);
    if(!$('roll').hidden){roll.draw();roll.center();}
  });
  const shapes=[
    'M1 15h3V5h6v10h6V5h3',
    'M1 15h3V5h3v10h7V5h3v10h2',
    'M1 10Q5.5 -3 10 10T19 10',
    'M2 9v3m4-8v12m4-9v6m4-10v14m4-9v4'
  ];
  const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
  icon.setAttribute('viewBox','0 0 20 20');
  icon.setAttribute('aria-hidden','true');
  const path=document.createElementNS(icon.namespaceURI,'path');
  path.setAttribute('d',shapes[c]);
  icon.append(path);
  pick.prepend(icon);
  if(c!==3){
    const settings=button('','Sound settings for',()=>openSound(c));
    settings.className='channel-settings';
    settings.setAttribute('aria-haspopup','dialog');
    settings.setAttribute('aria-controls','instrument');
  }
  const mute=button('M','Mute',()=>{
    enabled.checked=!enabled.checked;
    if(!enabled.checked)mix[c].solo=false;
    refreshMix();
  });
  const isolate=button('S','Solo',()=>{
    mix[c].solo=!mix[c].solo;
    if(mix[c].solo)enabled.checked=true;
    refreshMix();
  });
  mute.className='channel-mute';
  isolate.className='channel-solo';
  group.append(level);
  $('channel-strip').append(group);
  mix.push({enabled,level,pick,mute,isolate,solo:false});
  level.oninput=refreshMix;
  enabled.onchange=()=>{
    if(!enabled.checked)mix[c].solo=false;
    refreshMix();
  };
}

function audio(){
  if(!context){
    context=new AudioContext();
    buses=mix.map((_,c)=>{
      const gain=context.createGain();
      gain.gain.value=channelGain(c);
      gain.connect(context.destination);return gain;
    });
  }
  if(context.state!=='running')context.resume().catch(report);
}
const sources=new Set();
function playPianoKey(code){
  const track=current(),saved=keySounds.get(track);
  let index=track.events.indexOf(saved?.event);
  if(index<0||track.events[index].code===1)index=firstNote(track);
  const event=track.events[index];
  const note={code,voice:saved?.voice||event?.voice};
  assignVoice(channel,note);
  let params=track.defaults??initial(channel);
  if(song.huge)params=song.instruments[note.voice]?.params??params;
  else{
    for(let i=0;i<=index;i++)params=instrument(track.events[i],params);
    params=saved?.params??event?.noteSound??params;
  }
  audio();
  const source=tone(channel,note,params,context.currentTime,2,true,null,false);
  updateTransport();
  return source;
}
function tone(c,e,params,when,seconds,preview=false,fx=null,draftPreview=preview,previewSong=null){
  if(e.code===1)return;
  const rate=context.sampleRate;
  const voice=(previewSong??song).instruments?.[e.voice];
  const tickRate=M.fps*(preview||!playing?1:speed);
  const pitch=e.code/2-1;
  if(song.huge&&!fx){
    if(c===3){
      fx={env:params[0]??0,poly:HugeDriver.noiseRegister(pitch,params[2]),
        timed:draftPreview?$("timed").checked:!!(params[2]&64),length:params[2]&63};
    }else if(c<2){
      fx={timed:draftPreview?$('timed').checked:voice?.timed,length:params[2]&63,pitch:engine.periods[pitch],
        sweep:c===0?(params[1]>>4)&7:0,shift:params[1]&7,direction:params[1]&8?-1:1};
    }
    if((!preview||previewSong)&&e.cut!=null&&e.cut<(previewSong??song).times[0])seconds=Math.min(seconds,e.cut/tickRate);
  }
  if(c===2&&song.huge){
    const timed=draftPreview?$('timed').checked:voice?.timed;
    if(timed)seconds=Math.min(seconds,(256-(draftPreview?+$('length-limit').value:voice.length))/256);
  }
  const noise=c===3?(fx??M.noiseHit(e.code,engine)):null;
  if(fx?.timed)seconds=Math.min(seconds,((c===2?256:64)-fx.length)/256);
  if(noise)seconds=Math.min(seconds,noise.limit??Infinity);
  if(seconds<=0)return;
  const nextNoise=noise&&M.noiseGenerator(noise.poly,rate);
  let poly=noise?.poly;
  const ticks=song.huge?HugeDriver.instrumentTicks(engine,e.voice,c,pitch,Math.ceil(seconds*tickRate)):[];
  let nextTick=0;
  const buffer=context.createBuffer(1,Math.ceil(rate*seconds),rate);
  const samples=buffer.getChannelData(0);
  let freq=fx?.frequency ?? (c===3?0:engine?.hz[e.code/2-1]??(440*2**((36+e.code/2-1-69)/12)));
  const env=noise?.env??params[0];
  let phase=0;
  if(c===2&&e.code===0xa4&&!fx){
    const data=engine?.data;
    const offset=engine?.pitchTable+162;
    const period=data?(data[offset]|data[offset+1]<<8)&2047:58;
    freq=131072/(2048-period);
  }
  const duty=[.125,.25,.5,.75][params[2]>>6];
  const waveAddress=params[0]+256*params[1];
  const wave=fx?.wave??song.waveEdits?.[waveAddress]??engine?.data.slice(waveAddress,waveAddress+16);
  let sweepIndex=0,periodValue=fx?.pitch;
  const sweepOverflow=()=>fx?.direction===1 && fx.shift && periodValue+(periodValue>>fx.shift)>2047;
  if(sweepOverflow())return;
  // Integrate pulse edges and wave RAM transitions across a sample.
  // hUGE wave level is a digital right shift before the DAC.
  const level=(params[2]>>5)&3;
  const waveTable=c===2&&song.huge&&wave?.length===16?Array.from({length:32},(_,i)=>{
    const b=wave[i>>1],n=i&1?b&15:b>>4;
    const shift=level-1;
    return level?((n>>shift)-(15>>shift)/2)/7.5:0;
  }):null;
  const vol=env>>4,period=env&7;
  for(let i=0;i<samples.length;i++){
    const t=i/rate;
    if(nextTick<ticks.length&&t*tickRate>=nextTick){
      const change=ticks[nextTick++];
      if(change.cut)break;
      if(change.poly!==undefined)poly=change.poly;
      if(change.period!==undefined){
        periodValue=change.period;
        freq=131072/(2048-periodValue);
      }
    }
    let value;
    if(c===2){
      if(fx?.delta){
        const index=Math.min(fx.delta.length-1,Math.floor(t*M.fps));
        freq=131072/(2048-((fx.pitch&0x700)|((fx.pitch+fx.delta[index])&255)));
      }
      if(waveTable){
        let left=16*freq/rate,pos=phase*32,sum=0;
        while(left>0){
          const span=Math.min(left,Math.floor(pos)+1-pos);
          sum+=span*waveTable[Math.floor(pos)&31];
          pos+=span;
          left-=span;
        }
        value=sum/(16*freq/rate);
      }else{
        const k=Math.floor(phase*32),b=wave?.[k>>1];
      const sample=b===undefined?1-4*Math.abs(phase-.5):((k&1?b&15:b>>4)-7.5)/7.5;
        value=sample*[0,1,.5,.25][level];
      }
      phase=(phase+freq/(2*rate))%1;
    }else{
      const steps=period?Math.floor(t*64/period):0;
      const gain=Math.max(0,Math.min(15,vol+(env&8?steps:-steps)))/15;
      if(c===3){
        value=nextNoise(poly)*gain;
      }else{
        if(fx?.sweep && fx.shift && t*128>=fx.sweep*(sweepIndex+1)){
          sweepIndex++;
          periodValue+=fx.direction*(periodValue>>fx.shift);
          if(periodValue>2047||sweepOverflow())break;
          freq=131072/(2048-periodValue);
        }
        const width=freq/rate,end=phase+width;
        const high=song.huge
          ? (Math.max(0,Math.min(end,duty)-phase)+Math.max(0,Math.min(end-1,duty)))/width
          : Number(phase<duty);
        value=(high-duty)*(song.huge?2:1.6)*gain;
        phase=end%1;
      }
    }
    samples[i]=.15*value*Math.min(1,i/32,(samples.length-i)/64);
  }
  const src=context.createBufferSource();
  src.buffer=buffer;src.connect(preview?context.destination:buses[c]);sources.add(src);
  src.onended=()=>{sources.delete(src);src.disconnect();if(!playing)updateTransport();};
  src.start(Math.max(when,context.currentTime),Math.max(0,context.currentTime-when));
  return src;
}
function updateTransport(){
  const active=playing||sources.size>0;
  for(const button of [$('play-section'),$('fx-play')]){
    button.title=active?'Stop':'Play';
    button.setAttribute('aria-label',button.title);
    button.querySelector('path').setAttribute('d',active?'M3 3H17V17H3Z':'M5 2L18 10L5 18Z');
  }
}
function stop(keep){
  $('fx-play').dispatchEvent(new Event('playbackstop'));
  playing=false;clearInterval(timer);roll.reset();
  for(const node of sources){
    if(node===keep)continue;
    node.stop();
    sources.delete(node);
  }
  document.querySelectorAll('.playing').forEach(el=>el.classList.remove('playing'));
  updateTransport();
}
function audition(){
  stop();
  try{
    audio();
    const e=current().events[row];
    tone(channel,e,paramsAtRow(),context.currentTime,Math.min(1,duration(e)/M.fps));
    updateTransport();
  }catch(e){report(e);}
}
function schedule(held=false){
  const now=context.currentTime;
  const end=Math.min(...voices.map(v=>v.end));
  if(now>=end){if(held)play(0,true);else stop();return;}
  voices.forEach((v,c)=>{
    while(v.next<Math.min(end,v.limit,now+.12)){
      const e=v.track.events[v.i];
      v.params=instrument(e,v.params);
      const seconds=duration(e)/M.fps/speed;
      // Empty tracker rows sustain the last trigger. A note cut can be
      // attached to an otherwise empty row, including at a pattern boundary.
      let ringing=seconds;
      if(song.huge&&e.code!==1){
        for(let j=v.i+1;j<v.track.events.length;j++){
          const rest=v.track.events[j];
          if(rest.code!==1)break;
          if(rest.cut!=null&&rest.cut<song.times[0]){
            ringing+=rest.cut/(M.fps*speed);
            break;
          }
          ringing+=duration(rest)/(M.fps*speed);
        }
      }
      if(v.next+ringing>now){
        tone(c,e,e.noteSound??v.params,v.next,ringing);
        v.pending.push({time:v.next,index:v.i});
      }
      v.next+=seconds;
      if(++v.i===v.track.events.length){
        if(v.track.loop===null||v.next>=v.limit)v.next=Infinity;
        else v.i=v.track.loop??0;
      }
    }
    while(v.pending.length&&v.pending[0].time<=now){
      v.active?.classList.remove('playing');
      v.event=v.pending.shift();
      v.active=cells[v.event.index][c];
      v.active.classList.add('playing');
    }
  });
  roll.tick((now-startTime)*M.fps*speed);
  $('time').textContent=Math.max(0,now-startTime).toFixed(2)+' s';
}
function play(frame=roll.start,held=false){
  stop();
  if(!song.tracks.some(t=>t.events.length)){message('Add a note first.',true);return;}
  try{
    audio();speed=Number($('speed').value);
    const timeline=M.timeline(song),rate=M.fps*speed;
    const length=timeline.length/rate;
    if(frame>=timeline.length)frame=0;
    startTime=context.currentTime+(held ? .01 : .04)-frame/rate;
    const repeat=!held&&$('repeat').checked&&(timeline.cycle>0||song.huge);
    voices=song.tracks.map((track,c)=>{
      const {period,end,intro}=timeline.tracks[c];
      const skip=period&&frame>=end?Math.floor((frame-intro)/period)*period:0;
      let params=initial(c);
      if(skip)for(const e of track.events)params=instrument(e,params);
      return {
        track:repeat&&song.huge&&track.loop===null?{...track,loop:0}:track,i:0,next:end?startTime+skip/rate:Infinity,params,pending:[],
        limit:repeat?Infinity:startTime+length,
        end:repeat?Infinity:startTime+length
      };
    });
    playing=true;updateTransport();
    timer=setInterval(()=>schedule(held),25);schedule(held);
  }catch(e){stop();report(e);}
}
titles.forEach((title,c)=>{
  const th=document.createElement('th'),label=document.createElement('label');
  const enabled=document.createElement('input'),level=document.createElement('input');
  enabled.type='checkbox';enabled.checked=true;
  label.append(enabled,' '+title);
  level.type='range';level.value=75;level.setAttribute('aria-label',title+' volume');
  th.append(label);
  $('channels').append(th);
  addChannel(c,title,enabled,level);
  $('target').add(new Option(title,c));
});
$('play-section').onclick=()=>playing||sources.size?stop():play();
$('audition').onclick=audition;
$('tick-count').onchange=()=>{
  const ticks=+$('tick-count').value;
  if(!song.huge||!Number.isInteger(ticks)||ticks<1||ticks>32){
    $('tick-count').value=song.times[0];return;
  }
  song.times=HugeDriver.timings(ticks);
  $('beat-length').value=ticks*4;
  $('speed').value=1;
  syncTempo();changed();
};
function baseBpm(){
  return 60*M.fps/Math.min(256,Math.max(1,+$('beat-length').value||30));
}
function syncTempo(){
  const ratio=+$('speed').value;
  const bpm=baseBpm()*ratio;
  $('apply-tempo').disabled=ratio===1;
  $('speed-text').textContent=+ratio.toFixed(2)+'x';
  $('bpm-text').textContent=+bpm.toFixed(1)+' BPM';
  $('bpm').value=+bpm.toFixed(1);
  $('speed-range').value=Math.round(ratio*100);
  $('speed-presets').value=speedPresets.includes(ratio)?String(ratio):'';
  $('speed-presets').options[0].text='Custom ('+Number(ratio.toFixed(2))+'x)';
}
function resumeAtPosition(){
  if(!playing)return;
  const {length,lead,cycle}=M.timeline(song);
  let frame=Math.max(0,(context.currentTime-startTime)*M.fps*speed);
  if(cycle&&frame>=length)frame=lead+(frame-lead)%cycle;
  play(frame);
}
function setSpeed(ratio){
  if(!Number.isFinite(ratio))return syncTempo();
  $('speed').value=Math.min(3,Math.max(.25,ratio));
  syncTempo();
  resumeAtPosition();
}
const speedPresets=[.25,.5,.75,1,1.25,1.5,2,3];
for(const ratio of speedPresets){
  $('speed-presets').add(new Option(ratio+'x',ratio));
  $('speed-marks').append(new Option('',ratio*100));
}
$('speed-presets').onchange=e=>setSpeed(+e.target.value);
$('repeat').onchange=resumeAtPosition;

$('speed-range').oninput=e=>{
  $('speed').value=e.target.value/100;
  syncTempo();
};
$('speed-range').onchange=resumeAtPosition;
$('bpm').onchange=e=>setSpeed(e.target.valueAsNumber/baseBpm());
$('bpm').onkeydown=e=>{if(e.key==='Enter')e.target.blur();};
$('reset-speed').onclick=()=>setSpeed(1);
$('apply-tempo').onclick=async()=>{
  const ratio=+$('speed').value;
  $('tempo-panel').hidePopover();
  stop();
  try{
    const {times,rounded}=M.scaledTimes(song,ratio);
    if(times.every((value,i)=>value===song.times[i])){
      await editorDialog('No timing change','This speed rounds to the current note lengths. Try a larger change.');
      return;
    }
    const beat=+$('beat-length').value;
    const nextBeat=song.huge?times[0]*4:Math.max(1,Math.min(256,Math.round(beat/ratio)));
    const details=[];
    if(rounded)details.push('Note lengths will be rounded to whole Game Boy frames.');
    if(!song.huge&&window.applyTrepSong&&engine&&romSong){
      const {shared}=M.timingPatch(engine,romSong,times);
      if(shared.length)details.push('Saving to the ROM may also change the timing of '+shared.join(', ')+'.');
    }
    if(details.length && !await editorDialog('Apply tempo to song?',details.join(' '),'Apply tempo'))return;
    checkpoint.beat=$('beat-length').value;
    song.times=times;
    $('beat-length').value=nextBeat;
    $('speed').value=1;
    syncTempo();
    roll.seek(Math.round(roll.start/ratio));
    changed();
  }catch(error){report(error);}
};
function positionTempo(){
  const panel=$('tempo-panel');
  if(!panel.matches(':popover-open'))return;
  const rect=$('tempo-button').getBoundingClientRect();
  panel.style.left=Math.max(6,Math.min(rect.left,innerWidth-panel.offsetWidth-6))+'px';
  panel.style.top=Math.max(6,Math.min(rect.bottom+6,innerHeight-panel.offsetHeight-6))+'px';
}
$('tempo-panel').addEventListener('toggle',positionTempo);
window.addEventListener('resize',positionTempo);
window.addEventListener('scroll',positionTempo);
syncTempo();
window.addEventListener('pagehide',stop);
document.addEventListener('keydown',e=>{if(e.key==='Escape')stop();});
const roll=createPianoRoll();
song=example();resetUndo();render();source.value=M.encode(song);
