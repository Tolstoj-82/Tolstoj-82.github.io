'use strict';

// Search legal moves from spawn, including rotations around the original pivots.
// A placement is safe if any continuation works, even if it differs from the hint.
function makeSolver(level,target,shapes){
  const bit=n=>1n<<BigInt(n);
  const mask=cells=>Array.from(cells).reduce((m,n)=>m|bit(n),0n);
  const area=mask(target), moves={}, options=new Map();
  for(const n of target)options.set(n,[]);
  for(const type of new Set(level.pieces)){
    const states=new Map(),unique=new Set();
    const id=(x,y,r)=>((y*16+x)*4+r);
    for(let y=-2;y<=13;y++)for(let x=-2;x<=8;x++)for(let r=0;r<4;r++){
      const coords=shapes[type][r];
      if(coords.some(([v,u])=>x+u<1||x+u>8||y+v<1||y+v>13))continue;
      const cells=coords.map(([v,u])=>(y+v)*10+x+u);
      const bits=mask(cells),fits=(bits&area)===bits;
      const links=[id(x,y+1,r),id(x-1,y,r),id(x+1,y,r),id(x,y-1,r),id(x,y,(r+1)%4),id(x,y,(r+3)%4)];
      states.set(id(x,y,r),{bits,fits,links,bottom:Math.max(...cells)});
      if(fits&&!unique.has(bits)){
        unique.add(bits);
        for(const n of cells)options.get(n).push({type,bits});
      }
    }
    for(const s of states.values())s.links=s.links.map(i=>states.get(i)).filter(Boolean);
    moves[type]=states.get(id(3,1,0));
  }
  // Quickly reject gaps that cannot be tiled even without the movement constraints.
  function tiles(open,counts){
    if(!open)return true;
    let choices;
    for(const [n,entries] of options){
      if(!(open&bit(n)))continue;
      const valid=entries.filter(p=>counts[p.type]&&(p.bits&open)===p.bits);
      if(!valid.length)return false;
      if(!choices||valid.length<choices.length)choices=valid;
      if(choices.length===1)break;
    }
    for(const p of choices){
      counts[p.type]--;
      const ok=tiles(open^p.bits,counts);
      counts[p.type]++;
      if(ok)return true;
    }
    return false;
  }
  const memo=new Map();
  function visit(occupied,index){
    if(occupied===area)return true;
    if(memo.has(occupied))return memo.get(occupied);
    const counts={};
    for(const type of level.pieces.slice(index))counts[type]=(counts[type]||0)+1;
    const spawn=moves[level.pieces[index]];
    memo.set(occupied,false);
    if(spawn.bits&occupied||!tiles(area^occupied,counts))return false;
    const seen=new Set([spawn]),placements=new Map();
    for(const state of seen){
      if(state.fits)placements.set(state.bits,state);
      for(const other of state.links)if(!(occupied&other.bits))seen.add(other);
    }
    for(const p of [...placements.values()].sort((a,b)=>b.bottom-a.bottom)){
      if(visit(occupied|p.bits,index+1)){
        memo.set(occupied,true);
        return true;
      }
    }
    return false;
  }
  return filled=>visit(mask(filled),filled.size/4);
}
if(typeof module!=='undefined')module.exports=makeSolver;
