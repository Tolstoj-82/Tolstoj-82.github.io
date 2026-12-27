const assert=require('node:assert/strict');
const makeSolver=require('./solver.js');
const {levels,puzzle,tetrominoes}=require('./puzzle.js');
const {solutions,commands,solutionPieces}=require('./solutions.js');
assert.equal(levels.length,solutions.length);
levels.forEach((level,index)=>{
  const game=puzzle(level,solutionPieces(index,puzzle(level)));
  const safe=makeSolver(level,game.target,tetrominoes);
  assert.equal(game.target.size,level.pieces.length*4);
  assert.equal(game.input('Enter'),false);
  for(const path of solutions[index]){
    for(const key of path)assert.ok(game.input(commands[key]),level.name+' '+key);
    assert.ok(game.input('Enter'));
    assert.ok(safe(game.filled),level.name);
  }
  assert.ok(game.won);
  assert.deepEqual(game.filled,game.target);
  assert.equal(game.input('Enter'),false);
  console.log(level.name,'solved');
});

const classic=puzzle(levels[0]);
const safe=makeSolver(levels[0],classic.target,tetrominoes);
for(let i=0;i<10;i++)classic.input('ArrowDown');
assert.ok(classic.input('Enter',safe));
const placed=new Set(classic.filled);
const spawn=classic.active();
assert.ok(classic.input('ArrowRight'));
assert.equal(classic.input('Enter',safe),false);
assert.deepEqual(classic.active(),spawn);
assert.deepEqual(classic.filled,placed);

// Simulate the solver rejecting an otherwise legal placement.
for(let i=0;i<10;i++)classic.input('ArrowDown');
let checked=false;
assert.equal(classic.input('Enter',candidate=>{
  checked=true;
  assert.equal(candidate.size,8);
  return false;
}),false);
assert.ok(checked);
assert.deepEqual(classic.active(),spawn);
assert.deepEqual(classic.filled,placed);

const guided=puzzle(levels[0],solutionPieces(0,puzzle(levels[0])));
function move(path){
  for(const key of path)assert.ok(guided.input(commands[key]));
}
for(const path of solutions[0].slice(0,2)){
  move(path);
  assert.ok(guided.input('Enter'));
}
const firstTwo=new Set(guided.filled);
const thirdSpawn=guided.active();
move('RDDDDDDDD');
assert.ok(safe(new Set([...firstTwo,...guided.active()])));
assert.equal(guided.input('Enter'),false);
assert.deepEqual(guided.filled,firstTwo);
assert.deepEqual(guided.active(),thirdSpawn);
move(solutions[0][2]);
assert.ok(guided.input('Enter'));

// The vertical bar's pivot is asymmetric at the two walls.
for(const [direction,steps,turn,expected] of [
  ['ArrowLeft',3,'x',[31,32,33,34]],
  ['ArrowRight',4,'z',[35,36,37,38]]
]){
  const bar=puzzle(levels[0]);
  assert.ok(bar.input(turn));
  for(let i=0;i<steps;i++)assert.ok(bar.input(direction));
  assert.equal(bar.input(direction),false);
  assert.ok(bar.input(turn));
  assert.deepEqual(bar.active(),expected);
}
const blocked=puzzle(levels[0]);
blocked.input('x');
blocked.filled.add(33);
blocked.filled.add(35);
const before=blocked.active();
assert.equal(blocked.input('z'),false);
assert.deepEqual(blocked.active(),before);
blocked.filled.delete(35);
assert.ok(blocked.input('z'));
assert.deepEqual(blocked.active(),[34,35,36,37]);

for(const turn of ['x','z']){
  for(const [direction,steps,expected] of [
    ['ArrowUp',2,[14,24,34,44]],
    ['ArrowDown',10,[104,114,124,134]]
  ]){
    const bar=puzzle(levels[0]);
    for(let i=0;i<steps;i++)assert.ok(bar.input(direction));
    assert.equal(bar.input(direction),false);
    assert.ok(bar.input(turn));
    assert.deepEqual(bar.active(),expected);
  }
}
const corner=puzzle({...levels[0],pieces:'L'});
for(let i=0;i<11;i++)assert.ok(corner.input('ArrowDown'));
corner.filled.add(124);
assert.ok(corner.input('x'));
assert.deepEqual(corner.active(),[113,123,133,134]);
