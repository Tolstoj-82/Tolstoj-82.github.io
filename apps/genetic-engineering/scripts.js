'use strict';

const screenGrid = document.querySelector('canvas');
const ctx = screenGrid.getContext('2d', {alpha:false});
let level = 0, game, mistake=false, noticeTimer;
const instructions=document.getElementById('instructions');
const language=document.getElementById('language');
language.onclick=()=>{
  document.documentElement.lang=tr('en','ru');
  document.title=tr('Генная инженерия','Genetic Engineering');
  language.ariaLabel=tr('Switch to English','Переключить на русский');
  language.lang=tr('en','ru');
  const player=document.getElementById('player');
  player.ariaLabel=tr('Имя игрока','Player name');
  language.blur();
  if(!player.hidden)player.focus();
  draw();
};
let solutionLevel=0,pausedRun=null;
const tryPuzzle=document.getElementById('try-puzzle');
tryPuzzle.onclick=()=>{
  pausedRun??={game,level};
  instructions.close();
  start(solutionLevel);
};
function resumeRun(){
  clearTimeout(noticeTimer);
  mistake=false;
  ({game,level}=pausedRun);
  pausedRun=null;
  if(game.won)advanceSoon();
  draw();
}
function advanceSoon(){
  nextLevelTimer=setTimeout(()=>start(level+1),2000);
}
function browseSolution(index){
  solutionLevel=(index+levels.length)%levels.length;
  document.getElementById('help-title').textContent='Level '+(solutionLevel+1)+' / '+levels[solutionLevel].name;
  tryPuzzle.hidden=leaderboard.open;
  drawSolution(solutionLevel);
}
document.getElementById('previous-solution').onclick=()=>browseSolution(solutionLevel-1);
document.getElementById('next-solution').onclick=()=>browseSolution(solutionLevel+1);
instructions.addEventListener('keydown',event=>{
  if(document.getElementById('solution').hidden)return;
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
    event.preventDefault();
    browseSolution(solutionLevel+(event.key==='ArrowLeft'?-1:1));
  }
});
function showSolution(visible){
  document.getElementById('help-body').hidden=visible;
  document.getElementById('solution').hidden=!visible;
  if(visible)browseSolution(level);
  else document.getElementById('help-title').textContent='How to play';
  document.getElementById(visible?'solution':'help-body').scrollTop=0;
  if(instructions.open)document.getElementById(visible?'back':'reveal').focus({preventScroll:true});
}
document.getElementById('reveal').onclick=()=>showSolution(true);
document.getElementById('back').onclick=()=>showSolution(false);
document.getElementById('info').onclick=()=>{
  showSolution(false);
  instructions.showModal();
};
instructions.onclose=()=>document.getElementById('info').blur();
instructions.onclick=e=>{
  if(e.target!==instructions)return;
  const r=instructions.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)instructions.close();
};

