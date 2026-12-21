// Shared by the homepage and the offline component guide.
(() => {
  window.createFilterDisclosure = (row, groups, id) => {
    const panel = document.createElement("div");
    panel.id = id;
    panel.className = "filter-options";
    const body = document.createElement("div");
    body.append(...groups);
    panel.append(body);
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "game-filter-reset filter-toggle";
    toggle.setAttribute("aria-controls", id);
    row.querySelector(".game-filter-reset").before(toggle);
    function expand(open) {
      panel.inert = !open;
      toggle.setAttribute("aria-expanded", String(open));
    }
    function update() {
      const count = panel.querySelectorAll('button[aria-pressed="true"]').length;
      toggle.textContent = count ? `Filters (${count})` : "Filters";
    }
    toggle.addEventListener("click", () => expand(panel.inert));
    expand(false);
    update();
    function setOptions(valuesByGroup) {
      groups.forEach((group, i) => {
        const sets = valuesByGroup[i];
        for (const button of group.querySelectorAll("button")) {
          const count = sets.filter(set => set.has(button.textContent)).length;
          button.hidden = !count || count === sets.length;
        }
        group.hidden = !group.querySelector("button:not([hidden])");
      });
      const empty = groups.every(group => group.hidden);
      toggle.hidden = row.querySelector(".game-filter-reset:not(.filter-toggle)").hidden = empty;
      if (empty) expand(false);
    }
    return { panel, toggle, expand, update, setOptions };
  };

  window.createDirectoryPills = (title, values, active, onChange, contributors = false) => {
    const group = document.createElement("div");
    group.className = "game-label-filters";
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", title);
    const heading = document.createElement("strong");
    heading.textContent = title;
    group.append(heading);
    for (const value of values) {
      const pill = document.createElement("button");
      pill.type = "button";
      if (!contributors) {
        pill.className = "game-label";
        pill.dataset.label = value;
      } else {
        pill.className = "game-contributor";
      }
      pill.textContent = value;
      pill.setAttribute("aria-pressed", "false");
      pill.addEventListener("click", () => {
        if (active.has(value)) active.delete(value);
        else active.add(value);
        pill.setAttribute("aria-pressed", String(active.has(value)));
        onChange();
      });
      group.append(pill);
    }
    return group;
  };

  const createGameCard = (entry) => {
    const item = document.createElement("div");
    item.className = "rom-item";
    const card = document.createElement(entry.link ? "a" : "button");
    card.className = "person-card game-directory-card";
    if (entry.link) card.href = entry.link;
    else card.type = "button";
    card.dataset.gameName = entry.name;
    card.dataset.gameImage = entry.image;
    card.dataset.gameDescription = entry.description;
    card.dataset.gameLink = entry.link || "";
    card.dataset.gameActionLabel = entry.actionLabel || "Download";
    card.dataset.gameDownload = String(entry.download !== false);
    card.dataset.gameDetailsKey = entry.detailsKey || "";

    const media = document.createElement("span");
    media.className = "person-photo-wrap";

    const image = document.createElement("img");
    image.className = "person-photo";
    image.src = entry.image;
    image.alt = entry.name;
    image.loading = "lazy";
    image.decoding = "async";

    const overlay = document.createElement("span");
    overlay.className = "person-summary";
    const name = document.createElement("span");
    name.className = "person-name";
    name.textContent = entry.name;
    const description = document.createElement("span");
    description.className = "person-details";
    description.textContent = entry.description;
    overlay.append(name, description);
    media.append(image);
    if (entry.labels.length) {
      const badges = document.createElement("span");
      badges.className = "game-labels";
      for (const label of entry.labels) {
        const badge = document.createElement("span");
        badge.className = "game-label";
        badge.dataset.label = label;
        badge.textContent = label;
        badges.append(badge);
      }
      const strip = document.createElement("div");
      strip.className = "rom-label-strip";
      strip.append(badges);
      item.append(strip);
    }
    media.append(overlay);
    card.append(media);
    item.append(card);
    return item;
  };

  window.renderGameDirectory = (gamesPanel, records, contributorOrder = []) => {
    if (!gamesPanel) return;
    const controls = document.createElement("div");
    controls.className = "directory-controls directory-controls--games";
    const search = document.createElement("input");
    search.className = "directory-search";
    search.type = "search";
    search.id = "games-patches-search";
    search.name = "games-patches-search";
    search.placeholder = "Search ROMs…";
    search.setAttribute("aria-label", search.placeholder);
    const resultCount = document.createElement("span");
    resultCount.className = "directory-result-count";
    resultCount.setAttribute("aria-live", "polite");
    const selected = new Set();
    const selectedContributors = new Set();
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "game-filter-reset";
    reset.textContent = "Reset filters";
    const entries = records.map(record => {
      const entry = { ...record };
      const credits = entry.contributors ?? [];
      entry.contributors = [...new Set(credits.map(name => name.trim()).filter(Boolean))];
      const assigned = entry.labels ?? [];
      const tags = new Set(assigned.map(label => label.trim()).filter(Boolean));
      entry.vip = tags.delete("VIP") || entry.vip === true;
      entry.labels = entry.vip ? ["VIP", ...tags] : [...tags];
      return entry;
    });
    // Stable sort preserves catalog order within each group, including filtered views.
    entries.sort((a, b) => Number(b.vip) - Number(a.vip));
    const labels = new Set(entries.flatMap(entry => entry.labels));
    const contributors = new Set([
      ...contributorOrder,
      ...entries.flatMap(entry => entry.contributors).sort(),
    ]);
    const filter = window.createDirectoryPills("Labels", [...labels].sort(), selected, () => applyFilters());
    const people = window.createDirectoryPills("Contributors", contributors, selectedContributors, () => applyFilters(), true);
    const searchRow = document.createElement("div");
    searchRow.className = "game-search-row";
    searchRow.append(search, reset);
    const divider = document.createElement("hr");
    divider.className = "directory-divider";
    divider.setAttribute("aria-hidden", "true");
    const filters = window.createFilterDisclosure(searchRow, [filter, people], "rom-filter-options");
    filters.setOptions(["labels", "contributors"].map(key => entries.map(entry => new Set(entry[key]))));
    controls.append(searchRow, filters.panel, resultCount, divider);
    gamesPanel.append(controls);

    const renderGames = (visibleEntries) => {
      while (gamesPanel.lastElementChild !== controls) gamesPanel.lastElementChild.remove();
      gamesPanel.append(...visibleEntries.map(createGameCard));
      resultCount.textContent = search.value || selected.size || selectedContributors.size
        ? `${visibleEntries.length} result${visibleEntries.length === 1 ? "" : "s"}`
        : "";
    };

    const applyFilters = () => {
      filters.update();
      const query = search.value.trim().toLocaleLowerCase();
      const matches = entries.filter((entry) =>
        (!selected.size || entry.labels.some(label => selected.has(label))) &&
        (!selectedContributors.size || entry.contributors.some(name => selectedContributors.has(name))) &&
        `${entry.name} ${entry.description} ${entry.labels.join(" ")} ${entry.contributors.join(" ")}`
          .toLocaleLowerCase()
          .includes(query),
      );
      renderGames(matches);
    };
    search.addEventListener("input", applyFilters);
    reset.addEventListener("click", () => {
      search.value = "";
      selected.clear();
      selectedContributors.clear();
      for (const pill of controls.querySelectorAll('button[aria-pressed="true"]')) {
        pill.setAttribute("aria-pressed", "false");
      }
      applyFilters();
    });
    applyFilters();
  };
})();
