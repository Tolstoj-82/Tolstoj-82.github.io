## Todo:

* \[X]  Clean up the mess!!!
* \[X]  Functions gg2Addr() and addr2Gg(). Also improve it
* \[ ]  Function highlightAnimation()
* \[ ]  Align the tile editor with CSS (flexbox problem I guess)
* \[X]  Allow bitwise shift for the tiles
* \[ ]  Implement OAM palettes :-| <-- this is going to be tricky AF!
* \[ ]  Hover on tiles highlights VRAM tile set
* \[X]  Have the slider and the tile zoom always be the same
* \[ ]  Make the rotation matrix for the pieces (4x4, if possible)

## Future Tasks

* \[X]  make the header data editable
* \[ ]  Add a ROM map (https://datacrystal.romhacking.net/wiki/Tetris\_(Game\_Boy):ROM\_map)
* \[ ]  Add a RAM map (https://datacrystal.romhacking.net/wiki/Tetris\_(Game\_Boy):RAM\_map)
* \[ ]  Check out how difficult it is to work with ROMs that require ROM bank switching
* \[ ]  Maybe the banks are at fixed positions - then it shouldn't be a problem

## Tasks for the distant future (maybe?)

* \[ ]  Find the OP-codes and also show these in assembly style
* \[ ]  Identify tables and tile maps


## TREP 2.0 audio

Open a compatible .gb in TREP and choose Music Editor. Open Sound effects from the music toolbar. Apply to ROM changes the working copy after confirmation. Use the ROM editor download to save that copy. For edits that require a larger or differently arranged sequence, export the assembly.

Select a .trep.json file together with the .gb to override audio detection. See [KLM.trep.json](KLM.trep.json) for a complete example. KLM.gb also works without this file. The standalone music editor accepts the same pair. Each audio field is optional. Strings are hexadecimal file offsets, numbers are decimal. A matching .sym or .map can provide the addresses directly. Both editors resolve recognized labels and accept either linker file independently. Explicit audio fields override those labels.

The song table holds 17 little-endian pointers to 11-byte headers in bank 1. The pitch table starts at the first playable frequency word, the noise table at the rest record, and each wave at its first sample byte. The effect table is the pulse initialization dispatch table. Relocating it assumes the matching driver routines and register tables moved by the same amount. Different drivers or encodings need their own decoder.

Drag a note from its center to move it in time or pitch. The edges change its duration. Click or drag on the frame ruler to set the playback start.

### Custom song titles

TREP uses the original soundtrack names by playback ID. To override one, add a label such as `SongTitle_Midnight_Run:` immediately before the song header in your assembly source. Keep the existing label at the same address. Load the rebuilt ROM with either linker file. TREP displays **Midnight Run** wherever the song table points to that header.

For example, the original fifth header has the following entries in the two formats.

- `.sym` example: `01:6f6b SongTitle_Midnight_Run`
- `.map` example under `ROMX bank #1:`: `$6f6b = SongTitle_Midnight_Run`

Use the header address from your build. The `SongTitle_` prefix is a TREP convention. Underscores become spaces.