// One 8 by 16 character per position. The five column masks are doubled vertically.
const glyphs = {
  'С':'3e41414122','М':'7f020c027f','Ы':'7f4848307f','Л':'403e01017f',
  'Й':'7e2112097e','Ё':'7e4b4a4b42','Ф':'1c227f221c','Х':'6314081463',
  'Щ':'3f203f207f','Э':'224949493e','Ю':'7f083e413e','Ъ':'017f484830',
  '_':'4040404040','?':'0201510906',
  A:'7e1111117e',B:'7f49494936',C:'3e41414122',D:'7f4141221c',E:'7f49494941',
  F:'7f09090901',G:'3e4141497a',H:'7f0808087f',I:'00417f4100',J:'2040413f01',
  K:'7f08142241',L:'7f40404040',M:'7f020c027f',N:'7f0408107f',O:'3e4141413e',
  P:'7f09090906',Q:'3e4151215e',R:'7f09192946',S:'2649494932',T:'01017f0101',
  U:'3f4040403f',V:'1f2040201f',W:'7f2018207f',X:'6314081463',Y:'0708700807',Z:'6151494543',
  '-':'0808080808',
  'З':'2241494936','Ч':'070808087f','Ш':'7f407f407f','Ц':'3f20203f60',
  'Г':'7f01010101','Е':'7f49494941','Н':'7f0808087f','А':'7e1111117e',
  'Я':'463109097f','И':'7f2010087f','Ж':'77087f0877','Р':'7f09090906',
  'У':'4708281807','О':'3e4141413e','В':'7f49494936','Ь':'7f48484830',
  'Т':'01017f0101','К':'7f08142241','П':'7f0101017f','Д':'605e415f60',
  'Б':'7f49494931','!':'00005f0000','<':'0814224100','>':'0041221408',
  '=':'1414141414','.':'0000606000','0':'3e5149453e','1':'00427f4000',
  '2':'6251494946','3':'2241494936','4':'1814127f10','5':'2745454539',
  '6':'3c4a494930','7':'0171090503','8':'3649494936','9':'064949291e'
};
function print(col,row,text) {
  for (const char of text) {
    const x=col++*8, y=row*16;
    if(char===' ') continue;
    if(char==='█') {ctx.fillRect(x+1,y+1,6,14);continue;}
    const hex=glyphs[char]||glyphs['?'];
    for(let i=0;i<5;i++){
      const mask=parseInt(hex.slice(i*2,i*2+2),16);
      for(let j=0;j<7;j++) if(mask&(1<<j)) ctx.fillRect(x+1+i,y+1+j*2,1,2);
    }
  }
}
function draw(){
  ctx.fillStyle='#000';
  ctx.fillRect(0,0,352,304);
  ctx.fillStyle='#00ff00';
  if(leaderboard.open)return leaderboard.render();
  print(2,1,tr('ГЕННАЯ ИНЖЕНЕРИЯ','GENETIC ENGINEERING'));
  print(2,3,tr('УРОВЕНЬ ','LEVEL ')+(level+1));
  if(pausedRun){
    print(2,4,tr('ТРЕНИРОВКА','PRACTICE'));
    print(2,14,tr('< НАЗАД','< BACK'));
  }else{
    print(2,4,tr('ЖИЗНИ ','LIVES ')+run.lives);
    print(2,5,tr('ОЧКИ ','SCORE ')+run.points);
  }
  if(mistake)print(2,7,tr('ОШИБКА!','ERROR!'));
  if(!run.lives)print(2,9,tr('КОНЕЦ','END'));
  else if(game.won) print(2,9,tr('ПОБЕДА!','VICTORY!'));
  else if(game.next.length){
    const next=game.next;
    const center=axis=>Math.floor((3-Math.max(...next.map(p=>p[axis]))-Math.min(...next.map(p=>p[axis])))/2);
    for(const [y,x] of next)print(6+2*(x+center(1)),8+y+center(0),'██');
  }
  const active=new Set(game.active());
  for(let n=0;n<150;n++){
    const x=n%10, y=Math.floor(n/10);
    const pair=x===0?'<!':x===9?'!>':y===0||y===14?'==':
      active.has(n)||game.filled.has(n)?'██':game.target.has(n)?' .':'  ';
    print(22+x*2,2+y,pair);
  }
  screenGrid.ariaLabel=tr('Генная инженерия. Уровень ','Genetic Engineering. Level ')+(level+1)+(game.won?tr('. Победа!','. Victory!'):'');
}
let nextLevelTimer;
function start(index){
  clearTimeout(nextLevelTimer);
  if(finished())return leaderboard.show();
  clearTimeout(noticeTimer);
  mistake=false;
  level=(index+levels.length)%levels.length;
  game=puzzle(levels[level],solutionPieces(level));
  draw();
}
// One speaker voice. Each pitch replaces the previous one.
let speaker,voice;
function speakerCue(steps,duration){
  document.getElementById('beepSound').pause();
  try{
    speaker??=new AudioContext();
    speaker.resume().catch(()=>{});
    const osc=speaker.createOscillator(),gain=speaker.createGain();
    const now=speaker.currentTime;
    voice?.stop();
    voice=osc;
    osc.type='square';
    for(const [offset,hz] of steps)osc.frequency.setValueAtTime(hz,now+offset);
    gain.gain.setValueAtTime(.07,now);
    gain.gain.setValueAtTime(.07,now+duration-.01);
    gain.gain.linearRampToValueAtTime(0,now+duration);
    osc.connect(gain).connect(speaker.destination);
    osc.start(now);
    osc.stop(now+duration);
  }catch{ /* The terminal still shows the result if sound is blocked. */ }
}
function input(key){
  if(finished())return leaderboard.show();
  if(game.won)return;
  const outside=key==='Enter'&&game.active().some(cell=>!game.target.has(cell));
  const valid=game.input(key);
  if(!valid&&key!=='Enter'){
    if(key==='x'||key==='z')speakerCue([[0,310],[.04,155]],.10);
    else speakerCue([[0,120]],.055);
    return;
  }
  if(!pausedRun&&key!=='Enter')changeScore(-1);
  if(key==='Enter'){
    if(!valid){
      if(!pausedRun){
        run.lives--;
        changeScore(-50);
      }
      if(outside)speakerCue([[0,220],[.06,110],[.12,220],[.18,110]],.28);
      else speakerCue([[0,174],[.09,96]],.25);
      clearTimeout(noticeTimer);
      mistake=!finished();
      noticeTimer=setTimeout(()=>{mistake=false;draw();},1300);
      draw();
      if(finished())leaderboard.show();
      return;
    }else{
      mistake=false;
      if(!pausedRun)award(level,game);
    }
  }
  if(lost()){
    speakerCue([[0,174],[.09,96]],.25);
    return leaderboard.show();
  }
  if(game.won){
    if(!pausedRun&&!finished())advanceSoon();
    speakerCue([[0,440],[.08,660],[.16,880],[.26,1320]],.48);
  }else{
    voice?.stop();
    const audio=document.getElementById('beepSound');
    audio.currentTime=0;
    audio.play().catch(()=>{});
  }
  draw();
  if(finished())leaderboard.show();
}
document.addEventListener('keydown',event=>{
  if(instructions.open||event.target.matches?.('button')&&event.key==='Enter')return;
  if(leaderboard.open){
    if(event.key==='Enter'&&!event.isComposing){
      event.preventDefault();
      if(!event.repeat)leaderboard.proceed();
    }
    return;
  }
  if(pausedRun&&(event.key==='Escape'||(game.won&&event.key==='Enter'))){
    event.preventDefault();
    if(!event.repeat)resumeRun();
    return;
  }
  if(event.altKey||event.metaKey||event.ctrlKey)return;
  const key=({KeyZ:'z',KeyX:'x'})[event.code]||event.key;
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','x','z','Enter'].includes(key))return;
  if(event.target.matches?.('button'))event.target.blur();
  event.preventDefault();
  if(!event.repeat||key.startsWith('Arrow'))input(key);
});

