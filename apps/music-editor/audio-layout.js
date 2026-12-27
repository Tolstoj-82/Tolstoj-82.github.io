'use strict';

function rgbdsRomOffset(bank, address) {
  if (bank === 0) return address < 0x4000 ? address : null;
  if (address < 0x4000 || address > 0x7FFF) return null;
  return bank * 0x4000 + address - 0x4000;
}

function parseRgbdsSymbols(symText = "", mapText = "") {
  const symbols = new Map();
  for (const line of symText.split(/\r?\n/)) {
    const match = line.match(/^\s*([0-9A-Fa-f]+):([0-9A-Fa-f]{4})\s+([^;\s]+)/);
    if (!match) continue;
    const offset = rgbdsRomOffset(parseInt(match[1], 16), parseInt(match[2], 16));
    if (offset !== null && !symbols.has(match[3])) symbols.set(match[3], offset);
  }

  let mapBank = null;
  for (const line of mapText.split(/\r?\n/)) {
    const bankMatch = line.match(/^ROM(?:0|X) bank #(\d+):/i);
    if (bankMatch) mapBank = Number(bankMatch[1]);
    const gap=/^\s*EMPTY: \$([0-9a-f]+)-\$([0-9a-f]+)/i.exec(line);
    if(mapBank===1&&gap)(symbols.freeRanges??=[]).push([parseInt(gap[1],16),parseInt(gap[2],16)+1]);
    const labelMatch = line.match(/^\s*\$([0-9A-Fa-f]{4})\s*=\s*([^\s]+)/);
    if (!labelMatch || mapBank === null || symbols.has(labelMatch[2])) continue;
    const offset = rgbdsRomOffset(mapBank, parseInt(labelMatch[1], 16));
    if (offset !== null) symbols.set(labelMatch[2], offset);
  }
  return symbols;
}

function audioLayoutFromSymbols(symbols){
  const layout={};
  if(symbols.freeRanges)layout.freeRanges=symbols.freeRanges;
  const names={
    songTable:'SongsSoundChannelsData',effectTable:'SquareSoundEffectTable_Init',
    pitchTable:'FrequencyTable',noiseTable:'NoiseStructBytes6toA',
    clearWave:'WavRam_Init_After4LinesCleared',gameOverWave:'WavRam_Init_GameOver',
    defaultWave:'DefaultWavRam',alternateWave:'WavRam_6ec9'
  };
  for(const [key,name] of Object.entries(names)){
    const value=symbols.get(name);
    if(value>=0x4000&&value<0x8000)layout[key]=value;
  }
  for(const [name,offset] of symbols){
    if(/(?:^|_)wave[0-9]+$/i.test(name)&&offset>=0x4000&&offset<0x8000)
      (layout.waveSlots??=[]).push(offset);
    if(/_order_cnt$/i.test(name)){
      for(const [label,p] of symbols){
        if((offset-p===19||offset-p===21)&&!label.includes('_instruments'))
          (layout.songTitles??={})[p]??=label.replace(/_+/g,' ');
      }
    }
    const match=/^SongTitle_(.+)$/i.exec(name);
    if(!match || offset<0x4000 || offset>=0x8000)continue;
    const title=match[1].replace(/_+/g,' ').trim();
    if(title)(layout.songTitles??={})[offset]??=title;
  }
  return layout;
}
if(typeof module!=='undefined')module.exports={audioLayoutFromSymbols,parseRgbdsSymbols};
