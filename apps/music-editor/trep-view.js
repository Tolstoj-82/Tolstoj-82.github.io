'use strict';

if(window.parent!==window&&location.search==='?trep'){
  const style=document.createElement('link');
  style.rel='stylesheet';
  style.href='trep-view.css?v=2';
  document.head.append(style);
  document.title='TREP 2.0';
  const main=document.querySelector('main');
  const status=$('status');
  main.prepend(status);
  const transport=document.querySelector('.transport');
  $('save').textContent='Export song';
  $('fx-save').textContent='Export effect';
  transport.prepend($('song'));
  transport.append($('save'));
  const sound=document.createElement('button');
  sound.textContent='Channel sound';
  sound.onclick=()=>openSound(channel);
  const enabled=document.createElement('input'),level=document.createElement('input');
  enabled.type='checkbox';
  level.type='range';
  level.setAttribute('aria-label','Channel volume');
  const label=document.createElement('label');
  label.append(enabled,' Enabled');
  $('roll-channel').after(sound,label,level);
  function mixer(){
    sound.hidden=channel===3;
    enabled.checked=mix[channel].enabled.checked;
    level.value=mix[channel].level.value;
  }
  enabled.onchange=level.oninput=()=>{
    mix[channel].enabled.checked=enabled.checked;
    mix[channel].level.value=level.value;
    mix[channel].level.oninput();
  };
  $('roll-channel').addEventListener('change',mixer);
  $('song').addEventListener('change',mixer);

  let bank=null,port;
  for(const id of ['save','fx-save']){
    const apply=document.createElement('button');
    apply.textContent='Apply to ROM';
    apply.onclick=()=>{
      try{
        const {changes,repeated}=trepAudioPatch(id==='fx-save');
        if(!changes.length){message('No changes to apply.');return;}
        const notice=repeated?'This also updates '+repeated+' linked notes.':'Shared data can affect other uses of the same sound.';
        port.postMessage({changes,notice});
      }catch(error){report(error);}
    };
    $(id).before(apply);
  }
  function show({data:{bytes,name,view,layout,error,applied,sessionId}}){
    if(error){message(error,true);return;}
    if(applied){
      for(const [addr,,value] of applied)bank[addr]=value;
      if(!$("music-workspace").hidden)replace(M.songAt(engine,romSong),channel,false);
      message("Applied to the working ROM.");return;
    }
    stop();
    if(view==='rom')return;
    if(bytes&&(!bank||bytes.some((v,i)=>v!==bank[i]))){
      if(!bank||confirm('Reload changed ROM audio data? This replaces the current audio edits.')){
        try{
          const next=M.tables(bytes,layout);
          loadRom(next,name,romSong||1);
          replace(romSong?M.songAt(engine,romSong):M.empty());
          bank=bytes;
          message(romSong?'':'No compatible songs. Sound effects loaded.');
        }catch(error){
          message(error.message,true);
          document.body.hidden=false;
          $('music-workspace').hidden=$('effects').hidden=true;
          return;
        }
      }
    }
    document.body.hidden=false;
    if(!bank)return;
    window.restoreTrepAudio(sessionId);
    if(view==='effects')$('fx-mode').click();
    else{
      $('music-mode').click();
      if($('roll').hidden)$('roll-view').click();
      mixer();
    }
  }
  window.addEventListener('message',function connect(event){
    if(event.source!==parent||(location.protocol!=='file:'&&event.origin!==location.origin)||event.data!=='trep-audio'||!event.ports[0])return;
    window.removeEventListener('message',connect);
    port=event.ports[0];port.onmessage=show;
  });
}
