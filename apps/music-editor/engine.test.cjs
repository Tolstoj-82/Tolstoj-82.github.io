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

test('a later channel can stop the song before another section runs into unrelated bytes',()=>{
  const data=fixture();
  data.set([0xa0,50,52,54,56,11],0x7140);
  const song=M.songAt(M.tables(data),1);
  assert.deepEqual(song.tracks[0].events.map(e=>e.code),[50,52,54,56]);
  data[0x7144]=11;
  assert.throws(()=>M.songAt(M.tables(data),1),/Unsupported/);
});
test('instrument-only sections carry settings into the next section',()=>{
  const data=fixture();
  data.set([157,96,0,129,0],0x7140);
  const song=M.songAt(M.tables(data),1);
  assert.deepEqual(song.tracks[0].events[0].prefix,[157,96,0,129,163]);
});
test('the wave pitch after a tempo byte survives a timing edit and export',()=>{
  const song=M.parse('db $A2,$A4,$3E,0',null,2);
  const events=song.tracks[2].events;
  assert.deepEqual(events.map(e=>e.code),[164,62]);
  events[0].tempo=3;
  const edited=M.parse(M.encode(song)).tracks[2].events;
  assert.deepEqual(edited.map(e=>[e.code,e.tempo]),[[164,3],[62,2]]);
});

test('noise records use driver register order and hardware length enable',()=>{
  const data=fixture();
  data.set([0xb1,0,0x29,1,0xc0],0x6e94+11);
  assert.deepEqual(M.noiseHit(11,{data}),{env:0xb1,poly:1,limit:23/256});
  data[0x6e94+11+4]=0x80;
  assert.equal(M.noiseHit(11,{data}).limit,Infinity);
  assert.equal(M.noiseHit(6).limit,6/256);
  assert.equal(M.noiseHit(16).env,0x61);
});
test('noise averages clock transitions and handles short mode',()=>{
  for(const poly of [0,1,8]){
    const fast=M.noiseGenerator(poly,524288);
    const slow=M.noiseGenerator(poly,32768);
    for(let i=0;i<200;i++){
      let total=0;
      for(let j=0;j<16;j++)total+=fast();
      assert.equal(slow(),total/16);
    }
  }
});

const readRomEffects=require('./rom-effects.js');
test('effects require a matching driver and read register values from the loaded bank',()=>{
  const data=fixture(),engine=M.tables(data);
  assert.deepEqual(readRomEffects(engine),[]);
  [0x65aa,0x65c6,0x66fc,0x6628,0x6734,0x66af,0x65f1,0x6654].forEach((v,i)=>data.writeUInt16LE(v,0x6480+2*i));
  [0x67d4,0x67dc,0x679d,0x67a5].forEach((v,i)=>data.writeUInt16LE(v,0x64a0+2*i));
  data.set([0x21,0x85,0xb3,0x66,0xc7],0x6623);
  data[0x6639]=4;
  data.set([0,0x92,0x45,0x80],0x6745);
  data[0x680c]=0xd0;
  data[0x67fe]=0x60;
  data[0x6833]=30;
  const effects=readRomEffects(engine);
  const gameOver=readRomEffects(engine,13).find(([name])=>name==='Game over')[2];
  assert.equal(gameOver.frames,30);
  assert.equal(gameOver.delta.length,30);
  assert.deepEqual(gameOver.delta.slice(0,3),[0,127,129]);
  assert.equal(effects.length,14);
  const clear=effects.find(([name])=>name==='Clear four lines').slice(2);
  assert.deepEqual(clear.map(s=>s.channel),[0,0,0,0,2,2,2,2]);
  assert.deepEqual(clear.map(s=>s.frames),[4,7,4,9,9,10,4,9]);
  const move=effects.find(([name])=>name==='Move piece')[2];
  assert.deepEqual([move.frames,move.width,move.pitch,move.volume,move.length,move.timed],[4,2,0x766,11,5,true]);
  const land=effects.find(([name])=>name==='Piece lands')[2];
  assert.deepEqual([land.clock,land.divider,land.volume],[4,5,9]);
  assert.equal(effects.find(([name])=>name==='Rocket fire').length-2,37);
});

