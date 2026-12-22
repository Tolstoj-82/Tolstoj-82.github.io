'use strict';

(()=>{
  const filesKey='trep:files:1', stateKey='trep:state:1';
  const byId=id=>document.getElementById(id);
  const fields=['patchRomName','searchInput','searchAddressInput','ggCode'];
  const table=document.querySelector('.table-wrapper');
  let closing=false;
  history.scrollRestoration='manual';

  function encode(file){
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve([file.name,reader.result.split(',')[1]]);
      reader.onerror=reject;
      reader.readAsDataURL(file);
    });
  }

  function restoreView(state){
    for(const [offset] of state.changes){
      const cell=byId('hexViewer').rows[1+(offset>>4)]?.cells[1+(offset&15)];
      cell?.classList.add('edited');
    }
    for(const id of fields)byId(id).value=state.fields[id];
    if(state.expanded)document.querySelector('.accordion').click();
    if(state.sidebar)byId('openModalButton').click();
    const tab=Array.from(document.querySelectorAll('.tab')).find(el=>el.dataset.tab===state.tab);
    if(tab&&!tab.hidden)tab.click();
    const position=()=>{
      table.scrollTo(...state.table);
      byId(state.tab)?.scrollTo(0,state.sidebarTop);
      window.scrollTo(...state.page);
    };
    position();
    document.fonts.ready.then(()=>requestAnimationFrame(position));
  }

  document.addEventListener('trepromloaded',async({detail})=>{
    const {recovery,selectedFiles,bytes}=detail;
    const id=detail.sessionId=recovery?.id || crypto.getRandomValues(new Uint32Array(4)).join("-");
    try{
      const original=bytes.slice();
      if(recovery){
        for(const [offset,,before] of recovery.changes)original[offset]=before;
        if(recovery.changes.length)enableDownload();
        restoreView(recovery);
      }else{
        sessionStorage.removeItem(stateKey);
        sessionStorage.removeItem(filesKey);
        sessionStorage.removeItem('trep:audio:1');
        const files=await Promise.all(selectedFiles.map(encode));
        sessionStorage.setItem(filesKey,JSON.stringify({id,files}));
      }

      function save(){
        if(closing)return;
        try{
          const changes=[];
          const rows=byId('hexViewer').rows;
          for(let i=1;i<rows.length;i++){
            const cells=rows[i].cells;
            for(let j=1;j<=16;j++){
              const offset=(i-1)*16+j-1;
              const value=parseInt(cells[j].textContent,16);
              if(value!==original[offset] && value>=0 && value<=255)changes.push([offset,value,original[offset]]);
            }
          }
          const tab=document.querySelector('.tab.active')?.dataset.tab || 'tab1';
          const state={
            id,changes,history:romHistory,tab,sidebarTop:byId(tab).scrollTop,
            sidebar:byId('openModalButton').getAttribute('aria-expanded')==='true',
            expanded:document.querySelector('.accordion').classList.contains('active'),
            fields:Object.fromEntries(fields.map(key=>[key,byId(key).value])),
            view:document.querySelector('#workspaces [aria-pressed=true]')?.dataset.view,
            page:[scrollX,scrollY],table:[table.scrollLeft,table.scrollTop]
          };
          try{
            sessionStorage.setItem(stateKey,JSON.stringify(state));
          }catch{
            // Preserve ROM changes first if a long history exceeds the tab quota.
            state.history=romHistory.map(({text})=>({text}));
            try{sessionStorage.setItem(stateKey,JSON.stringify(state));}
            catch{delete state.history;sessionStorage.setItem(stateKey,JSON.stringify(state));}
          }
        }catch{byId('session-warning').hidden=false;}
      }
      window.addEventListener('pagehide',save);
      document.addEventListener('visibilitychange',()=>{if(document.hidden)save();});
    }catch{byId('session-warning').hidden=false;}
  });

  byId('close-rom').onclick=async()=>{
    if(!await editorDialog('Close this ROM?', 'Unsaved changes will be discarded.', 'Close ROM'))return;
    closing=true;
    try{
      for(const key of [stateKey,filesKey,'trep:audio:1'])sessionStorage.removeItem(key);
    }finally{location.reload();}
  };

  window.addEventListener('DOMContentLoaded',async()=>{
    try{
      if(performance.getEntriesByType('navigation')[0]?.type!=='reload'){
        sessionStorage.removeItem(stateKey);
        sessionStorage.removeItem(filesKey);
        return;
      }
      const state=JSON.parse(sessionStorage.getItem(stateKey));
      if(!state)return;
      const saved=JSON.parse(sessionStorage.getItem(filesKey));
      if(saved?.id!==state.id)return;
      const files=saved.files.map(([name,data])=>new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],name));
      await validateFile(files,state);
    }catch(error){
      console.warn('TREP could not restore this ROM.',error);
      hideLoadingAnimation();
      byId('wrapper2').style.display='block';
    }
  });
})();
