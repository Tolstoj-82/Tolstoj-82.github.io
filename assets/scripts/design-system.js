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

  const appProfiles = [
  {
    "id": "trep",
    "name": "TREP 2.1",
    "source": "style.css",
    "family": "ROM editor",
    "action": "Open ROM",
    "note": "Use a compact switch for binary settings. Keep editor navigation visible above the workspace."
  },
  {
    "id": "music-editor",
    "name": "GB ASM Music Editor",
    "source": "music-Editor.css",
    "family": "Workbench editors",
    "action": "Apply sound",
    "note": "Use numbered instrument colors in the piano roll. Keep audio actions close to the channel controls."
  },
  {
    "id": "mindmap",
    "name": "Mind Mapper",
    "source": "style.css",
    "family": "Canvas tools",
    "action": "Save map",
    "note": "Reserve violet for selection and actions. Node colors describe groups."
  },
  {
    "id": "qr-code",
    "name": "QR-Coder",
    "source": "css/tokens.css",
    "family": "Canvas tools",
    "action": "Export PNG",
    "note": "Keep interface colors independent of the generated image."
  },
  {
    "id": "clay",
    "name": "Ruth's Formgenerator",
    "source": "clay.css",
    "family": "Workbench editors",
    "action": "Export STL",
    "note": "Keep geometry settings together and show scene controls directly on the canvas."
  },
  {
    "id": "tetris-studio",
    "name": "Tetris Studio",
    "source": "assets/css/studio.css",
    "family": "Training",
    "action": "Try again",
    "note": "Use compact controls around the board. Keep the play area clear during practice."
  },
  {
    "id": "qual-timer",
    "name": "Qual Timer",
    "source": "timer.css",
    "family": "Broadcast",
    "action": "Start timer",
    "note": "Use tabular digits for time and keep appearance controls separate from the broadcast view."
  },
  {
    "id": "gb-ocr",
    "name": "GB OCR Two Player",
    "source": "css/two-player.css",
    "family": "Broadcast",
    "action": "Open configuration",
    "note": "Use blue and red to distinguish players. Align scores with fixed-width digits."
  },
  {
    "id": "live",
    "name": "GB Interceptor",
    "source": "style.css",
    "family": "Broadcast",
    "action": "Start recording",
    "note": "Keep camera controls outside the capture area."
  },
  {
    "id": "luter",
    "name": "LUT Generator",
    "source": "style.css",
    "family": "Broadcast",
    "action": "Download LUT",
    "note": "Separate grid editing from export actions."
  },
  {
    "id": "top-scores",
    "name": "Top Scores",
    "source": "style.css",
    "family": "Workbench editors",
    "action": "View rankings",
    "note": "Align ranking values consistently across tables."
  },
  {
    "id": "post-max-counter",
    "name": "Post-Max Counter",
    "source": "index.html",
    "family": "Scoring",
    "action": "Copy for Excel",
    "note": "Pair gain and loss colors with signed numbers."
  },
  {
    "id": "firmware-labeller",
    "name": "Firmware Label Modifier",
    "source": "style.css",
    "family": "Utilities",
    "action": "Download firmware",
    "note": "Keep version, label and output filename in one form."
  },
  {
    "id": "genetic-engineering",
    "name": "Genetic Engineering",
    "source": "style.css",
    "family": "Training",
    "action": "Start",
    "note": "Preserve the dark playfield and square cells when scaling the board."
  }
];
  const appTabs = $("#app-tabs");
  const appPanels = $("#app-panels");
  function selectApp(index) {
    [...appTabs.children].forEach((tab, i) => {
      tab.tabIndex = i === index ? 0 : -1;
      tab.setAttribute("aria-selected", String(i === index));
      appPanels.children[i].hidden = i !== index;
    });
  }
  appProfiles.forEach(({id,name,family,action,source,note}, index) => {
    const tab = element("button", name);
    tab.type = "button";
    tab.id = "tab-" + id;
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", "profile-" + id);
    tab.onclick = () => selectApp(index);
    tab.onkeydown = event => {
      const count = appProfiles.length;
      const next = {ArrowRight:index+1, ArrowLeft:index-1, Home:0, End:count-1}[event.key];
      if (next === undefined) return;
      event.preventDefault();
      const target = (next + count) % count;
      selectApp(target);
      appTabs.children[target].focus();
    };
    appTabs.append(tab);
    const panel = element("div");
    panel.dataset.app = id;
    panel.id = "profile-" + id;
    panel.setAttribute("role","tabpanel");
    panel.setAttribute("aria-labelledby",tab.id);
    appPanels.append(panel);
    const style = getComputedStyle(panel);
    const preview = element("div");
    preview.className = "app-preview";
    const open = element("a",name);
    open.href = "apps/" + id + "/index.html";
    const example = element("span",action);
    example.className = "app-action";
    preview.append(element("small",family),open,example);
    const detail = element("div");
    detail.append(element("p",note));
    const chips = element("div");
    chips.className = "app-chips";
    for (const role of ["accent","ink","surface"]) {
      const variable = "--app-" + role;
      const value = style.getPropertyValue(variable).trim();
      const chip = element("button",role + " " + value);
      chip.style.setProperty("--chip",value);
      chip.onclick = () => copy(value,"Copied " + value);
      chip.setAttribute("aria-label","Copy " + variable + " " + value);
      chips.append(chip);
    }
    const css = element("a",source);
    css.href = "apps/" + id + "/" + source;
    detail.append(chips,element("code",style.getPropertyValue("--app-font").trim()),css);
    if (id === "trep" || id === "music-editor") {
      const voices = element("div");
      voices.className = "instrument-samples";
      for (let i = 1; i <= 15; i++) {
        const key = "--instrument-" + i;
        const button = element("button", i);
        const color = style.getPropertyValue(key).trim();
        button.style.background = color;
        button.style.color = "var(" + key + "-ink,white)";
        button.setAttribute("aria-label","Copy instrument " + i + " color");
        button.onclick = () => copy(color,"Copied " + color);
        voices.append(button);
      }
      detail.append(element("h3","hUGE instruments"), voices);
    }
    panel.append(preview,detail);
  });
  selectApp(0);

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
