'use strict';

function tr(ru,en){
  return document.documentElement.lang==='en'?en:ru;
}

function displayName(value){
  return document.documentElement.lang==='en'?value.toUpperCase().slice(0,20):cyrillicName(value);
}

// Keep the original spelling for editing and matching saved scores.
function cyrillicName(value){
  const letters={
    SHCH:'Щ',TSCH:'Ч',SCH:'Ш',SH:'Ш',CH:'Ч',ZH:'Ж',KH:'Х',TS:'Ц',
    YA:'Я',YU:'Ю',YO:'Ё',JA:'Я',JU:'Ю',JO:'ЙО',PH:'Ф',TH:'Т',CK:'К',
    A:'А',B:'Б',C:'К',D:'Д',E:'Е',F:'Ф',G:'Г',H:'Х',I:'И',J:'Й',
    K:'К',L:'Л',M:'М',N:'Н',O:'О',P:'П',Q:'К',R:'Р',S:'С',T:'Т',
    U:'У',V:'В',W:'В',X:'КС',Y:'Й',Z:'З',Ä:'Э',Ö:'Ё',Ü:'Ю'
  };
  return value.toUpperCase().normalize('NFC').replace(/SHCH|TSCH|SCH|SH|CH|ZH|KH|TS|YA|YU|YO|JA|JU|JO|PH|TH|CK|[A-ZÄÖÜ]/g,
      part=>letters[part]).slice(0,20);
}

function newRun(){
  return {lives:5,points:0,bankrupt:false,cleared:0,best:levels.map(()=>0)};
}
let run=newRun();
const lost=()=>!run.lives||run.bankrupt;
const finished=()=>lost()||run.cleared===levels.length;
function changeScore(delta){
  run.points+=delta;
  if(run.points<0&&run.best.some(count=>count>0)){
    run.points=0;
    run.bankrupt=true;
  }
}
const leaderboard=(()=>{
  const player=document.getElementById('player');
  let open=false;
  const key='genetic-engineering.scores.v1';
  let name='',rows=[],available=true;
  function load(){
    try{
      const data=JSON.parse(localStorage.getItem(key)||'{}');
      rows=Array.isArray(data.rows)?data.rows.filter(r=>typeof r?.name==='string'&&Number.isInteger(r.points)&&Number.isInteger(r.cleared)):[];
      return typeof data.name==='string'?data.name:'';
    }catch{available=false;return '';}
  }
  name=load();
  function record(){
    if(!name)return;
    if(available)load();
    const previous=rows.find(r=>r.name.toLowerCase()===name.toLowerCase());
    if(run.points>0&&(!previous||run.points>previous.points||run.points===previous.points&&run.cleared>previous.cleared)){
      rows=rows.filter(r=>r!==previous);
      rows.push({name,points:run.points,cleared:run.cleared});
      rows.sort((a,b)=>b.points-a.points||b.cleared-a.cleared);
      rows=rows.slice(0,10);
    }
    try{localStorage.setItem(key,JSON.stringify({name,rows}));}catch{available=false;}
  }
  function render(){
    if(!player.hidden){
      print(10,4,lost()?tr('КОНЕЦ ИГРЫ','GAME OVER'):tr('ПОБЕДА!','VICTORY!'));
      print(10,6,tr('ОЧКИ ','SCORE ')+run.points);
      print(10,8,tr('ИМЯ ИГРОКА','PLAYER NAME'));
      print(10,9,player.value.toUpperCase().slice(0,20)+'_');
      print(10,13,tr('ВВОД   СОХРАНИТЬ','ENTER   SAVE'));
      screenGrid.ariaLabel=tr('Введите имя игрока','Enter player name');
      return;
    }
    print(3,1,lost()?tr('КОНЕЦ ИГРЫ','GAME OVER'):tr('ПОБЕДА!','VICTORY!'));
    print(28,1,tr('ОЧКИ ','SCORE ')+run.points);
    print(3,3,tr('РЕКОРДЫ','HIGH SCORES'));
    print(16,3,displayName(name));
    print(3,5,tr('   ИГРОК               УРОВНИ    ОЧКИ','   PLAYER              LEVELS   SCORE'));
    for(let i=0;i<10;i++){
      const row=rows[i];
      print(3,6+i,String(i+1).padStart(2)+' '+(row?displayName(row.name).padEnd(20)+String(row.cleared).padStart(6)+String(row.points).padStart(8):'--------------------     -       -'));
    }
    print(3,17,tr('ВВОД   НОВАЯ ИГРА','ENTER   NEW GAME'));
    if(!available)print(26,17,tr('НЕТ ПАМЯТИ','NO STORAGE'));
    screenGrid.ariaLabel=tr('Рекорды. ','High scores. ')+rows.map(r=>displayName(r.name)+' '+r.points).join(', ');
  }
  function show(){
    open=true;
    player.hidden=false;
    player.value=name;
    draw();
    player.focus({preventScroll:true});
    player.select();
  }
  function proceed(){
    if(player.hidden){
      open=false;
      run=newRun();
      return start(0);
    }
    if(!player.value.trim())return player.focus();
    name=player.value.trim();
    player.hidden=true;
    record();
    draw();
  }
  player.setAttribute('aria-label','Имя игрока');
  player.oninput=()=>draw();
  function tap(y){
    if(y>=(player.hidden?16:12))proceed();
    else if(!player.hidden)player.focus();
  }
  return {show,proceed,tap,render,get open(){return open;}};
})();

function award(index,game){
  const count=game.filled.size/4;
  if(count<=run.best[index])return;
  run.best[index]=count;
  changeScore(100);
  if(game.won){run.points+=50*run.lives;run.cleared++;}
}
