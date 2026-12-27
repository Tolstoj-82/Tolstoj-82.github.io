'use strict';
(()=>{
  const nav=document.getElementById('workspaces');
  function usesHuge({bytes,symbols}){
    const labels=new Map(symbols);
    if(labels.has('hUGE_init') && (labels.has('hUGE_dosound') || labels.has('_hUGE_dosound')))return true;
    // hUGE_init descriptor copy and fill loops. RAM addresses vary by build.
    const init=[0x2a,0xea,null,null,0x2a,0x5f,0x2a,0x57,0x1a,0xea,null,null,
      0x0e,0x12,0x11,null,null,0x2a,0x12,0x13,0x0d,0x20,0xfa,0x0e,null,
      0x21,null,null,0xaf,0x22,0x0d,0x20,0xfc];
    for(let i=bytes.indexOf(init[0]);i>=0;i=bytes.indexOf(init[0],i+1)){
      if(init.every((byte,j)=>byte===null || bytes[i+j]===byte))return true;
    }
    return false;
  }
  let file,frame,port,view='rom';
  document.addEventListener('trepromloaded',({detail})=>{
    file=detail;
    let piano=false,effects=false;
    const huge=usesHuge(detail);
    document.getElementById('audio-engine-hint').hidden=!huge;
    try{
      const engine=GBMusicEngine.tables(detail.bytes,detail.audio);
      if(huge&&!engine.huge)throw Error('Unsupported hUGE layout.');
      if(engine.huge){
        piano=true;
        document.getElementById('audio-engine-hint').hidden=true;
      }
      effects=readRomEffects(engine).length>0;
      for(let n=1;engine.index&&n<=17;n++){
        try{GBMusicEngine.songAt(engine,n);piano=true;break;}
        catch{/* A single unreadable song need not disable the entire roll. */}
      }
    }catch(error){console.info('TREP audio unavailable:',error.message);}
    nav.querySelector('[data-view="piano"]').hidden=!piano&&!effects;
    nav.hidden=!piano&&!effects;
    port?.close();
    frame?.remove();
    frame=port=null;
    const previous=detail.recovery?.view;
    show(!nav.hidden && ['piano','effects'].includes(previous) ? 'piano' : 'rom');
  });

  function openAudio(){
    frame=document.createElement('iframe');
    frame.id='trep-audio';
    frame.setAttribute('aria-label','TREP 2.1 Music Editor');
    frame.src='../music-editor/index.html?trep';
    frame.addEventListener('load',()=>{
      const pipe=new MessageChannel();
      port=pipe.port1;
      port.onmessage=applyAudio;
      frame.contentWindow.postMessage({siteLanguage:document.documentElement.lang},location.protocol==='file:'?'*':location.origin);
      frame.contentWindow.postMessage('trep-audio',location.protocol==='file:'?'*':location.origin,[pipe.port2]);
      sync();
    });
    document.body.append(frame);
  }

  const joke=document.getElementById('bamboozle');
  const sequence='arrowup arrowup arrowdown arrowdown arrowleft arrowright arrowleft arrowright b a'.split(' ');
  let keys=[],chime;
  function shortcut(key){
    if(!file||nav.hidden||joke.open||document.querySelector('dialog[open]'))return;
    keys.push(key);
    keys=keys.slice(-sequence.length);
    if(!sequence.every((v,i)=>keys[i]===v))return;
    keys=[];
    try{
      chime??=new AudioContext();
      chime.resume().catch(()=>{});
    }catch{}
    if(port)port.postMessage({prepareJoke:true});
    else bamboozle();
  }
  window.addEventListener('keydown',e=>{
    if(!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.closest('input,textarea,[contenteditable=true]'))shortcut(e.key.toLowerCase());
  });
  function ping(){
    if(!chime)return;
    const t=chime.currentTime,osc=chime.createOscillator(),gain=chime.createGain();
    osc.frequency.setValueAtTime(520,t);
    osc.frequency.exponentialRampToValueAtTime(1080,t+.09);
    gain.gain.setValueAtTime(.001,t);
    gain.gain.linearRampToValueAtTime(.12,t+.012);
    gain.gain.exponentialRampToValueAtTime(.001,t+.26);
    osc.connect(gain).connect(chime.destination);
    osc.start(t);osc.stop(t+.27);
  }
  async function bamboozle(){
    if(joke.open)return;
    const original=file,title=document.getElementById('bamboozle-title');
    joke.classList.remove('done');
    joke.returnValue='';
    title.textContent='You are being bamboozled';
    joke.oncancel=e=>{if(!joke.classList.contains('done'))e.preventDefault()};
    joke.showModal();
    await new Promise(resolve=>setTimeout(resolve,950));
    if(file!==original){joke.close();return;}
    try{
      const engine=GBMusicEngine.tables(workingBytes(),file.audio);
      const changes=GBMusicEngine.randomizePitches(engine);
      const edits=validateChanges(changes);
      if(!edits)throw Error('Some notes cannot be changed safely.');
      const prior=edits.map(([cell])=>[cell.textContent,cell.dataset.previousValue,cell.classList.contains('edited')]);
      commit(edits,'Randomized pitches across all songs',changes);
      joke.onclose=()=>{
        joke.onclose=null;
        if(joke.returnValue==='keep'||file!==original)return;
        edits.forEach(([cell],i)=>{
          const [text,prev,edited]=prior[i];
          cell.textContent=text;
          if(prev===undefined)delete cell.dataset.previousValue;
          else cell.dataset.previousValue=prev;
          cell.classList.toggle('edited',edited);
        });
        logRomEdit('Restored original pitches');
        port?.postMessage({applied:changes.map(([a,x,y])=>[a,y,x])});
      };
      title.textContent='You have been bamboozled!';
      joke.classList.add('done');
      joke.querySelector('button:last-child').focus();
      ping();
    }catch(error){
      joke.close();
      await editorDialog('Music unavailable',error.message,'OK');
    }
  }

  function validateChanges(changes){
    const edits=[];
    for(const [offset,before,after] of changes){
      if(!Number.isInteger(offset)||offset<0x4000||offset>=0x8000||
         !Number.isInteger(after)||after<0||after>255)return;
      const addr=offset.toString(16).padStart(4,'0').toUpperCase();
      const cell=document.getElementById(addr);
      if(!cell?.classList.contains('hexValueCell')||isProtectedRomAddress(addr)||
         parseInt(cell.textContent,16)!==before)return;
      edits.push([cell,after.toString(16).padStart(2,'0').toUpperCase()]);
    }
    return edits;
  }
  function commit(edits,label,changes){
    for(const [cell,value] of edits){
      cell.textContent=value;
      cell.dataset.previousValue=value;
      cell.classList.add('edited');
    }
    logRomEdit(label+' applied to ROM');
    port?.postMessage({applied:changes});
  }

  async function applyAudio({data:{changes,notice,label,exported,shortcut:key,jokeReady}}){
    if(key!==undefined){shortcut(key);return;}
    if(jokeReady!==undefined){
      if(jokeReady)bamboozle();
      else editorDialog('Music Editor','Apply or discard pending changes and close open dialogs first.','OK');
      return;
    }
    if(exported){
      addToLog(label+' exported as "'+exported+'"');
      return;
    }
    if(!Array.isArray(changes)||!changes.length)return;
    const edits=validateChanges(changes);
    if(!edits){port.postMessage({error:'ROM data changed. Reopen this workspace to reload the bank.'});return;}
    const sender=port;
    if(!await editorDialog('Apply audio changes?',label+' will change '+edits.length+
      (edits.length===1?' byte':' bytes')+' in the working ROM. '+notice,'Apply to ROM') || port!==sender){
      sender.postMessage({cancelled:true});
      return;
    }
    commit(edits,label,changes);
  }

  function workingBytes(){
    // Read the working bank, including any unsaved changes in the hex editor.
    const bytes=file.bytes.slice(0,32768);
    const rows=document.getElementById('hexViewer').rows;
    for(let i=0x4000;i<bytes.length;i++){
      const cell=rows[1+(i>>4)].cells[1+(i&15)];
      const value=parseInt(cell.textContent,16);
      if(Number.isFinite(value))bytes[i]=value;
    }
    return bytes;
  }
  function sync(){
    if(!port)return;
    if(view==='rom'){port.postMessage({view});return;}
    const bytes=workingBytes();
    port.postMessage({view,bytes,name:file.filename,layout:file.audio,sessionId:file.sessionId},[bytes.buffer]);
  }

  function show(next){
    const wasRom=view==='rom';
    view=next;
    const audio=view!=='rom';
    document.body.classList.toggle('audio-open',audio);
    for(const button of nav.children)button.setAttribute('aria-pressed',String(button.dataset.view===view));
    if(audio&&!frame)openAudio();
    if(frame)frame.hidden=!audio;
    if(!wasRom&&audio)port?.postMessage({view});
    else sync();
  }
  nav.addEventListener('click',event=>{
    const next=event.target.closest('button[data-view]')?.dataset.view;
    if(next&&next!==view)show(next);
  });
})();
