(() => {
  "use strict";
  const releases = window.ATLAS_EDITIONS;
  const base = new URL("../", document.currentScript.src);
  const url = new URL(location.href);
  const byId = id => document.getElementById(`edition-${id}`);
  const first = releases[0], latest = releases.at(-1);
  // A second path through a single edition, never another release in a date range.
  const entries = [...releases];
  const studies = entries.find(r => r.id === "leaf-studies");
  if (studies) entries.splice(entries.indexOf(studies), 0, {
    ...studies, id: "leaf-route", title: "Only the 216 destination studies",
    pages: studies.pages.filter(p => p.path.split("/").length === 4).map(p => ({...p, fragment: "#study"})),
  });
  const selected = entries.find(r => r.id === url.searchParams.get("edition"));
  const start = url.searchParams.get("from"), end = url.searchParams.get("through");
  const spanFirst = releases.findIndex(r => r.id === url.searchParams.get("first"));
  const spanLast = releases.findIndex(r => r.id === url.searchParams.get("last"));
  const spanned = spanFirst >= 0 && spanLast >= spanFirst;
  const time = "Overall-Performance/Time/index.html";
  const tag = (name, text) => {
    const n = document.createElement(name);
    n.textContent = text;
    return n;
  };
  // A tour is one edition, an inclusive date range, or a slice of consecutive editions.
  function selection(id, from, through, lo = -1, hi = -1) {
    const edition = entries.find(r => r.id === id);
    const slice = !edition && lo >= 0 && hi >= lo;
    const included = edition ? [edition] : slice ? releases.slice(lo, hi + 1)
      : releases.filter(r => from <= r.date && r.date <= through);
    const stops = included.flatMap(r => r.pages.map(p => ({...p, release: r})));
    const query = new URLSearchParams(edition ? {edition: id}
      : slice ? {first: releases[lo].id, last: releases[hi].id} : {from, through});
    const href = (path, hash, index) => {
      const target = new URL(path, base);
      target.search = query.toString();
      target.hash = hash;
      if (index !== undefined) target.searchParams.set("stop", index + 1);
      return target.href;
    };
    return {
      included, stops, back: href(time, "#editions"),
      link: i => href(stops[i].path, stops[i].fragment, i),
    };
  }

  function index() {
    const choose = byId("choice"), from = byId("from"), to = byId("to");
    const lo = byId("lo"), hi = byId("hi"), slicer = document.querySelector(".edition-slicer");
    const last = releases.length - 1;
    const short = day => new Date(day + "T12:00:00").toLocaleDateString("en-CA", {month: "short", day: "numeric"});
    for (const r of [...entries].reverse()) {
      choose.add(new Option(`${r.date} · ${r.title}`, r.id));
    }
    choose.add(new Option("Custom date range", "range"));
    choose.add(new Option("Slice of editions (slider)", "span"));
    for (const input of [from, to]) {
      input.min = first.date;
      input.max = latest.date;
    }
    for (const input of [lo, hi]) input.max = last;
    const ticks = slicer.querySelector(".slicer-ticks");
    releases.forEach((r, n) => {
      const tick = tag("li", releases[n - 1]?.date === r.date ? "" : short(r.date));
      tick.title = `${r.date} · ${r.title} · ${r.pages.length} pages`;
      tick.style.setProperty("--at", last ? n / last : 0);
      ticks.append(tick);
    });
    function paint() {
      const a = Number(lo.value), b = Number(hi.value);
      slicer.style.setProperty("--lo", last ? a / last : 0);
      slicer.style.setProperty("--hi", last ? b / last : 1);
      [...ticks.children].forEach((tick, n) => tick.classList.toggle("on", a <= n && n <= b));
      for (const [input, n] of [[lo, a], [hi, b]]) {
        input.setAttribute("aria-valuetext", `${releases[n].date} · ${releases[n].title}`);
      }
      // When the handles meet, keep on top the one with more room to move: the first handle in the later half.
      lo.style.zIndex = a === b && a >= last / 2 ? 3 : 2;
      byId("span").textContent = a === b ? `${short(releases[a].date)} · ${releases[a].title}`
        : `${short(releases[a].date)} → ${short(releases[b].date)} · ${b - a + 1} editions`;
      slicer.querySelectorAll("[data-span]").forEach(button => {
        const [x, y] = preset(button.dataset.span);
        button.setAttribute("aria-pressed", String(x === a && y === b));
      });
    }
    function preset(name) {
      const since = days => {
        const edge = new Date(latest.date + "T12:00:00");
        edge.setDate(edge.getDate() - days);
        const day = edge.toISOString().slice(0, 10);
        return releases.findIndex(r => r.date >= day);
      };
      return name === "all" ? [0, last] : name === "week" ? [since(6), last]
        : name === "day" ? [since(0), last] : [last, last];
    }
    function show(updateURL) {
      const r = entries.find(item => item.id === choose.value);
      const slice = choose.value === "span";
      if (r) {
        from.value = to.value = r.date;
        lo.value = hi.value = releases.findIndex(item => item.date === r.date && (item.id === r.id || r.id === "leaf-route" && item.id === "leaf-studies"));
      } else if (slice) {
        from.value = releases[lo.value].date;
        to.value = releases[hi.value].date;
      }
      const invalid = !from.value || !to.value || !from.validity.valid || !to.validity.valid || from.value > to.value;
      if (!r && !slice && !invalid) {
        const inside = releases.map((item, n) => from.value <= item.date && item.date <= to.value ? n : -1).filter(n => n >= 0);
        if (inside.length) {
          lo.value = inside[0];
          hi.value = inside.at(-1);
        }
      }
      paint();
      const tour = slice ? selection("", "", "", Number(lo.value), Number(hi.value)) : selection(choose.value, from.value, to.value);
      const count = invalid ? 0 : tour.stops.length;
      byId("list").replaceChildren();
      byId("status").classList.remove("complete");
      byId("start").hidden = !count;
      if (updateURL) {
        document.querySelector(".edition-bar")?.remove();
        document.body.classList.remove("touring");
        if (location.protocol !== "file:") history.replaceState(null, "", tour.back);
      }
      if (!count) {
        byId("start").removeAttribute("href");
        byId("status").textContent = invalid ? `Choose a valid range between ${first.date} and ${latest.date}.`
          : "No editions in that range. Try a wider date range.";
        return;
      }
      const done = !updateURL && url.searchParams.has("finished");
      byId("status").classList.toggle("complete", done);
      byId("status").textContent = `${done ? "Tour complete. " : ""}${count} stop${count === 1 ? "" : "s"} · ${tour.included.length} edition${tour.included.length === 1 ? "" : "s"}`;
      byId("start").textContent = done ? "Replay tour →" : "Start the tour →";
      byId("start").href = tour.link(0);
      let i = 0;
      for (const batch of tour.included) {
        const panel = document.createElement("details");
        panel.open = tour.included.length === 1;
        panel.append(tag("summary", `${batch.date} · ${batch.title} (${batch.pages.length})`));
        const list = document.createElement("ol");
        list.start = i + 1;
        for (const stop of batch.pages) {
          const item = document.createElement("li"), a = tag("a", stop.title);
          a.href = tour.link(i++);
          item.append(a);
          list.append(item);
        }
        panel.append(list);
        byId("list").append(panel);
      }
    }
    choose.value = selected?.id || (spanned ? "span" : start !== null || end !== null ? "range" : latest.id);
    from.value = start ?? latest.date;
    to.value = end ?? latest.date;
    lo.value = spanned ? spanFirst : last;
    hi.value = spanned ? spanLast : last;
    choose.addEventListener("change", () => show(true));
    for (const input of [from, to]) input.addEventListener("change", () => {
      choose.value = "range";
      show(true);
    });
    for (const input of [lo, hi]) input.addEventListener("input", () => {
      // The handles may meet but never cross.
      if (Number(lo.value) > Number(hi.value)) (input === lo ? hi : lo).value = input.value;
      choose.value = "span";
      show(true);
    });
    slicer.querySelectorAll("[data-span]").forEach(button => button.addEventListener("click", () => {
      [lo.value, hi.value] = preset(button.dataset.span);
      choose.value = "span";
      show(true);
    }));
    show(false);
    document.querySelector(".edition-picker").hidden = false;
    slicer.hidden = false;
  }

  if (byId("choice")) index();
  if (!url.searchParams.has("stop")) return;
  const tour = spanned && !selected ? selection("", "", "", spanFirst, spanLast) : selection(selected?.id, start, end);
  const i = Number(url.searchParams.get("stop")) - 1;
  const stop = tour.stops[i];
  const nav = document.createElement("nav");
  nav.className = "edition-bar";
  nav.setAttribute("aria-label", "Page tour");
  const add = (label, href) => {
    const link = tag("a", label);
    link.href = href;
    nav.append(link);
  };
  if (!stop || new URL(stop.path, base).pathname !== url.pathname.replace(/\/$/, "/index.html")) {
    add("Tour changed. Choose a new edition →", new URL(`${time}#editions`, base).href);
  } else {
    nav.style.setProperty("--tour-progress", `${100 * (i + 1) / tour.stops.length}%`);
    const caption = tag("span", `${i + 1} / ${tour.stops.length} · ${stop.title}`);
    caption.append(tag("small", `${stop.release.date} · ${stop.release.title}`));
    nav.append(caption);
    if (i) add("← Previous", tour.link(i - 1));
    add("All stops", tour.back);
    if (i + 1 === tour.stops.length) {
      const finish = new URL(tour.back);
      finish.searchParams.set("finished", "1");
      add("Finish tour ✓", finish);
    } else {
      add("Next →", tour.link(i + 1));
    }
    const exit = new URL(location.href);
    for (const key of ["stop", "from", "through", "edition", "first", "last"]) exit.searchParams.delete(key);
    add("Exit", exit);
  }
  document.body.append(nav);
  document.body.classList.add("touring");
})();
