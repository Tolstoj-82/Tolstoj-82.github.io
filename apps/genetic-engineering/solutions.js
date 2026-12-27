'use strict';
const solutions=[
  [
    "DDDDDDDDDD",
    "DDDDDDDDDD",
    "RDDDDDDDDZD",
    "LDDDDDDDX",
    "LDDDDDX",
    "RDDDDDXD",
    "RRDDXRDDDDDDL",
    "DDD",
    "RRDDDDLZ",
    "RRDDZD"
  ],
  [
    "RRDDDDDDDDDDXXD",
    "LDDDDDDDDDDD",
    "RRDDDDDDDDDD",
    "LDDDDDDDDDD",
    "DDDDDDD",
    "RDDDDDDD"
  ],
  [
    "RDDDDDDDDDDD",
    "LDDDDDDDDDDZ",
    "RDDDDDDDDDX",
    "DDDDDDXDD",
    "RRRRDDDDDDDDD",
    "LLDDDDDDDXXD",
    "RRDDDDDDDXX",
    "RRRDDDDDD",
    "LDDDDDDX",
    "LLDDDDDDD",
    "RDDDDDX",
    "DDDXXD"
  ],
  [
    "RRRDDDDDDDDDDXXD",
    "DDDDDDDDDDD",
    "LLDDDDDDDDDDD",
    "RRRDDDDDDDDDD",
    "RDDDDDDDDZD",
    "LDDDDDDDZDDZ",
    "RRDDDDDDDD",
    "LDDDDDDDD",
    "DDDDD",
    "RRDDDDXXD",
    "LDDDDD",
    "RRRDDDD",
    "LDDDD",
    "RRRDD",
    "DD",
    "LLDDD"
  ],
  [
    "RDDDDDDDDDDD",
    "RDDDDDDDDD",
    "LDDDDDDDDZ",
    "RDDDDDDDX",
    "DDDDXDD",
    "RRRDDDDDDD",
    "LLDDDDDXXD",
    "RRRDDDDD",
    "RDDDDZ",
    "LLDDDDXXD",
    "RRRDDDXXD",
    "LDDDD",
    "D",
    "RD"
  ],
  [
    "RRDDDDDDDDDDD",
    "LDDDDDDDDDDXXD",
    "RRRDDDDDDDDDZ",
    "DDDDDDDDDDR",
    "LDDDDDDDDDXX",
    "LDDDDDDD",
    "RDDDDDDD",
    "RRDDDDD",
    "LDDDDXDXR",
    "LLDDXD",
    "RRRDDDZ",
    "LDXDD",
    "RDDXX"
  ],
  [
    "RDDDDDDDDDDD",
    "LDDDDDDDDDDZ",
    "RDDDDDDDDDX",
    "DDDDDDXDD",
    "RRRDDDDDDDDX",
    "RRDDDDDDZD",
    "LDDDDDDDD",
    "LLDDDDDXLD",
    "RRRDDDDDD",
    "DDDDDXXD",
    "RDDDDD",
    "RRDDDX",
    "LDDDD",
    "DD"
  ],
  [
    "RDDDDDDDDDDD",
    "RRDDDDDDDDDX",
    "DDDDDDDDXXD",
    "LLDDDDDDDDXLD",
    "RRRDDDDDDDD",
    "DDDDDDDXXD",
    "LLDDDDDDXLD",
    "RDDDDDDD",
    "DDDDDD"
  ],
  [
    "RDDDDDDDDDDD",
    "LDDDDDDDDDDX",
    "RRRDDDDDDDDDD",
    "LLDDDDDDDXLDD",
    "RDDDDDDDDD",
    "RDDDDDDDX",
    "RRRDDDDDX",
    "RRDDDZDD"
  ],
  [
    "RRRDDDDDDDDDDZR",
    "RDDDDDDDDDDD",
    "LLDDDDDDDDDDXL",
    "RRDDDDDDDDZD",
    "LDDDDDDDDXD",
    "RDDDDDDDD",
    "RRRDDDDDDD",
    "LLDDDDDDXDX",
    "DDDDD",
    "RDDDDD"
  ],
  [
    "RRRDDDDDDDDDDD",
    "LDDDDDDDDDDD",
    "RDDDDDDDDDZ",
    "LLDDDDDDDDDX",
    "RRDDDDDDDXD",
    "DDDDDDDX",
    "RRRDDDDDZRD",
    "LLDDDDDDXDX",
    "RRDDDDDD",
    "LLDDDDDD",
    "RDDDDD"
  ],
  [
    "RRRDDDDDDDDDDX",
    "LLDDDDDDDDDDXL",
    "RDDDDDDDDDD",
    "RDDDDDDDD",
    "LLDDDDDDDD",
    "RRRDDDDDDDD",
    "RDDDDDDZ",
    "LLDDDDDDDR",
    "RRRDDDDDZR",
    "LLDDDDDXL"
  ],
  [
    "RRRDDDDDDDDDDXXD",
    "DDDDDDDDDDD",
    "LLDDDDDDDDDDD",
    "RRDDDDDDDXRRD",
    "RDDDDDDDDDX",
    "LDDDDDDDDDX",
    "LLDDDDDDDDD",
    "DDDDDDX",
    "LDDDZDDD",
    "RDDDX",
    "LDDDXXD",
    "LDDXXD"
  ],
  [
    "RRDDDDDDDDDDD",
    "LDDDDDDDDDDD",
    "RRDDDDDDDDD",
    "LDDDDDDDDXXD",
    "RRRDDDDDDDX",
    "DDDDDDDXXD",
    "RDDDDDDD",
    "LLDDDDDDD",
    "RRDDDXRRD",
    "LDDDDD",
    "RRDDDDD",
    "LLDDDXLD"
  ],
  [
    "RRRDDDDDDDDDDD",
    "LLDDDDDDDDDDD",
    "RDDDDDDDDDXDX",
    "LLDDDDDDDDDX",
    "RRDDDDDDDDD",
    "RDDDDDDDD",
    "RDDDDDD",
    "LLDDDDDDX",
    "RRDDDDD",
    "DDDDD",
    "RRDDX",
    "LDDDZ",
    "URRRDXDD",
    "LLDXX"
  ]
];
const commands={D:'ArrowDown',U:'ArrowUp',L:'ArrowLeft',R:'ArrowRight',X:'x',Z:'z'};

