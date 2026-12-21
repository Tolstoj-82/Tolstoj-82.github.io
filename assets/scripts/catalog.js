(() => {
  const sources = {
    games: ["games-patches.json", "games-fallback.js", "GAME_DATA"],
    players: ["players.json", "players-fallback.js", "PLAYER_DATA"],
  };

  function loadScript(file) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "assets/data/" + file;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Cannot load " + file));
      document.head.append(script);
    });
  }

  window.loadCatalog = async (name) => {
    const [source, snapshot, key] = sources[name];
    const local = location.protocol === "file:";
    if (!local) {
      try {
        const response = await fetch("assets/data/" + source, { cache: "no-cache" });
        if (!response.ok) throw new Error(source + " returned " + response.status);
        const data = await response.json();
        if (!Array.isArray(data?.[name])) throw new Error("Invalid " + source);
        return data;
      } catch (error) {
        console.warn("Using the offline catalog.", error);
      }
    }

    if (!window[key]) await loadScript(snapshot);
    const data = window[key];
    if (local && name === "games") {
      // The optional review file must never be requested on a hosted page.
      await loadScript("games-drafts.local.js").catch(() => {});
      return { ...data, games: [...data.games, ...(window.localGameDrafts || [])] };
    }
    return data;
  };
})();
