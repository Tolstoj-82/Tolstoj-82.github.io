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
if(typeof module!=='undefined')module.exports=detectRollScale;

function createPianoRoll(){
  const viewport=$('roll-scroll'),sheet=$('roll-sheet'),pitch=$('roll-pitch');
  const picker=$('roll-channel'),zoom=$('roll-zoom').querySelector('input');
  const height=24,keys=58;
  let startFrame=0,marker,handle;
  let scale=+zoom.value,starts=[],blocks=[],codes=[],line,total=0;
  titles.forEach((name,c)=>picker.add(new Option(name,c)));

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
  function mark(){
    sheet.querySelector('[aria-pressed=true]')?.removeAttribute('aria-pressed');
    blocks[row]?.setAttribute('aria-pressed','true');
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
  function gapSlots(frames){
    const count=new Uint32Array(frames+1),slot=new Uint8Array(frames+1);
    count.fill(frames+1,1);
    for(let f=1;f<=frames;f++){
      song.times.forEach((length,i)=>{
        if(length<=f&&count[f-length]+1<count[f]){
          count[f]=count[f-length]+1;
          slot[f]=i;
        }
      });
    }
    while(frames&&count[frames]>frames)frames--;
    if(count[frames]>=4096)return null;
    const result=[];
    while(frames){
      result.push(slot[frames]);
      frames-=song.times[slot[frames]];
    }
    return result;
  }

  function placeNote(code,frame){
    const track=current(),events=track.events,tempo=+$('tempo').value;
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
        if(n>cut&&n<=offset&&song.times.includes(length-n))cut=n;
      }
      if(!cut&&old.code===1){
        row=i;
        old.code=code;
      }else{
        if(events.length>=4096){message('This channel can hold up to 4096 events.',true);return;}
        if(cut){
          old.tempo=song.times.indexOf(cut);
          row=i+1;
          events.splice(row,0,{code,tempo:song.times.indexOf(length-cut),prefix:[]});
        }else{
          // An indivisible note cannot share a start time. Insert before it.
          row=i;
          events.splice(i,0,{code,tempo,prefix:old.prefix});
          old.prefix=[];
        }
        if(track.loop!==null&&track.loop>i)track.loop++;
      }
    }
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
      const wanted=original+(left?-dx:dx)/scale;
      next=choices.reduce((a,b)=>Math.abs(a.length-wanted)<=Math.abs(b.length-wanted)?a:b);
      block.style.left=keys+(starts[i]+(left?original-next.length:0))*scale+'px';
      block.style.width=Math.max(1,next.length*scale-1)+'px';
      block.textContent=next.length;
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
      const a=left+dx,b=i===events.length-1?0:right-dx;
      const leading=gapSlots(a),trailing=gapSlots(b);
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
    const step=Math.sign(to-i),{code,tempo}=note;
    for(let j=i;j!==to;j+=step){
      events[j].code=events[j+step].code;
      events[j].tempo=events[j+step].tempo;
    }
    Object.assign(events[to],{code,tempo});
    row=to;
    return true;
  }

  function bind(block,i){
    const choose=()=>{select(channel,i);mark();};
    block.onclick=choose;
    if(current().events[i].code===1)return;
    block.onpointerdown=e=>{
      if(e.button!==0||!e.isPrimary)return;
      choose();
      block.setPointerCapture(e.pointerId);
      const rect=block.getBoundingClientRect();
      const edge=Math.min(rect.width*.28,e.pointerType==='touch'?14:8);
      if(e.clientX-rect.left<=edge||rect.right-e.clientX<=edge){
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
          frame=Math.max(0,starts[i]+Math.round(dx/(scale*step))*step);
          block.style.transform='translateX('+((frame-starts[i])*scale)+'px)';
          return;
        }
        const next=Math.max(0,Math.min(codes.length-2,from+Math.round((move.clientY-y)/height)));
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
        block.style.transform='translateY('+((target-from)*height)+'px)';
        block.textContent=sound(channel,codes[target]);
      };
      block.onpointerup=block.onpointercancel=end=>{
        block.onpointermove=block.onpointerup=block.onpointercancel=null;
        block.classList.remove("moving");
        block.style.transform='';
        block.textContent=sound(channel,current().events[i].code);
        if(end.type==='pointerup'&&axis==='time'&&moveNote(i,frame)){changed();audition();}
        if(end.type==='pointerup'&&target!==from)edit(codes[target],preview);
        if(end.type==='pointercancel')preview?.stop();
      };
    };
  }
  function seek(frame){
    startFrame=Math.max(0,Math.round(frame));
    if(!marker)return;
    const x=keys+scale*startFrame+'px';
    marker.style.left=handle.style.left=x;
    handle.title='Playback starts at frame '+startFrame;
  }
  function draw(){
    if($('roll').hidden)return;
    const track=current();
    picker.value=channel;
    sheet.dataset.channel=channel;
    codes=noteCodes(channel).reverse();
    pitch.replaceChildren(...codes.map(code=>new Option(sound(channel,code),code)));
    if(!track.events[row])pitch.prepend(new Option('Add note',''));
    starts=[];blocks=[];total=0;
    for(const e of track.events){starts.push(total);total+=duration(e);}
    const length=Math.max(...song.tracks.map(t=>t.events.reduce((sum,e)=>sum+duration(e),0)));
    sheet.style.width=(keys+(length+24)*scale)+'px';
    sheet.style.setProperty('--step',scale*12+'px');
    sheet.style.setProperty('--lane',height+'px');
    sheet.style.setProperty('--keys',keys+'px');
    const ruler=part('div','roll-ruler');
    ruler.append(part('span','roll-key','Frames'));
    ruler.title='Click or drag to set playback start';
    const place=e=>{
      const x=e.clientX-ruler.getBoundingClientRect().left-keys;
      seek(Math.min(Math.max(0,length-1),x/scale));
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
    let stride=12;
    while(stride*scale<42||length/stride>1500)stride*=2;
    for(let f=0;f<=length+24;f+=stride){
      const tick=part('span','roll-tick',f);
      tick.style.left=keys+f*scale+'px';
      ruler.append(tick);
    }
    guide.disabled=channel===3;
    const [mode,root]=guide.value.split(':');
    const allowed=new Set(guide.disabled?[]:scales[mode]?.map(step=>roots[(+root+step)%12]));
    const lanes=codes.map(code=>{
      const name=sound(channel,code);
      const lane=part('div','roll-lane');
      if(allowed.has(name.match(/^[A-G]#?/)?.[0]))lane.classList.add('in-scale');
      if(name.includes('#'))lane.classList.add('sharp');
      if(/^C\d/.test(name))lane.classList.add('octave');
      lane.append(part('span','roll-key',name));
      lane.onclick=e=>{
        if(e.target!==lane)return;
        const frame=(e.clientX-lane.getBoundingClientRect().left-keys)/scale;
        if(frame>=0)placeNote(code,Math.floor(frame));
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
        lane.append(part('span','roll-key',sound(0,code)));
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
    track.events.forEach((e,i)=>{
      const name=sound(channel,e.code);
      const block=part('button','roll-note',name);
      block.title=name+', frame '+starts[i]+', '+duration(e)+' frames';
      block.setAttribute('aria-label',block.title);
      block.style.left=keys+starts[i]*scale+'px';
      block.style.top=(e.code===1?1:((channel===3?2:3)+codes.indexOf(M.keyCode(e.code)))*height+1)+'px';
      block.style.width=Math.max(1,duration(e)*scale-1)+'px';
      if(e.code===1)block.classList.add('rest');
      if(track.loop===i){
        block.classList.add('loop');
        block.title+=' (loop start)';
      }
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
    frag.append(line);
    sheet.replaceChildren(frag);
    mark();
  }
  function center(){
    if($('roll').hidden)return;
    const code=current().events[row]?.code;
    const note=code&&code!==1?code:current().events.find(e=>e.code!==1)?.code??50;
    viewport.scrollTop=channel===3?0:(codes.indexOf(M.keyCode(note))+3.5)*height-viewport.clientHeight/2;
    viewport.scrollLeft=(starts[row]??total)*scale-32;
  }
  function view(show){
    $('grid').hidden=show;
    for(const id of ['roll','roll-channel','roll-zoom','scale-label','pitch-label'])$(id).hidden=!show;
    $('sequence-view').setAttribute('aria-pressed',String(!show));
    $('roll-view').setAttribute('aria-pressed',String(show));
    if(show){draw();center();}
    else cells[row][channel].scrollIntoView({block:'nearest',inline:'nearest'});
  }
  $('sequence-view').onclick=()=>view(false);
  $('roll-view').onclick=()=>view(true);
  picker.onchange=()=>{select(+picker.value,Math.max(0,firstNote(song.tracks[+picker.value])));draw();center();};
  pitch.onchange=()=>{if(pitch.value){edit(+pitch.value);center();}};
  zoom.oninput=()=>{
    const frame=viewport.scrollLeft/scale;
    scale=+zoom.value;
    draw();
    viewport.scrollLeft=frame*scale;
  };
  function tick(event,now){
    if($('roll').hidden||!event)return;
    const frame=starts[event.index]+(now-event.time)*M.fps*speed;
    line.hidden=frame>=total;
    const x=frame*scale;
    line.style.left=keys+x+'px';
    if(x<viewport.scrollLeft||x>viewport.scrollLeft+viewport.clientWidth-keys-4)
      viewport.scrollLeft=x-12;
  }
  return {detectScale,draw,center,tick,seek,get start(){return startFrame;},reset(){if(line)line.hidden=true;}};
}
