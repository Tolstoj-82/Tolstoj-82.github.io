'use strict';

if(window.parent!==window&&location.search==='?trep'){
  const style=document.createElement('link');
  style.rel='stylesheet';
  style.href='trep-view.css?v=8';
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
  const level=document.createElement('input');
  level.type='range';
  level.setAttribute('aria-label','Channel volume');
  $('roll-view').after(sound,level);
  function mixer(){
    sound.hidden=channel===3;
    level.value=mix[channel].level.value;
  }
  level.oninput=()=>{
    mix[channel].level.value=level.value;
    refreshMix();
  };
  $('channel-strip').addEventListener('mixchange',mixer);

  let bank=null,port;
  function audioLabel(fx){
    const select=$(fx?'fx-preset':'song');
    return (fx?'Sound effect':'Piano roll')+' "'+select.selectedOptions[0].text+'"';
  }
  window.addEventListener('assemblydownload',event=>{
    port?.postMessage({exported:event.detail,label:audioLabel(event.detail.startsWith('PlayEffect'))});
  });
  let pendingApply;
  function applyChanges(fx){
    if(pendingApply)return false;
    const {changes,repeated}=trepAudioPatch(fx);
    if(!changes.length){message('No changes to apply.');return true;}
    const notice=repeated?'This also updates '+repeated+' linked notes.':'Shared data can affect other uses of the same sound.';
    return new Promise(resolve=>{
      port.postMessage({changes,notice,label:audioLabel(fx)});
      pendingApply={resolve,fx};
    });
  }
  window.applyTrepSong=()=>applyChanges(false);
  for(const id of ['save','fx-save']){
    const apply=document.createElement('button');
    apply.className='apply-rom';
    apply.title='Apply to ROM';
    apply.setAttribute('aria-label',apply.title);
    apply.append(dialogIcon('M4 3h13l3 3v15H4zM8 3v7h8V3M8 21v-7h8v7M13 5v3'));
    function highlight(pending){
      apply.classList.toggle('has-changes',pending);
      apply.title=pending?'Apply changes to ROM':'Apply to ROM';
      apply.setAttribute('aria-description',pending?'Unapplied changes':'No unapplied changes');
    }
    if(id==='fx-save')$(id).addEventListener('effectrender',e=>highlight(e.detail));
    else $(id).addEventListener('songrender',()=>{
      highlight(Boolean(engine&&romSong&&checkpoint.data!==JSON.stringify(M.songAt(engine,romSong))));
    });
    apply.onclick=async()=>{
      try{await applyChanges(id==='fx-save');}catch(error){report(error);}
    };
    $(id).before(apply);
  }
  async function show({data:{bytes,name,view,layout,error,applied,cancelled,sessionId}}){
    if(error||cancelled){
      pendingApply?.resolve(false);
      pendingApply=null;
      if(error)message(error,true);
      return;
    }
    if(applied){
      for(const [addr,,value] of applied)bank[addr]=engine.data[addr]=value;
      if(pendingApply?.fx)effectEditor.markApplied();
      else replace(M.songAt(engine,romSong),channel,false);
      pendingApply?.resolve(true);
      pendingApply=null;
      message("Applied to the working ROM.");return;
    }
    stop();
    if(view==='rom')return;
    if(bytes&&(!bank||bytes.some((v,i)=>v!==bank[i]))){
      if(!bank||await editorDialog('Reload ROM audio?', 'The ROM has changed. Reloading will replace your current audio edits.', 'Reload')){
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
