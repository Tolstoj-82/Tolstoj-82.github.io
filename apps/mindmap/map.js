'use strict';
const $ = selector => document.querySelector(selector);
const board = $('main'), world = $('#world'), links = $('#links'), dialog = $('dialog');
const key = 'tolstoj.mindmap.v1';
const preferences=$('#preferences'),snap=$('#snap'),dots=$('#dots'),spacing=$('#spacing');
const settingsKey=key+'.settings';
try{
 const saved=JSON.parse(localStorage.getItem(settingsKey));
 if(saved){
  snap.checked=saved.snap;
  dots.checked=saved.dots;
  if([12,22,44].includes(saved.spacing))spacing.value=saved.spacing;
 }
}catch { /* The controls still work without browser storage. */ }
$('#settings').onclick=()=>{preferences.showModal();placePanel(preferences,$('#settings'))};
$('#done').onclick=()=>preferences.close();
preferences.onchange=()=>{
 view();
 try{
  localStorage.setItem(settingsKey,JSON.stringify({snap:snap.checked,dots:dots.checked,spacing:Number(spacing.value)}));
 }catch { $('#status').textContent=t('Session only'); }
};
const colors = [
 ['Main','#252b48','#252b48'], ['Purple','#eeeaff','#9181ec'],
 ['Mint','#dcf6ef','#44af99'], ['Peach','#ffecdd','#ed9956'], ['Blue','#e1efff','#6c9fe9']
];
function blank(name){
 return {groups:colors.map(([name,fill,border])=>({name:t(name),fill,border,line:'Solid'})),
         root:{name,group:0,children:[]}};
}
function sample(){
 const m = blank(t('New project'));
 m.root.children = [['Goals','Main outcome','Success criteria'],['People','Audience','Partners'],
 ['Resources','Budget','Tools'],['Timeline','First steps','Launch']].map(([name,...items],i)=>({
  name:t(name), group:i+1, children:items.map(name=>({name:t(name),group:i+1,children:[]}))
 }));
 return m;
}
let localId=null;
let map = sample(), isExample=true, scale=1, tx=0, ty=0, bounds, drag, pending;
const past=[], future=[];
try {
 const data=localStorage.getItem(key);
 if(data){map=JSON.parse(data);localId=map.localId;delete map.localId;isExample=false}
} catch { $('#status').textContent=t('Session only'); }
function persist(){
 isExample=false;
 try {localStorage.setItem(key,JSON.stringify({...map,localId}));$('#status').textContent=t('Draft saved');}
 catch { $('#status').textContent=t('Session only'); }
}
function remember(stack,keepView=false,data=JSON.stringify(map)){
 stack.push({data,keepView,localId});
 if(stack.length>60) stack.shift();
}
function historyStep(from,to){
 if(!from.length || document.querySelector('dialog:modal'))return;
 const {data,keepView,localId:id}=from.pop();
 remember(to,keepView);localId=id;
 map=JSON.parse(data);
 persist();render();
 if(!keepView)fit();
}
$('#undo').onclick=()=>historyStep(past,future);
$('#redo').onclick=()=>historyStep(future,past);
document.addEventListener('keydown',e=>{
 if(document.querySelector('dialog:modal') || e.target.matches('textarea,input,select') || !(e.ctrlKey||e.metaKey))return;
 const k=e.key.toLowerCase();
 if(k==='z'||k==='y'){
  e.preventDefault();
  $(k==='y'||e.shiftKey?'#redo':'#undo').click();
 }
});
function button(parent,label,description,handler,cls=''){
 const el=document.createElement('button');
 el.textContent=label;el.title=description;el.setAttribute('aria-label',description);
 el.className=cls;el.onclick=handler;parent.append(el);return el;
}
function ink(hex){
 const [r,g,b]=hex.slice(1).match(/../g).map(c=>(parseInt(c,16)/255)**2.2);
 return .213*r+.715*g+.072*b>.21?'#171c35':'#fff';
}
// Use viewport coordinates so menus stay readable at every map zoom.
function placePanel(panel,anchor){
 if(!anchor||panel.hidden)return;
 panel.style.maxHeight='calc(100dvh - 16px)';
 const r=anchor.getBoundingClientRect();
 const w=panel.offsetWidth,h=panel.offsetHeight;
 const clamp=(n,max)=>Math.max(8,Math.min(n,max-8));
 const right=r.right+10,left=r.left-w-10;
 let x=right,y=r.top;
 if(panel.classList.contains('choices')||anchor.closest('header')||right+w>innerWidth-8&&left<8){
  x=r.left+(r.width-w)/2;
  y=r.bottom+8+h<=innerHeight-8?r.bottom+8:r.top-h-8;
 }else if(right+w>innerWidth-8)x=left;
 Object.assign(panel.style,{margin:'0',inset:'auto',left:clamp(x,innerWidth-w)+'px',top:clamp(y,innerHeight-h)+'px'});
}
const svgNS='http://www.w3.org/2000/svg';
function vector(tag,attrs){
 const el=document.createElementNS(svgNS,tag);
 for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
 return el;
}
document.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.target.matches('dialog textarea')){
  e.preventDefault();
  e.target.form.requestSubmit();
 }
});
function editTitle(label,node){
 const field=document.createElement('textarea');
 field.rows=1;
 field.className='name title-input';
 field.maxLength=80;
 field.value=node.name;
 field.setAttribute('aria-label',t('Node title'));
 label.hidden=true;
 label.after(field);
 field.oninput=()=>{
  field.style.height='auto';
  field.style.height=field.scrollHeight+'px';
  layout(true,true);
 };
 field.onkeydown=e=>{
  if(e.isComposing||(e.key==='Enter'&&e.shiftKey))return;
  if(e.key==='Escape'||e.key==='Enter'){
   e.preventDefault();
   if(e.key==='Escape')field.value=node.name;
   field.blur();
   label.focus({preventScroll:true});
  }
 };
 field.onblur=()=>{
  const name=field.value.trim();
  if(name&&name!==node.name){
   remember(past);future.length=0;
   label.textContent=node.name=name;
   describeNode(label.parentElement,name);
   persist();$('#undo').disabled=false;$('#redo').disabled=true;
  }
  field.remove();label.hidden=false;
  layout(true,true);
 };
 field.oninput();
 field.focus({preventScroll:true});
 field.select();
}
function describeNode(el,name){
 for(const [selector,title] of [
  ['.more',t('Actions for')+' '+name],
  ['button.name',t('Edit')+' '+name],['.node-settings',t('Settings for')+' '+name],
  ['.add-child',t('Add to')+' '+name],['.remove',t('Remove')+' '+name]
 ]){
  const btn=el.querySelector(selector);
  if(btn){if(!btn.closest('.choices'))btn.title=title;btn.setAttribute('aria-label',title)}
 }
}
let activeActions;
let closeActionsTimer;
function closeActions(){
 clearTimeout(closeActionsTimer);

 if(!activeActions)return;
 activeActions.querySelector('.more').setAttribute('aria-expanded','false');
 const choices=activeActions.querySelector('.choices');
 if(choices.matches(':popover-open'))choices.hidePopover();
 choices.hidden=true;
 activeActions=null;
}
document.addEventListener('pointerdown',e=>{
 if(!activeActions?.contains(e.target))closeActions();
});
function starIcon(){
 const icon=vector('svg',{width:18,height:18,viewBox:'0 0 24 24','aria-hidden':true});
 icon.append(vector('path',{d:'M12 3.5 14.6 9 21 9.8 16.4 14.2 17.5 20.5 12 17.4 6.5 20.5 7.6 14.2 3 9.8 9.4 9Z',fill:'currentColor'}));
 return icon;
}
function resizeControl(el,node){
 const frame=document.createElement('div');
 frame.className='resize-frame';
 el.append(frame);
 for(const corner of ['se','sw','nw','ne'])resizeCorner(frame,el,node,corner);
}
function resizeCorner(frame,el,node,corner){
 const grip=button(frame,'',t('Resize with drag or arrow keys. Double-click to reset.'),null,'resize '+corner);
 const sx=corner.endsWith('w')?-1:1,sy=corner.startsWith('n')?-1:1;
 let start;
 function resizeTo(width,height){
  const right=parseFloat(el.style.left)+el.offsetWidth;
  const bottom=parseFloat(el.style.top)+el.offsetHeight;
  if(width==null){delete node.width;delete node.height}
  else{
   node.width=Math.max(100,Math.round(width));
   node.height=Math.max(40,Math.round(height));
  }
  applySize(el,node);
  // Anchor the opposite corner using the actual size after text wrapping.
  if(sx<0)el.style.left=right-el.offsetWidth+'px';
  if(sy<0)el.style.top=bottom-el.offsetHeight+'px';
  layout(true,true);
 }
 function finish(){
  persist();$('#undo').disabled=false;$('#redo').disabled=true;
 }
 grip.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return;
  grip.setPointerCapture(e.pointerId);
  start={x:e.clientX,y:e.clientY,w:el.offsetWidth,h:el.offsetHeight};
 };
 grip.onpointermove=e=>{
  if(!start||!grip.hasPointerCapture(e.pointerId))return;
  const dx=e.clientX-start.x,dy=e.clientY-start.y;
  if(!start.active){
   if(Math.hypot(dx,dy)<3)return;
   remember(past);future.length=0;start.active=true;
   el.classList.add('moving');
  }
  resizeTo(start.w+sx*dx/scale,start.h+sy*dy/scale);
 };
 grip.onlostpointercapture=()=>{
  if(start?.active){el.classList.remove('moving');finish()}
  start=null;
 };
 grip.ondblclick=()=>{
  if(!node.width&&!node.height)return;
  remember(past);future.length=0;resizeTo(null,null);finish();
 };
 grip.onkeydown=e=>{
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(!delta)return;
  e.preventDefault();
  if(!e.repeat){remember(past,true);future.length=0}
  const step=e.shiftKey?32:8;
  resizeTo(el.offsetWidth+sx*delta[0]*step,el.offsetHeight+sy*delta[1]*step);
  finish();
 };
}
function applySize(el,node){
 el.style.width=node.width?node.width+'px':'';
 el.style.minHeight=node.height?node.height+'px':'';
}
function parentControl(el,node,parent){
 const grip=button(world,'',t('Drag onto a new parent'),null,'reparent');
 el.parentGrip=grip;
 grip.childBox=el;
 el.addEventListener('pointerenter',()=>grip.classList.add('from-node'));
 el.addEventListener('pointerleave',()=>grip.classList.remove('from-node'));
 // Keep the endpoint reachable across a parent's overlapping controls.
 let hideTimer;
 grip.showEndpoint=()=>{
  clearTimeout(hideTimer);
  grip.classList.add('visible');
  grip.connector.classList.add('active-link');
 };
 grip.hideEndpoint=()=>{
  clearTimeout(hideTimer);
  hideTimer=setTimeout(()=>{
   grip.classList.remove('visible');
   grip.connector.classList.remove('active-link');
  },300);
 };
 grip.onpointerenter=grip.showEndpoint;
 grip.onpointerleave=grip.hideEndpoint;
 let guide,line,endpoint,target,id;
 function reset(){
  if(!guide)return;
  guide.remove();guide=null;
  target?.classList.remove('drop-target','drop-invalid');
  target=null;grip.classList.remove('dragging');
  grip.connector.style.visibility='';
  window.removeEventListener('keydown',escape);
  window.removeEventListener('blur',reset);
  if(grip.hasPointerCapture(id))grip.releasePointerCapture(id);
 }
 function escape(e){if(e.key==='Escape')reset()}
 function point(e){
  const {clientX:x,clientY:y}=e;
  line.setAttribute('x2',x);line.setAttribute('y2',y);
  endpoint.setAttribute('cx',x);endpoint.setAttribute('cy',y);
  const next=document.elementFromPoint(x,y)?.closest('.node');
  if(next!==target){
   target?.classList.remove('drop-target','drop-invalid');
   target=next;
   if(target){
    const candidate=target.mapNode;
    const invalid=candidate===parent||containsNode(node,candidate);
    target.classList.add(invalid?'drop-invalid':'drop-target');
   }
   guide.classList.toggle('can-drop',!!target?.classList.contains('drop-target'));
  }
 }
 grip.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  id=e.pointerId;grip.setPointerCapture(id);
  grip.classList.add('dragging');
  grip.connector.style.visibility='hidden';
  const child=el.getBoundingClientRect();
  guide=vector('svg',{class:'parent-guide','aria-hidden':true});
  line=vector('line',{x1:child.left+child.width/2,y1:child.top+child.height/2,x2:e.clientX,y2:e.clientY,stroke:'#5745cb','stroke-width':3,'stroke-dasharray':'7 5'});
  endpoint=vector('circle',{cx:e.clientX,cy:e.clientY,r:7,fill:'white',stroke:'#5745cb','stroke-width':3});
  guide.append(line,endpoint);document.body.append(guide);
  window.addEventListener('keydown',escape);
  window.addEventListener('blur',reset);
 };
 grip.onpointermove=e=>{if(guide&&e.pointerId===id)point(e)};
 grip.onpointercancel=grip.onlostpointercapture=reset;
 grip.onpointerup=e=>{
  if(!guide||e.pointerId!==id)return;
  point(e);
  const destination=target?.classList.contains('drop-target')&&target.mapNode;
  reset();
  if(!destination)return;
  changeParent(node,parent,destination);
 };
}
function changeParent(node,parent,destination){
 if(!parent||parent===destination||containsNode(node,destination))return;
 remember(past,true);future.length=0;
 parent.children.splice(parent.children.indexOf(node),1);
 destination.children.push(node);
 render(true);persist();
}
function positionGrip(grip,path,x,y,cx,cy,w,h,radius){
 // Intersect the cubic connector with the parent's rounded border.
 let low=0,high=1,px=0,py=0;
 for(let i=0;i<16;i++){
  const u=(low+high)/2;
  px=(cx-x)*u*(1.5-1.5*u+u*u);
  py=(cy-y)*u*u*(3-2*u);
  const dx=Math.max(0,Math.abs(px)-w/2+radius);
  const dy=Math.max(0,Math.abs(py)-h/2+radius);
  if(Math.hypot(dx,dy)<radius)low=u;
  else high=u;
 }
 grip.style.left=x+px+'px';
 grip.style.top=y+py+'px';
 grip.connector=path;
 grip.classList.remove('visible');
 if(grip.matches(':hover'))path.classList.add('active-link');
 const hit=path.cloneNode();
 hit.childBox=grip.childBox;
 if(grip.childBox.classList.contains('touch-active'))path.classList.add('touch-link');
 hit.onclick=e=>{
  if(!board.classList.contains('touch')||selecting||picking)return;
  activateTouch(hit.childBox,true,e);
 };
 hit.setAttribute('class','connector-hit');
 hit.setAttribute('stroke','transparent');
 hit.setAttribute('stroke-width',18);
 // Capture on the persistent endpoint, just as when dragging its circle.
 // Touch already uses the whole line to move a subtree and to pinch.
 hit.onpointerdown=e=>{
  if(e.pointerType==='touch'||selecting||picking||!e.isPrimary||e.button!==0)return;
  e.stopPropagation();
  e.preventDefault();
  closeActions();
  grip.onpointerdown(e);
 };
 hit.onpointerenter=grip.showEndpoint;
 hit.onpointerleave=grip.hideEndpoint;
 links.append(hit);
}
function containsNode(node,candidate){
 return node===candidate||node.children.some(child=>containsNode(child,candidate));
}
function controls(el,node,parent){
 if(parent)parentControl(el,node,parent);
 resizeControl(el,node);
 const actions=document.createElement('div'),choices=document.createElement('div');
 actions.className='node-actions';choices.className='choices';choices.hidden=true;
 el.append(actions);
 const more=button(actions,'','',null,'more');
 const dots=vector('svg',{width:18,height:18,'aria-hidden':true});
 for(const cy of [3,9,15])dots.append(vector('circle',{cx:9,cy,r:1.65,fill:'currentColor'}));
 more.append(dots);
 more.setAttribute('aria-expanded','false');
 choices.popover='manual';
 actions.append(choices);
 function open(){
  clearTimeout(closeActionsTimer);
  if(activeActions===actions)return;
  closeActions();activeActions=actions;
  more.setAttribute('aria-expanded','true');
  choices.hidden=false;
  choices.showPopover();
  menu(false);placePanel(choices,el);
 }
 more.onpointerenter=e=>{if(e.pointerType==='mouse'&&!e.buttons)open()};
 more.onclick=e=>{
  if(activeActions===actions&&e.pointerType!=='mouse')closeActions();
  else open();
 };
 actions.onpointerenter=actions.onfocusin=()=>{
  if(activeActions===actions)clearTimeout(closeActionsTimer);
 };
 actions.onpointerleave=e=>{
  if(e.pointerType!=='mouse'||activeActions!==actions||origin)return;
  clearTimeout(closeActionsTimer);
  closeActionsTimer=setTimeout(closeActions,450);
 };
 actions.onfocusout=e=>{
  if(activeActions===actions&&!actions.contains(e.relatedTarget)&&!origin)closeActions();
 };
 actions.onkeydown=e=>{
  if(e.key==='Escape'){closeActions();more.focus()}
  if(e.key==='ArrowDown'&&e.target===more){e.preventDefault();open();choices.firstElementChild.focus()}
 };
 choices.onclick=e=>{if(e.target.closest('button'))closeActions()};
 const star=button(choices,'','',()=>{
  remember(past);future.length=0;
  node.highlight=!node.highlight;
  persist();render();
 },'control star');
 star.append(starIcon());
 star.setAttribute('aria-pressed',String(!!node.highlight));
 const strike=button(choices,'','',()=>{
  remember(past);future.length=0;
  node.skip=!node.skip;
  persist();render();
 },'control strike');
 strike.setAttribute('aria-pressed',String(!!node.skip));
 const mark=vector('svg',{width:18,height:18,viewBox:'0 0 20 20',fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','aria-hidden':true});
 mark.append(vector('rect',{x:2,y:4,width:16,height:12,rx:3}),vector('path',{d:'M2 3L18 17'}));
 strike.append(mark);
 const settings=button(choices,'','',()=>editor('edit',node,node.group),'control node-settings');
 const cog=$('#settings svg').cloneNode(true);
 cog.setAttribute('width',15);cog.setAttribute('height',15);
 settings.append(cog);
 const plus=button(choices,'','',()=>editor('add',node,defaultGroup(node)),'control add-child');
 const icon=vector('svg',{width:14,height:14,viewBox:'0 0 16 16','aria-hidden':true});
 icon.append(vector('path',{d:'M2 8H14M8 2V14',stroke:'currentColor','stroke-width':2,'stroke-linecap':'round'}));
 plus.append(icon);
 if(node.frame){
  const separate=vector('svg',{width:18,height:18,viewBox:'0 0 20 20',fill:'none',stroke:'currentColor','stroke-width':1.7,'aria-hidden':true});
  separate.append(vector('rect',{x:2,y:2,width:7,height:7,rx:1}),vector('rect',{x:11,y:11,width:7,height:7,rx:1}),vector('path',{d:'M2 14v4h4M14 2h4v4'}));
  button(choices,'','',()=>ungroupNodes([node]),'control ungroup').append(separate);
 }
 if(parent){
  const cross=icon.cloneNode(true);
  cross.style.transform='rotate(45deg)';
  button(choices,'','',()=>removeNodes([node]),'control remove').append(cross);
 }
 choices.prepend(plus);
 for(const [selector,text] of [['.add-child','Add idea'],['.star',node.highlight?'Remove highlight':'Highlight branch'],['.strike',node.skip?'Remove strikethrough':'Strikethrough'],['.node-settings','Node settings'],['.ungroup','Ungroup'],['.remove','Remove']]){
  const btn=choices.querySelector(selector);
  if(!btn)continue;
  btn.dataset.tip=t(text);
  btn.setAttribute('aria-label',t(text));
  btn.append(document.createTextNode(t(text)));
 }
 let origin,groupTarget;
 function showGroupTarget(target){
  if(target===groupTarget)return;
  groupTarget?.classList.remove('group-target');
  groupTarget=target;
  if(target){
   target.dataset.action=de?'Gruppieren':'Group';
   target.classList.add('group-target');
  }
 }
 function movingBranch(e){
  return e.ctrlKey||(e.pointerType==='touch'&&$('#touchBranch').getAttribute('aria-pressed')==='true');
 }
 function targetAt(e){
  if(selecting||movingBranch(e))return null;
  const at=(x,y)=>document.elementsFromPoint(x,y).find(other=>
   other!==el&&other.classList.contains('node')&&
   (!node.frame||other.mapNode.frame!==node.frame));
  // Accept the pointer or the dragged box's center during grouping.
  return at(e.clientX,e.clientY)||at(e.clientX+origin.centerX,e.clientY+origin.centerY);
 }
 function restorePositions(){
  origin.translate(0,0,false);
 }
 function movement(){
  const members=selected.has(node)?new Set(selected):new Set([node]);
  const branch=new Set();
  // Nodes are measured parent first. Only edges crossing the selection
  // boundary need an offset, even when both ancestors and children move.
  const offsets=[];
  for(const [item,box] of nodeElements){
   const parent=box.parentNodeData;
   const self=members.has(item),inBranch=self||branch.has(parent);
   if(inBranch)branch.add(item);
   const single=Number(self)-Number(members.has(parent));
   const tree=Number(inBranch)-Number(branch.has(parent));
   if(single||tree)offsets.push({item,x:item.dx,y:item.dy,single,tree});
  }
  const cx=parseFloat(el.style.left)+el.offsetWidth/2;
  const cy=parseFloat(el.style.top)+el.offsetHeight/2;
  return (x,y,withBranch)=>{
   if(snap.checked&&(x||y)){
    const grid=Number(spacing.value);
    x=Math.round((cx+x)/grid)*grid-cx;
    y=Math.round((cy+y)/grid)*grid-cy;
   }
   for(const offset of offsets){
    const {item,single,tree}=offset,sign=withBranch?tree:single;
    item.dx=sign&&x?(offset.x||0)+sign*x:offset.x;
    item.dy=sign&&y?(offset.y||0)+sign*y:offset.y;
   }
   layout();
  };
 }
 function beginMove(x,y){
  const rect=el.getBoundingClientRect();
  origin={x,y,centerX:rect.left+rect.width/2-x,centerY:rect.top+rect.height/2-y};
 }
 function updateMove(e){
  const x=e.clientX-origin.x,y=e.clientY-origin.y;
  if(!origin.moved){
   if(Math.hypot(x,y)<3)return;
   origin.before=JSON.stringify(map);
   origin.moved=true;
   origin.translate=movement();
   el.classList.add('moving');
  }
  const target=targetAt(e);
  if(target){
   if(!groupTarget)restorePositions();
  }else{
   origin.translate(x/scale,y/scale,movingBranch(e));
  }
  showGroupTarget(target);
 }
 function drop(e){
  if(!origin?.moved)return;
  const target=targetAt(e);
  showGroupTarget(null);
  if(!target)return;
  restorePositions();
  remember(past,true,origin.before);future.length=0;
  origin=null;
  const other=target.mapNode;
  const frames=[node.frame,other.frame].filter(Boolean);
  const members=new Set([node,other]);
  for(const item of nodeElements.keys())if(frames.includes(item.frame))members.add(item);
  frameNodes(members);
 }
 function endMove(){
  showGroupTarget(null);
  if(origin?.moved){
   remember(past,true,origin.before);future.length=0;
   el.classList.remove('moving');persist();
   $('#undo').disabled=false;$('#redo').disabled=true;
  }
  origin=null;
 }
 function cancelMove(){
  if(origin?.moved)restorePositions();
  origin=null;
  showGroupTarget(null);
  el.classList.remove('moving');
 }
 // Touch on the node body is handled by the board's pinch and drag gestures.
 let moveSource=null,dragged=false;
 el.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return;
  dragged=false;
  if(e.pointerType==='touch'||(selecting&&!selected.has(node))||picking||
    (e.target!==el&&!e.target.matches('button.name')))return;
  moveSource=e.target;
  moveSource.setPointerCapture(e.pointerId);
  beginMove(e.clientX,e.clientY);
 };
 el.onpointermove=e=>{
  if(!origin||!moveSource?.hasPointerCapture(e.pointerId))return;
  updateMove(e);
  dragged=origin.moved;
 };
 el.onpointerup=e=>{if(moveSource?.hasPointerCapture(e.pointerId))drop(e)};
 el.onlostpointercapture=e=>{
  if(e.target!==moveSource)return;
  moveSource=null;
  endMove();
 };
 el.addEventListener('click',e=>{
  if(dragged&&e.detail&&e.target.matches('button.name'))e.stopPropagation();
 },true);
 el.touchMove={beginMove,updateMove,drop,endMove,cancelMove};
 const titleButton=el.querySelector('button.name');
 titleButton.setAttribute('aria-description',t('Drag or use arrow keys. Hold Ctrl to move the whole branch.'));
 titleButton.onkeydown=e=>{
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(!delta)return;
  e.preventDefault();
  if(!e.repeat){remember(past);future.length=0}
  const step=(snap.checked?Number(spacing.value):8)*(e.shiftKey?5:1);
  movement()(delta[0]*step,delta[1]*step,e.ctrlKey);
  persist();$('#undo').disabled=false;$('#redo').disabled=true;
 };
}
const selected=new Set(),nodeElements=new Map(),batch=$('#batch');
let selecting=false;
function selectionUI(){
 if(selecting)clearTouchNode();
 $('#frameNodes').disabled=selected.size<2;
 $('#unframe').hidden=![...selected].some(node=>node.frame);
 $('#selectMode').setAttribute('aria-pressed',String(selecting));
 $('#selection').hidden=!selecting;
 $('#editMany').disabled=!selected.size;
 $('#removeMany').disabled=![...selected].some(n=>n!==map.root);
 $('#count').textContent=selected.size?selected.size+' '+t('selected'):t('Select nodes');
 board.classList.toggle('selecting',selecting);
 for(const [node,el] of nodeElements){
  el.classList.toggle('selected',selected.has(node));
  const btn=el.querySelector('button.name');
  if(selecting)btn.setAttribute('aria-pressed',String(selected.has(node)));
  else btn.removeAttribute('aria-pressed');
 }
 positionSelection();
}
function positionSelection(){
 const panel=$('#selection');
 if(!selecting||panel.hidden)return;
 const boxes=[...selected].map(node=>nodeElements.get(node).getBoundingClientRect());
 const top=Math.min(...boxes.map(r=>r.top)),bottom=Math.max(...boxes.map(r=>r.bottom));
 const center=(Math.min(...boxes.map(r=>r.left))+Math.max(...boxes.map(r=>r.right)))/2;
 const edge=board.offsetTop+8;
 const y=top-panel.offsetHeight-12;
 panel.style.left=Math.max(8,Math.min(boxes.length?center-panel.offsetWidth/2:8,innerWidth-panel.offsetWidth-8))+'px';
 panel.style.top=(y>=edge?y:bottom+panel.offsetHeight+12<innerHeight?bottom+12:edge)+'px';
 panel.style.bottom='auto';
}
function clearSelection(){
 selecting=false;selected.clear();selectionUI();
}
function toggleSelection(node){
 selecting=true;
 if(selected.has(node))selected.delete(node);else selected.add(node);
 selectionUI();
}
$('#clear').onclick=clearSelection;
const frameEditor=$('#frameEditor'),frameName=$('#frameName');
function editFrame(id){
 frameEditor.dataset.frame=id;
 frameName.value=map.frameLabels?.[id]||'';
 frameEditor.showModal();placePanel(frameEditor,world.querySelector('.frame-label.over-frame')||$('#touchLabel'));
 frameName.select();
}
$('#cancelFrame').onclick=()=>frameEditor.close();
$('#frameForm').onsubmit=e=>{
 e.preventDefault();
 const id=frameEditor.dataset.frame,name=frameName.value.trim();
 frameEditor.close();
 if(name===(map.frameLabels?.[id]||''))return;
 remember(past,true);future.length=0;
 map.frameLabels??={};
 if(name)map.frameLabels[id]=name;
 else delete map.frameLabels[id];
 render();persist();
};
function ungroupNodes(nodes){
 const ids=new Set([...nodes].map(node=>node.frame).filter(Boolean));
 if(!ids.size)return;
 remember(past,true);future.length=0;
 for(const node of nodeElements.keys())if(ids.has(node.frame))delete node.frame;
 clearSelection();render();persist();
}
function frameNodes(nodes){
 const taken=new Set([...nodeElements.keys()].map(node=>node.frame));
 let frame=1;
 while(taken.has(frame))frame++;
 const label=[...nodes].map(n=>map.frameLabels?.[n.frame]).find(Boolean);
 if(label)map.frameLabels[frame]=label;
 for(const node of nodes)node.frame=frame;
 clearSelection();render();persist();
 if(board.classList.contains('touch'))activateFrame(frame);
}
$('#frameNodes').onclick=()=>{
 remember(past,true);future.length=0;
 frameNodes(selected);
};
$('#unframe').onclick=()=>ungroupNodes(selected);
$('#selectMode').onclick=()=>{
 if(selecting)clearSelection();
 else {selecting=true;selectionUI()}
};
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&drag?.marquee){cancelMarquee();return}
 if(e.key==='Escape'&&selecting&&!document.querySelector('dialog:modal'))clearSelection();
});
$('#editMany').onclick=()=>{
 $('#batchGroup').replaceChildren(new Option(t('Keep unchanged'),''),...map.groups.map((g,i)=>new Option(g.name,i)));
 $('#batchSkip').value='';
 $('#batchHighlight').value='';
 $('#titles').replaceChildren();
 for(const node of selected){
  const input=document.createElement('textarea');
  input.rows=2;input.value=node.name;input.required=true;input.maxLength=80;
  input.setAttribute('aria-label',t('Node title')+' '+node.name);
  $('#titles').append(input);
 }
 batch.showModal();placePanel(batch,$('#editMany'));
};
$('#cancelBatch').onclick=()=>batch.close();
$('#batchForm').onsubmit=e=>{
 e.preventDefault();
 const groupValue=$('#batchGroup').value,skip=$('#batchSkip').value;
 const inputs=$('#titles').children;
 for(const field of inputs)if(!field.value.trim()){field.focus();return}
 remember(past);future.length=0;
 let i=0;
 for(const node of selected){
  node.name=inputs[i++].value.trim();
  if(groupValue!=='')node.group=Number(groupValue);
  if(skip!=='')node.skip=skip==='yes';
  if($('#batchHighlight').value)node.highlight=$('#batchHighlight').value==='yes';
 }
 batch.close();clearSelection();persist();render();
};
$('#language').onclick=event=>{
 const option=event.target.closest('button');
 if(!option||option.lang===document.documentElement.lang)return;
 const status=$('#status');
 const saved=['Draft saved','Saved','Copy saved','Session only'].find(key=>status.textContent===t(key));
 de=!de;translateUI();
 if(isExample){
  const example=sample();
  map.groups=example.groups;
  function translateExample(node,source){
   node.name=source.name;
   node.children.forEach((child,i)=>translateExample(child,source.children[i]));
  }
  translateExample(map.root,example.root);
 }
 if(saved)status.textContent=t(saved);
 try{localStorage.setItem('mindmapper.language',document.documentElement.lang)}catch{}
 render();
};
let layout;
function render(pinPositions=false){
 if(dialog.open&&pending?.mode==='edit'&&!containsNode(map.root,pending.node))dialog.close();
 clearTouchNode();
 closeActions();
 // Removing or reparenting a node can change every branch's automatic spacing.
 // Rebase all offsets against the previous canvas coordinates.
 const previous=pinPositions?new Map(nodeElements):null;
 nodeElements.clear();
 world.querySelectorAll('.node,.reparent,.frame-close,.frame-label').forEach(el=>el.remove());
 links.replaceChildren();
 $('#undo').disabled=!past.length;$('#redo').disabled=!future.length;
 bounds={left:0,right:0,top:0,bottom:0};
 // Measure wrapped text before spacing each subtree.
 function measure(node,parent,side,inherited=false,parentHighlight=false){
  // Keep the node's own choice independent of any crossed-out ancestor.
  const excluded=inherited||!!node.skip;
  const highlighted=!excluded&&(parentHighlight||!!node.highlight);
  const g=map.groups[node.group],el=document.createElement('div');
  el.mapNode=node;
  el.parentNodeData=parent;
  if(previous){
   const old=previous.get(node);
   el.style.left=old.style.left;
   el.style.top=old.style.top;
  }
  el.className='node '+(!parent?'root':side<0?'left':'')+(excluded?' excluded':'');
  const palette=excluded
   ? {background:'#ececec',color:'#656565',borderColor:'#b9b9b9'}
   : {background:g.fill,color:ink(g.fill),borderColor:g.border};
  Object.assign(el.style,palette,{borderStyle:g.line.toLowerCase()});
  applySize(el,node);
  const label=button(el,node.name,'',e=>{
   if(selecting||e.ctrlKey||e.metaKey||e.shiftKey)toggleSelection(node);
   else if(e.pointerType==='touch'||board.classList.contains('touch'))tapNode(el,e);
   else if(!e.detail||el.classList.contains('focused'))editTitle(label,node);
   else {
    label.focus({preventScroll:true});
    el.classList.add('focused');
    label.title=t('Click again to edit');
   }
  },'name');
  label.onblur=()=>{
   el.classList.remove('focused');
   label.title=t('Edit')+' '+node.name;
  };
  nodeElements.set(node,el);
  if(excluded){
   const slash=vector('svg',{class:'slash','aria-hidden':true});
   slash.append(vector('line',{x1:0,y1:0,x2:'100%',y2:'100%',stroke:'#858585','stroke-width':3}));
   el.append(slash);
  }else if(highlighted){
   el.classList.add('highlighted');
  }
  controls(el,node,parent);
  describeNode(el,node.name);
  world.append(el);
  const children=node.children.map((c,i)=>measure(c,node,side|| (i%2?1:-1),excluded,highlighted));
  return {el,node,side,children,w:el.offsetWidth,excluded};
 }
 function resize(box){
  box.w=box.el.offsetWidth;
  box.h=box.el.offsetHeight;
  box.span=Math.max(box.h+42,box.children.reduce((sum,c)=>sum+resize(c),0));
  return box.span;
 }
 function place(box,x,y,pin){
  const {el,h,w,children}=box;
  // Rebase relative offsets so resizing leaves all top-left corners fixed.
  if(pin){
   const nextX=parseFloat(el.style.left)+w/2,nextY=parseFloat(el.style.top)+h/2;
   box.node.dx=(box.node.dx||0)+nextX-x;
   box.node.dy=(box.node.dy||0)+nextY-y;
   x=nextX;y=nextY;
  }
  el.style.left=x-w/2+'px';el.style.top=y-h/2+'px';
  bounds.left=Math.min(bounds.left,x-w/2);bounds.right=Math.max(bounds.right,x+w/2);
  bounds.top=Math.min(bounds.top,y-h/2);bounds.bottom=Math.max(bounds.bottom,y+h/2);
  for(const sign of [-1,1]){
   const row=children.filter(c=>c.side===sign);
   let pos=y-row.reduce((sum,c)=>sum+c.span,0)/2;
   for(const c of row){
    const [cx,cy]=place(c,x+sign*(w/2+84+c.w/2)+(c.node.dx||0),pos+c.span/2+(c.node.dy||0),pin);
    const start=x,end=cx,mid=(x+cx)/2;
    const path=document.createElementNS('http://www.w3.org/2000/svg','path');
    path.setAttribute('d',`M${start} ${y} C${mid} ${y} ${mid} ${cy} ${end} ${cy}`);
    path.setAttribute('stroke',c.excluded?'#b9b9b9':map.groups[c.node.group].border);
    path.setAttribute('stroke-width',3);path.setAttribute('fill','none');links.append(path);
    positionGrip(c.el.parentGrip,path,x,y,cx,cy,w,h,box.node===map.root?22:18);
    pos+=c.span;
   }
  }
  return [x,y];
 }
 const tree=measure(map.root,null,0);
 const frames=new Map();
 for(const [node,el] of nodeElements){
  if(!node.frame)continue;
  if(!frames.has(node.frame))frames.set(node.frame,[]);
  frames.get(node.frame).push(el);
 }
 const frameButtons=new Map();
 for(const [id,members] of frames){
  if(members.length<2){
   delete members[0].mapNode.frame;
   members[0].querySelector('.ungroup')?.remove();
   frames.delete(id);
   continue;
  }
  const close=button(world,'',t('Ungroup'),()=>ungroupNodes([members[0].mapNode]),'frame-close');
  const cross=vector('svg',{width:14,height:14,viewBox:'0 0 16 16','aria-hidden':true});
  cross.append(vector('path',{d:'M3 3L13 13M13 3L3 13',stroke:'currentColor','stroke-width':2,'stroke-linecap':'round'}));
  close.append(cross);
  const text=map.frameLabels?.[id];
  const caption=button(world,text||t('+ Label'),text||t('Group label'),e=>{
   if(board.classList.contains('touch')&&!selecting&&!picking)activateFrame(id,e);
   else editFrame(id);
  },text?'frame-label':'frame-label empty');
  caption.dataset.frame=id;
  caption.frameId=id;
  frameButtons.set(id,{close,caption});
 }
 for(const id of Object.keys(map.frameLabels||{})){
  if(!frames.has(Number(id)))delete map.frameLabels[id];
 }
 function drawFrames(){
  for(const [id,members] of frames){
   let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
   for(const el of members){
    const x=parseFloat(el.style.left),y=parseFloat(el.style.top);
    left=Math.min(left,x);top=Math.min(top,y);
    right=Math.max(right,x+el.offsetWidth);bottom=Math.max(bottom,y+el.offsetHeight);
   }
   const {close,caption}=frameButtons.get(id);
   close.frameBounds=caption.frameBounds={left:left-20,right:right+20,top:top-20,bottom:bottom+20};
   caption.style.left=left+'px';
   caption.style.top=top-17+'px';
   caption.style.maxWidth=right-left-56+'px';
   close.style.left=right-35+'px';
   close.style.top=top-17+'px';
   const rect={x:left-17,y:top-17,width:right-left+34,height:bottom-top+34,rx:16,fill:'none'};
   const outline=vector('rect',{...rect,class:'group-frame','data-frame':id,
    stroke:'#59647e','stroke-width':2.5,'stroke-linecap':'round','stroke-dasharray':'0.5 7'});
   outline.classList.toggle('active-frame',id===activeFrame);
   links.prepend(outline);
   const hit=vector('rect',{...rect,class:'frame-hit',stroke:'transparent','stroke-width':24,'vector-effect':'non-scaling-stroke'});
   hit.frameId=id;
   links.append(hit);
  }
 }
 for(const node of selected)if(!nodeElements.has(node))selected.delete(node);
 if(!selected.size)selecting=false;
 selectionUI();
 layout=(remeasure=false,pin=false)=>{
  if(remeasure)resize(tree);
  links.replaceChildren();
  bounds={left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity};
  place(tree,map.root.dx||0,map.root.dy||0,pin);
  drawFrames();
  positionTouchTools();
  positionSelection();
 };
 layout(true,pinPositions);
}
function defaultGroup(parent){
 return parent===map.root&&map.groups.length>1?1+parent.children.length%(map.groups.length-1):parent.group;
}
function view(){
 closeActions();

 board.classList.toggle('overview',scale<.62);
 const pitch=Number(spacing.value)*scale;
 board.style.backgroundImage=dots.checked&&pitch>=4?'':'none';
 board.style.backgroundSize=pitch+'px '+pitch+'px';
 board.style.backgroundPosition=(tx-pitch/2)+'px '+(ty-pitch/2)+'px';
 world.style.transform=`translate(${tx}px,${ty}px) scale(${scale})`;
 $('#fit').textContent=Math.round(scale*100)+'%';
 positionTouchTools();
 positionSelection();
}
function fit(){
 const landscape=matchMedia('(orientation:landscape) and (max-height:540px)').matches;
 const h=board.clientHeight-(landscape?50:innerWidth<=720?135:88);
 scale=Math.max(.02,Math.min(1,(board.clientWidth-56)/(bounds.right-bounds.left), (h-40)/(bounds.bottom-bounds.top)));
 tx=(board.clientWidth-scale*(bounds.left+bounds.right))/2;
 ty=(h-scale*(bounds.top+bounds.bottom))/2;view();
}
function zoom(factor,x=board.clientWidth/2,y=board.clientHeight/2){
 const next=Math.max(.02,Math.min(3,scale*factor));
 tx=x-(x-tx)*next/scale;ty=y-(y-ty)*next/scale;scale=next;view();
}
$('#plus').onclick=()=>zoom(1.25);
$('#minus').onclick=()=>zoom(.8);
$('#fit').onclick=fit;
$('#fitScreen').onclick=fit;
let touchNode=null,picking=false,pinch=null,activeFrame=null;
const fingers=new Map();
let toolAnchor;
function anchorTools(event){
 const rect=touchBounds();
 toolAnchor={
  x:event?(event.clientX-rect.left)/rect.width:.5,
  y:event?(event.clientY-rect.top)/rect.height:0
 };
 positionTouchTools();
}
function touchBounds(){
 const target=touchNode?.el||world.querySelector('.group-frame[data-frame="'+activeFrame+'"]');
 return target.getBoundingClientRect();
}
function positionTouchTools(){
 if(!toolAnchor||picking)return;
 const tools=activeFrame?$('#frameTools'):$('#touchTools');
 const rect=touchBounds();
 const x=rect.left+toolAnchor.x*rect.width,y=rect.top+toolAnchor.y*rect.height;
 const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
 const edge=board.offsetTop+8;
 const bottom=$('#zoom').getBoundingClientRect().top-8;
 const left=clamp(x-tools.offsetWidth/2,8,innerWidth-tools.offsetWidth-8);
 const height=tools.offsetHeight;
 const gap=touchNode&&!board.classList.contains('overview')?Math.max(14,scale*26):14;
 const above=Math.min(y,activeFrame?Math.max(rect.top,y-60):rect.top)-gap-height;
 const below=Math.max(y,activeFrame?Math.min(rect.bottom,y+60):rect.bottom)+gap;
 let top=above;
 if(above<edge||below+height<=bottom&&y>rect.top+rect.height*.5)top=below;
 if(top+height>bottom&&above<edge)top=y-height-20>=edge?y-height-20:y+20;
 tools.style.left=left+'px';
 tools.style.top=clamp(top,edge,bottom-height)+'px';
}
function clearTouchNode(){
 toolAnchor=null;
 activeFrame=null;
 $('#frameTools').hidden=true;
 world.querySelectorAll('.active-frame,.active-caption,.frame-member').forEach(el=>el.classList.remove('active-frame','active-caption','frame-member'));
 touchNode?.el.classList.remove('touch-active');
 touchNode?.el.parentGrip?.connector.classList.remove('touch-link');
 touchNode=null;picking=false;
 board.classList.remove('picking');
 world.querySelectorAll('.eligible').forEach(el=>el.classList.remove('eligible'));
 $('#touchTools').hidden=$('#pickParent').hidden=true;
 $('#touchBranch').setAttribute('aria-pressed','false');
}
function frameMembers(){
 return [...nodeElements.keys()].filter(node=>node.frame===activeFrame);
}
function activateFrame(id,event){
 clearTouchNode();
 activeFrame=id;
 $('#frameTools').hidden=false;
 for(const node of frameMembers())nodeElements.get(node).classList.add('frame-member');
 world.querySelector('.group-frame[data-frame="'+id+'"]').classList.add('active-frame');
 world.querySelector('.frame-label[data-frame="'+id+'"]').classList.add('active-caption');
 anchorTools(event);
}
$('#frameDone').onclick=clearTouchNode;
$('#touchLabel').onclick=()=>editFrame(activeFrame);
$('#touchUngroup').onclick=()=>ungroupNodes(frameMembers());
$('#touchMembers').onclick=()=>{
 const members=frameMembers();
 clearSelection();
 for(const node of members)selected.add(node);
 selecting=true;selectionUI();
 $('#editMany').click();
};
function frameMovement(point){
 const before=JSON.stringify(map);
 // Only change offsets where a parent and child differ in membership.
 const offsets=[];
 for(const [node,el] of nodeElements){
  const sign=Number(node.frame===activeFrame)-Number(el.parentNodeData?.frame===activeFrame);
  if(sign)offsets.push({node,sign,x:node.dx||0,y:node.dy||0});
 }
 function translate(x,y){
  for(const item of offsets){
   item.node.dx=item.x+item.sign*x;
   item.node.dy=item.y+item.sign*y;
  }
  layout();
 }
 return {
  updateMove(e){
   const step=Number(spacing.value);
   const delta=v=>snap.checked?Math.round(v/scale/step)*step:v/scale;
   translate(delta(e.clientX-point.x),delta(e.clientY-point.y));
  },
  cancelMove(){translate(0,0)},
  endMove(){
   remember(past,true,before);future.length=0;persist();
   $('#undo').disabled=false;$('#redo').disabled=true;
  }
 };
}
function activateTouch(el,branch=false,event){
 if(touchNode?.el!==el){
  clearTouchNode();
  touchNode={el,node:el.mapNode,parent:el.parentNodeData};
  el.classList.add('touch-active');
  el.parentGrip?.connector.classList.add('touch-link');
  $('#touchTools').hidden=false;
 }
 if(branch)$('#touchBranch').setAttribute('aria-pressed','true');
 anchorTools(event);
}
function tapNode(el,event){
 if(picking){
  if(el.classList.contains('eligible'))changeParent(touchNode.node,touchNode.parent,el.mapNode);
  return;
 }
 if(touchNode?.el===el){renameTouch();return}
 activateTouch(el,false,event);
}
$('#touchClose').onclick=$('#stopPick').onclick=clearTouchNode;
$('#touchBranch').onclick=e=>{
 const btn=e.currentTarget;
 btn.setAttribute('aria-pressed',String(btn.getAttribute('aria-pressed')!=='true'));
};
$('#touchAdd').onclick=()=>touchNode.el.querySelector('.add-child').click();
function renameTouch(){
 $('#renameInput').value=touchNode.node.name;
 $('#rename').showModal();placePanel($('#rename'),touchNode.el);$('#renameInput').select();
}
$('#touchEdit').onclick=renameTouch;
$('#cancelRename').onclick=()=>$('#rename').close();
$('#renameForm').onsubmit=e=>{
 e.preventDefault();
 const name=$('#renameInput').value.trim();
 if(!name)return;
 $('#rename').close();
 if(name===touchNode.node.name)return;
 remember(past,true);future.length=0;
 touchNode.node.name=name;
 render(true);persist();
};
$('#closeTouchMenu').onclick=()=>$('#touchMenu').close();
$('#touchMore').onclick=()=>{
 const {el,node,parent}=touchNode;
 $('#touchTitle').textContent=node.name;
 const list=$('#touchActions');
 list.replaceChildren();
 function action(text,fn){
  button(list,text,text,()=>{$('#touchMenu').close();fn()});
 }
 if(node.frame){
  action(t('Select group'),()=>activateFrame(node.frame));
  action(t('Group label'),()=>editFrame(node.frame));
 }
 if(parent)action(t('Change parent'),()=>{
  picking=true;board.classList.add('picking');
  $('#touchTools').hidden=true;$('#pickParent').hidden=false;
  for(const [candidate,box] of nodeElements){
   box.classList.toggle('eligible',candidate!==parent&&!containsNode(node,candidate));
  }
  fit();
 });
 if(node.width||node.height)action(t('Reset size'),()=>el.querySelector('.resize').ondblclick());
 for(const btn of el.querySelectorAll('.choices button:not(.add-child)')){
  action(btn.dataset.tip,()=>btn.click());
 }
 const menu=$('#touchMenu'),anchor=$('#touchMore').getBoundingClientRect();
 const above=anchor.top-16,below=innerHeight-anchor.bottom-16;
 menu.style.maxHeight=Math.max(above,below)+'px';
 menu.showModal();
 menu.style.left=Math.max(8,Math.min(anchor.right-menu.offsetWidth,innerWidth-menu.offsetWidth-8))+'px';
 menu.style.top=(below>above?anchor.bottom+8:anchor.top-menu.offsetHeight-8)+'px';
 menu.scrollTop=0;
};

