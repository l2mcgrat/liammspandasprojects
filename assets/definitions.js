(() => {
  "use strict";
  // Searching needs no page, so the tests run this part by itself.
  const plain = (text) => text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[’‘]/g, "'").replace(/[‐‑‒–—−]/g, "-").toLowerCase();
  // "p–n junction" is also typed "pn junction" and "p n junction".
  const spellings = (text) => [...new Set([text, text.replace(/-/g, ""), text.replace(/-/g, " ")])];
  const tidy = (typed) => plain(typed).trim().replace(/\s+/g, " ");
  const listed = ({ pages, kinds, terms }) => {
    const chapters = {};
    for (const [term, , page, , kind] of terms) if (kinds[kind] === "Chapter") chapters[page] = ` ${spellings(plain(term)).join(" ")}`;
    return terms.map(([term, text, page, anchor, kind = 0, more = ""], place) => {
      const [title, address, set] = pages[page];
      // A study page is named by its own title, and everything else by what it is and where it lives.
      const label = kinds[kind] ? kinds[kind] + (title === term ? "" : ` · ${title}`) : title;
      const names = spellings(plain(term));
      return { term, text, place, set, label, href: `${address}#${anchor}`, names,
        all: ` ${names.join(" ")} ${plain(`${text} ${more}`)}`,
        // Everything is also found by the name of its page, and by the name of the chapter if that is where it is.
        page: ` ${plain(title)}`, chapter: (kind && chapters[page]) || "", basic: !kind, deeper: kind === kinds.length - 1 };
    });
  };
  // "paramagnetic" also finds Paramagnetism, and "diodes" finds a diode. "chess" stays whole.
  const stem = (part) => (part.endsWith("ss") ? part : part.replace(/(?:ically|ical|ics|ism|ist|ic|ities|ity|ing|ed|es|s)$/, (end, at) => (at > 3 ? "" : end)));
  const HOME = 8; // Results from here on match by the name of their chapter or page, and keep its order.
  const search = (words, typed) => {
    const query = tidy(typed);
    const queries = spellings(query);
    const parts = query.split(" ");
    const stems = parts.map(stem);
    const rank = (word) => {
      const fits = (test) => queries.some((text) => word.names.some((name) => test(name, text)));
      const named = (list) => list.every((part) => word.names.some((name) => ` ${name}`.includes(` ${part}`)));
      if (fits((name, text) => name === text)) return 0;
      if (fits((name, text) => name.startsWith(text))) return 1;
      if (fits((name, text) => ` ${name}`.includes(` ${text}`))) return 2;
      if (fits((name, text) => name.includes(text))) return 3;
      if (named(parts)) return 4;
      if (named(stems)) return 5;
      if (parts.every((part) => word.all.includes(` ${part}`))) return 6;
      if (stems.every((part) => part.length > 2 && word.all.includes(part.length < 5 ? ` ${part}` : part))) return 7;
      // Examples and uses come before definitions, and "semiconductor led" finds the LED on that page.
      const inside = (name) => parts.every((part) => name.includes(` ${part}`) || word.all.includes(` ${part}`));
      if (word.chapter && inside(word.chapter)) return HOME + (word.deeper ? 1 : 0);
      return inside(word.page) ? HOME + (word.deeper ? 4 : word.basic ? 3 : 2) : -1;
    };
    const pick = (score) => words.map((word) => [score(word), word]).filter(([found]) => found >= 0)
      .sort((a, b) => a[0] - b[0] || (a[0] < HOME ? a[1].term.length - b[1].term.length : 0) || a[1].place - b[1].place).map(([, word]) => word);
    const found = pick(rank);
    if (found.length || parts.length < 2) return [found, true];
    // Nothing has every word, so the results with the most of them come first. A word in the name counts for more.
    return [pick((word) => {
      const worth = (part) => (word.names.includes(part) ? 3 : part.length < 4 ? 0 : word.names.some((name) => ` ${name}`.includes(` ${part}`)) ? 2 : word.all.includes(` ${part}`) ? 1 : 0);
      const hits = stems.reduce((sum, part) => sum + worth(part), 0);
      return hits ? 3 * stems.length - hits : -1;
    }), false];
  };
  if (typeof document === "undefined") { module.exports = { listed, search }; return; }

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
  const DRAWN = 9; // Results that get a figure, with any others from the same files. Each set of figures is one topic's file.
  const field = choices([...hub.querySelectorAll(".defs-fields a")], panels, fields);
  const open = (id) => {
    if (openTopic(id)) field.show(document.getElementById(id).closest(".defs-panel").id);
    else field.show(id);
  };
  open(location.hash.slice(1));
  addEventListener("hashchange", () => { clear(); open(location.hash.slice(1)); });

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
    }).then(() => { words = listed(window.ATLAS_GLOSSARY); });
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

  const row = (word) => {
    const item = document.createElement("div");
    const name = document.createElement("dt");
    const text = document.createElement("dd");
    const link = document.createElement("a");
    const home = document.createElement("span");
    link.href = word.href;
    link.textContent = curly(word.term);
    home.className = "defs-no";
    home.textContent = word.label;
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
    const searching = tidy(box.value).length > 1;
    fields.hidden = searching;
    panels.forEach((panel) => { panel.hidden = searching || panel.id !== field.current(); });
    results.hidden = !searching;
    if (!searching) { results.replaceChildren(); status.textContent = ""; return; }
    if (!words) {
      status.textContent = "Loading the word list…";
      load().then(update, (error) => { status.textContent = error.message; });
      return;
    }
    const [found, whole] = search(words, box.value);
    const shown = found.slice(0, LIMIT);
    const files = new Set(shown.slice(0, DRAWN).map((word) => word.set));
    results.replaceChildren(...shown.map((word) => {
      const item = row(word);
      if (files.has(word.set)) draw(item, word);
      return item;
    }));
    const count = found.length > LIMIT ? `The closest ${LIMIT} of ${found.length.toLocaleString("en-CA")}` : `${found.length} found`;
    status.textContent = !found.length ? "Nothing uses that. Try a shorter word." : whole ? count : `Nothing uses all of those words. ${count}`;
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
