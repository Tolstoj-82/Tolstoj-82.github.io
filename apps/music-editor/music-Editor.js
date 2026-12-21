'use strict';
const M=TetrisMusic, $=id=>document.getElementById(id);
const titles=['Square 1','Square 2','Wave','Noise'];
let engine=null, song=M.empty(), channel=0, row=0, dirty=false;
let context, timer, startTime, playing=false, voices=[], buses=[], speed=1;
const cells=[], mix=[];
function message(text,error=false){
  $('status').textContent=text;
  $('status').classList.toggle('error',error);
}
function report(e){message(e.message,true);}
function initial(c){
  if(c===2)return [0xe9,0x6e,0x20];
  return c===3?[]:[0x92,0,c===0?0x80:0x40];
}
function instrument(e,prev){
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
  return c===3?'Hit '+((b-1)/5):M.pitch(b,engine);
}
function duration(e){return song.times[e.tempo];}
function current(){return song.tracks[channel];}
function paramsAtRow(){
  let params=initial(channel);
  for(let i=0;i<=row;i++)params=instrument(current().events[i],params);
  return params;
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
    const codes=c===3?[1,6,11,16]:[1,...Array.from({length:72},(_,k)=>2*k+2)];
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
    if(e)e.code=code;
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
  $('frames').value=song.times[tempo.value];
  $('start').textContent=(t.events.slice(0,row).reduce((a,v)=>a+duration(v),0)/M.fps).toFixed(2)+' s';
  $('loop').checked=t.loop===row;
  for(const id of ['delete','loop','audition','insert'])$(id).disabled=!e;
  $('target').value=channel;
}
function select(c,i){
  cells[row]?.[channel]?.removeAttribute('aria-pressed');
  channel=c;row=i;
  cells[i][c].setAttribute('aria-pressed','true');
  inspector();
}
function render(){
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
  select(channel,Math.min(row,current().events.length));
}
function changed(){
  stop();dirty=true;render();
  message('Grid updated. Save exports the current grid. Show source refreshes the text.');
}
function discard(){return !dirty||confirm('Replace the current grid? Unsaved edits will be lost.');}
function replace(s,c=0){
  stop();song=s;row=0;channel=c;dirty=false;render();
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
const duty=$('duty'),volume=$('volume'),shape=$('shape'),pace=$('pace');
['Fastest','Fast','Brisk','Medium','Gradual','Slow','Slowest'].forEach((name,i)=>pace.add(new Option(name,i+1)));

function openSound(c){
  stop();
  const track=song.tracks[c],events=track.events;
  const scope=$('scope'),params=$('params');
  const starts=events.flatMap((e,i)=>i===0||instrument(e,null)?[i]:[]);
  $('instrument-title').textContent=titles[c]+' sound';
  $('advanced').open=false;
  $('wave-controls').hidden=c!==2;
  $('pulse-controls').hidden=c===2;
  $('wave-help').hidden=!!engine;
  let bytes;
  function syncControls(updateText=true){
    params.setCustomValidity('');
    if(updateText)params.value=bytes.map(v=>M.hex(v).slice(1)).join(' ');
    if(c===2){
      const address=bytes[0]+256*bytes[1];
      const choices=new Map(waves);
      if(!choices.has(address))choices.set(address,'Imported wave '+M.hex(address,4));
      $('waveform').replaceChildren(...Array.from(choices,([addr,name])=>new Option(name,addr)));
      $('waveform').value=address;
      $('level').selectedIndex=(bytes[2]>>5)&3;
      return;
    }
    const env=bytes[0],period=env&7;
    duty.selectedIndex=bytes[2]>>6;
    volume.value=env>>4;
    $('volume-value').value=volume.value+' / 15';
    shape.selectedIndex=!period?0:env&8?2:1;
    pace.disabled=!period;
    if(period)pace.value=period;
  }
  // Update only the selected bits, preserving imported effects and length.
  duty.onchange=()=>{bytes[2]=(bytes[2]&63)|(duty.selectedIndex<<6);syncControls();};
  volume.oninput=()=>{bytes[0]=(bytes[0]&15)|(Number(volume.value)<<4);syncControls();};
  shape.onchange=pace.onchange=()=>{
    const mode=shape.selectedIndex;
    bytes[0]=(bytes[0]&240)|(mode===2?8:0)|(mode?Number(pace.value):0);
    syncControls();
  };
  $('waveform').onchange=()=>{
    const addr=Number($('waveform').value);
    bytes[0]=addr&255;bytes[1]=addr>>8;syncControls();
  };
  $('level').onchange=()=>{bytes[2]=(bytes[2]&0x9f)|($('level').selectedIndex<<5);syncControls();};
  scope.replaceChildren(new Option('Entire channel','all'));
  $('scope-label').hidden=starts.length<2;
  if(starts.length>1){
    starts.forEach((start,k)=>{
      scope.add(new Option('Events '+(start+1)+' to '+(starts[k+1]??events.length),start));
    });
    scope.value=starts.filter(start=>start<=(channel===c?row:0)).at(-1);
  }
  scope.onchange=()=>{
    const e=events[Number(scope.value)||0];
    bytes=[...(e?instrument(e,initial(c)):track.defaults??initial(c))];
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
    if(!params.validity.valid)$('advanced').open=true;
    return params.reportValidity();
  }
  const search=$('sound-search'), list=$('sound-list');
  const bank=new Map();
  function collect(s,label){
    s.tracks.forEach((t,index)=>{
      if(index===3||(index===2)!==(c===2))return;
      for(const event of t.events){
        const data=instrument(event,null);
        if(!data)continue;
        const key=data.join(',');
        if(!bank.has(key))bank.set(key,{data,labels:new Set()});
        bank.get(key).labels.add(label);
      }
    });
  }
  collect(song,'Current');
  if(engine)for(const option of $('song').options){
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
        $('preview-sound').click();
      };
      list.append(button);
    }
    if(c===2){
      for(const [addr,name] of waves)choice(name,()=>[addr&255,addr>>8,32],'wave');
    }else presets.forEach(([name,env,width])=>{
      choice(name,()=>[env,bytes[1],(bytes[2]&63)|(width<<6)],duty.options[width].text+' '+(env&7?env&8?'swell':'fade':'steady'));
    });
    let i=0;
    for(const {data,labels} of bank.values()){
      const description=c===2?'Wave '+M.hex(data[0]+256*data[1],4):duty.options[data[2]>>6].text;
      choice([...labels].join(', ')+' ('+(++i)+') '+description,()=>data.slice());
    }
    if(!list.childElementCount)list.textContent='No matching sounds';
  }
  for(const control of [scope,duty,volume,shape,pace,$('waveform'),$('level'),params]){
    const event=control===volume||control===params?'oninput':'onchange';
    const original=control[event];
    control[event]=()=>{original?.();browse();};
  }
  search.value='';
  search.oninput=browse;
  browse();
  $('preview-sound').onclick=()=>{
    if(!valid())return;
    stop();
    try{
      audio();
      const start=Number(scope.value)||0;
      const note=+$("test-pitch").value?{code:+$("test-pitch").value}:events.slice(start).find(e=>e.code!==1)??{code:50};
      tone(c,note,bytes,context.currentTime,1.25,true);
    }catch(e){report(e);}
  };
  $('apply-params').onclick=()=>{
    if(!valid())return;
    const targets=scope.value==='all'?starts:[Number(scope.value)];
    if(scope.value==='all')track.defaults=bytes;
    for(const i of targets)events[i].prefix=[157,...bytes,160+events[i].tempo];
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
$('insert').onclick=()=>{
  const t=current(),e=t.events[row];
  if(t.loop!==null&&t.loop>row)t.loop++;
  t.events.splice(row,0,{code:e.code,tempo:e.tempo,prefix:e.prefix});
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
$('new').onclick=()=>{if(discard()){replace(M.empty());message('Select + in a channel and choose a note.');}};
$('load').onclick=()=>$('rom').click();
let romSong=0;
$('rom').onchange=async()=>{
  const file=$('rom').files[0];if(!file)return;
  $('rom').value='';
  try{
    const next=M.tables(new Uint8Array(await file.slice(0,32768).arrayBuffer()));
    const options=[];
    for(let n=1;n<=17;n++){
      try{M.songAt(next,n);options.push(n);}catch{}
    }
    if(!options.length)throw Error('No readable songs found. Check the game revision.');
    if(!discard())return;
    engine=next;romSong=options[0];
    $('song').replaceChildren(...Array.from({length:17},(_,i)=>{
      const option=new Option('Song '+(i+1),i+1);
      option.disabled=!options.includes(i+1);return option;
    }));
    $('song').disabled=false;$('song').value=romSong;
    $('source').textContent=file.name;
    replace(M.songAt(engine,romSong));
    message(options.length+' of 17 songs readable.'+(options.length<17?' Disabled songs use unsupported data.':''));
  }catch(e){report(e);}
};
$('song').onchange=()=>{
  if(!discard()){$('song').value=romSong;return;}
  romSong=Number($('song').value);
  replace(M.songAt(engine,romSong));message('Loaded song '+romSong+'.');
};
const source=$('import-textarea');
$('open').onclick=()=>$('asmfile').click();
$('asmfile').onchange=async()=>{
  const file=$('asmfile').files[0];if(!file)return;
  $('asmfile').value='';
  try{
    source.value=await file.text();
    $('extension').value=/\.s$/i.test(file.name)?'.s':'.asm';
    message('Source loaded. Choose Import to read the data.');
  }catch(e){report(e);}
};
$('import-button').onclick=()=>{
  try{
    const c=Number($('target').value),next=M.parse(source.value,engine,c);
    if(next.section){
      if(song.tracks[c].events.length&&!confirm('Replace '+titles[c]+' with this section?'))return;
      const first=next.tracks[c].events[0];
      if(c!==3&&!instrument(first,null))first.prefix.unshift(157,...initial(c));
      song.tracks[c]=next.tracks[c];channel=c;row=0;changed();
      message('Section imported into '+titles[c]+'.');
    }else if(discard()){replace(next);message('Song imported.');}
  }catch(e){report(e);}
};
function exportSong(save){
  if(!song.tracks.some(t=>t.events.length)){message('Add a note first.',true);return;}
  const text=M.encode(song);
  if(!save){source.value=text;message('Assembly updated from the grid.');return;}
  downloadAssembly('EditorSong',text);
  dirty=false;message('Exported EditorSong'+$('extension').value+'. Original files are unchanged.');
}
function downloadAssembly(name,text){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));
  a.download=name+$('extension').value;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);

}
$('export').onclick=()=>exportSong(false);
$('save').onclick=()=>exportSong(true);
// Generate each voice at the audio device sample rate. The scheduler uses the
// audio clock, independent of how fast the browser repaints the tracker.
function audio(){
  if(!context){
    context=new AudioContext();
    buses=mix.map(({enabled,level})=>{
      const gain=context.createGain();
      gain.gain.value=enabled.checked?Number(level.value)/100:0;
      gain.connect(context.destination);return gain;
    });
  }
  if(context.state!=='running')context.resume().catch(report);
}
const sources=new Set();
function tone(c,e,params,when,seconds,preview=false,fx=null){
  if(e.code===1)return;
  const rate=context.sampleRate;
  const buffer=context.createBuffer(1,Math.ceil(rate*seconds),rate);
  const samples=buffer.getChannelData(0);
  let freq=fx?.frequency ?? (c===3?0:engine?.hz[e.code/2-1]??(440*2**((36+e.code/2-1-69)/12)));
  let env=params[0],phase=0,lfsr=32767,clock=0,poly=0;
  const duty=[.125,.25,.5,.75][params[2]>>6];
  const waveAddress=params[0]+256*params[1];
  const wave=fx?.wave??engine?.data.slice(waveAddress,waveAddress+16);
  if(c===3){
    const addr=0x6e95+e.code-1;
    env=fx?.env??engine?.data[addr+2]??[0,0xb1,0x93,0x71][(e.code-1)/5];
    poly=fx?.poly??engine?.data[addr+3]??[0,0x54,0x26,0x11][(e.code-1)/5];
    clock=524288/((poly&7)||.5)/2**((poly>>4)+1);
  }
  let sweepIndex=0,periodValue=fx?.pitch;
  const sweepOverflow=()=>fx?.direction===1 && fx.shift && periodValue+(periodValue>>fx.shift)>2047;
  if(sweepOverflow())return;
  const vol=env>>4,period=env&7;
  for(let i=0;i<samples.length;i++){
    const t=i/rate;
    let value;
    if(c===2){
      const k=Math.floor(phase*32),b=wave?.[k>>1];
      const sample=b===undefined?1-4*Math.abs(phase-.5):((k&1?b&15:b>>4)-7.5)/7.5;
      value=sample*[0,1,.5,.25][(params[2]>>5)&3];
      phase=(phase+freq/(2*rate))%1;
    }else{
      const steps=period?Math.floor(t*64/period):0;
      const gain=Math.max(0,Math.min(15,vol+(env&8?steps:-steps)))/15;
      if(c===3){
        phase+=clock/rate;
        while(phase>=1){
          const bit=(lfsr^(lfsr>>1))&1;
          lfsr=(lfsr>>1)|(bit<<14);
          if(poly&8)lfsr=(lfsr&~64)|(bit<<6);
          phase--;
        }
        value=(lfsr&1?-1:1)*gain;
      }else{
        if(fx?.sweep && fx.shift && t*128>=fx.sweep*(sweepIndex+1)){
          sweepIndex++;
          periodValue+=fx.direction*(periodValue>>fx.shift);
          if(periodValue>2047||sweepOverflow())break;
          freq=131072/(2048-periodValue);
        }
        value=((phase<duty?1:0)-duty)*1.6*gain;
        phase=(phase+freq/rate)%1;
      }
    }
    samples[i]=.15*value*Math.min(1,i/32,(samples.length-i)/64);
  }
  const src=context.createBufferSource();
  src.buffer=buffer;src.connect(preview?context.destination:buses[c]);sources.add(src);
  src.onended=()=>{sources.delete(src);src.disconnect();if(!playing)updateTransport();};
  src.start(when);
}
function updateTransport(){
  const active=playing||sources.size>0;
  $('fx-play').textContent=active?'Stop':'Preview';
  const button=$('play-section');
  button.title=active?'Stop':'Play';
  button.setAttribute('aria-label',button.title);
  button.querySelector('path').setAttribute('d',active?'M3 3H17V17H3Z':'M5 2L18 10L5 18Z');
}
function stop(){
  playing=false;clearInterval(timer);
  for(const node of sources)node.stop();
  sources.clear();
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
function schedule(){
  const now=context.currentTime;
  const end=Math.min(...voices.map(v=>v.end));
  if(now>=end){stop();return;}
  voices.forEach((v,c)=>{
    while(v.next<Math.min(end,v.limit,now+.12)){
      const e=v.track.events[v.i];
      v.params=instrument(e,v.params);
      const seconds=duration(e)/M.fps/speed;
      if(v.next+seconds>now){
        tone(c,e,v.params,v.next,seconds);
        v.pending.push({time:v.next,index:v.i});
      }
      v.next+=seconds;
      if(++v.i===v.track.events.length){
        if(v.limit!==Infinity)v.next=Infinity;
        else v.i=v.track.loop??0;
      }
    }
    while(v.pending.length&&v.pending[0].time<=now){
      v.active?.classList.remove('playing');
      v.active=cells[v.pending.shift().index][c];
      v.active.classList.add('playing');
    }
  });
  $('time').textContent=Math.max(0,now-startTime).toFixed(2)+' s';
}
function play(){
  stop();
  if(!song.tracks.some(t=>t.events.length)){message('Add a note first.',true);return;}
  try{
    audio();speed=Number($('speed').value);startTime=context.currentTime+.04;
    const lengths=song.tracks.map(t=>t.events.reduce((sum,e)=>sum+duration(e),0)/M.fps/speed);
    voices=song.tracks.map((track,c)=>({
      track,i:0,next:lengths[c]?startTime:Infinity,params:initial(c),pending:[],
      limit:$('repeat').checked?Infinity:startTime+lengths[c],
      end:!lengths[c]?Infinity:!$('repeat').checked?startTime+Math.max(...lengths):
        track.loop===null?startTime+lengths[c]:Infinity
    }));
    playing=true;updateTransport();
    schedule();timer=setInterval(schedule,25);
  }catch(e){stop();report(e);}
}
titles.forEach((title,c)=>{
  const th=document.createElement('th'),label=document.createElement('label');
  const enabled=document.createElement('input'),level=document.createElement('input');
  enabled.type='checkbox';enabled.checked=true;
  label.append(enabled,' '+title);
  level.type='range';level.value=75;level.setAttribute('aria-label',title+' volume');
  th.append(label,level);
  if(c!==3){
    const settings=document.createElement('button');
    settings.className='channel-sound';
    settings.textContent='Sound';
    settings.setAttribute('aria-label',title+' sound');
    settings.onclick=()=>openSound(c);
    th.append(settings);
  }else{
    const hint=document.createElement('small');
    hint.textContent='Noise hits';
    th.append(hint);
  }
  $('channels').append(th);
  mix.push({enabled,level});
  level.oninput=enabled.onchange=()=>{
    if(buses[c])buses[c].gain.setTargetAtTime(enabled.checked?level.value/100:0,context.currentTime,.01);
  };
  $('target').add(new Option(title,c));
});
$('play-section').onclick=()=>playing||sources.size?stop():play();
$('audition').onclick=audition;
$('speed').onchange=$('repeat').onchange=()=>{if(playing)play();};
window.addEventListener('pagehide',stop);
document.addEventListener('keydown',e=>{if(e.key==='Escape')stop();});
song=example();render();source.value=M.encode(song);
