'use strict';
(()=>{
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
  function mode(fx){
    stop();
    $('effects').hidden=!fx;
    $('music-workspace').hidden=fx;
    $('music-mode').setAttribute('aria-pressed',!fx);
    $('fx-mode').setAttribute('aria-pressed',fx);
    for(const id of ['new','load','song','save'])$(id).hidden=fx;
  }
  $('music-mode').onclick=()=>mode(false);
  $('fx-mode').onclick=()=>mode(true);
  library.forEach(([name],i)=>picker.add(new Option(name,i)));
  picker.onchange=()=>{
    stop();
    selected=picker.selectedIndex;
    if(drafts.has(selected)){
      const draft=drafts.get(selected);
      steps=draft.steps;
      index=0;
      channel.selectedIndex=draft.channel;
      wave.selectedIndex=draft.wave;
      renderSteps();
      return;
    }
    const [,c,...rows]=library[selected];
    channel.selectedIndex=c;
    wave.selectedIndex=index=0;
    steps=rows.map(row=>({...defaults,...row}));
    renderSteps();
  };
  function renderSteps(){
    const c=channel.selectedIndex, row=steps[index], fields=$('fx-controls');
    $('fx-wave-label').hidden=c!==2;
    $('fx-add').disabled=steps.length>=8;
    $('fx-remove').disabled=steps.length===1;
    $('fx-steps').replaceChildren(...steps.map((step,i)=>{
      const b=document.createElement('button');
      b.textContent=String(i+1);
      b.setAttribute('aria-pressed',i===index);
      b.onclick=()=>{index=i;renderSteps();};
      return b;
    }));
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
          compile();
        }
      };
      input.onblur=()=>input.value=row[key];
      wrap.append(input);fields.append(wrap);
    }
    field('frames','Frames',31,1);
    if(c!==3)field('pitch','Pitch (0 to 2047)',2047);
    if(c<2)field('width','Duty',['12.5%','25%','50%','75%']);
    if(c===2)field('level','Volume',['Off','100%','50%','25%']);
    else{
      field('volume','Starting volume',15);
      field('rise','Envelope',['Fade out','Fade in']);
      field('pace','Envelope pace (0 holds)',7);
    }
    if(c===0){
      field('sweep','Sweep pace (0 stops)',7);
      field('down','Direction',['Up','Down']);
      field('shift','Sweep shift',7);
    }
    if(c===3){
      field('clock','Clock shift',13);
      field('divider','Clock divider',['0.5',1,2,3,4,5,6,7]);
      field('short','Noise pattern',['Long','Short']);
    }
    compile();
  }
  channel.onchange=renderSteps;
  wave.onchange=()=>compile();
  $('fx-add').onclick=()=>{
    steps.splice(index+1,0,{...steps[index]});index++;renderSteps();
  };
  $('fx-remove').onclick=()=>{steps.splice(index,1);index=Math.max(0,index-1);renderSteps();};
  function sample(i){
    return [Math.min(i,31-i),i>>1,i<16?15:0][wave.selectedIndex];
  }
  function compile(play=false){
    const c=channel.selectedIndex;
    const data=Array.from({length:16},(_,i)=>sample(i*2)*16+sample(i*2+1));
    const checks=['; A = elapsed frames, starting at zero','SECTION "PlayEffect", ROM0','PlayEffect:'], code=[];
    let frame=0;
    function write(address,value){
      code.push('    ld a, '+M.hex(value),'    ldh ['+M.hex(0xff00+address,4)+'], a');
    }
    for(const [i,s] of steps.entries()){
      const env=s.volume*16+s.rise*8+s.pace, poly=s.clock*16+s.short*8+s.divider;
      checks.push('    cp '+frame,'    jp z, .step'+i);
      code.push('.step'+i+':');
      if(c===0)write(16,s.sweep*16+s.down*8+s.shift);
      if(c===2){
        write(26,0);
        data.forEach((byte,k)=>write(48+k,byte));
        write(26,128);
        write(28,s.level*32);
      }else{
        if(c<2)write(17+5*c,s.width*64);
        write(18+5*c,env);
      }
      write(19+5*c,c===3?poly:s.pitch&255);
      write(20+5*c,128+(c===3?0:s.pitch>>8));
      code.push('    ret');
      if(play){
        const fx={...s,wave:data,frequency:131072/(2048-s.pitch),direction:s.down?-1:1,env,poly};
        tone(c,{code:6},[env,0,c===2?s.level*32:s.width*64],play+frame/M.fps,s.frames/M.fps,true,fx);
      }
      frame+=s.frames;
    }
    checks.splice(1,0,'; Include frame '+frame+' to stop playback');
    checks.push('    cp '+frame,'    ret nz');
    code.unshift('    xor a','    ldh ['+M.hex(0xff00+[18,23,26,33][c],4)+'], a','    ret');
    drafts.set(selected,{steps,channel:c,wave:wave.selectedIndex});
    $('fx-duration').textContent='Stop at frame '+frame+' ('+Math.round(frame*1000/M.fps)+' ms)';
    $('fx-source').value=checks.concat(code).join('\n')+'\n';
  }
  $('fx-play').onclick=()=>{
    if(sources.size){stop();return;}
    audio();compile(context.currentTime+.03);updateTransport();
  };
  $('fx-save').onclick=()=>downloadAssembly('PlayEffect',$('fx-source').value);
  picker.onchange();
})();
