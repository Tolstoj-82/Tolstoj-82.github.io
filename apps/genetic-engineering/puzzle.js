'use strict';
const tetrominoes = {
    I: [
      [[2, 0], [2, 1], [2, 2], [2, 3]],
      [[0, 1], [1, 1], [2, 1], [3, 1]],
      [[2, 0], [2, 1], [2, 2], [2, 3]],
      [[0, 1], [1, 1], [2, 1], [3, 1]]

    ],
    O: [
      [[0, 0], [0, 1], [1, 0], [1, 1]],
      [[0, 0], [0, 1], [1, 0], [1, 1]],
      [[0, 0], [0, 1], [1, 0], [1, 1]],
      [[0, 0], [0, 1], [1, 0], [1, 1]]
    ],
    L: [
      [[1, 0], [1, 1], [1, 2], [0, 2]],
      [[0, 1], [1, 1], [2, 1], [2, 2]],
      [[1, 0], [1, 1], [1, 2], [2, 0]],
      [[0, 0], [0, 1], [1, 1], [2, 1]]
    ],
    J: [
      [[1, 0], [1, 1], [1, 2], [2, 2]],
      [[0, 1], [1, 1], [2, 1], [0, 2]],
      [[0, 0], [1, 0], [1, 1], [1, 2]],
      [[2, 0], [0, 1], [1, 1], [2, 1]]
    ],
    T: [
      [[0, 1], [1, 0], [1, 1], [1, 2]],
      [[0, 1], [1, 1], [2, 1], [1, 2]],
      [[1, 0], [1, 1], [1, 2], [2, 1]],
      [[1, 0], [0, 1], [1, 1], [2, 1]]
    ],
    S: [
      [[1, 0], [1, 1], [0, 1], [0, 2]],
      [[0, 1], [1, 1], [1, 2], [2, 2]],
      [[1, 0], [1, 1], [0, 1], [0, 2]],
      [[0, 1], [1, 1], [1, 2], [2, 2]]
    ],
    Z: [
      [[0, 0], [0, 1], [1, 1], [1, 2]],
      [[1, 1], [0, 2], [1, 2], [2, 1]],
      [[0, 0], [0, 1], [1, 1], [1, 2]],
      [[1, 1], [0, 2], [1, 2], [2, 1]]
    ]
  };


const levels = [
  {
    "name": "Classic",
    "widths": "4444444444",
    "pieces": "IOLTSZIOTL"
  },
  {
    "name": "Steps",
    "widths": "224466",
    "pieces": "JLZSIO"
  },
  {
    "name": "Cross",
    "widths": "44888844",
    "pieces": "TLSIOLTJZOZL"
  },
  {
    "name": "Hourglass",
    "widths": "8866446688",
    "pieces": "JTOZLTZSIJLOSJJO"
  },
  {
    "name": "Beacon",
    "widths": "224488884422",
    "pieces": "OTLSIZLJTJJSIO"
  },
  {
    "name": "Dumbbell",
    "widths": "6666226666",
    "pieces": "TJLSTIOZJITST"
  },
  {
    "name": "Crystal",
    "widths": "4466886644",
    "pieces": "TLSIJTOZZJOLSJ"
  },
  {
    "name": "Fish",
    "mask": [
      "...##...",
      "#.####..",
      "#######.",
      "########",
      "#######.",
      "#.####..",
      "...##..."
    ],
    "pieces": "OTLZZJTSS"
  },
  {
    "name": "Duck",
    "mask": [
      ".....##.",
      "....###.",
      "....####",
      "....##..",
      "#..###..",
      "#######.",
      ".######.",
      "..####.."
    ],
    "pieces": "TTOSOSLT"
  },
  {
    "name": "Turtle",
    "mask": [
      "...##...",
      "...##...",
      "#.####.#",
      "########",
      "..####..",
      "########",
      "#.####.#",
      "#..##..#"
    ],
    "pieces": "LOJTTOLJIO"
  },
  {
    "name": "Butterfly",
    "mask": [
      "...##...",
      "##.##.##",
      "########",
      "########",
      "..####..",
      ".######.",
      ".######.",
      ".##..##."
    ],
    "pieces": "OSTZLTJJLZO"
  },
  {
    "name": "Crab",
    "mask": [
      "#......#",
      "#..##..#",
      "##.##.##",
      ".######.",
      "########",
      ".######.",
      "##.##.##",
      "#......#"
    ],
    "pieces": "SZOJJZLLJL"
  },
  {
    "name": "Cat",
    "mask": [
      ".#..#...",
      ".####...",
      ".####...",
      ".####...",
      "..##....",
      ".####..#",
      ".####..#",
      "######.#",
      "######.#",
      "########"
    ],
    "pieces": "JTOITZSLJILJ"
  },
  {
    "name": "Owl",
    "mask": [
      "#......#",
      "##....##",
      "########",
      "##.##.##",
      "########",
      ".######.",
      ".######.",
      "..####..",
      ".##..##."
    ],
    "pieces": "ZSTJTJTOIJLT"
  },
  {
    "name": "Rabbit",
    "mask": [
      "###..###",
      ".##..##.",
      ".##..##.",
      "..####..",
      ".######.",
      ".######.",
      "..####..",
      "..####..",
      ".######.",
      ".######.",
      "###..###"
    ],
    "pieces": "TLJZTOJSJSITJT"
  }
];