if(typeof module!=='undefined')module.exports={solutions,commands,solutionPieces};

// Replay on a separate board so a reveal never changes the player's progress.
function solutionPieces(index,board=puzzle(levels[index])){
  return solutions[index].map(path=>{
    for(const key of path)board.input(commands[key]);
    const cells=board.active();
    board.input('Enter');
    return cells;
  });
}

// Follow the exposed edges clockwise, then inset and round the corners.
function outline(cells){
  const edges=new Map();
  for(const n of cells){
    if(!cells.includes(n-10))edges.set(n,n+1);
    if(!cells.includes(n+1))edges.set(n+1,n+11);
    if(!cells.includes(n+10))edges.set(n+11,n+10);
    if(!cells.includes(n-1))edges.set(n+10,n);
  }
  const vertices=[];
  let n=edges.keys().next().value;
  for(let i=0;i<edges.size;i++){
    vertices.push([n%10*32,Math.floor(n/10)*32]);
    n=edges.get(n);
  }
  const corners=[];
  vertices.forEach(([x,y],i)=>{
    const [px,py]=vertices.at(i-1),[nx,ny]=vertices[(i+1)%vertices.length];
    const dx=(x-px)/32,dy=(y-py)/32,ex=(nx-x)/32,ey=(ny-y)/32;
    if(dx===ex&&dy===ey)return;
    x-=2.5*(dy+ey);
    y+=2.5*(dx+ex);
    corners.push([x-5*dx,y-5*dy]+' Q'+[x,y]+' '+[x+5*ex,y+5*ey]);
  });
  return 'M'+corners.join(' L')+' Z';
}
function drawSolution(index){
  const pieces=solutionPieces(index);
  const palette=['#096e67','#415bc4','#af4b13','#933d87','#486e17','#0867a1','#b62c54'];
  const colors=[];
  const paths=pieces.map((cells,i)=>{
    const neighbors=pieces.slice(0,i).flatMap((other,j)=>
      cells.some(n=>other.some(m=>[1,10].includes(Math.abs(m-n))))?[colors[j]]:[]);
    const color=colors[i]=palette.find(c=>!neighbors.includes(c))||palette[i%palette.length];
    const distance=n=>cells.reduce((sum,m)=>sum+Math.abs(n%10-m%10)+Math.abs(Math.floor(n/10)-Math.floor(m/10)),0);
    const best=Math.min(...cells.map(distance));
    const middle=cells.filter(n=>distance(n)===best);
    const mean=axis=>middle.reduce((sum,n)=>sum+axis(n),0)/middle.length*32+16;
    return '<path d="'+outline(cells)+'" fill="'+color+'" fill-opacity=".14" stroke="'+color+'" stroke-width="2"/>'+
      '<text x="'+(mean(n=>n%10))+'" y="'+(mean(n=>Math.floor(n/10)))+'" fill="'+color+'">'+(i+1)+'</text>';
  });
  const cells=pieces.flat();
  const xs=cells.map(n=>n%10),ys=cells.map(n=>Math.floor(n/10));
  const x=Math.min(...xs),y=Math.min(...ys);
  const w=(Math.max(...xs)-x+1)*32,h=(Math.max(...ys)-y+1)*32;
  document.getElementById('diagram').innerHTML='<svg role="img" aria-label="Level '+(index+1)+' solution" viewBox="'+
    [x*32,y*32,w,h].join(' ')+'" >'+paths.join('')+'</svg>';
}
