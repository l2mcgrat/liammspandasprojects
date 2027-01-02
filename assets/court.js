(() => {
  "use strict";
  const by = id => document.getElementById(id);
  const panel = document.querySelector(".court-study");
  if (!panel) return;
  const data = JSON.parse(by("court-data").textContent);
  const qty = (n, digits = 0) => n == null ? "—" : n.toLocaleString("en-CA", {maximumFractionDigits: digits, minimumFractionDigits: digits});
  const percentage = (a, b) => b ? `${qty(a * 100 / b, 1)}%` : "—";
  const delta = n => (n > 0 ? "+" : "") + qty(n, 1);
  const tag = (name, text, style = "") => {
    const node = document.createElement(name);
    node.textContent = text;
    node.className = style;
    return node;
  };
  const tableRow = (values, click) => {
    const row = document.createElement("tr");
    values.forEach((v, i) => {
      const cell = tag(i ? "td" : "th", v);
      if (!i) cell.scope = "row";
      if (!i && click) {
        const button = tag("button", v);
        button.type = "button";
        button.addEventListener("click", click);
        cell.replaceChildren(button);
      }
      row.append(cell);
    });
    return row;
  };
  const sum = (entries, key) => entries.reduce((n, v) => n + Number(v[key]), 0);

  function workload() {
    const {players} = data;
    const select = by("runner");
    const rate = by("jump-rate"), cm = by("jump-cm");
    const league = {...data, name: "Entire league", minutes: sum(players, "minutes"), games: data.appearances, dunks: data.events};
    const current = () => select.value ? players.find(p => String(p.id) === select.value) : league;
    const leaders = {
      metres: Math.max(...players.map(p => p.metres)),
      ascent: Math.max(...players.map(p => p.ascent ?? 0)),
    };
    function scenario() {
      const person = current();
      const volume = person.minutes * Number(rate.value);
      const extra = volume * Number(cm.value) / 100;
      const observed = person.ascent ?? 0;
      panel.querySelector('[for="jump-rate"]').value = rate.value;
      panel.querySelector('[for="jump-cm"]').value = cm.value + " cm";
      by("jump-result").replaceChildren(
        tag("strong", `${qty(observed + extra, 1)} m · illustrative total for ${person.name}`),
        tag("p", `${qty(person.minutes)} tracked minutes × ${rate.value} × ${cm.value} cm = ${qty(extra, 1)} m extra. ` +
          (person.dunks ? `Add ${qty(observed, 2)} m of recorded dunk rise.`
            : "No measured dunk subtotal to add. That does not establish zero jumps.")),
      );
    }
    function player() {
      const p = current();
      const bar = (key, label, result) => {
        const block = tag("div", "", "player-ruler");
        const track = tag("div", "", "court-track");
        const fill = tag("span", "");
        fill.style.width = `${100 * (p[key] ?? 0) / leaders[key]}%`;
        track.append(fill);
        block.append(tag("b", label), track, tag("small", result));
        return block;
      };
      const stats = by("runner-stats");
      stats.replaceChildren(tag("h3", p.name), tag("p", `${qty(p.tracked)} / ${qty(p.games)} player appearances tracked · ` +
        `${qty(p.metres / p.tracked, 1)} m per tracked appearance · ${qty(p.minutes)} minutes`));
      if (select.value) {
        stats.append(bar("metres", "Court path", `${qty(p.metres)} m`),
          bar("ascent", "Dunk rise", p.dunks ? `${qty(p.ascent, 2)} m · ${p.dunks} dunks` : "Not recorded"),
          tag("small", "Each ruler ends at the league leader in that measure. The lengths use different scales."));
      }
      scenario();
    }
    function view(id, move) {
      select.value = id;
      player();
      if (move) {
        select.focus({preventScroll: true});
        select.scrollIntoView({block: "center"});
      }
    }
    const clean = s => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
    function rank() {
      const query = clean(by("runner-query").value);
      const key = by("rank-by").value;
      const score = p => key === "rate" ? p.metres / p.tracked : (p[key] ?? -1);
      const visible = players.filter(p => clean(p.name).includes(query)).sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));
      by("runner-count").value = `${visible.length} of ${players.length} players`;
      by("all-players").querySelector("tbody").replaceChildren(...visible.map(p => tableRow([
        p.name, `${p.tracked}/${p.games}`, qty(p.metres), qty(p.metres / p.tracked, 1), p.dunks || "—", qty(p.ascent, 2),
      ], () => view(String(p.id), true))));
    }
    select.addEventListener("change", player);
    panel.querySelectorAll("[data-runner]").forEach(btn => btn.addEventListener("click", () => view(btn.dataset.runner, false)));
    rate.addEventListener("input", scenario);
    cm.addEventListener("input", scenario);
    by("jump-reset").addEventListener("click", () => {
      rate.value = rate.defaultValue;
      cm.value = cm.defaultValue;
      scenario();
    });
    by("all-players").addEventListener("toggle", () => { if (by("all-players").open) rank(); });
    by("runner-query").addEventListener("input", rank);
    by("rank-by").addEventListener("change", rank);
    player();
  }

  function pressure() {
    const {games} = data;
    const team = by("opponent"), sample = by("curry-filter"), band = by("pressure-band");
    const labels = ["Lower", "Usual", "Higher"];
    const share = r => 100 * r.tight / r.threes;
    const wins = rows => rows.filter(g => g.win).length;
    const table = id => by(id).querySelector("tbody");
    function group(rows) {
      const centre = rows.reduce((total, g) => total + share(g), 0) / rows.length;
      const buckets = [[], [], []];
      const index = g => share(g) > centre + Number(band.value) ? 2 : share(g) < centre - Number(band.value) ? 0 : 1;
      rows.forEach(g => buckets[index(g)].push(g));
      return {centre, buckets, index};
    }
    function mark(rows, i) {
      const block = tag("div", "", "match-band");
      block.append(tag("strong", labels[i]));
      if (!rows.length) {
        block.append(tag("span", "No games in this band"));
        return block;
      }
      const n = rows.length, w = wins(rows), p = w / n, z = 1.96;
      const mid = (p + z * z / (2 * n)) / (1 + z * z / n);
      const radius = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / (1 + z * z / n);
      const track = tag("div", "", "court-track");
      const fill = tag("span", ""), range = tag("i", "");
      fill.style.width = `${100 * p}%`;
      range.style.left = `${100 * (mid - radius)}%`;
      range.style.width = `${200 * radius}%`;
      track.append(fill, range);
      const value = tag("div", `${w}/${n} wins · ${percentage(w, n)}`);
      value.append(tag("small", `95%: ${percentage(mid - radius, 1)} to ${percentage(mid + radius, 1)}`));
      block.append(track, value);
      return block;
    }
    function cost(rows, i) {
      const n = rows.length;
      if (!n) return tableRow([labels[i], ...Array(6).fill("—")]);
      return tableRow([labels[i], percentage(sum(rows, "makes"), sum(rows, "threes")),
        percentage(sum(rows, "inside"), sum(rows, "twos")), qty(sum(rows, "ft") / n, 1),
        qty(sum(rows, "turnovers") / n, 1), delta(sum(rows, "margin") / n),
        `${delta(100 * (wins(rows) - sum(rows, "baseline")) / n)} pp`]);
    }
    function compare() {
      sample.disabled = team.value !== "GSW";
      if (sample.disabled) sample.value = "all";
      const rows = games.filter(g => g.offence === team.value &&
        (sample.value === "all" || g.curry === (sample.value === "played")));
      const {buckets, centre, index} = group(rows);
      const lower = centre - Number(band.value), upper = centre + Number(band.value);
      by("match-summary").textContent = `Against ${team.value} · ${rows.length} games · average tight share ${qty(centre, 1)}%. ` +
        `Usual: ${qty(Math.max(0, lower), 1)}% to ${qty(upper, 1)}% of team threes. ` +
        "Lower and higher refer to the share of closely guarded attempts, not the quality of the defence.";
      by("match-plot").replaceChildren(...buckets.map(mark));
      table("match-cost").replaceChildren(...buckets.map(cost));
      table("match-games").replaceChildren(...rows.map(g => tableRow([
        g.day, g.defence + (g.home == null ? " · neutral" : g.home ? " · home" : " · away"), g.offence + (g.curry ? " + Curry" : ""),
        `${g.tight}/${g.threes} · ${qty(share(g), 1)}%`, labels[index(g)], `${g.win ? "W" : "L"} ${g.margin > 0 ? "+" : ""}${g.margin}`,
      ])));
      table("all-opponents").replaceChildren(...[...team.options].map(option => {
        const item = group(games.filter(g => g.offence === option.value));
        return tableRow([option.value, `${qty(item.centre, 1)}%`, ...item.buckets.map(b => b.length
          ? `${wins(b)}/${b.length} · ${percentage(wins(b), b.length)}` : "—")], () => {
          team.value = option.value;
          sample.value = "all";
          compare();
          team.focus({preventScroll: true});
          team.scrollIntoView({block: "center"});
        });
      }));
    }
    function reset() {
      team.value = "GSW";
      sample.value = "all";
      band.value = "5";
      compare();
    }
    for (const field of [team, sample, band]) field.addEventListener("change", compare);
    by("pressure-reset").addEventListener("click", reset);
    reset();
  }
  if (panel.id === "pressure") pressure();
  else workload();
  panel.querySelector(".court-interactive").hidden = false;
})();
