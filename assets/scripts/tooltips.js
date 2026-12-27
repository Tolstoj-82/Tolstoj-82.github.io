(()=>{
  const tip=document.createElement('div');
  tip.className='site-tooltip';
  tip.setAttribute('role','tooltip');
  // Use the browser top layer so dialogs and scrolling popovers cannot cover the tip.
  if(tip.showPopover)tip.popover='manual';
  let owner,original;

  function hide(){
    if(!owner)return;
    if(original && !owner.hasAttribute('title'))owner.title=original;
    if(tip.showPopover && tip.matches(':popover-open'))tip.hidePopover();
    tip.remove();
    owner=null;
  }

  function show(event){
    if(event.buttons || event.pointerType==='touch')return;
    const target=event.target;
    if(owner?.contains(target))return;
    hide();
    if(target.closest('[data-no-tooltip],.info-tooltip,.roll-note,.logo-info,.downloads-info,.file-symbol-wrap,.person-achievements,.medal-count-tip,.link-card-heading strong,.color-settings label:has(.swatch-tooltip),.typography-tile-wrap.is-disabled'))return;
    const el=target.closest('[title],[data-tooltip],[data-tip],button[aria-label],input[type=range][aria-label],select[aria-label]');
    if(!el || el.matches('option,svg,title'))return;
    if(!(el instanceof HTMLElement))return;
    const text=el.title || el.dataset.tooltip || el.dataset.tip || el.getAttribute('aria-label');
    if(!text || typeof text!=='string')return;
    if(!el.title && !el.dataset.tooltip && !el.dataset.tip && el.textContent.trim()===text)return;
    owner=el;
    original=el.title;
    if(original)el.removeAttribute('title');
    tip.textContent=text;
    (el.closest('dialog[open]') || document.body).append(tip);
    tip.showPopover?.();
    const r=el.getBoundingClientRect();
    const x=r.width>300 && event.clientX!=null?event.clientX:r.left+r.width/2;
    const w=tip.offsetWidth,h=tip.offsetHeight;
    const left=Math.max(8,Math.min(x-w/2,innerWidth-w-8));
    const above=r.bottom+h+12>innerHeight && r.top>innerHeight-r.bottom;
    tip.classList.toggle('above',above);
    tip.style.left=left+'px';
    tip.style.top=Math.max(6,Math.min(innerHeight-h-6,above?r.top-h-9:r.bottom+9))+'px';
    tip.style.setProperty('--arrow',Math.max(9,Math.min(w-9,x-left))+'px');
  }

  document.addEventListener('beforetoggle',e=>{
    if(e.target!==tip && e.newState==='closed' && owner && e.target.contains(owner))hide();
  },true);
  document.addEventListener('pointerover',show,true);
  document.addEventListener('pointerout',e=>{
    if(owner && !owner.contains(e.relatedTarget))hide();
  },true);
  document.addEventListener('focusin',e=>{
    if(e.target.matches(':focus-visible'))show(e);
  });
  for(const type of ['pointerdown','focusout','scroll','keydown','blur','resize'])
    window.addEventListener(type,hide,true);
})();