function puzzle(level, placements) {
  // The original centered rows and the animal silhouettes share an eight-column grid.
  const rows=level.mask ?? [...level.widths].map(w=>'.'.repeat(4-w/2)+'#'.repeat(+w)+'.'.repeat(4-w/2));
  const target = new Set(), filled = new Set();
  rows.forEach((row,i)=>{
    const y=14-rows.length+i;
    [...row].forEach((cell,x)=>{if(cell==='#')target.add(y*10+x+1);});
  });
  let index = 0, x = 3, y = 1, rotation = 0;
  function active() {
    if (index === level.pieces.length) return [];
    return tetrominoes[level.pieces[index]][rotation].map(([dy,dx]) => (y+dy)*10+x+dx);
  }
  function input(key, canFinish) {
    if (index === level.pieces.length) return false;
    if (key === 'Enter') {
      const cells = active();
      const legal=cells.every(n => target.has(n) && !filled.has(n) &&
        (!placements || placements[index].includes(n)));
      if (!legal || (canFinish && !canFinish(new Set([...filled,...cells])))) {
        x=3; y=1; rotation=0;
        return false;
      }
      cells.forEach(n => filled.add(n));
      index++;
      x=3; y=1; rotation=0;
      return true;
    }
    const nx=x+Number(key==='ArrowRight')-Number(key==='ArrowLeft');
    const ny=y+Number(key==='ArrowDown')-Number(key==='ArrowUp');
    const nr=(rotation+Number(key==='x')-Number(key==='z')+4)%4;
    const type=level.pieces[index];
    const shape=tetrominoes[type][nr];
    // Correct only the vertical overhang, then try wall kicks at that height.
    let top=ny;
    if(nr!==rotation){
      for(const [dy] of shape)top=Math.max(1-dy,Math.min(top,13-dy));
    }
    const fits=left=>shape.every(([dy,dx])=>{
      const a=left+dx,b=top+dy;
      return a>=1 && a<=8 && b>=1 && b<=13 && !filled.has(b*10+a);
    });
    // Rotate in place first. Only the four-cell bar needs a two-column kick.
    const offsets=nr===rotation ? [0] : type==='I' ? [0,-1,1,-2,2] : [0,-1,1];
    for(const offset of offsets){
      if(!fits(nx+offset))continue;
      x=nx+offset; y=top; rotation=nr;
      return true;
    }
    return false;
  }
  return {input,active,target,filled,
    get won(){return filled.size===target.size;},
    get next(){return tetrominoes[level.pieces[index+1]]?.[0] ?? [];}
  };
}
if(typeof module!=='undefined')module.exports={levels,puzzle,tetrominoes};
