'use strict';

(()=>{
  const embedded=window.parent!==window&&location.search==="?trep";
  let sessionId;
  // Each tab keeps its own working copy. Store the bank bytes used by the
  // engine, since browsers clear file inputs on reload.
  const key=embedded?'trep:audio:1':'gb-asm-music:session:1';
  const zoom=$('roll-zoom').querySelector('input');
  const panes=['grid','roll-scroll','import-textarea','fx-source'];
  function saveSession(){
    if(embedded&&!sessionId)return;
    try{
      const positions=Object.fromEntries(panes.map(id=>[id,[$(id).scrollLeft,$(id).scrollTop]]));
      sessionStorage.setItem(key,JSON.stringify({
        sessionId,rom:engine&&{layout:engine.layout,bytes:Array.from(engine.data),name:$('source').textContent,romSong},
        song,channel,row,dirty,assembly:source.value,target:$('target').value,
        extension:$('extension').value,speed:$('speed').value,repeat:$('repeat').checked,
        mixer:mix.map(({enabled,level,solo})=>[enabled.checked,level.value,solo]),
        start:roll.start,piano:!$('roll').hidden,unit:$('roll-unit').value,beat:$('beat-length').value,zoom:zoom.value,scaleGuide:$('roll-scale').value,effects:effectEditor.snapshot(),
        positions,scroll:[window.scrollX,window.scrollY]
      }));
    }catch{
      storageWarning('Browser storage unavailable. Save before refreshing.');
    }
  }

  function restoreSession(){
    const saved=JSON.parse(sessionStorage.getItem(key));
    if(!saved || (embedded && (saved.sessionId!==sessionId || !saved.rom || saved.rom.bytes.some((b,i)=>engine.data[i]!==b))))return;
    const {rom}=saved;
    if(rom)loadRom(M.tables(Uint8Array.from(rom.bytes),rom.layout),rom.name,rom.romSong);
    song=saved.song;
    const once=song.huge&&engine?.huge?.[rom?.romSong-1]?.once;
    if(once)for(const track of song.tracks)track.loop=null;
    channel=saved.channel;
    row=saved.row;
    dirty=saved.dirty;
    resetUndo();
    render();
    source.value=saved.assembly;
    $('target').value=saved.target;
    $('extension').value=saved.extension;
    $('speed').value=saved.speed;
    $('repeat').checked=!!saved.repeat&&!once;
    saved.mixer.forEach(([enabled,level,solo],i)=>{
      mix[i].solo=solo??(!!saved.solo && i===channel);
      mix[i].enabled.checked=enabled||mix[i].solo;
      mix[i].level.value=level;
    });
    refreshMix();
    $('roll-scale').value=saved.scaleGuide||'';
    $('roll-unit').value=saved.unit||'beats';
    $('beat-length').value=saved.beat||30;
    syncTempo();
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

  if(embedded){
    window.restoreTrepAudio=id=>{
      if(sessionId || !id)return;
      sessionId=id;
      try{restoreSession();}catch{storageWarning('Could not restore the previous audio session.');}
    };
  }else try{restoreSession();}
  catch{storageWarning('Could not restore the previous session.');}
  window.addEventListener('pagehide',saveSession);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)saveSession();
  });
})();
