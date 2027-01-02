(() => {
  "use strict";
  // Progressive only: without this file every field is open and every word is a link.
  const hub = document.querySelector(".defs-hub");
  if (!hub) return;
  const tabs = [...hub.querySelectorAll(".defs-fields a")];
  const panels = [...hub.querySelectorAll(".defs-panel")];
  const form = hub.querySelector(".defs-search");
  const box = form.querySelector("input");
  const status = form.querySelector("output");
  const results = hub.querySelector(".defs-results");
  const fields = hub.querySelector(".defs-fields");
  const LIMIT = 24;
  let current = panels[0].id;

  const show = (id) => {
    if (!panels.some((panel) => panel.id === id)) return false;
    current = id;
    panels.forEach((panel) => { panel.hidden = panel.id !== id; });
    tabs.forEach((tab) => {
      if (tab.hash === `#${id}`) tab.setAttribute("aria-current", "true");
      else tab.removeAttribute("aria-current");
    });
    return true;
  };
  show(location.hash.slice(1)) || show(current);
  addEventListener("hashchange", () => { clear(); show(location.hash.slice(1)); });
  tabs.forEach((tab) => tab.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    show(tab.hash.slice(1));
    history.replaceState(history.state, "", tab.hash);
    // On most screens the field opens below the fold. Moving the choices up keeps the next one within reach.
    if (document.getElementById(current).getBoundingClientRect().top > innerHeight * 0.7) fields.scrollIntoView({ block: "start" });
  }));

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
      words = terms.map(([term, text, page, anchor]) => ({ term, text, title: pages[page][0], href: `${pages[page][1]}#${anchor}`, name: plain(term), body: plain(text) }));
    });
    return loading;
  };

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
    const home = document.createElement("small");
    link.href = word.href;
    link.textContent = curly(word.term);
    home.className = "defs-home";
    home.textContent = word.title;
    name.append(link);
    text.append(`${curly(word.text)} `, home);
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
    panels.forEach((panel) => { panel.hidden = searching || panel.id !== current; });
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
    results.replaceChildren(...found.slice(0, LIMIT).map(([, , word]) => row(word)));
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