// Track fingers in viewport coordinates so the map stays under the pinch midpoint.
function fingerPair(){
 const [a,b]=fingers.values();
 return {x:(a.x+b.x)/2,y:(a.y+b.y)/2-board.offsetTop,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
}
board.addEventListener('pointerdown',e=>{
 if(e.pointerType!=='touch'){
  if(board.classList.contains('touch')){clearTouchNode();board.classList.remove('touch')}
  return;
 }
 board.classList.add('touch');
 if(e.target.closest('button:not(.name,.frame-label),input,textarea')||fingers.size>=2)return;
 const hit=e.target.closest('.node')||e.target.childBox;
 const box=!picking&&(!selecting||selected.has(hit?.mapNode))&&hit;
 const frameId=!selecting&&!picking&&e.target.frameId;
 fingers.set(e.pointerId,{x:e.clientX,y:e.clientY,box,branch:!!e.target.childBox,frameId});
 if(fingers.size===2){
  for(const finger of fingers.values()){
   if(finger.move){
    finger.move.cancelMove();
    clearTouchNode();
    if(finger.previousFrame)activateFrame(finger.previousFrame);
    if(finger.previous)activateTouch(finger.previous.el,finger.previous.branch);
   }
   finger.move=null;
  }
  cancelMarquee();drag=null;
  pinch={...fingerPair(),tx,ty,scale};
  for(const id of fingers.keys())board.setPointerCapture(id);
 }
},true);
board.addEventListener('pointermove',e=>{
 if(!fingers.has(e.pointerId))return;
 const point=fingers.get(e.pointerId);
 if(point.move){point.move.updateMove(e);return}
 if(!pinch&&!drag&&Math.hypot(e.clientX-point.x,e.clientY-point.y)>7){
  board.setPointerCapture(e.pointerId);
  if(point.frameId||(activeFrame&&point.box?.mapNode.frame===activeFrame&&!point.branch)){
   point.previousFrame=activeFrame;
   activateFrame(point.frameId||activeFrame,{clientX:point.x,clientY:point.y});
   point.move=frameMovement(point);
   point.move.updateMove(e);
   return;
  }
  if(point.box){
   point.previous=touchNode&&{el:touchNode.el,branch:$('#touchBranch').getAttribute('aria-pressed')==='true'};
   if(!selecting)activateTouch(point.box,point.branch,{clientX:point.x,clientY:point.y});
   point.move=point.box.touchMove;
   point.move.beginMove(point.x,point.y);
   point.move.updateMove(e);
   return;
  }
  startCanvasDrag(e,point.x,point.y);
 }
 if(!pinch&&!drag)return;
 point.x=e.clientX;point.y=e.clientY;
 if(!pinch)return;
 const pair=fingerPair();
 scale=Math.max(.02,Math.min(3,pinch.scale*pair.d/pinch.d));
 tx=pair.x-(pinch.x-pinch.tx)*scale/pinch.scale;
 ty=pair.y-(pinch.y-pinch.ty)*scale/pinch.scale;
 view();
},true);
function releaseFinger(e){
 const finger=fingers.get(e.pointerId),move=finger?.move;
 if(finger?.frameId&&!move&&!pinch&&!drag&&e.type==='pointerup')activateFrame(finger.frameId,e);
 if(move){
  if(e.type==='pointerup'){move.drop?.(e);move.endMove()}
  else move.cancelMove();
 }
 if(!fingers.delete(e.pointerId)||!pinch)return;
 pinch=null;
 const [id,point]=fingers.entries().next().value;
 drag={id,x:point.x,y:point.y,tx,ty,marquee:false};
}
board.addEventListener('pointerup',releaseFinger,true);
board.addEventListener('pointercancel',releaseFinger,true);
board.addEventListener('click',e=>{
 if(!picking&&board.classList.contains('touch')&&!e.target.closest('.node,button,.connector-hit,.frame-hit')&&!drag)clearTouchNode();
});
const marquee=$('#marquee');
function canvasCursor(e){
 board.classList.toggle('crosshair',drag?drag.marquee:e.ctrlKey||e.metaKey);
}
window.addEventListener('keydown',canvasCursor);
window.addEventListener('keyup',canvasCursor);
board.onpointerenter=canvasCursor;
function cancelMarquee(){
 if(!drag?.marquee)return;
 selected.clear();
 for(const node of drag.before)selected.add(node);
 selecting=drag.wasSelecting;
 selectionUI();
 if(board.hasPointerCapture(drag.id))board.releasePointerCapture(drag.id);
 marquee.hidden=true;drag=null;
}
window.addEventListener('blur',()=>{
 cancelMarquee();board.classList.remove('crosshair');
});
board.onwheel=e=>{e.preventDefault();if(!drag)zoom(e.deltaY<0?1.12:1/1.12,e.clientX,e.clientY-board.offsetTop)};
board.addEventListener('pointermove',e=>{
 const x=(e.clientX-board.offsetLeft-tx)/scale,y=(e.clientY-board.offsetTop-ty)/scale;
 for(const close of world.querySelectorAll('.frame-close,.frame-label')){
  const b=close.frameBounds;
  close.classList.toggle('over-frame',x>=b.left&&x<=b.right&&y>=b.top&&y<=b.bottom);
 }
});
board.addEventListener('pointerleave',()=>{
 world.querySelectorAll('.over-frame').forEach(btn=>btn.classList.remove('over-frame'));
});
board.onpointerdown=e=>{
 if(fingers.get(e.pointerId)?.box||fingers.get(e.pointerId)?.frameId)return;
 if(e.target.closest('.node,.reparent,.frame-close,.frame-label')||e.button!==0||!e.isPrimary)return;
 startCanvasDrag(e,e.clientX,e.clientY);
};
function startCanvasDrag(e,x,y){
 board.setPointerCapture(e.pointerId);
 drag={id:e.pointerId,x,y,tx,ty,marquee:e.ctrlKey||e.metaKey||(selecting&&e.pointerType==='touch')};
 if(drag.marquee){
  drag.before=new Set(selected);drag.wasSelecting=selecting;drag.add=e.shiftKey;
  closeActions();
 }
 canvasCursor(e);
}
board.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(!drag.marquee){tx=drag.tx+dx;ty=drag.ty+dy;view();return}
 if(marquee.hidden&&Math.hypot(dx,dy)<3)return;
 const left=Math.min(drag.x,e.clientX),top=Math.min(drag.y,e.clientY);
 const width=Math.abs(dx),height=Math.abs(dy);
 marquee.hidden=false;
 Object.assign(marquee.style,{left:left+'px',top:top+'px',width:width+'px',height:height+'px'});
 selected.clear();
 for(const [node,el] of nodeElements){
  const r=el.getBoundingClientRect();
  if((drag.add&&drag.before.has(node))||
     (r.right>=left&&r.left<=left+width&&r.bottom>=top&&r.top<=top+height))selected.add(node);
 }
 selecting=selected.size>0;
 selectionUI();
};
board.onpointercancel=cancelMarquee;
board.onlostpointercapture=e=>{
 if(drag?.id!==e.pointerId)return;
 drag=null;marquee.hidden=true;canvasCursor(e);
};
window.addEventListener('resize',()=>{if(!document.querySelector('dialog:modal'))fit()});
const idea=$('#idea'), group=$('#group'), groupName=$('#groupName');
const linePicker=$('#line');
function drawLine(control,style){
 const sample=document.createElement('span');
 sample.className='stroke-sample';
 sample.style.borderTopStyle=style.toLowerCase();
 control.replaceChildren(sample);
 control.title=t(style);
 control.setAttribute('aria-label',t(style));
}
function setupPicker(control,anchor,items,choose){
 const list=document.getElementById(control.getAttribute('aria-controls'));
 function close(){if(list.matches(':popover-open'))list.hidePopover()}
 function open(){
  list.replaceChildren();
  for(const [value,name] of items()){
   const option=document.createElement('button');
   option.type='button';
   option.setAttribute('role','option');
   option.setAttribute('aria-selected',String(value)===control.value);
   if(control===linePicker)drawLine(option,value);
   else option.textContent=name;
   option.onclick=()=>{
    close();control.focus({preventScroll:true});
    control.value=value;choose();
   };
   list.append(option);
  }
  const r=anchor.getBoundingClientRect();
  const below=innerHeight-r.bottom-12,above=r.top-12;
  const up=below<90&&above>below;
  list.style.width=r.width+'px';
  list.style.maxHeight=Math.min(260,up?above:below)+'px';
  list.style.left=r.left+'px';
  list.showPopover();
  list.style.top=(up?r.top-list.offsetHeight-4:r.bottom+4)+'px';
  const current=list.querySelector('[aria-selected=true]')||list.firstElementChild;
  current.focus({preventScroll:true});
  list.scrollTop=Math.max(0,current.offsetTop-list.clientHeight+current.offsetHeight);
 }
 control.setAttribute('popovertarget',list.id);
 control.setAttribute('aria-expanded','false');
 control.onclick=e=>{
  e.preventDefault();
  if(list.matches(':popover-open'))close();else open();
 };
 control.onkeydown=e=>{
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();open()}
 };
 list.onkeydown=e=>{
  if(e.key==='Tab'){close();control.focus();return}
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();control.focus();return}
  const option={ArrowDown:e.target.nextElementSibling||list.firstElementChild,
   ArrowUp:e.target.previousElementSibling||list.lastElementChild,
   Home:list.firstElementChild,End:list.lastElementChild}[e.key];
  if(option){e.preventDefault();option.focus()}
 };
 list.ontoggle=()=>control.setAttribute('aria-expanded',list.matches(':popover-open'));
 dialog.addEventListener('close',close);
 dialog.addEventListener('scroll',close);
 window.addEventListener('resize',close);
}
setupPicker(group,$('.group-combo'),()=>{
 const groups=map.groups.map((g,i)=>[i,g.name]);
 groups.push([groups.length,t('+ New group')]);
 return groups;
},updateStyle);
setupPicker(linePicker,linePicker,()=>['Solid','Dashed','Dotted'].map(value=>[value,t(value)]),
 ()=>drawLine(linePicker,linePicker.value));