// Keep the screen clear of touch controls. Drag to move, tap to rotate or place.
let drag;
function point(e){
  const rect=screenGrid.getBoundingClientRect();
  return {x:(e.clientX-rect.left)*22/rect.width,y:(e.clientY-rect.top)*19/rect.height};
}
screenGrid.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  screenGrid.setPointerCapture(e.pointerId);
  drag={...point(e),moved:false};
};
screenGrid.onpointermove=e=>{
  if(!drag||!e.isPrimary||leaderboard.open)return;
  const p=point(e);
  for(const axis of ['x','y']){
    while(Math.abs(p[axis]-drag[axis])>=1){
      const sign=Math.sign(p[axis]-drag[axis]);
      drag[axis]+=sign;
      drag.moved=true;
      input(axis==='x'?(sign>0?'ArrowRight':'ArrowLeft'):(sign>0?'ArrowDown':'ArrowUp'));
      if(leaderboard.open){drag=null;return;}
    }
  }
};
screenGrid.onpointerup=e=>{
  if(!e.isPrimary||!drag)return;
  const {x,y,moved}=drag;
  drag=null;
  if(moved)return;
  if(leaderboard.open)return leaderboard.tap(y);
  if(pausedRun&&(game.won||(x<11&&y>=13)))return resumeRun();
  if(game.won||finished())return input('Enter');
  if(x<11&&y<4)return;
  if(x<11)return input('Enter');
  input(x<16?'z':'x');
};
screenGrid.onpointercancel=()=>{drag=null;};
start(0);
