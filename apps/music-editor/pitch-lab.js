'use strict';

// Audition a private ROM edit without replacing the selected song or its history.
function openPitchLab(apply){
  const dialog=$('pitch-lab'),mode=$('lab-mode'),range=$('lab-range');
  const groups=M.pitchGroups(engine),numbers=groups.flat().sort((a,b)=>a-b);
  const rows=new Map(),individual={},random={};
  let weird=false,amount=0,seed,trial,plan,active,playlist=false,clock;
  const signed=n=>n>0?'+'+n:String(n);
  const title=n=>M.songTitle(engine,n);
  function shuffle(){
    seed=Math.floor(Math.random()*4294967296);
    for(const group of groups){
      const shift=(Math.random()<.5?-1:1)*(1+Math.floor(Math.random()*24));
      for(const n of group)random[n]=shift;
    }
  }
  function wheel(label,change){
    const box=document.createElement('div');
    box.className='pitch-wheel';
    box.innerHTML='<input type="range" min="-24" max="24" step="1" value="0"><output></output>';
    const input=box.firstChild;
    input.setAttribute('aria-label',label);
    function set(n){
      input.value=n;
      box.lastChild.textContent=signed(+input.value);
      input.style.setProperty('--angle',input.value*6+'deg');
    }
    function update(n){
      if(+input.value===n&&input.matches(":active")&&box.lastChild.textContent===signed(n))return;
      set(n);
      change(+input.value);
      refresh();
    }
    set(0);
    input.oninput=()=>update(+input.value);
    input.addEventListener('wheel',e=>{
      e.preventDefault();
      update(+input.value-Math.sign(e.deltaY));
    },{passive:false});
    input.onpointerdown=e=>{
      e.preventDefault();
      input.focus({preventScroll:true});
      input.setPointerCapture(e.pointerId);
      const start=e.clientY,base=+input.value;
      input.onpointermove=m=>update(base+Math.round((start-m.clientY)/4));
      input.onlostpointercapture=()=>input.onpointermove=null;
    };
    input.ondblclick=()=>update(0);
    return {box,set};
  }
  function stopPreview(){
    clearInterval(clock);
    stop();
    if(active)icon(rows.get(active).play,false);
    active=null;
    playlist=false;
    $('lab-all').setAttribute('aria-pressed','false');
    $('lab-all').textContent='Play all';
  }
  function icon(button,on){
    button.setAttribute('aria-pressed',String(on));
    button.innerHTML='<svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="'+(on?'M4 4H16V16H4Z':'M5 2L18 10L5 18Z')+'"/></svg>';
  }
  function playSong(n,all=false){
    const same=active===n&&!all;
    stopPreview();
    if(same)return;
    try{
      audio();
      const piece=M.songAt(trial,n),timeline=M.timeline(piece);
      const start=context.currentTime+.04,end=start+timeline.length/M.fps;
      const tracks=piece.tracks.map((track,c)=>({i:0,next:track.events.length?start:Infinity,params:initial(c)}));
      active=n;playlist=all;
      const row=rows.get(n);
      icon(row.play,true);
      if(all){
        $('lab-all').textContent='Stop';
        $('lab-all').setAttribute('aria-pressed','true');
        row.play.scrollIntoView({block:'nearest'});
      }
      function schedulePreview(){
        const now=context.currentTime;
        if(now>=end){
          const next=numbers[numbers.indexOf(n)+1];
          if(all&&next)playSong(next,true);
          else stopPreview();
          return;
        }
        tracks.forEach((v,c)=>{
          const track=piece.tracks[c],events=track.events;
          while(v.next<Math.min(end,now+.14)){
            const e=events[v.i];
            v.params=piece.instruments?.[e.voice]?.params??instrument(e,v.params);
            const duration=piece.times[e.tempo]/M.fps;
            if(e.code!==1){
              let ring=duration;
              if(piece.huge)for(let j=v.i+1;j<events.length&&events[j].code===1;j++){
                const rest=events[j];
                if(rest.cut!=null&&rest.cut<piece.times[0]){ring+=rest.cut/M.fps;break;}
                ring+=piece.times[rest.tempo]/M.fps;
              }
              tone(c,e,v.params,v.next,Math.min(ring,end-v.next),true,null,false,piece);
            }
            v.next+=duration;
            if(++v.i===events.length){
              if(track.loop==null)v.next=Infinity;
              else v.i=track.loop;
            }
          }
        });
      }
      clock=setInterval(schedulePreview,25);
      schedulePreview();
    }catch(error){stopPreview();report(error);}
  }
  function refresh(){
    if(active)stopPreview();
    const shifts={};
    for(const n of numbers){
      shifts[n]=mode.value==='each'?individual[n]:mode.value==='random'?random[n]:amount;
      const row=rows.get(n);
      row.control.box.hidden=weird||mode.value!=='each';
      row.control.set(individual[n]);
      row.output.hidden=!row.control.box.hidden;
      row.output.textContent=weird?'\u00b1'+range.value:signed(shifts[n]);
    }
    plan=weird?{seed,range:+range.value}:{shifts};
    mode.hidden=weird;range.hidden=!weird;
    $('lab-global').hidden=weird||mode.value!=='same';
    $('lab-shuffle').hidden=!weird&&mode.value!=='random';
    $('lab-shift').setAttribute('aria-pressed',String(!weird));
    $('lab-weird').setAttribute('aria-pressed',String(weird));
    try{
      const changes=M.pitchPlan(engine,plan);
      trial={...engine,data:Uint8Array.from(engine.data)};
      for(const [a,,value] of changes)trial.data[a]=value;
      $('lab-apply').disabled=!changes.length;
    }catch(error){$('lab-apply').disabled=true;report(error);}
  }
  mode.value='same';range.value='2';
  $('lab-global').replaceChildren(wheel('Semitones',n=>amount=n).box);
  $('lab-songs').replaceChildren();
  for(const n of numbers){
    const linked=groups.find(g=>g.includes(n));
    individual[n]=0;
    const row=document.createElement('div');
    row.className='lab-row';
    const play=document.createElement('button'),name=document.createElement('strong'),output=document.createElement('output');
    name.textContent=title(n);
    if(linked.length>1){
      name.textContent+=document.documentElement.lang==='de'?' (verkn\u00fcpft)':' (linked)';
      name.title=linked.map(title).join(', ');
    }
    play.className='lab-play';play.setAttribute('aria-label',title(n));icon(play,false);
    play.onclick=()=>playSong(n);
    const control=wheel(title(n),value=>{for(const id of linked)individual[id]=value;});
    row.append(play,name,output,control.box);
    rows.set(n,{play,control,output});
    $('lab-songs').append(row);
  }
  $('lab-all').onclick=()=>playlist?stopPreview():playSong(numbers[0],true);
  $('lab-shift').onclick=()=>{weird=false;refresh();};
  $('lab-weird').onclick=()=>{weird=true;refresh();};
  $('lab-shuffle').onclick=()=>{shuffle();refresh();};
  mode.onchange=range.onchange=refresh;
  $('lab-cancel').onclick=()=>dialog.close();
  $('lab-apply').onclick=()=>{stopPreview();dialog.close();apply(plan);};
  dialog.onclose=stopPreview;
  shuffle();refresh();dialog.showModal();
  $('lab-songs').scrollTop=0;
}
