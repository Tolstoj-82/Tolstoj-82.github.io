'use strict';

const rollScales={
  'Major':[0,2,4,5,7,9,11],
  'Natural minor':[0,2,3,5,7,8,10],
  'Harmonic minor':[0,2,3,5,7,8,11],
  'Major pentatonic':[0,2,4,7,9],
  'Minor pentatonic':[0,3,5,7,10]
};

// Weight pitch classes by sounding time. Relative keys share notes, so
// require separate evidence for the tonic before selecting a guide.
function detectRollScale(song,base=36){
  const weights=Array(12).fill(0),ends=Array(12).fill(0);
  let count=0,total=0,anchors=0;
  for(const track of song.tracks.slice(0,3)){
    let first,last;
    for(const event of track.events){
      if(event.code===1)continue;
      const pc=(base+(event.code===0xa4?2:event.code)/2-1)%12;
      const frames=song.times[event.tempo];
      if(!Number.isInteger(pc)||pc<0||!(frames>0))continue;
      first??=pc;
      last=pc;
      weights[pc]+=frames;
      total+=frames;
      count++;
    }
    if(first!==undefined){
      ends[first]++;
      ends[last]+=2;
      anchors+=3;
    }
  }
  const distinct=weights.filter(Boolean).length;
  if(count<8||distinct<5)return '';
  const candidates=[];
  for(const [mode,steps] of Object.entries(rollScales)){
    if(steps.length===5 && distinct!==5)continue;
    for(let root=0;root<12;root++){
      const weight=i=>weights[(root+i)%12]/total;
      const coverage=steps.reduce((sum,i)=>sum+weight(i),0);
      if(coverage<0.92||weight(0)<0.08)continue;
      const third=mode.startsWith('Major')?4:3;
      if(!weight(third)||!weight(7))continue;
      if(mode==='Harmonic minor'&&!weight(11))continue;
      const score=coverage+0.28*weight(0)+0.1*(weight(third)+weight(7))
        +0.06*ends[root]/anchors+(steps.length===5?0.04:0);
      candidates.push({value:mode+':'+root,score});
    }
  }
  candidates.sort((a,b)=>b.score-a.score);
  if(!candidates.length||(candidates.length>1&&candidates[0].score-candidates[1].score<0.025))return '';
  return candidates[0].value;
}
// Count complete pitch lanes only. Break ties by centering the occupied range.
function bestPitchWindow(counts,visible){
  let best=0,most=0,imbalance=Infinity;
  for(let top=0;top+visible<=counts.length;top++){
    let count=0,first=-1,last=-1;
    for(let i=0;i<visible;i++){
      if(!counts[top+i])continue;
      if(first<0)first=i;
      last=i;
      count+=counts[top+i];
    }
    const offset=Math.abs(first+last-(visible-1));
    if(count>most || (count===most && offset<imbalance)){
      best=top;most=count;imbalance=offset;
    }
  }
  return best;
}
if(typeof module!=='undefined'){
  module.exports=detectRollScale;
  module.exports.bestPitchWindow=bestPitchWindow;
}

