'use strict';

(()=>{
  if(window.parent!==window&&location.search==="?trep")return;
  // Each tab keeps its own working copy. Store the bank bytes used by the
  // engine, since browsers clear file inputs on reload.
  const key='gb-asm-music:session:1';
  const zoom=$('roll-zoom').querySelector('input');
  const panes=['grid','roll-scroll','import-textarea','fx-source'];
  function saveSession(){
    try{
      const positions=Object.fromEntries(panes.map(id=>[id,[$(id).scrollLeft,$(id).scrollTop]]));
      sessionStorage.setItem(key,JSON.stringify({
        rom:engine&&{layout:engine.layout,bytes:Array.from(engine.data),name:$('source').textContent,romSong},
        song,channel,row,dirty,assembly:source.value,target:$('target').value,
        extension:$('extension').value,speed:$('speed').value,repeat:$('repeat').checked,
        mixer:mix.map(({enabled,level})=>[enabled.checked,level.value]),
        start:roll.start,piano:!$('roll').hidden,zoom:zoom.value,effects:effectEditor.snapshot(),
        positions,scroll:[window.scrollX,window.scrollY]
      }));
    }catch{
      message('Browser storage unavailable. Save before refreshing.',true);
    }
  }

  function restoreSession(){
    const saved=JSON.parse(sessionStorage.getItem(key));
    if(!saved)return;
    const {rom}=saved;
    if(rom)loadRom(M.tables(Uint8Array.from(rom.bytes),rom.layout),rom.name,rom.romSong);
    song=saved.song;
    channel=saved.channel;
    row=saved.row;
    dirty=saved.dirty;
    render();
    source.value=saved.assembly;
    $('target').value=saved.target;
    $('extension').value=saved.extension;
    $('speed').value=saved.speed;
    $('repeat').checked=saved.repeat;
    saved.mixer.forEach(([enabled,level],i)=>{
      mix[i].enabled.checked=enabled;
      mix[i].level.value=level;
    });
    zoom.value=saved.zoom;
    zoom.dispatchEvent(new Event('input'));
    roll.seek(saved.start??0);
    if(saved.piano)$('roll-view').click();
    effectEditor.restore(saved.effects);
    const position=()=>{
      for(const id of panes)$(id).scrollTo(...saved.positions[id]);
      window.scrollTo(...saved.scroll);
    };
    position();
    document.fonts.ready.then(position);
  }

  try{restoreSession();}
  catch{message('Could not restore the previous session.',true);}
  window.addEventListener('pagehide',saveSession);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)saveSession();
  });
})();