function selectedFill(){
 // Keep existing custom colors until a swatch is chosen.
 return $('#fill input:checked')?.value??map.groups[group.value]?.fill??colors[1][1];
}
function selectedBorder(){
 const fill=selectedFill(),previous=map.groups[group.value];
 // Keep imported borders until the fill changes.
 return previous?.fill.toLowerCase()===fill?previous.border:borderFor(fill);
}
function previewBorder(){
 dialog.style.setProperty('--preview-border',selectedBorder());
}
$('#fill').oninput=previewBorder;
function updateStyle(){
 const g=map.groups[group.value];
 groupName.value=g?.name??'';
 $('#fill').replaceChildren(...colors.map(([name,fill])=>{
  const swatch=document.createElement('input');
  swatch.type='radio';
  swatch.name='fill';
  swatch.value=fill;
  swatch.style.backgroundColor=fill;
  swatch.setAttribute('aria-label',t(name));
  swatch.checked=fill===(g?.fill.toLowerCase()??colors[1][1]);
  return swatch;
 }));
 previewBorder();
 if(!g)groupName.focus();
 linePicker.value=g&&g.line!=='None'?g.line:'Solid';
 drawLine(linePicker,linePicker.value);
}

groupName.onchange=()=>{
 const index=map.groups.findIndex(g=>g.name===groupName.value.trim());
 if(index>=0&&index!==Number(group.value)){
  group.value=index;
  updateStyle();
 }
};
function borderFor(fill){
 const channels=fill.slice(1).match(/../g).map(hex=>parseInt(hex,16));
 const target=ink(fill)==='#fff'?255:0;
 return '#'+channels.map(c=>Math.round(c*.68+target*.32).toString(16).padStart(2,'0')).join('');
}
const heading=$('#heading');
function movePanel(x,y){
 dialog.style.left=Math.max(8,Math.min(x,innerWidth-dialog.offsetWidth-8))+'px';
 dialog.style.top=Math.max(8,Math.min(y,innerHeight-dialog.offsetHeight-8))+'px';
}
heading.onpointerdown=e=>{
 if(!dialog.classList.contains('floating')||e.button!==0||!e.isPrimary)return;
 const rect=dialog.getBoundingClientRect();
 const dx=e.clientX-rect.left,dy=e.clientY-rect.top;
 heading.setPointerCapture(e.pointerId);
 heading.onpointermove=event=>{
  if(event.pointerId===e.pointerId)movePanel(event.clientX-dx,event.clientY-dy);
 };
 heading.onlostpointercapture=()=>heading.onpointermove=null;
};
window.addEventListener('resize',()=>{
 if(dialog.open&&pending.mode==='edit')movePanel(dialog.offsetLeft,dialog.offsetTop);
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&dialog.open&&pending.mode==='edit'&&!document.querySelector('dialog:modal'))dialog.close();
});
function editor(mode,node,index){
 if(dialog.open)dialog.close();
 const editing=mode==='edit', fresh=mode==='fresh', deleting=mode==='delete';
 $('#heading').textContent=t({edit:'Node settings',add:'Add idea',fresh:'New map',delete:'Remove idea?'}[mode]);
 $('#save').textContent=t({edit:'Save',add:'Add idea',fresh:'Create map',delete:'Remove'}[mode]);
 $('#save').classList.toggle('danger',deleting);
 $('#message').textContent='';
 $('#fields').hidden=deleting;
 idea.parentElement.hidden=idea.disabled=deleting||editing;
 idea.value=editing?node.name:'';
 dialog.classList.toggle('floating',editing);
 $('#editingNode').hidden=!editing;
 $('#editingNode').textContent=editing?node.name:'';
 $('fieldset').hidden=$('fieldset').disabled=fresh||deleting;
 group.value=index??0;updateStyle();
 pending={mode,node};
 if(editing)dialog.show();else dialog.showModal();
 placePanel(dialog,nodeElements.get(node)||($('#fresh').offsetWidth?$('#fresh'):$('#export')));
 if(deleting)$('#cancel').focus();
 else if(editing)groupName.select();
 else idea.select();
}
function removeNodes(nodes){
 const candidates=new Set(nodes);
 candidates.delete(map.root);
 const roots=[];
 let count=0;
 function visit(node,parent,covered){
  const include=candidates.has(node);
  if(include&&!covered)roots.push({node,parent});
  if(covered||include)count++;
  for(const child of node.children)visit(child,node,covered||include);
 }
 visit(map.root,null,false);
 if(!roots.length)return;
 const first=roots[0].node;
 editor('delete',first);
 pending.roots=roots;
 const nested=count-roots.length;
 const names=roots.map(({node})=>'“'+node.name+'”').join(', ');
 if(roots.length>1)$('#heading').textContent=t('Remove ideas?');
 $('#message').textContent=de
  ? names+(nested?' und '+nested+' untergeordnete Idee'+(nested===1?'':'n'):'')+' entfernen?'
  : 'Remove '+names+(nested?' and '+nested+' nested idea'+(nested===1?'':'s'):'')+'?';
 placePanel(dialog,nodeElements.get(first));
}
$('#removeMany').onclick=()=>removeNodes(selected);
document.addEventListener('keydown',e=>{
 if(!['Backspace','Delete'].includes(e.key)||e.isComposing||e.repeat||
    e.target.closest('input,textarea,select,[contenteditable]')||document.querySelector('dialog:modal'))return;
 const single=e.target.closest('button.name')?.closest('.node')?.mapNode||touchNode?.node;
 if((!selecting&&!single)||activeActions||!$('#formats').hidden)return;
 e.preventDefault();
 removeNodes(selecting?selected:[single]);
});
$('#cancel').onclick=()=>dialog.close();
$('#compactFresh').onclick=()=>{menu(false);$('#fresh').click()};
$('#fresh').onclick=()=>beforeReplace(()=>editor('fresh'));
$('form').onsubmit=e=>{
 e.preventDefault();
 const {mode,node}=pending;
 const name=idea.value.trim(),index=Number(group.value);
 if(!idea.disabled&&!name){idea.focus();return}
 if(groupName.matches(':enabled')&&!groupName.value.trim()){groupName.focus();return}
 remember(past,mode==='delete');future.length=0;
 if(mode==='delete'){
  for(const {node,parent} of pending.roots)parent.children.splice(parent.children.indexOf(node),1);
  clearSelection();
 }
 else if(mode==='fresh'){localId=null;map=blank(name)}
 else {
  const fill=selectedFill(),border=selectedBorder();
  map.groups[index]={name:groupName.value.trim(),fill,border,line:$('#line').value};
  if(mode==='edit')node.group=index;
  if(mode==='add')node.children.push({name,group:index,children:[]});
 }
 dialog.close();render(mode==='delete');persist();
 if(mode==='add'||mode==='fresh')fit();
};
// Keep the browser's line breaks when converting wrapped labels to SVG text.
function labelRows(label){
 const range=document.createRange(),rows=[];
 const text=label.firstChild;
 let offset=0;
 for(const char of text.data){
  range.setStart(text,offset);offset+=char.length;range.setEnd(text,offset);
  const rect=range.getBoundingClientRect();
  if(!rect.width)continue;
  if(!rows.length||Math.abs(rows.at(-1).top-rect.top)>0.1)rows.push({top:rect.top,text:'',width:0});
  const row=rows.at(-1);
  row.text+=char;row.width+=rect.width/scale;
 }
 return rows;
}
function exportMap(){
 const width=Math.ceil(bounds.right-bounds.left)+80,height=Math.ceil(bounds.bottom-bounds.top)+80;
 const image=vector('svg',{width,height,viewBox:[bounds.left-40,bounds.top-40,width,height].join(' ')});
 image.append(vector('rect',{x:bounds.left-40,y:bounds.top-40,width,height,fill:'#f8f9fd'}));
 for(const link of links.children)if(!link.matches('.connector-hit,.frame-hit'))image.append(link.cloneNode(true));
 for(const el of world.querySelectorAll('.node')){
  const label=el.querySelector('.name'),style=getComputedStyle(label),box=getComputedStyle(el);
  const x=parseFloat(el.style.left),y=parseFloat(el.style.top),w=el.offsetWidth,h=el.offsetHeight;
  const group=vector('g',{transform:`translate(${x} ${y})`});
  const stroke=parseFloat(box.borderTopWidth);
  group.append(vector('rect',{x:stroke/2,y:stroke/2,width:w-stroke,height:h-stroke,
   rx:parseFloat(box.borderRadius),fill:box.backgroundColor,stroke:box.borderTopColor,'stroke-width':stroke,
   'stroke-dasharray':({dotted:'0.2 5',dashed:'7 5'})[box.borderTopStyle]||'none','stroke-linecap':'round'}));
  const rows=labelRows(label);
  for(const row of rows){
   const offset=(row.top-(rows[0].top+rows.at(-1).top)/2)/scale;
   const text=vector('text',{x:w/2,y:h/2+offset+parseFloat(style.fontSize)*.34,
    'text-anchor':'middle','font-family':'Outfit, sans-serif','font-size':style.fontSize,
    'font-weight':style.fontWeight,fill:style.color,opacity:style.opacity,
    textLength:row.width,lengthAdjust:'spacingAndGlyphs'});
   text.textContent=row.text;
   group.append(text);
  }
  if(el.classList.contains('excluded')){
   const radius=parseFloat(box.borderRadius);
   const t=(radius-Math.sqrt(2*radius*radius*w*h)/(w+h))*(w+h)/(w*w+h*h);
   const strokeColor=el.querySelector('.slash line').getAttribute('stroke');
   group.append(vector('line',{x1:t*w,y1:t*h,x2:w*(1-t),y2:h*(1-t),stroke:strokeColor,'stroke-width':3}));
  }
  if(el.classList.contains('highlighted')){
   group.append(vector('rect',{x:-1.5,y:-1.5,width:w+3,height:h+3,rx:parseFloat(box.borderRadius)+1.5,stroke:'#efa900','stroke-width':3,fill:'none'}));
  }
  image.append(group);
 }
 for(const caption of world.querySelectorAll('.frame-label:not(.empty)')){
  const x=parseFloat(caption.style.left),y=parseFloat(caption.style.top),w=caption.offsetWidth;
  const text=vector('text',{x:x+w/2,y:y+5,'text-anchor':'middle','font-family':'Outfit, sans-serif','font-size':14,'font-weight':550,fill:'white',textLength:w-20,lengthAdjust:'spacingAndGlyphs'});
  text.textContent=caption.textContent;
  image.append(vector('rect',{x,y:y-13,width:w,height:26,rx:8,fill:'#59647e'}),text);
 }
 return {width,height,blob:new Blob([new XMLSerializer().serializeToString(image)],{type:'image/svg+xml;charset=utf-8'})};
}
function menu(open){
 if(open)closeActions();
 $('#formats').hidden=!open;
 $('#export').setAttribute('aria-expanded',String(open));
}
$('#export').onclick=()=>menu($('#formats').hidden);
document.addEventListener('click',e=>{if(!e.target.closest('.export'))menu(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)});
async function download(format){
 menu(false);
 await document.fonts.ready;
 const {width,height,blob}=format==='json'
  ? {blob:new Blob([JSON.stringify({version:1,...map},null,2)],{type:'application/json'})}
  : exportMap();
 let url=URL.createObjectURL(blob);
 try{
  if(format==='png'){
   const img=new Image();
   img.src=url;await img.decode();
   const canvas=document.createElement('canvas');
   const ratio=Math.min(2,8192/Math.max(width,height),Math.sqrt(32000000/(width*height)));
   canvas.width=Math.ceil(width*ratio);canvas.height=Math.ceil(height*ratio);
   canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
   URL.revokeObjectURL(url);
   const png=await new Promise(resolve=>canvas.toBlob(resolve));
   url=URL.createObjectURL(png);
  }
  const a=document.createElement('a');
  a.download=map.root.name.replace(/[^\p{L}\p{N} _-]/gu,'').trim()||'Mind map';
  a.download+='.'+format;a.href=url;a.click();
 }catch{
  alert(t('Could not export the map. Try saving as SVG.'));
 }finally{setTimeout(()=>URL.revokeObjectURL(url),30000)}
}
$('#png').onclick=()=>download('png');
$('#svg').onclick=()=>download('svg');
$('#json').onclick=()=>download('json');