function createPianoRoll(){
  const viewport=$('roll-scroll'),sheet=$('roll-sheet'),pitch=$('roll-pitch');
  const zoom=$('roll-zoom').querySelector('input');
  const height=24,keys=78;
  let hoverX,hoverY=null,hoverKey,keyRows=[];
  function highlightKey(){
    let next;
    if(hoverY!==null && !$('roll').hidden){
      // Notes sit above the lanes, so resolve the pitch from the sheet position.
      const y=hoverY-viewport.getBoundingClientRect().top-viewport.clientTop;
      const pinned=channel===3?2:3;
      if(y>=pinned*height && y<viewport.clientHeight)
      {
        const index=Math.floor((y+viewport.scrollTop)/height)-2;
        next=keyRows[index];
        if(next?.parentElement.classList.contains('sharp')){
          const rect=next.getBoundingClientRect();
          const localY=hoverY-rect.top;
          if(hoverX<rect.right && (hoverX>=rect.right-20 || localY<2 || localY>=height-2)){
            next=keyRows[index+(localY<height/2?-1:1)];
          }
        }
      }
    }
    if(next===hoverKey)return;
    hoverKey?.classList.remove('key-hover');
    hoverKey=next;
    hoverKey?.classList.add('key-hover');
  }
  sheet.addEventListener('pointermove',event=>{
    if(event.pointerType==='touch')return;
    hoverX=event.clientX;
    hoverY=event.clientY;
    highlightKey();
    showListenGuide();
  });
  for(const type of ['pointerleave','pointercancel'])sheet.addEventListener(type,()=>{
    hoverY=null;
    showListenGuide();
    highlightKey();
  });
  viewport.addEventListener('scroll',highlightKey);
  let startFrame=0,marker,handle;
  let scale=+zoom.value,starts=[],blocks=[],codes=[],line,total=0;

  let timeline,displayEnd,refreshCopies,linked=[];
  viewport.addEventListener('scroll',()=>refreshCopies?.());
  new ResizeObserver(()=>refreshCopies?.()).observe(viewport);
  const guide=$('roll-scale');
  const roots='C C# D D# E F F# G G# A A# B'.split(' ');
  const scales=rollScales;
  for(const mode of Object.keys(scales)){
    const group=document.createElement('optgroup');
    group.label=mode;
    roots.forEach((root,i)=>group.append(new Option(root+' '+mode.toLowerCase(),mode+':'+i)));
    guide.append(group);
  }
  function detectScale(){guide.value=detectRollScale(song,engine?.base);}
  guide.onchange=()=>draw();

  function part(tag,cls,text=''){
    const el=document.createElement(tag);
    el.className=cls;
    el.textContent=text;
    return el;
  }
  const unit=$('roll-unit'),beat=$('beat-length');
  const beatSize=()=>Math.min(256,Math.max(1,Math.round(+beat.value||30)));
  const units=frames=>unit.value==='beats'?+(frames/beatSize()).toFixed(2):frames;
  unit.onchange=draw;
  let selected=new Set(),anchor=0;
  const multi=$('roll-multi');
  const tools=$('roll-tools').querySelectorAll('[data-tool]');
  const snap=frame=>unit.value==='beats'
    ?Math.round(Math.round(frame*8/beatSize())*beatSize()/8):frame;
  const guideLine=part('div','listen-guide');
  guideLine.hidden=true;
  let listenPointer=null;
  function listenFrame(x){
    if(!displayEnd||x<viewport.getBoundingClientRect().left+keys)return -1;
    const frame=Math.floor((x-sheet.getBoundingClientRect().left-keys)/scale);
    return frame<displayEnd?frame:-1;
  }
  function showListenGuide(){
    const frame=hoverY!=null&&listenPointer===null&&sheet.classList.contains('listening')
      ?listenFrame(hoverX):-1;
    guideLine.hidden=frame<0;
    if(frame>=0)guideLine.style.left=keys+frame*scale+'px';
  }
  viewport.addEventListener('scroll',showListenGuide);
  let tool='drawing',ctrlHeld=false,sHeld=false;
  function showTool(){
    const active=sHeld?'slicing':ctrlHeld?'selecting':tool;
    for(const button of tools){
      const name=button.dataset.tool;
      sheet.classList.toggle(name,active===name);
      button.setAttribute('aria-pressed',String(active===name));
    }
    showListenGuide();
  }
  function chooseTool(name){
    tool=name;
    showTool();
    if(tool==='selecting'){selected.clear();mark();}
  }
  for(const button of tools)button.onclick=()=>chooseTool(button.dataset.tool);
  showTool();
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){tool='drawing';sHeld=ctrlHeld=false;showTool();return;}
    if(e.repeat||$('roll').hidden||$('music-workspace').hidden||document.querySelector('dialog[open]')||
       e.target.closest('input,textarea,[contenteditable=true]'))return;
    if(e.key==='Insert'){e.preventDefault();$('insert-row').click();return;}
    const shortcut={KeyP:'drawing',KeyE:'erasing',KeyA:'listening'}[e.code];
    if(shortcut&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey){
      e.preventDefault();
      chooseTool(shortcut);
      return;
    }
    if(e.key==='Control'||e.key==='Meta')ctrlHeld=true;
    else if(e.code==='KeyS'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
      e.preventDefault();
      sHeld=true;
    }else return;
    showTool();
  });
  document.addEventListener('keyup',e=>{
    if(e.key==='Control'||e.key==='Meta')ctrlHeld=e.ctrlKey||e.metaKey;
    else if(e.code==='KeyS')sHeld=false;
    else return;
    showTool();
  });
  window.addEventListener('blur',()=>{sHeld=ctrlHeld=false;showTool();});
  sheet.addEventListener('pointerdown',start=>{
    if(!sheet.classList.contains('selecting')||!start.isPrimary||start.button!==0)return;
    if(start.target.closest('.channel-edge,.channel-boundary,.roll-key,.roll-rests,.roll-ruler,.roll-noise'))return;
    const block=start.target.closest('.roll-note');
    const events=current().events;
    const hit=block?Number(block.dataset.index):-1;
    if(block&&(selected.has(events[hit])||start.shiftKey))return;
    start.preventDefault();
    start.stopPropagation();
    sheet.setPointerCapture(start.pointerId);
    const box=part('div','roll-marquee');
    const original=new Set(selected);
    const additive=(start.ctrlKey||start.metaKey)&&(tool==='selecting'||selected.size>1);
    const rect=sheet.getBoundingClientRect();
    const x0=start.clientX-rect.left,y0=start.clientY-rect.top;
    const bounds=linked.flatMap((copies,j)=>copies.map(b=>[b.offsetLeft,b.offsetTop,b.offsetWidth,b.offsetHeight,j]));
    let dragging=false;
    function move(e){
      if(e.pointerId!==start.pointerId)return;
      const r=sheet.getBoundingClientRect();
      const x=e.clientX-r.left,y=e.clientY-r.top;
      if(!dragging&&Math.hypot(x-x0,y-y0)<4)return;
      if(!dragging){dragging=true;sheet.append(box);}
      const left=Math.min(x,x0),top=Math.min(y,y0);
      const right=Math.max(x,x0),bottom=Math.max(y,y0);
      Object.assign(box.style,{left:left+'px',top:top+'px',width:right-left+'px',height:bottom-top+'px'});
      selected=additive?new Set(original):new Set();
      bounds.forEach(([bx,by,w,h,j])=>{
        if(events[j].code!==1&&bx<right&&bx+w>left&&by<bottom&&by+h>top)selected.add(events[j]);
      });
      linked.forEach((copies,j)=>{
        const pressed=String(selected.has(events[j]));
        for(const b of copies)b.setAttribute('aria-pressed',pressed);
      });
    }
    function finish(e){
      if(e.pointerId!==start.pointerId)return;
      sheet.removeEventListener('pointermove',move);
      sheet.removeEventListener('pointerup',finish);
      sheet.removeEventListener('lostpointercapture',finish);
      box.remove();
      if(e.type!=='pointerup')selected=original;
      else if(!dragging){
        if(block)selected.add(events[hit]);
        else if(!additive)selected.clear();
      }
      if(selected.size){
        anchor=!dragging&&block&&selected.has(events[hit])?hit:events.findIndex(note=>selected.has(note));
        select(channel,anchor);
      }
      mark();
    }
    sheet.addEventListener('pointermove',move);
    sheet.addEventListener('pointerup',finish);
    sheet.addEventListener('lostpointercapture',finish);
  },true);
  function restoreSelection(indices,origin){
    selected=new Set(indices.map(i=>current().events[i]).filter(Boolean));
    anchor=origin;
  }
  function selectedNotes(){
    return current().events.flatMap((e,i)=>e.code!==1&&selected.has(e)?[i]:[]);
  }
  function mark(){
    $('note-sound').hidden=channel===3||$('roll').hidden;
    $('note-sound').disabled=!selectedNotes().length;
    const events=current().events;
    if(!selected.has(events[row])||!events[row]){
      const picking=multi.getAttribute('aria-pressed')==='true';
      selected=new Set(picking||!events[row]?[]:[events[row]]);
      anchor=row;
    }
    $('note-sound').disabled=!selectedNotes().length;
    linked.forEach((copies,j)=>copies.forEach(b=>b.setAttribute('aria-pressed',selected.has(events[j]))));
    rememberSelection(events.flatMap((e,j)=>selected.has(e)?[j]:[]),anchor);
    if(current().events[row]?.code===0xa4&&!pitch.querySelector('option[value="164"]'))
      pitch.add(new Option(sound(channel,0xa4),0xa4));
    pitch.value=current().events[row]?.code??'';
  }
  function edit(code,preview){
    const events=current().events;
    if(events[row])events[row].code=code;
    else events.push(makeEvent(channel,row,code,+$('tempo').value));
    changed(preview);
    if(!preview&&code!==1)audition();
  }
  // Fill a gap with the fewest rests, snapping down to a reachable frame.
  // Timing slots are shared with other channels, so never change their lengths.
  function gapSlots(frames,span=null){
    const limit=unit.value==='beats'?(span??frames+Math.max(...song.times)):frames;
    const count=new Uint32Array(limit+1),slot=new Uint8Array(limit+1);
    count.fill(limit+1,1);
    for(let f=1;f<=limit;f++){
      song.times.forEach((length,i)=>{
        if(length<=f&&count[f-length]+1<count[f]){
          count[f]=count[f-length]+1;
          slot[f]=i;
        }
      });
    }
    if(unit.value==='beats'){
      const valid=f=>f>=0&&f<=limit&&count[f]<=f&&(span===null||count[span-f]<=span-f);
      let d=0;
      while(d<=limit&&!valid(frames-d)&&!valid(frames+d))d++;
      if(d>limit)return null;
      frames=valid(frames-d)?frames-d:frames+d;
    }else while(frames&&count[frames]>frames)frames--;
    if(count[frames]>=4096)return null;
    const result=[];
    while(frames){
      result.push(slot[frames]);
      frames-=song.times[slot[frames]];
    }
    return result;
  }

  function placeNote(code,frame){
    selected.clear();
    const track=current(),events=track.events,tempo=+$('tempo').value;
    if(song.huge&&frame>=total)return message('This pattern has a fixed number of rows.',true);
    if(frame>=total){
      const gap=gapSlots(frame-total);
      if(!gap||events.length+gap.length+1>4096){
        message('This channel can hold up to 4096 events.',true);
        return;
      }
      for(const slot of gap)events.push(makeEvent(channel,events.length,1,slot));
      row=events.length;
      events.push(makeEvent(channel,row,code,tempo));
    }else{
      const i=starts.findIndex((start,j)=>frame<start+duration(events[j]));
      const old=events[i],length=duration(old);
      // One voice per channel. Split only where both lengths have a slot.
      const offset=frame-starts[i];
      let cut=0;
      for(const n of song.times){
        const closer=unit.value==='beats'?Math.abs(n-offset)<Math.abs(cut-offset):n>cut&&n<=offset;
        if(closer&&song.times.includes(length-n))cut=n;
      }
      if(!cut&&(old.code===1||song.huge)){
        row=i;
        old.code=code;
      }else{
        if(events.length>=4096){message('This channel can hold up to 4096 events.',true);return;}
        if(cut){
          old.tempo=song.times.indexOf(cut);
          row=i+1;
          events.splice(row,0,{code,tempo:song.times.indexOf(length-cut),voice:old.voice,prefix:[]});
        }else{
          // An indivisible note cannot share a start time. Insert before it.
          row=i;
          events.splice(i,0,{code,tempo,prefix:old.prefix});
          old.prefix=[];
        }
        if(track.loop!==null&&track.loop>i)track.loop++;
      }
    }
    assignVoice(channel,events[row]);
    changed();
    if(code!==1)audition();
  }

  function resizeNote(block,i,left,start){
    const track=current(),events=track.events,note=events[i];
    const original=duration(note),neighbor=i+(left?-1:1),other=events[neighbor];
    const startX=start.clientX,scroll=viewport.scrollLeft;
    const freeEnd=!left&&!other;
    // Keep instrument changes and loop boundaries attached to their events.
    const direction=left?-1:1;
    let restCount=0,silence=0;
    for(let j=neighbor;events[j]?.code===1&&track.loop!==j&&!events[j].prefix.includes(157);j+=direction){
      restCount++;
      silence+=duration(events[j]);
    }
    // Keep the opposite edge fixed. Shrinking leaves silence, while growth
    // can use the adjacent rest or trim a note without deleting it.
    function plan(length){
      const delta=length-original;
      if(!delta||freeEnd)return {length};
      if(delta<0||restCount){
        const gap=silence-delta;
        if(gap<0)return null;
        const rests=gapSlots(gap);
        if(!rests||events.length-restCount+rests.length>4096||
           rests.reduce((n,slot)=>n+song.times[slot],0)!==gap)return null;
        return {length,rests};
      }
      if(!other)return null;
      const remaining=duration(other)-delta;
      const slot=song.times.indexOf(remaining);
      return slot<0?null:{length,slot};
    }
    const choices=[...new Set(song.times)].map(plan).filter(Boolean);
    let next={length:original};
    block.classList.add('resizing');
    block.onpointermove=move=>{
      const dx=move.clientX-startX+viewport.scrollLeft-scroll;
      const edge=starts[i]+(left?0:original);
      const shift=snap(edge+dx/scale)-edge;
      const wanted=original+(left?-shift:shift);
      next=choices.reduce((a,b)=>Math.abs(a.length-wanted)<=Math.abs(b.length-wanted)?a:b);
      block.style.left=keys+(Number(block.dataset.offset||0)+starts[i]+(left?original-next.length:0))*scale+'px';
      block.style.width=Math.max(1,next.length*scale-1)+'px';
      block.textContent=units(next.length);
      $('tempo').value=song.times.indexOf(next.length);
      $('frames').value=next.length;
    };
    block.onpointerup=block.onpointercancel=block.onlostpointercapture=end=>{
      block.onpointermove=block.onpointerup=block.onpointercancel=block.onlostpointercapture=null;
      if(end.type!=='pointerup'||next.length===original){
        inspector();draw();return;
      }
      note.tempo=song.times.indexOf(next.length);
      if(next.rests){
        events.splice(left?i-restCount:i+1,restCount,...next.rests.map(tempo=>({code:1,tempo,prefix:[]})));
        const shift=next.rests.length-restCount;
        if(track.loop!==null&&(track.loop>i||(left&&track.loop===i)))track.loop+=shift;
        if(left)row+=shift;
      }else if(next.slot!==undefined)other.tempo=next.slot;
      changed();
    };
  }

  function moveNote(i,frame){
    const t=current(),events=t.events,note=events[i],length=duration(note);
    if(frame===starts[i])return false;
    const before=events[i-1],after=events[i+1];
    // Within adjacent silence, trade rest frames on either side.
    const empty=j=>events[j]?.code===1&&!events[j].prefix.includes(157)&&t.loop!==j;
    const left=empty(i-1)?duration(before):0,right=empty(i+1)?duration(after):0;
    const dx=frame-starts[i];
    if((dx<0&&-dx<=left)||(dx>0&&(dx<=right||i===events.length-1))){
      const span=i===events.length-1?null:left+right;
      const leading=gapSlots(left+dx,span);
      if(!leading)return false;
      const a=unit.value==='beats'?leading.reduce((n,j)=>n+song.times[j],0):left+dx;
      if(a===left)return false;
      const b=span===null?0:span-a;
      const trailing=gapSlots(b);
      if(!leading||!trailing)return false;
      const rests=slots=>slots.map(tempo=>({code:1,tempo,prefix:[]}));
      const lead=rests(leading),tail=rests(trailing);
      if(lead.reduce((n,e)=>n+duration(e),0)!==a||tail.reduce((n,e)=>n+duration(e),0)!==b)return false;
      const first=left?i-1:i,remove=1+Number(!!left)+Number(!!right);
      if(events.length-remove+lead.length+tail.length+1>4096)return false;
      events.splice(first,remove,...lead,note,...tail);
      row=first+lead.length;
      if(t.loop===i)t.loop=row;
      else if(t.loop>i)t.loop+=lead.length+tail.length+1-remove;
      return true;
    }
    // Move note data between sequence slots. Keep instrument commands and
    // loop boundaries at their original positions.
    let to=i;
    if(dx>0)while(to+1<events.length&&frame>=starts[to+1]+duration(events[to+1])/2-length)to++;
    else while(to>0&&frame<=starts[to-1]+duration(events[to-1])/2)to--;
    if(to===i)return false;
    const step=Math.sign(to-i),{code,tempo,noteSound,voice}=note;
    for(let j=i;j!==to;j+=step){
      events[j].code=events[j+step].code;
      events[j].tempo=events[j+step].tempo;
      events[j].noteSound=events[j+step].noteSound;
      events[j].voice=events[j+step].voice;
    }
    Object.assign(events[to],{code,tempo,noteSound,voice});
    row=to;
    return true;
  }

  function moveGroup(indices,delta){
    const events=current().events;
    const first=indices[0],last=indices.at(-1);
    // Move selected notes through sequence slots without moving loop or instrument commands.
    if(!delta)return false;
    const data=events.map(({code,tempo,noteSound,voice})=>({code,tempo,noteSound,voice}));
    const others=data.filter((_,j)=>!selected.has(events[j]));
    const offsets=[0];
    for(const note of others)offsets.push(offsets.at(-1)+duration(note));
    // A group can cross adjacent events only by the same number of frames.
    // Compare each run of selected notes with the unselected events it crosses.
    const runs=indices.map((j,k)=>j-k).filter((n,i,a)=>!i||a[i-1]!==n);
    let shift=0,error=Math.abs(delta);
    for(let n=-first;n<=events.length-1-last;n++){
      const distance=offsets[first+n]-offsets[first];
      if(Math.abs(distance-delta)>=error)continue;
      if(runs.every(j=>offsets[j+n]-offsets[j]===distance)){
        shift=n;
        error=Math.abs(distance-delta);
      }
    }
    if(!shift&&delta>0&&last===events.length-1&&runs.length===1){
      const slots=gapSlots(delta);
      if(!slots?.length||events.length+slots.length>4096)return false;
      for(const tempo of slots){
        events.push({code:1,tempo,prefix:[]});
        others.push({code:1,tempo,noteSound:undefined});
      }
      shift=slots.length;
    }
    if(!shift)return false;
    const targets=new Map(indices.map(j=>[j+shift,data[j]]));
    let k=0;
    events.forEach((event,j)=>Object.assign(event,targets.get(j)??others[k++]));
    selected=new Set(indices.map(j=>events[j+shift]));
    anchor+=shift;
    row+=shift;
    return true;
  }

  function cutPoint(note,block,clientX,i){
    const length=duration(note);
    const offset=clientX===undefined?length/2:(clientX-block.getBoundingClientRect().left)/scale;
    const start=starts[i];
    const wanted=snap(start+offset)-start;
    const valid=song.times.filter(n=>n>0&&n<length&&song.times.includes(length-n));
    return valid.reduce((best,n)=>Math.abs(n-wanted)<Math.abs(best-wanted)?n:best,Infinity);
  }
  function splitNote(i,cut){
    const track=current(),note=track.events[i];
    if(!Number.isFinite(cut)){message('This note has no shorter timing slots that add up to its length.',true);return;}
    if(track.events.length>=4096){message('This channel can hold up to 4096 events.',true);return;}
    const tempo=song.times.indexOf(duration(note)-cut);
    note.tempo=song.times.indexOf(cut);
    track.events.splice(i+1,0,{code:note.code,tempo,noteSound:note.noteSound,voice:note.voice,prefix:[]});
    if(track.loop!==null&&track.loop>i)track.loop++;
    selected.clear();
    row=i+1;
    changed();
  }

  function bind(block,i){
    const choose=()=>{select(channel,i);mark();};
    const event=current().events[i];
    function erase(){
      if(event.code===1)return;
      select(channel,i);
      event.code=1;
      delete event.noteSound;
      selected.clear();
      changed();
    }
    block.oncontextmenu=e=>{
      e.preventDefault();
      if(sheet.classList.contains('erasing'))return erase();
      select(channel,i);
      $('delete').click();
    };
    block.onclick=e=>{
      if(sheet.classList.contains('erasing'))return erase();
      if(sheet.classList.contains('listening'))return;
      if(sheet.classList.contains('slicing')){splitNote(i,cutPoint(event,block,e.detail?e.clientX:undefined,i));return;}
      if(!e.detail||event.code===1){selected.clear();choose();}
    };
    block.addEventListener('pointermove',e=>{
      if(!sheet.classList.contains('slicing'))return;
      const cut=cutPoint(event,block,e.clientX,i);
      block.style.setProperty('--cut',Number.isFinite(cut)?cut*scale+'px':'-10px');
      block.classList.toggle('uncuttable',!Number.isFinite(cut));
    });
    if(current().events[i].code===1)return;
    block.onpointerdown=e=>{
      if(e.button!==0||!e.isPrimary||sheet.matches('.slicing,.erasing,.listening'))return;
      const events=current().events;
      const picking=multi.getAttribute('aria-pressed')==='true';
      if(e.shiftKey||e.ctrlKey||e.metaKey||(picking&&!selected.has(event))){
        if(picking&&!selected.size)anchor=i;
        if(events[anchor]?.code===1||!events[anchor]){selected.clear();anchor=i;}
        if(e.shiftKey){
          selected.clear();
          for(let j=Math.min(anchor,i);j<=Math.max(anchor,i);j++)if(events[j]?.code!==1)selected.add(events[j]);
        }else if(selected.has(event)&&selected.size>1)selected.delete(event);
        else{selected.add(event);anchor=i;}
        select(channel,selected.has(event)?i:events.indexOf(selected.values().next().value));
        mark();return;
      }
      if(!selected.has(event)){selected.clear();anchor=i;}
      choose();
      const indices=events.flatMap((note,j)=>selected.has(note)&&note.code!==1?[j]:[]);
      const positions=indices.map(j=>codes.indexOf(M.keyCode(events[j].code)));
      const group=indices.length>1;
      block.setPointerCapture(e.pointerId);
      const rect=block.getBoundingClientRect();
      const edge=Math.min(rect.width*.28,e.pointerType==='touch'?14:8);
      if(!group&&(e.clientX-rect.left<=edge||rect.right-e.clientX<=edge)){
        resizeNote(block,i,e.clientX-rect.left<=edge,e);
        return;
      }
      const from=codes.indexOf(M.keyCode(current().events[i].code)),y=e.clientY;
      const params=paramsAtRow();
      let target=from,preview,axis,frame=starts[i];
      const scroll=viewport.scrollLeft;
      block.classList.add('moving');
      block.onpointermove=move=>{
        const dx=move.clientX-e.clientX+viewport.scrollLeft-scroll;
        if(!axis&&Math.max(Math.abs(dx),Math.abs(move.clientY-y))>=5)
          axis=Math.abs(dx)>Math.abs(move.clientY-y)?'time':'pitch';
        if(axis==='time'){
          const step=Math.min(...song.times);
          const delta=unit.value==='beats'?snap(starts[i]+dx/scale)-starts[i]:Math.round(dx/(scale*step))*step;
          frame=starts[i]+Math.max(-starts[indices[0]],delta);
          for(const j of indices)for(const b of linked[j])b.style.transform='translateX('+((frame-starts[i])*scale)+'px)';
          return;
        }
        const next=from+Math.max(-Math.min(...positions),Math.min(codes.length-2-Math.max(...positions),Math.round((move.clientY-y)/height)));
        if(next===target)return;
        target=next;
        try{
          audio();
          if(!preview)stop();
          else preview.stop();
          const note=current().events[i];
          preview=tone(channel,{...note,code:codes[target]},params,context.currentTime,
            Math.min(.35,duration(note)/M.fps));
          updateTransport();
        }catch(error){report(error);}
        indices.forEach((j,k)=>{
          for(const b of linked[j]){b.style.transform='translateY('+((target-from)*height)+'px)'; b.textContent=sound(channel,codes[positions[k]+target-from]);}
        });
      };
      block.onpointerup=block.onpointercancel=end=>{
        block.onpointermove=block.onpointerup=block.onpointercancel=null;
        block.classList.remove("moving");
        for(const j of indices){
          for(const b of linked[j]){b.style.transform=''; b.textContent=sound(channel,events[j].code);}
        }
        if(end.type==='pointercancel'){preview?.stop();return;}
        if(!axis&&picking){
          selected.delete(event);
          if(selected.size)select(channel,events.indexOf(selected.values().next().value));
          mark();return;
        }
        if(!axis&&group){selected.clear();choose();return;}
        if(axis==='time'&&(group?moveGroup(indices,frame-starts[i]):moveNote(i,frame))){changed();audition();}
        if(target!==from){
          indices.forEach((j,k)=>events[j].code=codes[positions[k]+target-from]);
          changed(preview);
        }
      };
    };
  }
  function endListen(e){
    if(listenPointer===null||e.pointerId!=null&&e.pointerId!==listenPointer)return;
    listenPointer=null;
    stop();
    showListenGuide();
  }
  sheet.addEventListener('pointerdown',e=>{
    if(!sheet.classList.contains('listening')||e.button!==0||!e.isPrimary||e.target.closest('.roll-key,.channel-edge,.channel-boundary'))return;
    const frame=listenFrame(e.clientX);
    if(frame<0)return;
    e.preventDefault();
    e.stopPropagation();
    sheet.setPointerCapture(e.pointerId);
    listenPointer=e.pointerId;
    showListenGuide();
    play(frame,true);
  },true);
  for(const type of ['pointerup','pointercancel','lostpointercapture'])sheet.addEventListener(type,endListen);
  window.addEventListener('blur',endListen);
  document.addEventListener('visibilitychange',e=>{if(document.hidden)endListen(e);});

  function seek(frame){
    startFrame=Math.max(0,Math.round(frame));
    if(!marker)return;
    const x=keys+scale*startFrame+'px';
    marker.style.left=handle.style.left=x;
    handle.title=unit.value==='beats'?'Playback starts at beat '+Number((1+units(startFrame)).toFixed(2)):'Playback starts at frame '+startFrame;
  }
  function installEdges(ruler,track){
    const first=track.loop??0;
    const span=part('div','channel-span');
    ruler.append(span);
    function range(start,end){
      span.style.left=keys+start*scale+'px';
      span.style.width=(end-start)*scale+'px';
    }
    function edge(left){
      const origin=left?starts[first]:total;
      const bar=part('div','channel-boundary');
      const grip=part('button','channel-edge '+(left?'start':'end'));
      grip.title=left?'Move loop start':'Trim channel or extend with rests';
      grip.setAttribute('aria-label',grip.title);
      function position(frame){
        bar.style.left=grip.style.left=keys+frame*scale+'px';
        range(left?frame:starts[first],left?total:frame);
      }
      position(origin);
      ruler.append(grip);sheet.append(bar);
      grip.style.width=Math.min(15,Math.max(3,(total-starts[first])*scale/2))+'px';
      bar.onpointerdown=grip.onpointerdown=e=>{
        e.stopPropagation();
        if(e.button!==0)return;
        e.preventDefault();
        stop();
        grip.setPointerCapture(e.pointerId);
        bar.classList.add('dragging');
        const scroll=viewport.scrollLeft;
        const boundaries=left?starts:starts.slice(first+1).concat(total);
        let target=origin,extra=[];
        grip.onpointermove=move=>{
          const dx=move.clientX-e.clientX+viewport.scrollLeft-scroll;
          const wanted=snap(origin+dx/scale);
          extra=[];
          if(!left && wanted>total){
            const gap=Math.min(wanted-total,Math.max(...song.times)*(4096-track.events.length));
            extra=gapSlots(gap)??[];
            if(extra.length+track.events.length>4096)extra=[];
            target=extra.reduce((n,j)=>n+song.times[j],total);
          }else target=boundaries.reduce((a,b)=>Math.abs(a-wanted)<=Math.abs(b-wanted)?a:b);
          position(target);
          grip.dataset.position=unit.value==='beats'?'Beat '+(1+units(target)):target+' fr';
        };
        grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=end=>{
          grip.onpointermove=grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=null;
          delete grip.dataset.position;
          bar.classList.remove('dragging');
          if(end.type!=='pointerup'||target===origin){position(origin);return;}
          if(left)track.loop=starts.indexOf(target);
          else if(target<total)track.events.splice(starts.indexOf(target));
          else track.events.push(...extra.map(tempo=>({code:1,tempo,prefix:[]})));
          row=Math.min(row,track.events.length-1);
          changed();
        };
      };
    }
    if(track.loop!==null)edge(true);
    edge(false);
  }

  // Materialize only nearby repetitions. Every copy binds to its source index.
  function installCopies(rests,noise,pitches,pitchOffset){
    let low=-1,high=-1;
    const copies=[];
    const boxes=[];
    const loopNotes=blocks.slice(current().loop??0).filter(b=>!b.classList.contains('rest'));
    const tops=loopNotes.map(b=>parseFloat(b.style.top));
    const top=tops.length?Math.min(...tops)-4:(channel===3?2:3)*height;
    const bottom=tops.length?Math.max(...tops)+height+2:top+height;
    function frameRepeat(start,period,number){
      const width=(Math.min(displayEnd,start+period)-start)*scale;
      const box=part('div','repeat-box');
      box.setAttribute('aria-hidden','true');
      Object.assign(box.style,{left:keys+start*scale+'px',width:width+'px',top:top+'px',height:(bottom-top)+'px'});
      if(width>=22){
        const label=part('span','repeat-caption',width>=88?'Repeat '+number:String(number));
        label.innerHTML='<svg viewBox="0 0 16 16"><path d="M3 8V6a2 2 0 0 1 2-2h8m-3-3 3 3-3 3M13 8v2a2 2 0 0 1-2 2H3m3 3-3-3 3-3"/></svg>'+label.textContent;
        box.append(label);
      }
      // The channel-end handle already marks the first repeat.
      if(number>1){
        const divider=part('div','repeat-divider');
        divider.style.left=box.style.left;
        copies.push(divider);
        sheet.append(divider);
      }
      boxes.push(box);
      copies.push(box);
      sheet.append(box);
    }
    refreshCopies=()=>{
      const left=Math.max(0,viewport.scrollLeft-keys)/scale;
      const right=(viewport.scrollLeft+viewport.clientWidth)/scale;
      const below=top-viewport.scrollTop<(channel===3?2:3)*height+20;
      if(left>=low&&right<=high){
        for(const box of boxes)box.classList.toggle('label-below',below);
        return;
      }
      const pad=Math.max(200,viewport.clientWidth/scale);
      low=left-pad;high=right+pad;
      for(const b of copies)b.remove();
      copies.length=boxes.length=0;
      linked=blocks.map(b=>[b]);
      timeline.tracks.forEach(({starts,end,period},c)=>{
        if(!period||end>=displayEnd)return;
        const track=song.tracks[c];
        // A shorter intro can leave only the loop's leading rests at the end.
        const firstHit=track.events.findIndex((e,i)=>i>=track.loop&&e.code!==1);
        if(firstHit<0)return;
        const from=Math.max(1,1+Math.floor((low-end)/period));
        const until=Math.min(displayEnd,high);
        for(let shift=from*period;shift+starts[track.loop]<until;shift+=period){
          if(starts[firstHit]+shift>=displayEnd)break;
          if(c===channel){
            frameRepeat(starts[track.loop]+shift,period,shift/period);
            boxes.at(-1).classList.toggle('label-below',below);
          }
          for(let i=track.loop;i<starts.length;i++){
            const frame=starts[i]+shift;
            if(frame>=until)break;
            const e=track.events[i];
            if(frame+duration(e)<=low)continue;
            let block,parent;
            if(c===channel){
              block=blocks[i].cloneNode(true);
              block.classList.add('repeat-note');
              block.dataset.offset=shift;
              block.tabIndex=-1;
              block.setAttribute('aria-label',sound(c,e.code)+', linked repeat at frame '+frame);
              bind(block,i);
              linked[i].push(block);
              parent=e.code===1?rests:sheet;
            }else{
              if(e.code===1)continue;
              block=part('span','roll-ghost repeat-ghost');
              block.style.top=(c===3?5:(pitchOffset+pitches.indexOf(M.keyCode(e.code)))*height+4)+'px';
              parent=c===3?noise:sheet;
            }
            block.style.left=keys+frame*scale+'px';
            block.style.width=Math.max(1,Math.min(duration(e),displayEnd-frame)*scale-1)+'px';
            copies.push(block);
            parent.append(block);
          }
        }
      });
    };
    refreshCopies();
  }

  function draw(){
    if($('roll').hidden)return;
    const track=current();
    sheet.dataset.channel=channel;
    codes=noteCodes(channel).reverse();
    pitch.replaceChildren(...codes.map(code=>new Option(sound(channel,code),code)));
    if(!track.events[row])pitch.prepend(new Option('Add note',''));
    timeline=M.timeline(song);
    const timing=timeline.tracks[channel];
    starts=timing.starts;total=timing.end;blocks=[];linked=[];
    // Stay within the browser's layout coordinate limit for coprime loops.
    const length=displayEnd=Math.min(timeline.length,Math.floor(30000000/scale));
    sheet.style.width=(keys+(length+24)*scale)+'px';
    const beats=unit.value==='beats';
    $('beat-setting').hidden=!beats;
    const interval=beats?beatSize():12;
    sheet.classList.toggle('beat-grid',beats);
    sheet.style.setProperty('--step',scale*interval+'px');
    sheet.style.setProperty('--lane',height+'px');
    sheet.style.setProperty('--keys',keys+'px');
    const ruler=part('div','roll-ruler');
    ruler.append(part('span','roll-key',beats?'Beats':'Frames'));
    ruler.title='Click or drag to set playback start';
    const place=e=>{
      const x=e.clientX-ruler.getBoundingClientRect().left-keys;
      seek(Math.min(Math.max(0,length-1),snap(x/scale)));
    };
    ruler.onpointerdown=e=>{
      if(e.button!==0)return;
      ruler.setPointerCapture(e.pointerId);
      place(e);
      ruler.onpointermove=place;
      ruler.onlostpointercapture=()=>{
        ruler.onpointermove=null;
        if(playing)play();
      };
    };
    // Keep the ruler lightweight even for long, slow songs.
    let stride=interval;
    while(stride*scale<42||length/stride>1500)stride*=2;
    for(let f=0;f<=length+24;f+=stride){
      const tick=part('span','roll-tick',beats?1+f/interval:f);
      tick.style.left=keys+f*scale+'px';
      ruler.append(tick);
    }
    guide.disabled=channel===3;
    const [mode,root]=guide.value.split(':');
    const allowed=new Set(guide.disabled?[]:scales[mode]?.map(step=>roots[(+root+step)%12]));
    function addKey(lane,name,code){
      if(/^[A-G]#?\d/.test(name)){
        lane.classList.add('piano-key-row');
        if(name.includes('#'))lane.classList.add('sharp');
        if(/^C\d/.test(name))lane.classList.add('octave');
      }
      const key=part('span','roll-key',name);
      lane.append(key);
      if(!code||code===1)return;
      key.dataset.pitch=code;
      key.onpointerdown=e=>{
        if(e.button!==0)return;
        e.preventDefault();
        e.stopPropagation();
        hoverX=e.clientX;hoverY=e.clientY;
        highlightKey();
        // The exposed ends around a black key belong to the adjacent whites.
        const face=hoverKey?.dataset.pitch?hoverKey:key;
        const source=playPianoKey(+face.dataset.pitch);
        if(!source)return;
        key.setPointerCapture(e.pointerId);
        face.classList.add('key-down');
        const earliest=context.currentTime+.14;
        const release=up=>{
          if(up.pointerId!==e.pointerId)return;
          key.removeEventListener('lostpointercapture',release);
          face.classList.remove('key-down');
          if(sources.has(source))source.stop(Math.max(earliest,context.currentTime));
        };
        key.addEventListener('lostpointercapture',release);
      };
    }
    const lanes=codes.map(code=>{
      const name=sound(channel,code);
      const lane=part('div','roll-lane');
      if(allowed.has(name.match(/^[A-G]#?/)?.[0]))lane.classList.add('in-scale');
      addKey(lane,name,code);
      lane.onclick=e=>{
        if(e.target!==lane)return;
        const frame=(e.clientX-lane.getBoundingClientRect().left-keys)/scale;
        if(frame>=0&&sheet.classList.contains('drawing')){
          const at=Math.floor(snap(frame));
          placeNote(code,timing.period&&at>=total&&at<length?timing.intro+(at-total)%timing.period:at);
        }
      };
      return lane;
    });
    const frag=document.createDocumentFragment();
    const rests=lanes.pop();
    rests.classList.add('roll-rests');
    const noise=part('div','roll-lane roll-noise');
    noise.append(part('span','roll-key','Noise'));
    frag.append(ruler,rests);
    if(channel!==3)frag.append(noise);
    frag.append(...lanes);

    // Noise uses hit numbers, not pitches. Keep its timeline separate.
    const pitches=noteCodes(0).reverse().slice(0,-1);
    const pitchOffset=channel===3?2+lanes.length:3;
    if(channel===3){
      for(const code of pitches){
        const lane=part('div','roll-lane roll-reference');
        addKey(lane,sound(0,code));
        frag.append(lane);
      }
    }
    song.tracks.forEach((other,c)=>{
      if(c===channel)return;
      const layer=part('div','roll-ghosts');
      layer.dataset.channel=c;
      layer.setAttribute('aria-hidden','true');
      let frame=0;
      for(const e of other.events){
        if(e.code!==1){
          const ghost=part('span','roll-ghost');
          ghost.style.left=keys+frame*scale+'px';
          ghost.style.width=Math.max(1,duration(e)*scale-1)+'px';
          ghost.style.top=(c===3?5:(pitchOffset+pitches.indexOf(M.keyCode(e.code)))*height+4)+'px';
          layer.append(ghost);
        }
        frame+=duration(e);
      }
      (c===3?noise:frag).append(layer);
    });
    // The instrument number is stable across edits and shared pattern copies.
    function setVoiceColor(el,id){
      el.style.setProperty('--voice','var(--instrument-'+id+')');
      el.style.setProperty('--voice-ink','var(--instrument-'+id+'-ink,white)');
    }
    const voices=new Map();
    if(song.huge&&!$('roll').hidden)for(const e of track.events){
      if(e.code===1)continue;
      const id=song.instruments[e.voice]?.id;
      if(id)voices.set(e.voice,id);
    }
    const legend=$('voice-legend');
    legend.hidden=voices.size===0;
    legend.replaceChildren();
    if(!legend.hidden){
      legend.append(part('span','voice-label','Instrument'));
      for(const [voice,id] of [...voices].sort((a,b)=>a[1]-b[1])){
        const item=part('button','voice-id',id);
        item.type='button';
        item.setAttribute('aria-label','Instrument '+id);
        item.setAttribute('aria-haspopup','dialog');
        item.setAttribute('aria-controls','instrument');
        item.onclick=()=>{
          keySounds.set(track,{voice});
          openSound(channel,false,voice);
        };
        setVoiceColor(item,id);
        legend.append(item);
      }
    }
    const colors=new Map();
    track.events.forEach((e,i)=>{
      const name=sound(channel,e.code);
      const block=part('button','roll-note',name);
      const description=beats?name+', beat '+(1+units(starts[i]))+', '+units(duration(e))+' beats':name+', frame '+starts[i]+', '+duration(e)+' frames';
      block.setAttribute('aria-label',description+(track.loop===i?', loop start':'')+(e.noteSound?', custom sound':''));
      if(!legend.hidden&&e.code!==1&&voices.has(e.voice)){
        const id=voices.get(e.voice);
        block.dataset.instrument=id;
        setVoiceColor(block,id);
        block.setAttribute('aria-label',description+', instrument '+id);
      }else if(e.noteSound && e.code!==1){
        const key=e.noteSound.join(',');
        if(!colors.has(key))colors.set(key,colors.size);
        block.dataset.sound=colors.get(key)%5;
      }
      block.style.left=keys+starts[i]*scale+'px';
      block.style.top=(e.code===1?1:((channel===3?2:3)+codes.indexOf(M.keyCode(e.code)))*height+1)+'px';
      block.style.width=Math.max(1,duration(e)*scale-1)+'px';
      if(e.code===1)block.classList.add('rest');
      if(track.loop===i){
        block.classList.add('loop');
      }
      block.dataset.index=i;linked.push([block]);
      bind(block,i);
      blocks.push(block);
      (e.code===1?rests:frag).append(block);
    });
    marker=part('div','roll-marker');
    handle=part('span','roll-handle');
    ruler.append(handle);
    frag.append(marker);
    seek(startFrame>=length?0:startFrame);
    line=part('div','roll-line');
    line.hidden=true;
    frag.append(line,guideLine);
    showListenGuide();
    sheet.replaceChildren(frag);
    keyRows=sheet.querySelectorAll('.roll-lane:not(.roll-rests) .roll-key');
    highlightKey();
    if(total)installEdges(ruler,track);
    installCopies(rests,noise,pitches,pitchOffset);
    mark();
  }
  function center(focusNote=false){
    if($('roll').hidden)return;
    if(channel===3){viewport.scrollTop=0;return;}
    // The ruler, rests and noise rows stay pinned above the visible pitches.
    const available=viewport.clientHeight-3*height;
    const visible=Math.max(1,Math.floor(available/height));
    const lanes=new Map(codes.map((code,i)=>[code,i]));
    const counts=Array(codes.length-1).fill(0);
    for(const e of focusNote?[current().events[row]]:current().events){
      if(!e||e.code===1)continue;
      const lane=lanes.get(M.keyCode(e.code));
      if(lane!==undefined)counts[lane]++;
    }
    if(!counts.some(Boolean))counts[lanes.get(50)]=1;
    const top=bestPitchWindow(counts,visible);
    viewport.scrollTop=top*height-Math.max(0,available-visible*height)/2;
  }
  function view(show){
    $('grid').hidden=show;
    $('editor').hidden=show;
    $('beat-setting').hidden=!show||unit.value!=='beats';
    for(const id of ['roll','note-sound','roll-zoom','scale-label','roll-unit','roll-tools'])$(id).hidden=!show;
    $('sequence-view').setAttribute('aria-pressed',String(!show));
    if(!show)$('voice-legend').hidden=true;
    $('roll-view').setAttribute('aria-pressed',String(show));
    if(show){draw();center();}
    else cells[row][channel].scrollIntoView({block:'nearest',inline:'nearest'});
  }
  $('sequence-view').onclick=()=>view(false);
  $('roll-view').onclick=()=>view(true);
  pitch.onchange=()=>{if(pitch.value){edit(+pitch.value);center(true);}};
  function zoomAt(offset){
    const frame=(viewport.scrollLeft+offset)/scale;
    scale=+zoom.value;
    draw();
    viewport.scrollLeft=frame*scale-offset;
  }
  zoom.oninput=()=>zoomAt(0);
  viewport.addEventListener('wheel',e=>{
    if(!(e.ctrlKey||e.metaKey)||!e.deltaY)return;
    e.preventDefault();
    if(e.buttons)return;
    const offset=Math.max(0,e.clientX-viewport.getBoundingClientRect().left-viewport.clientLeft-keys);
    if(e.deltaY<0)zoom.stepUp();
    else zoom.stepDown();
    if(+zoom.value!==scale)zoomAt(offset);
  },{passive:false});
  function tick(frame){
    if($('roll').hidden||!line||!displayEnd)return;
    frame=Math.max(0,frame);
    if(frame>=timeline.length&&timeline.cycle)frame=timeline.lead+(frame-timeline.lead)%timeline.cycle;
    frame%=displayEnd;
    line.hidden=false;
    const x=frame*scale;
    line.style.left=keys+x+'px';
    if(x<viewport.scrollLeft||x>viewport.scrollLeft+viewport.clientWidth-keys-4)
      viewport.scrollLeft=x-12;
  }
  return {selectedNotes,restoreSelection,detectScale,draw,center,tick,seek,get start(){return startFrame;},reset(){if(line)line.hidden=true;}};
}
