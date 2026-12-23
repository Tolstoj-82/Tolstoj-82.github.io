'use strict';
const effectEditor=(()=>{
  const channel=$('fx-channel'), wave=$('fx-wave'), picker=$('fx-preset');
  const defaults={frames:8,pitch:1750,width:2,volume:11,rise:0,pace:2,sweep:0,down:0,shift:0,clock:4,short:0,divider:3,level:1};
  const library=[
    ['Pickup',0,{pitch:1848,frames:4},{pitch:1915,frames:10}],
    ['Jump',0,{pitch:1300,sweep:2,shift:5,frames:12}],
    ['Drop',0,{pitch:1850,sweep:2,down:1,shift:4,frames:16}],
    ['Confirm',1,{width:1,frames:3},{width:1,pitch:1850,frames:6}],
    ['Arpeggio',2,...[1547,1650,1714,1798].map(pitch=>({pitch,frames:4}))],
    ['Kick',3,{clock:6,divider:6,frames:10,pace:1}],
    ['Snare',3,{clock:3,frames:3},{clock:4,volume:7,pace:1}],
    ['Hi-hat',3,{clock:1,divider:2,short:1,volume:6,pace:1,frames:5}],
    ['Explosion',3,{clock:4,frames:6},{clock:6,pace:3,frames:30}]
  ];
  let steps,index;
  const drafts=new Map();
  let selected;
  const dialog=$('fx-dialog');
  function mode(open){
    if(!open){dialog.close();return;}
    if(dialog.open || $('fx-mode').hidden)return;
    stop();
    $('fx-code').open=false;
    $('fx-status').textContent='';
    dialog.showModal();
    dialog.scrollTop=0;
  }
  $('fx-close').onclick=()=>mode(false);
  $('fx-mode').onclick=()=>mode(true);
  dialog.addEventListener('close',()=>stop());
  $('fx-code').ontoggle=()=>{
    if($('fx-code').open)$('fx-code').scrollIntoView({block:'nearest'});
  };
  const builtInCount=library.length;
  function group(label,entries,offset=0){
    const group=document.createElement('optgroup');
    group.label=label;
    for(const [name] of entries)group.append(new Option(name,offset+group.children.length));
    picker.append(group);
  }
  group('Built-in presets',library);
  function loadRom(engine,filename){
    const entries=readRomEffects(engine,Math.floor(performance.now()*16384/1000));
    if(window.applyTrepSong)$('fx-mode').hidden=!entries.length;
    library.splice(builtInCount,Infinity,...entries);
    for(const id of drafts.keys())if(id>=builtInCount)drafts.delete(id);
    picker.replaceChildren();
    // Values are stable draft IDs, independent of the order in the menu.
    if(entries.length)group(filename,entries,builtInCount);
    group('Built-in presets',library.slice(0,builtInCount));
    if(!entries.length){
      const missing=new Option('No compatible effects in '+filename);
      missing.disabled=true;
      picker.append(missing);
    }
    search.value='';
    picker.selectedIndex=0;
    browse();
    picker.onchange();
  }
  const search=$('fx-search'),bank=$('fx-library');
  function browse(){
    bank.replaceChildren();
    const query=search.value.toLowerCase().trim();
    for(const group of picker.querySelectorAll('optgroup')){
      const matches=Array.from(group.children).filter(o=>o.text.toLowerCase().includes(query));
      if(!matches.length)continue;
      const heading=document.createElement('strong');
      heading.textContent=group.label;
      bank.append(heading);
      for(const option of matches){
        const button=document.createElement('button');
        button.textContent=option.text;
        button.dataset.effect=option.value;
        button.setAttribute('aria-pressed',option.selected);
        button.onclick=()=>{
          picker.value=option.value;
          picker.onchange();
          $('fx-play').click();
        };
        bank.append(button);
      }
    }
    if(!bank.childElementCount)bank.textContent='No matching effects';
    if(picker.lastElementChild?.disabled)bank.prepend(picker.lastElementChild.text);
  }
  search.oninput=browse;

  function waveOptions(){
    wave.options.length=3;
    if(steps.some(s=>s.waveAddr))wave.add(new Option('Original waveform',3));
  }
  picker.onchange=()=>{
    stop();
    selected=Number(picker.value);
    $('fx-name').textContent=picker.selectedOptions[0].text;
    for(const button of bank.querySelectorAll('button'))button.setAttribute('aria-pressed',button.dataset.effect===picker.value);
    if(drafts.has(selected)){
      const draft=drafts.get(selected);
      steps=draft.steps;
      index=0;
      channel.selectedIndex=draft.channel;
      waveOptions();
      wave.selectedIndex=draft.wave;
      renderSteps();
      return;
    }
    const [,c,...rows]=library[selected];
    channel.selectedIndex=c;
    wave.selectedIndex=index=0;
    steps=rows.map(row=>({...defaults,...row}));
    waveOptions();
    if(steps.some(s=>s.waveAddr))wave.selectedIndex=3;
    renderSteps();
  };
  let animation,preview;
  function endPreview(){
    if(!preview)return;
    cancelAnimationFrame(animation);
    const {channelIndex,scrollTop}=preview;
    preview=null;
    channel.selectedIndex=channelIndex;
    stepBar.querySelector('.playing')?.classList.remove('playing');
    stepBar.scrollTop=scrollTop;
    showParameters(index);
  }
  $('fx-play').addEventListener('playbackstop',endPreview);
  const stepBar=$('fx-steps');
  function highlightSteps(start){
    preview={channelIndex:channel.selectedIndex,scrollTop:stepBar.scrollTop};
    $('fx-controls').inert=channel.inert=wave.inert=true;
    let elapsed=0;
    const ends=steps.map(s=>elapsed+=s.frames);
    function tick(){
      const frame=(context.currentTime-start)*M.fps;
      const active=frame<0||!sources.size?-1:ends.findIndex(end=>frame<end);
      const old=stepBar.querySelector('.playing'),next=stepBar.children[active];
      if(old!==next){
        old?.classList.remove('playing');
        if(next){
          next.classList.add('playing');
          showParameters(active);
          const rect=next.getBoundingClientRect(),box=stepBar.getBoundingClientRect();
          if(rect.bottom>box.bottom)stepBar.scrollTop+=rect.bottom-box.bottom;
          else if(rect.top<box.top)stepBar.scrollTop+=rect.top-box.top;
        }
      }
      if(frame<elapsed&&sources.size)animation=requestAnimationFrame(tick);
      else endPreview();
    }
    tick();
  }
  function renderSteps(){
    $('fx-add').disabled=steps.length>=64;
    $('fx-remove').disabled=steps.length===1;
    $('fx-steps').replaceChildren(...steps.map((step,i)=>{
      const b=document.createElement('button');
      b.textContent=String(i+1);
      const length=document.createElement('small');
      length.textContent=step.frames+' fr';
      b.append(length);
      b.setAttribute('aria-label','Step '+(i+1));
      b.setAttribute('aria-pressed',i===index);
      b.onclick=()=>{stop();index=i;renderSteps();};
      return b;
    }));
    showParameters(index);
    compile();
  }

  // Playback only changes the display. Keep the edit selection and draft intact.
  function showParameters(position){
    const row=steps[position],fields=$('fx-controls');
    const c=row.channel??preview?.channelIndex??channel.selectedIndex;
    $('step-position').textContent='Step '+(position+1)+' of '+steps.length;
    channel.selectedIndex=c;
    $('fx-wave-label').hidden=c!==2;
    fields.inert=channel.inert=wave.inert=!!preview;
    fields.replaceChildren();
    function field(key,label,values,min=0){
      const wrap=document.createElement('label');
      wrap.textContent=label;
      const select=Array.isArray(values);
      const input=document.createElement(select?'select':'input');
      if(select)values.forEach((value,i)=>input.add(new Option(value,i)));
      else {input.type='number';input.min=min;input.max=values;}
      input.value=row[key];
      input.oninput=()=>{
        if(input.value!=='' && input.validity.valid){
          row[key]=Number(input.value);
          if(key==='frames')stepBar.children[index].querySelector('small').textContent=row.frames+' fr';
          compile();
        }
      };
      input.onblur=()=>input.value=row[key];
      wrap.append(input);fields.append(wrap);
    }
    function slider(label,min,max,value,update,format=String){
      const wrap=document.createElement('label'),out=document.createElement('output');
      wrap.className='fx-slider';
      const input=document.createElement('input');
      input.type='range';input.min=min;input.max=max;input.value=value;
      input.setAttribute('aria-label',label);
      out.value=format(value);
      input.oninput=()=>{
        const n=Number(input.value);
        out.value=format(n);
        update(n);compile();
      };
      wrap.append(label,out,input);fields.append(wrap);
    }
    field('frames','Frames',255,1);
    if(row.timed)field('length','Length timer',c===2?255:63);
    if(c!==3)field('pitch','Pitch (0 to 2047)',2047);
    if(c<2){
      const group=document.createElement('div');
      group.id='fx-duty';
      group.setAttribute('role','group');
      group.setAttribute('aria-label','Duty cycle');
      populateDuty(group);
      function mark(){
        Array.from(group.children).forEach((button,i)=>button.setAttribute('aria-pressed',i===row.width));
      }
      mark();
      group.onclick=e=>{
        const button=e.target.closest('button');
        if(!button)return;
        row.width=Array.from(group.children).indexOf(button);
        mark();compile();
      };
      fields.append(group);
    }
    if(c===2)field('level','Volume',['Off','100%','50%','25%']);
    else{
      slider('Initial volume',0,15,row.volume,n=>row.volume=n,n=>n+' / 15');
      slider('Volume sweep',-7,7,row.pace?(row.rise?1:-1)*(8-row.pace):0,n=>{
        row.rise=Number(n>0);row.pace=n?8-Math.abs(n):0;
      },n=>n>0?'Fade in +'+n:n<0?'Fade out '+n:'Steady');
    }
    if(c===0){
      slider('Pitch sweep',0,7,row.sweep,n=>row.sweep=n,n=>n||'Off');
      field('down','Direction',['Up','Down']);
      slider('Sweep shift',0,7,row.shift,n=>row.shift=n);
    }
    if(c===3){
      slider('Clock shift',0,13,row.clock,n=>row.clock=n);
      field('divider','Clock divider',['0.5',1,2,3,4,5,6,7]);
      field('short','Noise pattern',['Long','Short']);
    }
    drawStep(row,c);
  }
  channel.onchange=()=>{
    const row=steps[index];
    if(row.channel!==undefined)row.channel=channel.selectedIndex;
    for(const s of row.channel===undefined?steps:[row]){s.timed=false;delete s.delta;}
    renderSteps();
  };
  wave.onchange=()=>compile();
  $('fx-add').onclick=()=>{
    stop();steps.splice(index+1,0,{...steps[index]});index++;renderSteps();
  };
  $('fx-remove').onclick=()=>{stop();steps.splice(index,1);index=Math.max(0,index-1);renderSteps();};
  function sample(i){
    return [Math.min(i,31-i),i>>1,i<16?15:0][wave.selectedIndex];
  }
  function effectSignature(draft){
    // Multi-channel effects change the channel picker when a different step is selected.
    return JSON.stringify([draft.wave,draft.steps.map(step=>({...step,channel:step.channel??draft.channel}))]);
  }
  function waveData(){
    const addr=steps.find(s=>s.waveAddr)?.waveAddr;
    return wave.selectedIndex===3?engine.data.slice(addr,addr+16):Array.from({length:16},(_,i)=>sample(i*2)*16+sample(i*2+1));
  }
  function drawStep(row,c,data){
    drawSound(c,[row.volume*16+row.rise*8+row.pace,0,row.level*32],row,c===2?data??waveData():null);
  }
  function compile(play=false){
    let c=channel.selectedIndex;
    const data=waveData();
    drawStep(steps[index],c,data);
    const long=steps.reduce((n,s)=>n+s.frames,0)>255;
    const checks=['; '+(long?'BC':'A')+' = elapsed frames, starting at zero','SECTION "PlayEffect", ROM0','PlayEffect:'], code=[];
    function dispatch(at,label){
      if(long)checks.push('    ld a, b','    cp '+(at>>8),'    jr nz, .skip'+label,'    ld a, c');
      checks.push('    cp '+(at&255),'    jp z, .'+label);
      if(long)checks.push('.skip'+label+':');
    }
    let frame=0;
    function write(address,value){
      code.push('    ld a, '+M.hex(value),'    ldh ['+M.hex(0xff00+address,4)+'], a');
    }
    for(const [i,s] of steps.entries()){
      const env=s.volume*16+s.rise*8+s.pace, poly=s.clock*16+s.short*8+s.divider;
      dispatch(frame,'step'+i);
      code.push('.step'+i+':');
      const previous=c;
      c=s.channel??channel.selectedIndex;
      if(i&&previous!==c)write([18,23,26,33][previous],0);
      if(c===0)write(16,s.sweep*16+s.down*8+s.shift);
      if(c===2){
        write(26,0);
        data.forEach((byte,k)=>write(48+k,byte));
        write(26,128);
        if(s.timed)write(27,s.length);
        write(28,s.level*32);
      }else{
        if(c<2||s.timed)write(17+5*c,(c<2?s.width*64:0)+(s.timed?s.length:0));
        write(18+5*c,env);
      }
      write(19+5*c,c===3?poly:s.pitch&255);
      write(20+5*c,128+(s.timed?64:0)+(c===3?0:s.pitch>>8));
      code.push('    ret');
      if(c===2&&s.delta){
        for(let j=1;j<Math.min(s.frames,s.delta.length);j++){
          if(s.delta[j]===s.delta[j-1])continue;
          const label='pitch'+i+'_'+j;
          dispatch(frame+j,label);
          code.push('.'+label+':');
          write(29,(s.pitch+s.delta[j])&255);
          code.push('    ret');
        }
      }
      if(play && s.frames>0){
        const fx={...s,wave:data,frequency:131072/(2048-s.pitch),direction:s.down?-1:1,env,poly};
        tone(c,{code:6},[env,0,c===2?s.level*32:s.width*64],play+frame/M.fps,s.frames/M.fps,true,fx);
      }
      frame+=s.frames;
    }
    checks.splice(1,0,'; Include frame '+frame+' to stop playback');
    dispatch(frame,'stop');
    checks.push('    ret','.stop:');
    code.unshift('    xor a','    ldh ['+M.hex(0xff00+[18,23,26,33][c],4)+'], a','    ret');
    const draft={steps,channel:channel.selectedIndex,wave:wave.selectedIndex};
    const signature=effectSignature(draft);
    draft.baseline=drafts.get(selected)?.baseline??signature;
    drafts.set(selected,draft);
    $('fx-save').dispatchEvent(new CustomEvent('effectrender',{detail:signature!==draft.baseline}));
    $('fx-duration').textContent='Stop at frame '+frame+' ('+Math.round(frame*1000/M.fps)+' ms)';
    const source=checks.concat(code).join('\n')+'\n';
    const output=$('fx-source');
    if(output.textContent!==source)output.innerHTML=highlightAssemblySource(source);
  }
  $('fx-play').onclick=()=>{
    if(sources.size || preview){stop();return;}
    audio();const start=context.currentTime+.03;compile(start);highlightSteps(start);updateTransport();
  };
  $('fx-source').onkeydown=event=>{
    if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='a'){
      event.preventDefault();
      window.getSelection().selectAllChildren(event.currentTarget);
    }
  };
  $('fx-save').onclick=()=>downloadAssembly('PlayEffect',$('fx-source').textContent);
  browse();
  picker.onchange();
  return {
    loadRom,
    markApplied(){
      const draft=drafts.get(selected);
      draft.baseline=effectSignature(draft);
      $('fx-save').dispatchEvent(new CustomEvent('effectrender',{detail:false}));
    },
    romIndex:()=>selected-builtInCount,
    snapshot:()=>({version:3,drafts:[...drafts],selected,index,active:dialog.open}),
    restore(saved){
      // Combine drafts from sessions saved before the two phases shared a preset.
      if(!saved.version&&library.length>builtInCount){
        const clear=library.findIndex(([name])=>name==='Clear four lines');
        const finish=library.length-1;
        const old=new Map(saved.drafts);
        const first=old.get(clear),last=old.get(finish);
        saved.drafts=saved.drafts.filter(([id])=>![clear,finish,finish+1].includes(id));
        if(old.has(finish+1))saved.drafts.push([finish,old.get(finish+1)]);
        if(first||last){
          const rows=library[clear].slice(2);
          const phase=(draft,c)=>draft?draft.steps.map(s=>({...s,channel:draft.channel})):
            rows.filter(s=>s.channel===c).map(s=>({...defaults,...s}));
          const intro=phase(first,0);
          saved.drafts.push([clear,{steps:intro.concat(phase(last,2)),channel:0,wave:last?.wave??3}]);
          if(saved.selected===finish){saved.selected=clear;saved.index+=intro.length;}
        }
        if(saved.selected===finish+1)saved.selected=finish;
      }
      for(const [id,draft] of saved.drafts){
        if(saved.version!==3&&library[id]?.[0]==='Game over'&&draft.steps[0]?.delta)
          draft.steps[0].delta=library[id][2].delta;
        drafts.set(id,draft);
      }
      picker.value=String(saved.selected);
      picker.onchange();
      index=saved.index;
      renderSteps();
      mode(saved.active);
    }
  };
})();