test('relocated headers, driver operands and explicit audio metadata',()=>{
  const data=fixture();
  for(let n=0;n<17;n++){
    const header=0x7400+24*n;
    data.copy(data,header,0x6f3f+11*n,0x6f3f+11*n+11);
    data.writeUInt16LE(header,0x64b0+n*2);
  }
  data.set([0x21,0x84,0x7e],0x6caa);
  data.set([0x21,0x16,0x7f],0x6cc0);
  const detected=M.tables(data);
  assert.equal(detected.pitchTable,0x7e86);
  assert.equal(detected.noiseTable,0x7f17);
  assert.equal(M.songAt(detected,17).flags,16);
  data.copy(data,0x6000,0x64b0,0x64d2);
  const override=M.tables(data,{songTable:'6000',pitchTable:'6E04',defaultWave:0x7000});
  assert.equal(override.index,0x6000);
  assert.equal(override.pitchTable,0x6e04);
  assert.equal(override.waves[0],0x7000);
  assert.throws(()=>M.tables(data,{songTable:'FFFF'}),/Invalid audio/);
});

test('either RGBDS companion can locate the same audio tables',()=>{
  const {parseRgbdsSymbols,audioLayoutFromSymbols}=require('./audio-layout.js');
  const sym='01:6200 SongsSoundChannelsData\n01:61d0 SquareSoundEffectTable_Init\n01:7e86 FrequencyTable';
  const map='ROMX bank #1:\n  $6200 = SongsSoundChannelsData\n  $61d0 = SquareSoundEffectTable_Init\n  $7e86 = FrequencyTable';
  for(const symbols of [parseRgbdsSymbols(sym),parseRgbdsSymbols('',map)]){
    assert.deepEqual(audioLayoutFromSymbols(symbols),{songTable:0x6200,effectTable:0x61d0,pitchTable:0x7e86});
  }
});

test('Song titles follow header addresses from either linker format',()=>{
  const {parseRgbdsSymbols,audioLayoutFromSymbols}=require('./audio-layout.js');
  const data=fixture();
  for(const args of [['01:6f6b SongTitle_Midnight_Run'],['','ROMX bank #1:\n  $6f6b = SongTitle_Midnight_Run']]){
    const engine=M.tables(data,audioLayoutFromSymbols(parseRgbdsSymbols(...args)));
    assert.equal(M.songTitle(engine,5),'Midnight Run');
    assert.equal(M.songTitle(engine,17),'2-Player Results');
  }
  const generic=audioLayoutFromSymbols(parseRgbdsSymbols('01:6f6b Song5_SoundData'));
  assert.equal(M.songTitle(M.tables(data,generic),5),'A-Type (Korobeiniki)');
});

test('Scale guide follows pitched notes and leaves ambiguous songs unmarked',()=>{
  const detect=require('./piano-roll.js');
  function guide(notes,base=36){
    const song=M.empty();
    song.tracks[0].events=notes.map(n=>({code:2*n+2,tempo:0}));
    song.tracks[3].events=Array(40).fill({code:6,tempo:0});
    return detect(song,base);
  }
  const major=[0,2,4,5,7,9,11,12];
  assert.equal(guide(major),'Major:0');
  assert.equal(guide(major,38),'Major:2');
  assert.equal(guide([9,11,0,2,4,5,7,9]),'Natural minor:9');
  assert.equal(guide([9,11,0,2,4,5,8,9]),'Harmonic minor:9');
  assert.equal(guide([0,2,4,7,9,7,4,0]),'Major pentatonic:0');
  assert.equal(guide([0,4,7]),'');
  assert.equal(guide([0,1,2,3,4,5,6,7,8,9,10,11]),'');
  assert.equal(guide([0,2,4,5,7,9,11,0,2,4,5,7,9,11]),'');
});

test('timeline aligns looping channels without repeating intros or one-shot tracks',()=>{
  const song=M.empty();
  const track=(frames,loop)=>({events:frames.map(n=>({tempo:song.times.indexOf(n)})),loop});
  song.tracks=[track([12,6],0),track([12],0),track([],null)];
  assert.equal(M.timeline(song).length,36);
  song.tracks[0]=track([3,12,6],1);
  assert.equal(M.timeline(song).length,39);
  song.tracks.push(track([48],null));
  assert.equal(M.timeline(song).length,75);
  song.tracks=[track([12],null),track([18],null)];
  assert.equal(M.timeline(song).length,18);
});

test('tempo changes only used slots and survives assembly export',()=>{
  const song=M.songAt(M.tables(fixture()),1);
  const {times,rounded}=M.scaledTimes(song,2);
  assert.deepEqual(times.slice(0,5),[2,3,8,6,256]);
  assert.equal(rounded,true);
  assert.equal(song.times[0],3);
  assert.deepEqual(M.parse(M.encode({...song,times})).times,times);
  assert.throws(()=>M.scaledTimes(song,0.01),/frame range/);
});
test('timing writes identify only overlapping songs using edited slots',()=>{
  const data=fixture();
  data.writeUInt16LE(0x7000,0x6f3f+11+1);
  const engine=M.tables(data),song=M.songAt(engine,1);
  song.times[2]=9;
  assert.deepEqual(M.timingPatch(engine,1,song.times).shared,[]);
  song.times[1]=256;
  const {writes,shared}=M.timingPatch(engine,1,song.times);
  assert.deepEqual(writes,[[0x6efa,0],[0x6efb,9]]);
  assert.equal(shared.length,15);
  assert.ok(!shared.includes(M.songTitle(engine,2)));
  assert.equal(data[0x6efa],5);
});

