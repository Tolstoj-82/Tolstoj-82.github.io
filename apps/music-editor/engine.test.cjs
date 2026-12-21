const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./engine.js');

// Construct only the bank data needed by the reader. No game ROM is bundled.
function fixture() {
  const data = Buffer.alloc(32768);
  for (let n=0;n<17;n++) {
    const header=0x6f3f+11*n;
    data.writeUInt16LE(header,0x64b0+n*2);
    data[header]=n;
    data.writeUInt16LE(0x6ef9,header+1);
    data.writeUInt16LE(0x7100,header+3);
    data.writeUInt16LE(0x7120,header+9);
  }
  data.set([3,5,8,12],0x6ef9);
  data.set([0x40,0x71,0x50,0x71,0xff,0xff,2,0x71],0x7100);
  data.set([0x60,0x71,0,0],0x7120);
  data.set([0x9d,0xa2,0,0x80,0xa1,50,58,0],0x7140);
  data.set([0xa3,64,1,0],0x7150);
  data.set([0xa0,6,11,16,1,0],0x7160);
  return data;
}
test('reads bank 1 headers, independent lists, loop offsets and noise records',()=>{
  const data=fixture(),engine=M.tables(data);
  for(let n=1;n<=17;n++){
    const song=M.songAt(engine,n);
    assert.equal(song.flags,n-1);
    assert.deepEqual(song.tracks.map(t=>t.events.length),[4,0,0,4]);
    assert.deepEqual(song.tracks[0].events.map(e=>song.times[e.tempo]),[5,5,12,12]);
    assert.equal(song.tracks[0].loop,2);
    assert.deepEqual(song.tracks[3].events.map(e=>e.code),[6,11,16,1]);
    assert.deepEqual(M.parse(M.encode(song)),song);
  }
});
test('editing a timing slot does not corrupt similar-looking instrument parameters',()=>{
  const song=M.songAt(M.tables(fixture()),1);
  song.tracks[0].events[0].tempo=2;
  const parsed=M.parse(M.encode(song));
  assert.deepEqual(parsed.tracks[0].events[0].prefix,[157,162,0,128,162]);
  assert.equal(parsed.tracks[0].events[1].tempo,1);
});
test('import shorthand, sharp notes, rests and noise',()=>{
  const song=M.parse('Part: UseTempo 2 ; comment\nPlayNote Cnote,4\nPlayNote Fsharp, 4\nDisableEnvelope\ndb $00');
  assert.deepEqual(song.tracks[0].events.map(e=>e.code),[50,62,1]);
  assert.deepEqual(M.parse('UseTempo 1\nPlayNoise 2',null,3).tracks[3].events.map(e=>e.code),[11]);
});
test('invalid input cannot hang the list walker or silently discard sections',()=>{
  const data=fixture();
  data.set([255,255,0,0x71],0x7100);
  assert.throws(()=>M.songAt(M.tables(data),1),/too long/);
  assert.throws(()=>M.tables(Buffer.alloc(32768)),/song table/);
  assert.throws(()=>M.parse('db $9D, $A0'),/Incomplete/);
  assert.throws(()=>M.parse('db $A1, $02, 0, $A2, $04, 0'),/one section/);
  assert.throws(()=>M.parse('db $A1, $03, 0'),/Unsupported/);
});
