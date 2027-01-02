(() => {
  "use strict";
  const base = new URL("../", document.currentScript.src);
  const tag = (name, text = "") => {
    const element = document.createElement(name);
    element.textContent = text;
    return element;
  };
  const fold = text => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

  const filter = document.querySelector(".map-filter");
  if (filter) {
    const fieldChoice = filter.querySelector("select");
    const input = filter.querySelector("input");
    const fields = [...document.querySelectorAll("[data-map-field]")].map(field => ({
      field,
      topics: [...field.querySelectorAll("[data-map-topic]")].map(topic => ({
        topic,
        title: fold(topic.querySelector("summary").textContent),
        items: [...topic.querySelectorAll("[data-map-entry]")].map(item => [item, fold(item.textContent)]),
      })),
    }));
    function find() {
      const words = fold(input.value).split(/\s+/);
      let count = 0;
      for (const {field, topics} of fields) {
        const skip = fieldChoice.value && fieldChoice.value !== field.dataset.mapField;
        const before = count;
        for (const {topic, items, title} of topics) {
          const here = count;
          for (const [item, text] of items) {
            item.hidden = skip || !words.every(w => text.includes(w) || title.includes(w));
            if (!item.hidden) count++;
          }
          topic.hidden = count === here;
          topic.open = !topic.hidden && !!words[0];
        }
        field.hidden = count === before;
      }
      filter.querySelector("output").textContent = count ? `${count} / 216 destinations` : "No matches. Try a shorter phrase.";
    }
    fieldChoice.addEventListener("change", find);
    input.addEventListener("input", find);
    filter.querySelector("button").addEventListener("click", () => {
      input.value = fieldChoice.value = "";
      find();
      input.focus();
    });
    filter.hidden = false;
    find();
  }

  const series = document.querySelector(".series-graph");
  if (series) {
    const cards = [...series.querySelectorAll(".show-card")];
    const rows = series.querySelectorAll("[data-series-row]");
    const button = document.getElementById("series-all");
    function reveal(id, scroll) {
      const card = cards.find(c => c.id === id);
      const all = id === "show-all";
      if (!card && !all) return;
      cards.forEach(c => { c.hidden = !all && c !== card; });
      rows.forEach(row => {
        const link = row.querySelector("a");
        if (link.hash === `#${id}`) link.setAttribute("aria-current", "true");
        else link.removeAttribute("aria-current");
      });
      button.textContent = all ? "Read one at a time" : "Read all eleven";
      if (scroll && card) {
        card.tabIndex = -1;
        card.focus({preventScroll: true});
        card.scrollIntoView({block: "start"});
      }
    }
    const openHash = () => {
      const id = location.hash.slice(1);
      const known = cards.some(c => c.id === id);
      reveal(known || id === "show-all" ? id : "show-frieren", known);
    };
    button.addEventListener("click", () => {
      location.hash = location.hash === "#show-all" ? "series-graph" : "show-all";
    });
    button.hidden = false;
    openHash();
    window.addEventListener("hashchange", openHash);
  }

  const windowBox = document.getElementById("context-window");
  if (windowBox) {
    const senses = ["River", "Finance", "Basketball"];
    const update = () => {
      const counts = [0, 0, 0];
      windowBox.querySelectorAll("select").forEach(s => { if (s.value) counts[Number(s.value)]++; });
      const rows = counts.map((score, i) => {
        const row = tag("div", senses[i]);
        const meter = tag("meter");
        meter.max = 2;
        meter.value = score;
        meter.setAttribute("aria-label", senses[i]);
        row.append(meter, String(score));
        return row;
      });
      const result = counts.includes(2) ? "Both clues agree." : counts.filter(n => n).length === 2
        ? "Two readings compete." : counts.includes(1) ? "One clue; room for another." : "No evidence yet.";
      windowBox.querySelector(".context-readout").replaceChildren(...rows, tag("p", `(${counts.join(", ")}) · ${result}`));
    };
    windowBox.addEventListener("change", update);
    update();
  }

  const journal = document.querySelector("[data-notebook]");
  if (!journal) return;
  const scope = journal.dataset.notebook;
  const form = journal.querySelector("form");
  const field = key => form.elements.namedItem(key);
  const status = journal.querySelector('[role="status"]');
  const exportButton = journal.querySelector("[data-note-export]");
  const prefix = "atlas:fieldnote:v1:";
  const localDay = () => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const storageError = () => {
    status.textContent = "Browser storage is unavailable or full. Copy any unsaved text before leaving.";
  };
  function notes() {
    const records = [];
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue;
      const item = JSON.parse(localStorage.getItem(key));
      if (!item || !["day", "created", "page", "label", "kind", "text"].every(k => typeof item[k] === "string") ||
          !/^[\w-]+\/[\w-]+\/[\w-]+\/index\.html$/.test(item.page)) {
        throw new SyntaxError("Unrecognized saved note format");
      }
      records.push({key, ...item});
    }
    return records.sort((a, b) => b.day.localeCompare(a.day) || b.created.localeCompare(a.created));
  }
  function report(error) {
    if (error instanceof SyntaxError) status.textContent = "An existing note could not be read. No records have been replaced.";
    else if (error instanceof DOMException) storageError();
    else throw error;
  }
  function refresh() {
    const list = journal.querySelector("ol");
    list.replaceChildren();
    try {
      const all = notes();
      exportButton.disabled = !all.length;
      for (const record of all) {
        if (scope && scope !== record.page) continue;
        const entry = tag("li");
        const link = tag("a", record.label);
        link.href = new URL(record.page + "#study", base).href;
        const remove = tag("button", "Delete");
        remove.type = "button";
        remove.addEventListener("click", () => {
          if (!confirm("Delete this one local note?")) return;
          try {
            localStorage.removeItem(record.key);
            status.textContent = "Local note deleted.";
            refresh();
          } catch (error) { report(error); }
        });
        entry.append(tag("b", `${record.day} · ${record.kind} · `), link, tag("p", record.text), remove);
        list.append(entry);
      }
      if (!list.children.length) list.append(tag("li", "No saved notes here yet."));
    } catch (error) { report(error); }
  }
  field("day").value = localDay();
  form.addEventListener("submit", event => {
    event.preventDefault();
    const text = field("thought").value.trim();
    if (!text) {
      status.textContent = "Write a note first.";
      return;
    }
    const page = scope || field("page").value;
    const label = scope ? document.querySelector(".leaf-bar .leaf-label").textContent :
      field("page").selectedOptions[0].textContent;
    const created = new Date().toISOString();
    const record = {day: field("day").value, kind: field("kind").value, page, label, text, created};
    try {
      localStorage.setItem(prefix + created + ":" + Math.random().toString(36).slice(2), JSON.stringify(record));
      field("thought").value = "";
      status.textContent = "Saved on this browser only. Download a copy to keep it.";
      refresh();
    } catch (error) { report(error); }
  });
  exportButton.addEventListener("click", () => {
    try {
      const data = notes().map(({key, ...record}) => record);
      const blob = new Blob([JSON.stringify(data, null, 2)], {type: "application/json"});
      const link = tag("a");
      link.href = URL.createObjectURL(blob);
      link.download = `mental-map-notes-${localDay()}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch (error) { report(error); }
  });
  const openNote = () => {
    if (location.hash !== "#my-note") return;
    journal.open = true;
    journal.scrollIntoView({block: "start"});
  };
  journal.addEventListener("toggle", () => { if (journal.open) refresh(); });
  window.addEventListener("storage", e => {
    if (journal.open && (!e.key || e.key.startsWith(prefix))) refresh();
  });
  window.addEventListener("hashchange", openNote);
  journal.hidden = false;
  openNote();
})();