// Keep explicit copies independent of the working map's existing autosave key.
const copyPrefix=key+'.copy.';
const savePrompt=$('#savePrompt'),savedMaps=$('#savedMaps');
const saveFailure='Could not save a copy. Export the map as a file first.';
function copyData(){
 return JSON.stringify({version:1,...readMap({version:1,...map})});
}
function saveCopy(asCopy=false){
 try{
  const id=!asCopy&&localId?.startsWith(copyPrefix)&&localStorage.getItem(localId)
   ? localId : copyPrefix+Date.now()+'.'+Math.random().toString(36).slice(2);
  localStorage.setItem(id,copyData());
  localStorage.setItem(id+'.updatedAt',String(Date.now()));
  localId=id;persist();
  $('#status').textContent=t(asCopy?'Copy saved':'Saved');
  return true;
 }catch{
  return false;
 }
}
function copyKeys(){
 return Object.keys(localStorage).filter(id=>id.startsWith(copyPrefix)&&!id.endsWith('.updatedAt'))
  .sort((a,b)=>savedTime(b)-savedTime(a));
}
function savedTime(id){
 return Number(localStorage.getItem(id+'.updatedAt')||id.slice(copyPrefix.length).split('.')[0]);
}
function beforeReplace(proceed){
 let saved=false;
 try{
  const current=copyData();
  saved=isExample||(localId?localStorage.getItem(localId)===current:copyKeys().some(id=>localStorage.getItem(id)===current));
 }catch{ /* Offer file export if the browser blocks storage. */ }
 if(saved){proceed();return}
 $('#currentTitle').textContent=map.root.name;
 $('#saveError').hidden=true;
 $('#keepMap').onclick=()=>{
  if(!saveCopy()){
   $('#saveError').textContent=t(saveFailure);
   $('#saveError').hidden=false;
   return;
  }
  savePrompt.close();proceed();
 };
 $('#skipSave').onclick=()=>{savePrompt.close();proceed()};
 savePrompt.showModal();placePanel(savePrompt,$('#quickSave'));
}
$('#cancelSwitch').onclick=()=>savePrompt.close();
$('#saveLocal').onclick=()=>{
 menu(false);
 if(!saveCopy(true))alert(t(saveFailure));
};
for(const [target,source] of [['quickSave','saveLocal'],['quickOpen','openLocal']]){
 $('#'+target).append($('#'+source+' svg').cloneNode(true));
}
$('#quickSave').onclick=()=>{
 if(!saveCopy())alert(t(saveFailure));
};
$('#quickOpen').onclick=showCopies;
document.addEventListener('keydown',e=>{
 if(!(e.ctrlKey||e.metaKey)||e.altKey||document.querySelector('dialog:modal'))return;
 const key=e.key.toLowerCase();
 if(key!=='s'&&key!=='o')return;
 e.preventDefault();
 if(e.repeat)return;
 document.querySelector('.title-input')?.blur();
 $(key==='s'?'#quickSave':'#quickOpen').click();
});
function switchMap(next,id=null){
 beforeReplace(()=>{
  remember(past);future.length=0;
  clearSelection();map=next;localId=id;
  render();fit();persist();
 });
}
function showCopies(){
 menu(false);closeActions();
 const list=$('#localList');
 list.replaceChildren();
 try{
  for(const id of copyKeys()){
   const entry=document.createElement('div');
   const date=new Date(savedTime(id));
   let next;
   try{next=readMap(JSON.parse(localStorage.getItem(id)))}catch{}
   const open=button(entry,next?.root.name||t('Could not access saved maps.'), '',()=>{
    savedMaps.close();
    if(id!==localId||copyData()!==localStorage.getItem(id))switchMap(next,id);
   });
   open.disabled=!next;
   const stamp=document.createElement('small');
   stamp.textContent=date.toLocaleString(de?'de-DE':'en-GB');
   open.append(stamp);
   open.removeAttribute('aria-label');
   button(entry,t('Delete copy'),t('Delete copy'),()=>{
    if(!confirm(t('Delete this saved copy?')+'\n'+open.innerText))return;
    try{localStorage.removeItem(id);localStorage.removeItem(id+'.updatedAt');if(localId===id)localId=null;showCopies()}
    catch{alert(t('Could not access saved maps.'))}
   });
   list.append(entry);
  }
  if(!list.children.length)list.textContent=t('No saved maps yet.');
 }catch{list.textContent=t('Could not access saved maps.')}
 if(!savedMaps.open)savedMaps.showModal();
 placePanel(savedMaps,$('#quickOpen'));
}
$('#openLocal').onclick=showCopies;
$('#closeLocal').onclick=()=>savedMaps.close();

