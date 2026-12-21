(() => {
  const $ = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const element = (tag, text) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const rootStyle = getComputedStyle(document.documentElement);
  const token = key => rootStyle.getPropertyValue("--wb-" + key).trim();
  let toastTimer;
  async function copy(value, message) {
    try {
      await navigator.clipboard.writeText(value);
      $("#toast").textContent = message;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { $("#toast").textContent = ""; }, 2200);
    } catch {
      const field = $("#copy-fallback textarea");
      field.value = value;
      $("#copy-fallback").showModal();
      field.focus();
      field.select();
    }
  }

  function palette(container, colors) {
    for (const [key, name] of Object.entries(colors)) {
      const hex = token(key).toUpperCase();
      const swatch = element("button");
      swatch.type = "button";
      swatch.className = "swatch";
      const variable = "var(--wb-" + key + ")";
      swatch.style.setProperty("--sample", variable);
      swatch.title = variable;
      swatch.setAttribute("aria-label", "Copy " + name + " " + hex);
      swatch.append(element("i"), element("span", name), element("code", hex));
      swatch.addEventListener("click", () => {
        const value = $("#copy-mode").checked ? variable : hex;
        copy(value, "Copied " + value);
      });
      $(container).append(swatch);
    }
  }
  palette("#sections", {
    brand: "Workbench", tools: "My Tools", games: "ROMs", articles: "Articles",
    people: "People", links: "Links", community: "Community"
  });
  palette("#neutrals", {
    ink: "Ink", text: "Text", muted: "Muted", border: "Border", surface: "Surface",
    canvas: "Canvas", link: "Link", hover: "Link hover"
  });
  for (let i = 1; i <= 6; i++) {
    const row = element("div");
    const bar = element("i");
    bar.style.width = "var(--wb-space-" + i + ")";
    row.append(element("code", "--wb-space-" + i), element("span", token("space-" + i)), bar);
    $("#spacing").append(row);
  }

  function sourceExample(node, markup) {
    const details = element("details");
    details.className = "source";
    const pre = element("pre");
    pre.tabIndex = 0;
    pre.append(element("code", markup));
    const button = element("button", "Copy HTML");
    button.className = "wb-button wb-button--secondary";
    button.type = "button";
    button.addEventListener("click", () => copy(markup, "HTML copied"));
    details.append(element("summary", "View HTML"), pre, button);
    node.after(details);
  }
  for (const sample of all(".sample")) {
    sourceExample(sample, sample.outerHTML.replaceAll(" sample", "").replace('class="sample"', "").replace(/\n {10}/g, "\n"));
  }
  sourceExample($("#feedback .wb-notice"), $(".wb-notice").outerHTML + "\n" + $("dialog").outerHTML);

  const settings = $("#settings");
  settings.addEventListener("submit", event => {
    event.preventDefault();
    const data = new FormData(settings);
    $("output").textContent = [
      data.get("player").trim() || "Player 1", data.get("minutes"),
      data.has("heart") ? "Heart Mode" : "Standard", data.has("audio") ? "Sound on" : "Muted"
    ].join(" · ");
  });
  settings.addEventListener("reset", () => { $("#settings output").textContent = ""; });
  $("#level").addEventListener("input", event => {
    const invalid = !event.target.validity.valid;
    event.target.setAttribute("aria-invalid", String(invalid));
    $("#hint").hidden = !invalid;
  });
  for (const trigger of all("[data-open]")) {
    trigger.addEventListener("click", () => $("dialog").showModal());
  }

  const tabs = all('[role="tab"]');
  function activate(selected) {
    for (const tab of tabs) {
      const current = tab === selected;
      tab.tabIndex = current ? 0 : -1;
      tab.setAttribute("aria-selected", String(current));
      document.getElementById(tab.getAttribute("aria-controls")).hidden = !current;
    }
    selected.focus();
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activate(tab));
    tab.addEventListener("keydown", event => {
      const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      activate(tabs[(next + tabs.length) % tabs.length]);
    });
  });

  const { games, contributorOrder } = window.GAME_DATA;
  window.renderGameDirectory($("#games-patches-panel"), games, contributorOrder);
  for (const name of ["VIP", "Game", "Collection", "Tournament", "Puzzle", "Training", "Tools",
                      "Sprint", "Multiplayer", "Gameplay", "Personalized", "Level select"]) {
    const badge = element("span", name);
    badge.className = "game-label";
    badge.dataset.label = name;
    $("#badges").append(badge);
  }

  const links = all(".contents a");
  const targets = links.map(link => $(link.hash));
  function updateSection() {
    const bottom = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    const current = bottom ? targets.length - 1 :
      Math.max(0, targets.filter(node => node.getBoundingClientRect().top <= 130).length - 1);
    links.forEach((link, index) => {
      if (index === current) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  }
  window.addEventListener("scroll", updateSection, { passive: true });
  window.addEventListener("resize", updateSection);
  updateSection();
})();
