(() => {
  "use strict";
  const data = JSON.parse(document.getElementById("phase-data").textContent);
  const get = id => document.getElementById(`phase-${id}`);
  const lab = document.getElementById("basketball");
  const chart = get("chart"), table = get("table"), select = get("player");
  const lift = .15, floor = .60;
  const offsets = [data.game, data.rate].flatMap(series => series.players.flatMap(
    p => Object.values(p.windows).map(w => Math.abs(w.delta - lift))));
  const radius = Math.max(.5, Math.ceil(10 * Math.max(...offsets)) / 10 + .1);
  const signed = value => `${value > 0 ? "+" : ""}${value.toFixed(2)}`;
  const el = (tag, value, cls) => {
    const node = document.createElement(tag);
    if (value !== undefined) node.textContent = value;
    if (cls) node.className = cls;
    return node;
  };
  const profile = (w, n) => w.above / n >= floor
    ? (w.delta >= lift ? "Higher floor" : "Steady")
    : (w.delta >= lift ? "Volatile lift" : "Below the line");
  const stats = ["PTS", "AST", "REB", "STL", "BLK", "TS", "TOV", "MIN", "USG"];
  const unit = key => key === "MIN" ? " min" : ["TS", "USG"].includes(key) ? "%" : "";

  function inspect(p, n, mode) {
    select.value = String(p.id);
    const w = p.windows[n], card = get("player-card");
    const result = `${signed(w.delta)} Z · ${w.above}/${n} at or above baseline`;
    get("selection").textContent = `${p.name} · ${result}`;
    for (const node of lab.querySelectorAll("[data-player]")) {
      node.setAttribute("aria-pressed", String(node.dataset.player === select.value));
    }
    for (const zone of lab.querySelectorAll(".phase-zones span")) {
      zone.classList.toggle("selected", zone.textContent.includes(profile(w, n)));
    }
    const changes = el("table");
    const header = changes.createTHead().insertRow();
    for (const name of [mode === "rate" ? "/36" : "/G", "’25–26", `Last ${n}`, "Δ"]) {
      header.append(el("th", name));
    }
    const body = changes.createTBody();
    for (const key of stats) {
      const row = body.insertRow(), cur = w.mean[key], prev = p.prior[key];
      const label = el("th", key);
      label.scope = "row";
      row.append(label, el("td", prev.toFixed(1) + unit(key)), el("td", cur.toFixed(1) + unit(key)),
        el("td", signed(cur - prev) + (unit(key) === "%" ? " pp" : unit(key))));
    }
    const games = p.trace.slice(-n);
    const trace = el("div", undefined, "phase-trace");
    trace.setAttribute("aria-hidden", "true");
    const log = el("details");
    log.append(el("summary", "See each game against the old average"));
    const logTable = el("table");
    const logHeader = logTable.createTHead().insertRow();
    for (const text of ["Date", "Matchup", "ΔZ"]) logHeader.append(el("th", text));
    const logRows = logTable.createTBody();
    const max = Math.max(.01, ...games.map(g => Math.abs(g[2])));
    for (const [day, opponent, delta] of games) {
      const bar = el("span");
      bar.className = delta < 0 ? "below" : "above";
      bar.style.height = `${Math.max(.8, 49 * Math.abs(delta) / max)}%`;
      bar.title = `${day} · ${opponent}: ${signed(delta)} Z`;
      trace.append(bar);
      logRows.insertRow().append(el("th", day), el("td", opponent), el("td", signed(delta)));
    }
    log.append(logTable);
    const minutes = w.mean.MIN - p.prior.MIN;
    const other = data[mode === "game" ? "rate" : "game"].players.find(row => row.id === p.id);
    const alt = other.windows[n].delta;
    const reading = Math.sign(alt) !== Math.sign(w.delta)
      ? "The direction flips when you change the minutes basis. Check role before skill."
      : Math.abs(minutes) >= 3
        ? `Playing time shifted ${signed(minutes)} min/game. Compare rotations on film.`
        : "The direction holds on both bases. Check shot difficulty and matchup next.";
    card.replaceChildren(el("span", `${profile(w, n)}${p.control ? " · comparison" : ""}`, "plate-label"),
      el("h3", p.name), el("strong", result),
      el("p", `${w.start} – ${games.at(-1)[0]} · spread ${w.spread.toFixed(2)} Z`),
      el("p", `${p.n} prior games: ${signed(p.baseline)} Z → last ${n}: ${signed(p.baseline + w.delta)} Z`),
      trace, el("small", `Oldest → newest · game vs. baseline · scale ±${max.toFixed(2)} Z`),
      el("p", reading), changes, log);
  }

  function render() {
    const n = Number(get("n").value), mode = get("mode").value;
    const rows = [...data[mode].players].sort((a, b) => b.windows[n].delta - a.windows[n].delta);
    chart.replaceChildren();
    table.replaceChildren();
    get("table-title").textContent = `${n} games, ${mode === "game" ? "per game" : "counts per 36 min"}`;
    for (const [text, left, top] of [
      ["100%", -6, 0], ["60%", -6, 40], ["0%", -6, 100],
      [signed(lift - radius), 0, 106], ["+0.15", 50, 106], [signed(lift + radius), 100, 106],
    ]) {
      const label = el("span", text, left < 0 ? "tick vertical" : "tick");
      label.style.left = `${left}%`;
      label.style.top = `${top}%`;
      chart.append(label);
    }
    for (const p of rows) {
      const w = p.windows[n];
      const button = el("button", undefined, p.control ? "phase-dot benchmark" : "phase-dot");
      button.style.left = `${50 + (w.delta - lift) * 50 / radius}%`;
      button.style.top = `${100 - w.above * 100 / n}%`;
      button.setAttribute("aria-label", `${p.name}, ${signed(w.delta)} Z, ${w.above} of ${n} at or above baseline`);
      button.title = `${p.name}: ${signed(w.delta)} Z · ${w.above}/${n}`;
      const row = table.insertRow(), cell = el("th");
      cell.scope = "row";
      const link = el("button", `${p.control ? "◇ " : ""}${p.name}`);
      for (const node of [button, link]) {
        node.type = "button";
        node.dataset.player = p.id;
        node.addEventListener("click", () => {
          inspect(p, n, mode);
          if (node === link) {
            const card = get("player-card");
            card.focus({preventScroll: true});
            card.scrollIntoView({block: "start"});
          }
        });
      }
      button.addEventListener("pointerenter", event => {
        if (event.pointerType === "mouse") inspect(p, n, mode);
      });
      button.addEventListener("focus", () => inspect(p, n, mode));
      chart.append(button);
      cell.append(link);
      row.append(cell, el("td", `${signed(w.delta)} Z`), el("td", `${w.above}/${n}`), el("td", `${w.mean.MIN.toFixed(1)} min`));
    }
    inspect(rows.find(p => String(p.id) === select.value) || rows[0], n, mode);
    select.onchange = () => inspect(rows.find(p => String(p.id) === select.value), n, mode);
    const outliers = [...rows].sort((a, b) => Math.abs(b.windows[n].delta) - Math.abs(a.windows[n].delta));
    get("review").textContent = "Film queue · " + outliers.slice(0, 3).map(p => {
      const games = p.trace.slice(-n).sort((a, b) => b[2] - a[2]);
      return `${p.name}: ${games[0][1]} (${games[0][0]}) vs ${games.at(-1)[1]} (${games.at(-1)[0]})`;
    }).join(" · ") + ". Suggested checks, not film verdicts.";
  }
  for (const p of [...data.game.players].sort((a, b) => a.name.localeCompare(b.name))) {
    select.add(new Option(p.name, p.id));
  }
  function reset() {
    select.selectedIndex = -1;
    get("mode").value = "game";
    get("n").value = "15";
    render();
  }
  get("n").addEventListener("change", render);
  get("mode").addEventListener("change", render);
  get("reset").addEventListener("click", reset);
  reset();
  for (const item of lab.querySelectorAll(".phase-controls, .phase-display")) item.hidden = false;
})();