function readMap(data){
 function check(valid){
  if(!valid)throw new Error('Invalid Mind Mapper file');
 }
 function label(value){
  check(typeof value==='string'&&value.trim().length>0);
  return value;
 }
 check(data?.version===1&&Array.isArray(data.groups)&&data.groups.length>0);
 const groups=data.groups.map(({name,fill,border,line})=>{
  check([fill,border].every(v=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v)));
  check(['Solid','Dashed','Dotted','None'].includes(line));
  return {name:label(name),fill,border,line};
 });
 function readNode({name,group,children,skip,highlight,dx,dy,width,height,frame}){
  check(Number.isInteger(group)&&group>=0&&group<groups.length&&Array.isArray(children));
  check(skip===undefined||typeof skip==='boolean');
  check(highlight===undefined||typeof highlight==='boolean');
  check([dx,dy].every(v=>v===undefined||Number.isFinite(v)));
  check([width,height].every(v=>v===undefined||(Number.isFinite(v)&&v>0)));
  check(frame===undefined||(Number.isSafeInteger(frame)&&frame>0));
  return {name:label(name),group,children:children.map(readNode),skip,highlight,dx,dy,width,height,frame};
 }
 const frameLabels={};
 for(const [id,value] of Object.entries(data.frameLabels??{})){
  check(/^[1-9]\d*$/.test(id));
  frameLabels[id]=label(value);
 }
 return {groups,root:readNode(data.root),frameLabels};
}
const jsonFile=$('#jsonFile');
$('#openJson').onclick=()=>{
 menu(false);
 jsonFile.click();
};
jsonFile.onchange=async()=>{
 const [file]=jsonFile.files;
 if(!file)return;
 jsonFile.value='';
 let imported;
 try{
  imported=readMap(JSON.parse(await file.text()));
 }catch{
  alert(t('Could not read this map. Choose a JSON file exported by Mind Mapper.'));
  return;
 }
 switchMap(imported);
};
render();fit();
document.fonts.ready.then(()=>{render();fit()});
