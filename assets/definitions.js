(() => {
  "use strict";
  // Progressive only: without this file every field and topic is open and every word is a link.
  const choices = (links, panels, bar) => {
    let current = "";
    const show = (id) => {
      if (!panels.some((panel) => panel.id === id)) return false;
      current = id;
      panels.forEach((panel) => { panel.hidden = panel.id !== id; });
      links.forEach((link) => {
        if (link.hash === `#${id}`) link.setAttribute("aria-current", "true");
        else link.removeAttribute("aria-current");
      });
      return true;
    };
    links.forEach((link) => link.addEventListener("click", (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      show(link.hash.slice(1));
      history.replaceState(history.state, "", link.hash);
      // On most screens the choice opens below the fold. Moving the row up keeps the next one within reach.
      if (document.getElementById(current).getBoundingClientRect().top > innerHeight * 0.7) bar.scrollIntoView({ block: "start" });
    }));
    show(panels[0].id);
    return { show, panels, current: () => current };
  };
  const topics = [...document.querySelectorAll(".defs-set")].map((set) =>
    choices([...set.querySelectorAll(".defs-tabs a")], [...set.querySelectorAll(".defs-topic")], set.querySelector(".defs-tabs")));
  const openTopic = (id) => topics.some((set) => set.show(id));
  const hub = document.querySelector(".defs-hub");
  if (!hub) {
    openTopic(location.hash.slice(1));
    addEventListener("hashchange", () => openTopic(location.hash.slice(1)));
    return;
  }
  const panels = [...hub.querySelectorAll(".defs-panel")];
  const form = hub.querySelector(".defs-search");
  const box = form.querySelector("input");
  const status = form.querySelector("output");
  const results = hub.querySelector(".defs-results");
  const fields = hub.querySelector(".defs-fields");
  const LIMIT = 24;
  const DRAWN = 9; // Results that get a figure. Each set of figures is one topic's file.
  const field = choices([...hub.querySelectorAll(".defs-fields a")], panels, fields);
  const open = (id) => {
    if (openTopic(id)) field.show(document.getElementById(id).closest(".defs-panel").id);
    else field.show(id);
  };
  open(location.hash.slice(1));
  addEventListener("hashchange", () => { clear(); open(location.hash.slice(1)); });

  const plain = (text) => text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[’‘]/g, "'").toLowerCase();
  const curly = (text) => text.replace(/(\w)'(\w)/g, "$1’$2").replace(/'([^']+)'/g, "‘$1’").replace(/"([^"]+)"/g, "“$1”").replace(/'/g, "’");
  let words = null;
  let loading = null;
  const load = () => {
    loading ||= new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "assets/data/glossary.js";
      script.onload = resolve;
      script.onerror = () => { loading = null; script.remove(); reject(new Error("The word list did not load.")); };
      document.head.append(script);
    }).then(() => {
      const { pages, terms } = window.ATLAS_GLOSSARY;
      words = terms.map(([term, text, page, anchor], place) => ({ term, text, place, set: pages[page][2], title: pages[page][0], href: `${pages[page][1]}#${anchor}`, name: plain(term), body: plain(text) }));
    });
    return loading;
  };
  const sets = new Map();
  const loadSet = (set) => {
    if (!sets.has(set)) sets.set(set, new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = `assets/data/figures/${set}.js`;
      script.onload = () => {
        const data = window.ATLAS_FIGURES[set];
        // Formulas share letter outlines, which have to be in the page once.
        const outlines = new DOMParser().parseFromString(data.glyphs, "text/html").querySelector("svg");
        outlines?.querySelectorAll("[id]").forEach((glyph) => { if (document.getElementById(glyph.id)) glyph.remove(); });
        if (outlines) document.body.append(outlines);
        resolve(data.figures);
      };
      script.onerror = () => { sets.delete(set); script.remove(); resolve({}); }; // The words are still there.
      document.head.append(script);
    }));
    return sets.get(set);
  };
  const draw = (item, word) => loadSet(word.set).then((figures) => {
    const [figure, formula] = figures[word.place] || [];
    for (const [name, markup] of [["defs-tex", formula], ["defs-fig", figure]]) {
      if (!markup) continue;
      const part = document.createElement("dd");
      part.className = name;
      if (name === "defs-fig") part.setAttribute("aria-hidden", "true");
      part.innerHTML = markup;
      item.append(part);
    }
  });

  const rankOf = (word, query, parts) => {
    if (word.name === query) return 0;
    if (word.name.startsWith(query)) return 1;
    if (` ${word.name}`.includes(` ${query}`)) return 2;
    if (word.name.includes(query)) return 3;
    return parts.every((part) => ` ${word.name} ${word.body}`.includes(` ${part}`)) ? 4 : -1;
  };
  const row = (word) => {
    const item = document.createElement("div");
    const name = document.createElement("dt");
    const text = document.createElement("dd");
    const link = document.createElement("a");
    const home = document.createElement("span");
    link.href = word.href;
    link.textContent = curly(word.term);
    home.className = "defs-no";
    home.textContent = word.title;
    name.append(home, " ", link);
    text.textContent = curly(word.text);
    item.append(name, text);
    return item;
  };
  const clear = () => {
    box.value = "";
    update();
  };
  const update = () => {
    const query = plain(box.value).trim().replace(/\s+/g, " ");
    const searching = query.length > 1;
    fields.hidden = searching;
    panels.forEach((panel) => { panel.hidden = searching || panel.id !== field.current(); });
    results.hidden = !searching;
    if (!searching) { results.replaceChildren(); status.textContent = ""; return; }
    if (!words) {
      status.textContent = "Loading the word list…";
      load().then(update, (error) => { status.textContent = error.message; });
      return;
    }
    const parts = query.split(" ");
    const found = words.map((word, index) => [rankOf(word, query, parts), index, word]).filter(([rank]) => rank >= 0)
      .sort((a, b) => a[0] - b[0] || a[2].name.length - b[2].name.length || a[1] - b[1]);
    results.replaceChildren(...found.slice(0, LIMIT).map(([, , word], index) => {
      const item = row(word);
      if (index < DRAWN) draw(item, word);
      return item;
    }));
    status.textContent = !found.length ? "No definition uses that. Try a shorter word."
      : found.length > LIMIT ? `The closest ${LIMIT} of ${found.length}` : `${found.length} found`;
  };
  form.hidden = false;
  box.addEventListener("focus", () => load().catch(() => {}), { once: true });
  box.addEventListener("input", update);
  box.addEventListener("keydown", (event) => { if (event.key === "Escape" && box.value) { event.preventDefault(); clear(); } });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    results.querySelector("a")?.focus();
  });
})();
