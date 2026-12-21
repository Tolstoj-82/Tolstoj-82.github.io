import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import assert from "node:assert/strict";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const plain = data => JSON.parse(JSON.stringify(data));
const games = JSON.parse(read("assets/data/games-patches.json"));
const people = JSON.parse(read("assets/data/players.json"));
for (const mode of ["hosted", "failed", "local", "review"]) {
  const local = ["local", "review"].includes(mode);
  const scripts = [];
  let requests = 0;
  const context = {
    location: { protocol: local ? "file:" : "https:" },
    window: {}, console: { warn() {} },
    fetch: async path => {
      requests++;
      return { ok: mode !== "failed", json: () => JSON.parse(read(path)) };
    },
    document: {
      createElement: () => ({}),
      head: { append(script) {
        scripts.push(script.src);
        if (script.src.endsWith(".local.js")) {
          if (mode !== "review") return script.onerror();
          context.window.localGameDrafts = [{ name: "Private" }];
        } else runInNewContext(read(script.src), context);
        script.onload();
      } },
    },
  };
  runInNewContext(read("assets/scripts/catalog.js"), context);
  const load = context.window.loadCatalog;
  const expected = structuredClone(games);
  if (mode === "review") expected.games.push({ name: "Private" });
  assert.deepEqual(plain(await load("games")), expected);
  assert.deepEqual(plain(await load("players")), people);
  assert.equal(requests, local ? 0 : 2);
  assert.equal(scripts.some(path => path.endsWith(".local.js")), local);
  if (mode === "hosted") assert.equal(scripts.length, 0);
  console.log(mode, "passed");
}