test('pitch viewport prioritizes visible notes over the opening pitch',()=>{
  const {bestPitchWindow}=require('./piano-roll.js');
  assert.equal(bestPitchWindow([1,0,0,0,2,5,2,0,0],5),3);
  assert.equal(bestPitchWindow([0,0,0,5,0,0,0],3),2);
  assert.equal(bestPitchWindow([3,1,1,0,0,0],3),0);
  assert.equal(bestPitchWindow([1,0,0,0,0,4],3),3);
});

for(const size of [19,21])test('hUGE '+size+' byte header preserves pattern commands and shared data',()=>{
  const H=require('./huge.js');
  const d=new Uint8Array(32768),p=0x4000;
  const word=(a,v)=>{d[a]=v;d[a+1]=v>>8;};
  d[p]=5;word(p+1,p+size);d[p+size]=4;
  for(const [i,a] of [0x4800,0x4900,0x4a00].entries())word(p+11+2*i,a);
  word(p+size-2,0x5000);
  for(let c=0;c<4;c++){
    const order=0x4040+c*4,pattern=0x4100+c*192;
    word(p+3+c*2,order);
    word(order,pattern);word(order+2,pattern);
    for(let i=0;i<64;i++)d[pattern+i*3]=90;
    d[pattern]=18;d[pattern+1]=0x1e;d[pattern+2]=3;
  }
  const engine=M.tables(d),song=M.songAt(engine,1);
  assert.equal(engine.huge.length,1);
  assert.deepEqual(M.randomizePitches(engine,()=>0),[0,1,2,3].map(c=>[0x4100+c*192,18,13]));
  assert.deepEqual(H.patch(engine,1,song).changes,[]);
  const inserted=H.insert(engine,1,song,0,0);
  const shifted=d.slice();
  for(const [a,,v] of H.patch(engine,1,inserted).changes)shifted[a]=v;
  assert.deepEqual([...shifted.slice(0x4100,0x4106)],[90,0,0,18,0x1e,3]);
  assert.equal(d[0x4100],18);
  d[0x4100+63*3+1]=1;
  assert.throws(()=>H.insert(engine,1,song,0,0),/last row/);
  d[0x4100+63*3+1]=0;
  song.tracks[0].events[0].code=40;
  song.instruments[0x4800].params=[0x90,0x25,0x80];
  song.instruments[0x4800].timed=true;
  song.waveEdits={20480:Array(16).fill(123)};
  song.times=M.scaledTimes(song,1.25).times;
  const copy=d.slice(),patch=H.patch(engine,1,song);
  assert.equal(patch.repeated,1);
  for(const [a,old,v] of patch.changes){assert.equal(copy[a],old);copy[a]=v;}
  const after=M.songAt(M.tables(copy),1);
  assert.equal(after.times[0],4);
  assert.equal(after.tracks[0].events[0].code,40);
  assert.equal(after.tracks[0].events[0].cut,3);
  assert.equal(copy[0x4101],0x1e);
  assert.deepEqual(after.instruments,song.instruments);
  assert.equal(copy[0x500f],123);
  song.waveEdits={20496:Array(16).fill(0)};
  assert.throws(()=>H.patch(engine,1,song));
  word(0x4040,0x7fff);
  assert.equal(H.detect(d),undefined);
});

test('channel insertion relocates only the selected list and keeps the loop and other songs',()=>{
  const data=fixture(),before=Buffer.from(data);
  const {parseRgbdsSymbols,audioLayoutFromSymbols}=require('./audio-layout.js');
  const layout=audioLayoutFromSymbols(parseRgbdsSymbols('', 'ROMX bank #1:\n EMPTY: $7800-$78ff'));
  const engine=M.tables(data,layout),track=M.songAt(engine,1).tracks[0];
  const other=M.songAt(engine,2);
  for(let i=0;i<3;i++){
    track.events.splice(1,0,{code:1,tempo:1,prefix:[]});
    track.loop++;
    M.relocateTrack(engine,1,0,track,(a,v)=>data[a]=v);
    const read=M.songAt(engine,1).tracks[0];
    assert.equal(read.loop,track.loop);
    assert.deepEqual(read.events.map(e=>e.code),track.events.map(e=>e.code));
    assert.deepEqual(M.songAt(engine,2),other);
  }
  assert.deepEqual(data.slice(0x7100,0x7180),before.slice(0x7100,0x7180));
  assert.throws(()=>M.relocateTrack(M.tables(before),1,0,track,()=>{}),/free space/);
});

test('hUGE uses the driver noise divisors and width bit',()=>{
  const H=require('./huge.js');
  for(const [pitch,poly] of [[0,0xe7],[12,0xb7],[49,0x26],[55,0x14],[56,7],[57,6],[63,0]]){
    assert.equal(H.noiseRegister(pitch,0),poly);
    assert.equal(H.noiseRegister(pitch,128),poly|8);
  }
});
test('hUGE instrument ticks follow jumps and apply relative pitch and slides',()=>{
  const H=require('./huge.js'),data=new Uint8Array(32768);
  const engine={data,periods:Array.from({length:72},(_,i)=>300+i)};
  data.set([0x00,0x50],0x4803);
  data.set([36,1,3,90,0x12,1],0x5000);
  assert.deepEqual(H.instrumentTicks(engine,0x4800,0,12,4).map(s=>s.period),[315,314,315,314]);
  data.set([0,0x50,0x80],0x4801);
  assert.deepEqual(H.instrumentTicks(engine,0x4800,3,12,3).map(s=>s.poly),[0xbf,undefined,0xbf]);
});

test('randomizes shared pitched notes once, preserving rests, instruments and drums',()=>{
  const data=fixture();
  data[0x7145]=2;
  data[0x7146]=144;
  const before=data.slice().toString('hex');
  for(const r of [0,0.5,0.999]){
    const changes=M.randomizePitches(M.tables(data),()=>r);
    assert.deepEqual(changes.map(([at])=>at),[0x7145,0x7146,0x7151]);
    for(const [,old,v] of changes)assert.ok(old!==v && Math.abs(old-v)<=10 && v>=2 && v<=144 && v%2===0);
  }
  assert.equal(data.toString('hex'),before);
});

test('hUGE post-game cues stop only when the game has a wrap guard and matching loader',()=>{
  const H=require('./huge.js'),data=new Uint8Array(32768);
  const word=(a,v)=>{data[a]=v;data[a+1]=v>>8;};
  const songs=[0x4000,0x4020,0x4040,0x4060,0x4080];
  for(const p of songs){
    data[p]=4;word(p+1,p+19);data[p+19]=2;
    for(let c=0;c<4;c++)word(p+3+c*2,0x4200);
    for(const offset of [11,13,15,17])word(p+offset,0x4800);
  }
  word(0x4200,0x4300);
  data[0x4301]=0x10;
  data.set([0x21,0,0,0x18,13,0x21,0,0,0x18,8,0x21,0,0,0x18,3,0x21,0,0,0xcd,0,0,0xcd],0x1000);
  [1,6,11,16].forEach((offset,i)=>word(0x1000+offset,songs[i+1]));
  assert.ok(H.detect(data).huge.every(h=>!h.once));
  data.set([0xb8,0x38,10,0x20,18,0xfa,0xac,0xd0,0xb9,0x38,2,0x20,10,0x78,0xea,0xad,0xd0,0x79,0xea,0xac,0xd0,0x18,7,0xcd],0x1200);
  const engine=H.detect(data);
  assert.deepEqual(songs.map((_,i)=>M.timeline(H.read(engine,i+1)).cycle),[256,0,0,0,0]);
});

test('pitch plans link shared songs, clamp transposition and reproduce every preview',()=>{
  const bytes=fixture(),engine=M.tables(bytes);
  const groups=M.pitchGroups(engine);
  assert.equal(groups.length,1);
  assert.equal(groups[0].length,17);
  const shifts=Object.fromEntries(groups[0].map(n=>[n,-24]));
  assert.deepEqual(M.pitchPlan(engine,{shifts}).map(c=>c[2]),[2,10,16]);
  shifts[1]=4;
  assert.throws(()=>M.pitchPlan(engine,{shifts}),/shift/);
  for(const range of [2,4,9]){
    const plan={seed:321,range};
    const changes=M.pitchPlan(engine,plan);
    assert.deepEqual(changes,M.pitchPlan(engine,plan));
    assert.equal(changes.length,3);
    for(const [,old,next] of changes)assert.ok(next!==old&&Math.abs(next-old)<=2*range);
  }
});
