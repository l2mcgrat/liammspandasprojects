/* The two apps that keep their data in the vault: the personal time tracker and the
   connections web. Both read and write encrypted records through window.LiamVault.records
   (see vault.js), so an entry made on the phone appears on the laptop and the other way round. */
(() => {
  "use strict";
  const V = window.LiamVault;
  if (!V) return;
  const { el, records } = V;
  const SVG = "http://www.w3.org/2000/svg";
  const svg = (tag, attrs = {}, ...children) => {
    const node = document.createElementNS(SVG, tag);
    Object.entries(attrs).forEach(([name, value]) => {
      if (value == null || value === false) return;
      if (name === "text") node.textContent = value;
      else if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
      else node.setAttribute(name, value);
    });
    children.flat().forEach((child) => { if (child) node.append(child); });
    return node;
  };
  const pad = (n) => String(n).padStart(2, "0");
  const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseDate = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
  const mondayOf = (iso) => { const d = parseDate(iso); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoDate(d); };
  const addDays = (iso, n) => { const d = parseDate(iso); d.setDate(d.getDate() + n); return isoDate(d); };
  const hours = (minutes) => `${(minutes / 60).toFixed(1)} h`;
  const dayLabel = (iso) => parseDate(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const options = (select, values, chosen) => {
    select.textContent = "";
    values.forEach((value) => select.append(el("option", { value, selected: value === chosen, text: value })));
  };
  const field = (label, control, wide) => el("label", { class: wide ? "vt-wide" : null }, label, control);

  const statusBar = () => {
    const text = el("span");
    const error = el("span", { class: "vt-msg is-error" });
    const button = el("button", { class: "vt-chipbtn", type: "button", text: "Sync now", onclick: async () => {
      button.disabled = true;
      await records.refresh();
      button.disabled = false;
    } });
    const draw = () => {
      const s = records.status();
      text.textContent = "";
      text.append(el("strong", { text: `${s.total}` }), ` change${s.total === 1 ? "" : "s"} on this device · `,
        el("strong", { text: `${s.pending}` }), " waiting to be stored in the repository · ",
        s.lastSync ? `checked ${pad(s.lastSync.getHours())}:${pad(s.lastSync.getMinutes())}` : "not checked yet");
      error.textContent = s.lastError;
    };
    records.onChange(draw);
    draw();
    return el("div", { class: "vt-status" }, text, button, error);
  };

  // ---- Time tracker ----------------------------------------------------------------------
  const BUCKETS = {
    "Work": ["Day job", "Overtime", "Side income"],
    "Maintenance": ["Commute & driving", "Errands", "Cooking", "Eating", "Cleaning & chores", "Hygiene", "Meditation", "Life admin (REABS)", "Appointments", "Sleep"],
    "Leisure & goals": ["Rap", "Video games", "Web dev", "STEM study", "Business & econ study", "Linguistics study", "AI research", "Whiteboard",
      "Swim", "Run", "Lift", "Basketball", "Soccer", "YouTube", "Anime", "Manga", "Light novel", "Book", "Socializing", "Other"],
  };
  const BUCKET_CLASS = { "Work": "b-work", "Maintenance": "b-maintenance", "Leisure & goals": "b-leisure" };
  const ALONGSIDE = ["Nothing else", "Music", "YouTube", "Podcast or audiobook", "Voice note", "Silence on purpose"];
  const WITH = ["Solo", "Friends", "Family", "Coworkers"];
  const TIMER = "liam_vault_timer_v1";

  const mountTracker = (mount) => {
    let week = mondayOf(isoDate(new Date()));
    let editing = null;
    const date = el("input", { type: "date", required: true, value: isoDate(new Date()) });
    const start = el("input", { type: "time" });
    const hrs = el("input", { type: "number", min: "0", max: "24", step: "1", value: "0", inputmode: "numeric" });
    const mins = el("input", { type: "number", min: "0", max: "59", step: "5", value: "30", inputmode: "numeric" });
    const bucket = el("select");
    const activity = el("select");
    const detail = el("input", { type: "text", maxlength: "80", placeholder: "Game, book, project…" });
    const alongside = el("select");
    const withWhom = el("select");
    const note = el("textarea", { maxlength: "1500", placeholder: "What happened, what to pick up next time" });
    const message = el("span", { class: "vt-msg" });
    const submit = el("button", { class: "button primary", type: "submit", text: "Save entry" });
    const cancel = el("button", { class: "button ghost", type: "button", text: "Cancel edit", hidden: true });
    options(bucket, Object.keys(BUCKETS), "Leisure & goals");
    options(activity, BUCKETS["Leisure & goals"], "Book");
    options(alongside, ALONGSIDE, ALONGSIDE[0]);
    options(withWhom, WITH, WITH[0]);
    bucket.addEventListener("change", () => options(activity, BUCKETS[bucket.value], BUCKETS[bucket.value][0]));

    const reset = () => {
      editing = null;
      submit.textContent = "Save entry";
      cancel.hidden = true;
      note.value = "";
      detail.value = "";
      start.value = "";
    };
    cancel.addEventListener("click", reset);
    const form = el("form", { class: "vt-form", onsubmit: async (event) => {
      event.preventDefault();
      const minutes = Math.round(Number(hrs.value || 0) * 60 + Number(mins.value || 0));
      if (!date.value || !(minutes > 0) || minutes > 24 * 60) {
        message.className = "vt-msg is-error";
        message.textContent = "Give a date and a duration between 1 minute and 24 hours.";
        return;
      }
      try {
        await records.put("time.entry", editing || records.newKey(), {
          date: date.value, start: start.value, minutes, bucket: bucket.value, activity: activity.value, detail: detail.value.trim(),
          alongside: alongside.value, withWhom: withWhom.value, note: note.value.trim(),
        });
        message.className = "vt-msg";
        message.textContent = `${editing ? "Updated" : "Saved"}: ${hours(minutes)} of ${activity.value} on ${dayLabel(date.value)}.`;
        week = mondayOf(date.value);
        reset();
      } catch (problem) {
        message.className = "vt-msg is-error";
        message.textContent = problem.message;
      }
    } },
    field("Date", date), field("Started at (optional)", start), field("Hours", hrs), field("Minutes", mins),
    field("Bucket", bucket), field("Activity", activity), field("Detail (optional)", detail),
    field("Alongside", alongside), field("With", withWhom), field("Note (optional)", note, true),
    el("div", { class: "vt-actions vt-wide" }, submit, cancel, message));

    // A timer that only fills in the form: nothing is stored until the entry is saved.
    const timerText = el("span", { class: "vt-empty" });
    const timerButton = el("button", { class: "vt-chipbtn", type: "button" });
    const readTimer = () => { try { return JSON.parse(localStorage.getItem(TIMER) || "null"); } catch { return null; } };
    const drawTimer = () => {
      const running = readTimer();
      timerButton.textContent = running ? "Stop and fill in the form" : "Start a timer";
      timerButton.classList.toggle("is-on", Boolean(running));
      if (!running) { timerText.textContent = "Or time it: start now, stop when you finish."; return; }
      const elapsed = Math.max(0, Math.floor((Date.now() - running.start) / 1000));
      const began = new Date(running.start);
      timerText.textContent = `Running since ${pad(began.getHours())}:${pad(began.getMinutes())} · ${pad(Math.floor(elapsed / 3600))}:${pad(Math.floor(elapsed / 60) % 60)}:${pad(elapsed % 60)}`;
    };
    timerButton.addEventListener("click", () => {
      const running = readTimer();
      if (!running) {
        localStorage.setItem(TIMER, JSON.stringify({ start: Date.now() }));
      } else {
        const began = new Date(running.start);
        const minutes = Math.max(1, Math.round((Date.now() - running.start) / 60000));
        date.value = isoDate(began);
        start.value = `${pad(began.getHours())}:${pad(began.getMinutes())}`;
        hrs.value = String(Math.floor(minutes / 60));
        mins.value = String(minutes % 60);
        localStorage.removeItem(TIMER);
        note.focus();
      }
      drawTimer();
    });
    setInterval(drawTimer, 1000);
    drawTimer();

    const weekLabel = el("strong");
    const summary = el("div", { class: "vt-table-wrap" });
    const entries = el("div", { class: "vt-table-wrap" });
    const edit = (entry) => {
      editing = entry.key;
      date.value = entry.date;
      start.value = entry.start || "";
      hrs.value = String(Math.floor(entry.minutes / 60));
      mins.value = String(entry.minutes % 60);
      options(bucket, Object.keys(BUCKETS), entry.bucket);
      options(activity, [...new Set([...(BUCKETS[entry.bucket] || []), entry.activity])], entry.activity);
      detail.value = entry.detail || "";
      options(alongside, ALONGSIDE, entry.alongside || ALONGSIDE[0]);
      options(withWhom, WITH, entry.withWhom || WITH[0]);
      note.value = entry.note || "";
      submit.textContent = "Update entry";
      cancel.hidden = false;
      form.scrollIntoView({ block: "center" });
    };
    const draw = () => {
      const all = records.list("time.entry").filter((e) => e.date && e.minutes > 0);
      const last = addDays(week, 6);
      const inWeek = all.filter((e) => e.date >= week && e.date <= last).sort((a, b) => (a.date + (a.start || "")) < (b.date + (b.start || "")) ? 1 : -1);
      weekLabel.textContent = `${dayLabel(week)} to ${dayLabel(last)}`;
      const total = inWeek.reduce((sum, e) => sum + e.minutes, 0);
      const groups = new Map();
      inWeek.forEach((e) => {
        const key = `${e.bucket}\u0000${e.activity}`;
        const row = groups.get(key) || { bucket: e.bucket, activity: e.activity, minutes: 0, shared: 0, count: 0 };
        row.minutes += e.minutes;
        row.count += 1;
        if (e.alongside && e.alongside !== ALONGSIDE[0]) row.shared += e.minutes;
        groups.set(key, row);
      });
      summary.textContent = "";
      if (!inWeek.length) {
        summary.append(el("p", { class: "vt-empty", text: all.length ? "Nothing logged in this week." : "No entries yet. Log the first one above." }));
      } else {
        const widest = Math.max(...[...groups.values()].map((r) => r.minutes));
        const body = el("tbody");
        Object.keys(BUCKETS).forEach((name) => {
          const rows = [...groups.values()].filter((r) => r.bucket === name).sort((a, b) => b.minutes - a.minutes);
          if (!rows.length) return;
          const bucketTotal = rows.reduce((sum, r) => sum + r.minutes, 0);
          body.append(el("tr", {}, el("th", { scope: "row", colspan: "2", text: name }), el("td", { class: "vt-num", text: hours(bucketTotal) }),
            el("td", { class: "vt-num", text: `${Math.round(bucketTotal / (168 * 60) * 100)}% of the week` }), el("td")));
          rows.forEach((r) => body.append(el("tr", {},
            el("td", { text: r.activity }),
            el("td", {}, el("span", { class: `vt-bar ${BUCKET_CLASS[name] || ""}`, style: `width:${Math.max(2, r.minutes / widest * 100)}%` })),
            el("td", { class: "vt-num", text: hours(r.minutes) }),
            el("td", { class: "vt-num", text: `${r.count} entr${r.count === 1 ? "y" : "ies"}` }),
            el("td", { class: "vt-num", text: r.shared ? `${hours(r.shared)} with audio` : "" }))));
        });
        summary.append(el("table", { class: "vt-table" },
          el("caption", { text: `Logged this week: ${hours(total)} of 168 h.` }),
          el("thead", {}, el("tr", {}, el("th", { text: "Activity" }), el("th", { text: "Share" }), el("th", { class: "vt-num", text: "Time" }),
            el("th", { class: "vt-num", text: "Entries" }), el("th", { class: "vt-num", text: "Doubled up" }))), body));
      }
      entries.textContent = "";
      if (inWeek.length) {
        const body = el("tbody");
        inWeek.forEach((e) => body.append(el("tr", {},
          el("td", { text: `${dayLabel(e.date)}${e.start ? ` · ${e.start}` : ""}` }),
          el("td", { class: "vt-num", text: hours(e.minutes) }),
          el("td", { text: `${e.activity}${e.detail ? ` · ${e.detail}` : ""}` }),
          el("td", { text: [e.withWhom && e.withWhom !== "Solo" ? `With ${e.withWhom.toLowerCase()}` : "", e.alongside && e.alongside !== ALONGSIDE[0] ? e.alongside : ""].filter(Boolean).join(" · ") }),
          el("td", { text: e.note || "" }),
          el("td", {}, el("button", { type: "button", text: "Edit", onclick: () => edit(e) }),
            el("button", { type: "button", text: "Delete", onclick: async () => { if (window.confirm("Delete this entry?")) await records.remove("time.entry", e.key); } })))));
        entries.append(el("table", { class: "vt-table" },
          el("thead", {}, el("tr", {}, el("th", { text: "When" }), el("th", { class: "vt-num", text: "Time" }), el("th", { text: "What" }),
            el("th", { text: "With / alongside" }), el("th", { text: "Note" }), el("th", { text: "" }))), body));
      }
    };
    records.onChange(draw);
    mount.append(el("div", { class: "vt-app" },
      statusBar(),
      el("section", { class: "vt-card" }, el("h3", { text: "Log time" }), form, el("div", { class: "vt-actions", style: "margin-top:12px" }, timerButton, timerText)),
      el("section", { class: "vt-card" }, el("h3", { text: "The week" }),
        el("div", { class: "vt-week" },
          el("button", { type: "button", text: "← Earlier", onclick: () => { week = addDays(week, -7); draw(); } }), weekLabel,
          el("button", { type: "button", text: "Later →", onclick: () => { week = addDays(week, 7); draw(); } }),
          el("button", { type: "button", text: "This week", onclick: () => { week = mondayOf(isoDate(new Date())); draw(); } })),
        summary),
      el("section", { class: "vt-card" }, el("h3", { text: "Entries" }), entries)));
    draw();
  };

  // ---- Connections web (±50 bounds, 0.98^N daily decay, 0.33 bounceback, ELP + 21 Human Parameters) ---
  const GROUPS = [
    "Work · Core & BI",
    "Work · Management & Leads",
    "Work · Plant & Smart Factory",
    "Collingwood & family",
    "Living & local",
    "University & benchmarks",
    "LinkedIn",
  ];
  const COLOURS = ["#69d4cf", "#5ec2f7", "#bba1ff", "#f7ab65", "#ffd166", "#8fe0a8", "#ff9ec7"];
  const MIN_SCORE = -50;
  const MAX_SCORE = 50;
  const DECAY_FACTOR = 0.98;
  const BOUNCEBACK = 0.33;
  const DEFAULT_PARAM = 70;

  // 21 Human Parameters: [label, shortLabel, group, color, weight, invert]
  // Palette matches the three reference diagrams (Big 5, 7 Heavenly Virtues, 9 Intelligences).
  const PARAM_SPECS = [
    // Big 5 Personality Traits (OCEAN) — indices 0..4
    ["Openness", "Open", "ocean", "#F4B400", 2.0, false],
    ["Conscientiousness", "Consc.", "ocean", "#EB6B24", 1.8, false],
    ["Extraversion", "Extrav.", "ocean", "#D94E5A", 0.0, false],
    ["Agreeableness", "Agree.", "ocean", "#9B3B8E", 0.5, false],
    ["Neuroticism", "Neurot.", "ocean", "#3F51B5", 1.6, true],
    // 7 Heavenly Virtues (opposites of Pride, Gluttony, Lust, Sloth, Greed, Envy, Wrath) — indices 5..11
    ["Humility (≠Pride)", "Humility", "virtues", "#9FA8DA", 3.0, false],
    ["Temperance (≠Gluttony)", "Temper.", "virtues", "#90CAF9", 1.4, false],
    ["Chastity (≠Lust)", "Chastity", "virtues", "#FFCC80", 0.15, false],
    ["Diligence (≠Sloth)", "Diligence", "virtues", "#A5D6A7", 2.0, false],
    ["Charity (≠Greed)", "Charity", "virtues", "#F48FB1", 0.15, false],
    ["Kindness (≠Envy)", "Kindness", "virtues", "#E6EE9C", 1.8, false],
    ["Patience (≠Wrath)", "Patience", "virtues", "#80CBC4", 1.8, false],
    // 9 Intelligences (Gardner) — indices 12..20
    ["Spatial", "Spatial", "intelligences", "#4EA8DE", 1.1, false],
    ["Naturalist", "Natural.", "intelligences", "#52B788", 0.6, false],
    ["Musical", "Musical", "intelligences", "#F4845F", 0.6, false],
    ["Logical-Mathematical", "Logic-M", "intelligences", "#4D908E", 2.0, false],
    ["Existential", "Existent.", "intelligences", "#F9C74F", 1.4, false],
    ["Interpersonal", "Interpers.", "intelligences", "#F28482", 2.0, false],
    ["Bodily-Kinesthetic", "Kinesth.", "intelligences", "#F8961E", 0.5, false],
    ["Linguistic", "Linguist.", "intelligences", "#577590", 1.5, false],
    ["Intrapersonal", "Intrapers.", "intelligences", "#7EB5A6", 1.8, false],
  ];

  const getPersonTraits = (person) => {
    const raw = person && Array.isArray(person.traits) && person.traits.length === PARAM_SPECS.length
      ? person.traits
      : null;
    return PARAM_SPECS.map((_, i) => {
      const n = raw ? Number(raw[i]) : DEFAULT_PARAM;
      return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : DEFAULT_PARAM;
    });
  };

  const imdbTier = (score100) => {
    if (score100 == null) return { tier: "Unscored (70○)", bg: "#23293d", fg: "#c9cddc", border: "#566185" };
    if (score100 >= 90) return { tier: "Awesome", bg: "#186A3B", fg: "#ffffff", border: "#2ECC71" };
    if (score100 >= 80) return { tier: "Great", bg: "#2ECC71", fg: "#0b1f13", border: "#58D68D" };
    if (score100 >= 70) return { tier: "Good", bg: "#F5C518", fg: "#121212", border: "#FFD95A" };
    if (score100 >= 60) return { tier: "Regular", bg: "#E67E22", fg: "#121212", border: "#F39C12" };
    if (score100 >= 50) return { tier: "Bad", bg: "#E74C3C", fg: "#ffffff", border: "#FF7675" };
    return { tier: "Garbage", bg: "#8E44AD", fg: "#ffffff", border: "#BB8FCE" };
  };

  const computeHumanQuality = (traits) => {
    const vals = Array.isArray(traits) && traits.length === PARAM_SPECS.length ? traits : PARAM_SPECS.map(() => DEFAULT_PARAM);
    const measured = vals.filter((v) => Math.round(Number(v)) !== DEFAULT_PARAM).length;
    if (!measured) {
      return { score: null, imdb: null, measured: 0, total: PARAM_SPECS.length, subscores: { ocean: null, virtues: null, intelligences: null }, ...imdbTier(null) };
    }
    let wSum = 0, wTot = 0;
    const sub = { ocean: [0, 0], virtues: [0, 0], intelligences: [0, 0] };
    vals.forEach((rawVal, idx) => {
      const [, , grp, weight, invert] = PARAM_SPECS[idx];
      const v = Number(rawVal);
      if (Math.round(v) === DEFAULT_PARAM || weight <= 0) return;
      const eff = invert ? (100 - v) : v;
      wSum += eff * weight;
      wTot += weight;
      sub[grp][0] += eff * weight;
      sub[grp][1] += weight;
    });
    const score = wTot > 0 ? Number((wSum / wTot).toFixed(1)) : null;
    const imdb = score != null ? Number((score / 10).toFixed(1)) : null;
    return {
      score, imdb, measured, total: PARAM_SPECS.length,
      subscores: {
        ocean: sub.ocean[1] > 0 ? Number((sub.ocean[0] / sub.ocean[1]).toFixed(1)) : null,
        virtues: sub.virtues[1] > 0 ? Number((sub.virtues[0] / sub.virtues[1]).toFixed(1)) : null,
        intelligences: sub.intelligences[1] > 0 ? Number((sub.intelligences[0] / sub.intelligences[1]).toFixed(1)) : null,
      },
      ...imdbTier(score),
    };
  };

  const renderRadarChartSvg = (title, sliceSpecs, sliceVals, polyStroke, polyFill) => {
    const w = 248, h = 208, cx = 124, cy = 109, maxR = 62;
    const n = sliceSpecs.length;
    const angleAt = (i) => -Math.PI / 2 + (2 * Math.PI * i) / n;
    const ptAt = (i, val) => {
      const a = angleAt(i);
      const r = (Math.max(0, Math.min(100, val)) / 100) * maxR;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a), a];
    };

    const rings = [35, 70, 100].map((pct) => {
      const r = (pct / 100) * maxR;
      return svg("circle", {
        cx, cy, r: r.toFixed(1), fill: "none",
        stroke: pct === 70 ? "#ffffff55" : "#ffffff1c",
        "stroke-width": pct === 70 ? "1.1" : "0.8",
        "stroke-dasharray": pct === 70 ? "3 3" : null,
      });
    });

    const spokes = [];
    const labels = [];
    const dots = [];
    const measuredPts = [];

    sliceSpecs.forEach((spec, i) => {
      const [, shortLbl, , col] = spec;
      const val = sliceVals[i];
      const is70 = Math.round(val) === DEFAULT_PARAM;
      const [ox, oy, a] = ptAt(i, 100);
      const [vx, vy] = ptAt(i, val);
      spokes.push(svg("line", {
        x1: cx, y1: cy, x2: ox.toFixed(1), y2: oy.toFixed(1),
        stroke: col, "stroke-width": "0.9", opacity: "0.42",
      }));
      if (!is70) measuredPts.push([vx, vy]);

      if (is70) {
        // 70 = unmeasured open white circle, never connected by radar polygon lines
        dots.push(
          svg("circle", { cx: vx.toFixed(1), cy: vy.toFixed(1), r: "5.1", fill: "none", stroke: col, "stroke-width": "1.2", opacity: "0.85" }),
          svg("circle", { cx: vx.toFixed(1), cy: vy.toFixed(1), r: "3.7", fill: "#ffffff", stroke: "#0d1220", "stroke-width": "1.4" }),
        );
      } else {
        dots.push(svg("circle", {
          cx: vx.toFixed(1), cy: vy.toFixed(1), r: "3.9",
          fill: col, stroke: "#0d1220", "stroke-width": "1.2",
        }));
      }

      const lx = cx + (maxR + 17) * Math.cos(a);
      const ly = cy + (maxR + 14) * Math.sin(a);
      const cosA = Math.cos(a);
      const anchor = cosA > 0.28 ? "start" : cosA < -0.28 ? "end" : "middle";
      labels.push(svg("text", {
        x: lx.toFixed(1), y: (ly + 3).toFixed(1), "text-anchor": anchor,
        fill: is70 ? "#b8bfd4" : col, "font-size": "9.3", "font-weight": is70 ? "500" : "700",
        text: `${shortLbl} ${is70 ? "70○" : val}`,
      }));
    });

    let shape = null;
    if (measuredPts.length >= 3) {
      shape = svg("polygon", {
        points: measuredPts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" "),
        fill: polyFill, stroke: polyStroke, "stroke-width": "1.8", "stroke-linejoin": "round",
      });
    } else if (measuredPts.length === 2) {
      shape = svg("line", {
        x1: measuredPts[0][0].toFixed(1), y1: measuredPts[0][1].toFixed(1),
        x2: measuredPts[1][0].toFixed(1), y2: measuredPts[1][1].toFixed(1),
        stroke: polyStroke, "stroke-width": "1.8",
      });
    }

    const head = svg("text", {
      x: cx, y: "14", "text-anchor": "middle", fill: "#eef0f8",
      "font-size": "10.5", "font-weight": "700", text: title,
    });
    return svg("svg", { viewBox: `0 0 ${w} ${h}`, class: "vt-radar-svg", role: "img", "aria-label": title },
      head, rings, spokes, shape, dots, labels);
  };

  const clampScore = (v) => Math.max(MIN_SCORE, Math.min(MAX_SCORE, Number(v) || 0));
  const daysBetween = (aIso, bIso) => Math.round((parseDate(bIso) - parseDate(aIso)) / 86400000);
  const fmtSigned = (v, digits = 1) => {
    const num = Number(v) || 0;
    if (Math.abs(num) < 0.005) return "0.0";
    return `${num > 0 ? "+" : "−"}${Math.abs(num).toFixed(digits)}`;
  };
  const shortPersonLabel = (full) => {
    const parts = String(full || "").trim().split(/\s+/);
    if (parts.length <= 1) return full;
    if (parts[1] === "IT" || parts[parts.length - 1] === "ULS") return full;
    return `${parts[0]} ${parts[parts.length - 1][0]}.`;
  };
  const linkKey = (a, b, directed = false) => (directed ? `${a}->${b}` : [a, b].sort().join("~"));

  const evaluatePerson = (person, notes, targetIso) => {
    const sorted = [...notes].filter((n) => n.date).sort((a, b) => (
      a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.key || "") < String(b.key || "") ? -1 : 1
    ));
    const baseDate = person.baselineDate || (sorted[0] ? sorted[0].date : targetIso);
    const baseVal = clampScore(
      person.baseline != null ? person.baseline : (sorted[0] && sorted[0].text === "Added to the web." ? sorted[0].strength : (person.strength ?? 0))
    );
    const interactionNotes = sorted.filter((n, idx) => !(idx === 0 && person.baseline == null && n.text === "Added to the web." && Number(n.change || 0) === 0));
    if (targetIso < baseDate && (!interactionNotes.length || targetIso < interactionNotes[0].date)) {
      return {
        active: false, baseline: baseVal, baselineDate: baseDate,
        current: 0, anchor: baseVal, anchorDate: baseDate, idleDays: 0,
        steps: [], appeals: { E: 0, L: 0, P: 0 },
      };
    }
    let anchorVal = baseVal;
    let anchorDate = baseDate;
    let interactedOnTarget = (targetIso === baseDate && !interactionNotes.some((n) => n.date === baseDate));
    const steps = [];
    const appeals = { E: 0, L: 0, P: 0 };
    for (const n of interactionNotes) {
      if (n.date > targetIso) break;
      const missed = n.date <= anchorDate ? 0 : Math.max(0, daysBetween(anchorDate, n.date) - 1);
      const vBefore = anchorVal;
      const vNow = vBefore * Math.pow(DECAY_FACTOR, missed);
      const delta = Number(n.change || 0);
      const bounce = delta * vBefore > 0 ? BOUNCEBACK * (vBefore - vNow) : 0;
      const vAfter = clampScore(vNow + delta + bounce);
      const app = String(n.appeal || "").toUpperCase();
      if (app.includes("E")) appeals.E += 1;
      if (app.includes("L")) appeals.L += 1;
      if (app.includes("P")) appeals.P += 1;
      steps.push({ ...n, missedDays: missed, vBefore, vDecayed: vNow, bounce, computedStrength: vAfter, appealClean: app });
      anchorVal = vAfter;
      anchorDate = n.date;
      if (n.date === targetIso) interactedOnTarget = true;
    }
    const idleDays = (interactedOnTarget || targetIso <= anchorDate) ? 0 : Math.max(0, daysBetween(anchorDate, targetIso));
    const current = anchorVal * Math.pow(DECAY_FACTOR, idleDays);
    return {
      active: true, baseline: baseVal, baselineDate: baseDate,
      current, anchor: anchorVal, anchorDate, idleDays, steps, appeals,
    };
  };

  const dailySeriesForPerson = (person, notes, endIso) => {
    const sorted = [...notes].filter((n) => n.date).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const startIso = person.baselineDate || (sorted[0] ? sorted[0].date : endIso);
    const totalSpan = Math.max(0, Math.min(400, daysBetween(startIso, endIso)));
    const stride = totalSpan > 120 ? Math.ceil(totalSpan / 90) : 1;
    const pts = [];
    for (let offset = 0; offset <= totalSpan; offset += stride) {
      const dIso = addDays(startIso, offset);
      pts.push({ date: dIso, value: evaluatePerson(person, sorted, dIso).current });
    }
    if (!pts.length || pts[pts.length - 1].date !== endIso) {
      pts.push({ date: endIso, value: evaluatePerson(person, sorted, endIso).current });
    }
    return pts;
  };

  const mountConnections = (mount) => {
    const todayIso = isoDate(new Date());
    let viewDate = todayIso;
    let selected = null;
    let zoomState = { scale: 1, cx: 480, cy: 340 };
    let pinnedTooltipKey = null;

    const kpiStrip = el("div", { class: "vt-kpis" });
    const scrubberWrap = el("div", { class: "vt-scrubber" });
    const zoomToolbar = el("div", { class: "vt-zoom-bar" });
    const graph = el("div", { class: "vt-graph-stage" });
    const tooltipEl = el("div", { class: "vt-human-tooltip", hidden: true });
    const detail = el("section", { class: "vt-card" });
    const tableWrap = el("div", { class: "vt-table-wrap" });
    const linksWrap = el("div", { class: "vt-table-wrap" });
    const name = el("input", { type: "text", maxlength: "60", required: true, placeholder: "Name" });
    const group = el("select");
    const newGroup = el("input", { type: "text", maxlength: "40", placeholder: "Or a new group" });
    const strength = el("input", { type: "range", min: "-50", max: "50", step: "1", value: "0" });
    const strengthText = el("span", { text: "0.0 / 50" });
    strength.addEventListener("input", () => { strengthText.textContent = `${fmtSigned(strength.value, 0)} / 50`; });
    const addMessage = el("span", { class: "vt-msg" });
    const linkA = el("select");
    const linkB = el("select");
    const linkDirected = el("input", { type: "checkbox", checked: true });
    const linkWeight = el("input", { type: "range", min: "-20", max: "20", step: "1", value: "5" });
    const linkWeightText = el("span", { text: "+5" });
    const linkNote = el("input", { type: "text", maxlength: "120", placeholder: "Optional context (e.g. how A feels about B)" });
    linkWeight.addEventListener("input", () => { linkWeightText.textContent = fmtSigned(linkWeight.value, 0); });

    const people = () => records.list("web.person").filter((p) => p.name).sort((a, b) => a.name.localeCompare(b.name));
    const allNotes = () => records.list("web.note");
    const notesFor = (key) => allNotes().filter((n) => n.person === key).sort((a, b) => (
      a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.at || "") < String(b.at || "") ? -1 : 1
    ));
    const groupsNow = () => [...new Set([...GROUPS, ...people().map((p) => p.group).filter(Boolean)])];

    const positionTooltip = (clientX, clientY) => {
      const padEdge = 14;
      const vw = window.innerWidth || 1200;
      const vh = window.innerHeight || 800;
      const rect = tooltipEl.getBoundingClientRect();
      const tw = rect.width || 530;
      const th = rect.height || 470;
      let left = clientX + 18;
      let top = clientY - Math.min(120, th * 0.28);
      if (left + tw + padEdge > vw) left = Math.max(padEdge, clientX - tw - 18);
      if (top + th + padEdge > vh) top = Math.max(padEdge, vh - th - padEdge);
      if (top < padEdge) top = padEdge;
      tooltipEl.style.left = `${Math.round(left)}px`;
      tooltipEl.style.top = `${Math.round(top)}px`;
    };

    const showHumanTooltip = (entry, clientX, clientY, pin = false) => {
      if (!entry) return;
      if (pin) pinnedTooltipKey = pinnedTooltipKey === entry.person.key ? null : entry.person.key;
      const { person, state, rank, traits, quality } = entry;
      tooltipEl.textContent = "";

      const closeBtn = pinnedTooltipKey ? el("button", {
        type: "button", class: "vt-chipbtn", style: "padding:2px 8px;font-size:11px",
        text: "Unpin ×",
        onclick: (ev) => { ev.stopPropagation(); pinnedTooltipKey = null; tooltipEl.hidden = true; },
      }) : el("span", { class: "vt-tip-hint", text: "Click node to pin · 70○ = unmeasured" });

      const header = el("div", { class: "vt-tip-head" },
        el("div", {},
          el("strong", { text: `#${rank} ${person.name}` }),
          el("span", { class: "vt-tip-sub", text: ` · ${person.group} · Bond ${fmtSigned(state.current, 1)} / 50` })),
        closeBtn);

      const subPill = (lbl, val) => el("div", { class: "vt-hq-sub" },
        el("span", { text: lbl }),
        el("strong", { text: val != null ? `${val.toFixed(1)}` : "70○" }));

      // Cell 1 (Top-Left): OVERALL HUMAN QUALITY SCORE card with IMDb conditional formatting
      const hqCard = el("div", { class: "vt-hq-card" },
        el("div", { class: "vt-hq-eyebrow", text: "OVERALL HUMAN QUALITY SCORE" }),
        el("div", {
          class: "vt-hq-imdb-badge",
          style: `background:${quality.bg};color:${quality.fg};border-color:${quality.border}`,
        },
        el("span", { class: "vt-hq-star", text: quality.imdb != null ? `★ ${quality.imdb.toFixed(1)}` : "○ —" }),
        el("span", { class: "vt-hq-scale", text: quality.score != null ? `/ 10  (${quality.score.toFixed(1)}%)` : "/ 10" }),
        el("span", { class: "vt-hq-tier", text: quality.tier.toUpperCase() })),
        el("div", { class: "vt-hq-subs" },
          subPill("7 Virtues", quality.subscores.virtues),
          subPill("9 Intelligences", quality.subscores.intelligences),
          subPill("OCEAN Fit", quality.subscores.ocean)),
        el("p", {
          class: "vt-hq-meta",
          text: `${quality.measured} / ${quality.total} parameters measured. Anti-Pride weighted (Humility 3×, Diligence/Logic/Interpersonal/Openness 2×, Patience/Kindness/Consc. 1.8×, Stability 1.6×, Charity/Chastity 0.15×, Extraversion 0×; 70○ skipped).`,
        }));

      // Cell 2 (Top-Right): Big 5 Personality Traits (OCEAN)
      const oceanCard = el("div", { class: "vt-radar-cell" },
        renderRadarChartSvg("Big 5 Personality (OCEAN)", PARAM_SPECS.slice(0, 5), traits.slice(0, 5), "#F4B400", "rgba(244,180,0,0.20)"));

      // Cell 3 (Bottom-Left): 7 Heavenly Virtues
      const virtueCard = el("div", { class: "vt-radar-cell" },
        renderRadarChartSvg("7 Heavenly Virtues (vs. Sins)", PARAM_SPECS.slice(5, 12), traits.slice(5, 12), "#A5D6A7", "rgba(165,214,167,0.20)"));

      // Cell 4 (Bottom-Right): 9 Intelligences
      const intelCard = el("div", { class: "vt-radar-cell" },
        renderRadarChartSvg("9 Intelligences", PARAM_SPECS.slice(12, 21), traits.slice(12, 21), "#4EA8DE", "rgba(78,168,222,0.20)"));

      tooltipEl.append(header, el("div", { class: "vt-tip-grid" }, hqCard, oceanCard, virtueCard, intelCard));
      tooltipEl.hidden = false;
      positionTooltip(clientX, clientY);
    };

    const hideHumanTooltip = () => {
      if (!pinnedTooltipKey) tooltipEl.hidden = true;
    };

    const addForm = el("form", { class: "vt-form", onsubmit: async (event) => {
      event.preventDefault();
      const chosen = newGroup.value.trim() || group.value;
      if (!name.value.trim()) return;
      const key = records.newKey();
      const initVal = clampScore(strength.value);
      const startDay = isoDate(new Date());
      await records.put("web.person", key, {
        name: name.value.trim(), group: chosen,
        baseline: initVal, baselineDate: startDay, strength: initVal, anchorDate: startDay, groupLocked: true,
      });
      addMessage.textContent = `Added ${name.value.trim()} (${fmtSigned(initVal, 0)}) to ${chosen}.`;
      name.value = "";
      newGroup.value = "";
      selected = key;
      draw();
    } },
    field("Name", name), field("Group", group), field("New group (optional)", newGroup),
    field("Baseline (−50 to +50)", el("span", {}, strength, " ", strengthText)),
    el("div", { class: "vt-actions vt-wide" }, el("button", { class: "button primary", type: "submit", text: "Add person" }), addMessage));

    const linkForm = el("form", { class: "vt-form", onsubmit: async (event) => {
      event.preventDefault();
      if (!linkA.value || !linkB.value || linkA.value === linkB.value) return;
      const isDir = linkDirected.checked;
      const payload = {
        a: linkA.value, b: linkB.value,
        weight: Number(linkWeight.value),
        directed: isDir,
      };
      if (linkNote.value.trim()) payload.note = linkNote.value.trim();
      await records.put("web.link", linkKey(linkA.value, linkB.value, isDir), payload);
      linkNote.value = "";
    } },
    field("Person A (From)", linkA), field("Person B (To)", linkB),
    field("Edge weight (−20 to +20)", el("span", {}, linkWeight, " ", linkWeightText)),
    field("Mode", el("label", { style: "display:inline-flex;gap:6px;align-items:center;padding-top:8px" }, linkDirected, "Directed (A → B attitude)")),
    field("Context note (optional)", linkNote, true),
    el("div", { class: "vt-actions vt-wide" }, el("button", { class: "button ghost", type: "submit", text: "Save inter-person edge" })));

    const drawScrubber = (minIso) => {
      scrubberWrap.textContent = "";
      const maxIso = addDays(todayIso, 365);
      const spanDays = Math.max(1, daysBetween(minIso, maxIso));
      const curOffset = Math.max(0, Math.min(spanDays, daysBetween(minIso, viewDate)));
      const range = el("input", { type: "range", min: "0", max: String(spanDays), step: "1", value: String(curOffset), "aria-label": "Timeline and decay projection date" });
      const readout = el("strong", { text: `${dayLabel(viewDate)}${viewDate > todayIso ? ` (+${daysBetween(todayIso, viewDate)}d decay projection)` : viewDate === todayIso ? " (Today)" : ""}` });
      range.addEventListener("input", () => {
        viewDate = addDays(minIso, Number(range.value));
        draw();
      });
      const presets = [
        ["Dec 0", minIso],
        ["Today", todayIso],
        ["+14d", addDays(todayIso, 14)],
        ["+30d", addDays(todayIso, 30)],
        ["+90d", addDays(todayIso, 90)],
        ["+365d", addDays(todayIso, 365)],
      ];
      scrubberWrap.append(
        el("span", { text: "Timeline / 0.98^N decay:" }),
        readout,
        range,
        el("div", { class: "vt-elp-pills" }, presets.map(([lbl, target]) => el("button", {
          type: "button",
          class: `vt-chipbtn${viewDate === target ? " is-on" : ""}`,
          text: lbl,
          onclick: () => { viewDate = target; draw(); },
        }))),
      );
    };

    const drawKpis = (evaluated) => {
      kpiStrip.textContent = "";
      if (!evaluated.length) return;
      const active = evaluated.filter((e) => e.state.active);
      const pos = active.filter((e) => e.state.current > 0.05).length;
      const neg = active.filter((e) => e.state.current < -0.05).length;
      const top = evaluated[0];
      const topQuality = [...evaluated].filter((e) => e.quality.score != null).sort((a, b) => b.quality.score - a.quality.score)[0];
      const meanVal = active.length ? active.reduce((s, e) => s + e.state.current, 0) / active.length : 0;
      const totE = active.reduce((s, e) => s + e.state.appeals.E, 0);
      const totL = active.reduce((s, e) => s + e.state.appeals.L, 0);
      const totP = active.reduce((s, e) => s + e.state.appeals.P, 0);
      const totNotes = active.reduce((s, e) => s + e.state.steps.length, 0);
      const card = (label, value, sub) => el("div", { class: "vt-kpi" }, el("span", { text: label }), el("strong", { text: value }), el("small", { text: sub }));
      kpiStrip.append(
        card("Ranked nodes", `${active.length}`, `${pos} positive · ${neg} negative · ${active.length - pos - neg} neutral`),
        card("#1 Strongest tie", top ? `${top.person.name}` : "—", top ? `${fmtSigned(top.state.current)} / 50 (${top.state.idleDays}d idle)` : ""),
        card("Top Human Quality", topQuality ? `${topQuality.person.name} (★ ${topQuality.quality.imdb.toFixed(1)})` : "70○ defaults",
          topQuality ? `${topQuality.quality.score.toFixed(1)}% · ${topQuality.quality.tier} (${topQuality.quality.measured}/21)` : "Hover any node for 21-param radars"),
        card("Network mean", `${fmtSigned(meanVal)} / 50`, `As of ${dayLabel(viewDate)}`),
        card("ELP rhetoric mix", `E:${totE} · L:${totL} · P:${totP}`, `${totNotes} logged interaction${totNotes === 1 ? "" : "s"}`),
      );
    };

    const applyZoomStep = (factor, focusX = zoomState.cx, focusY = zoomState.cy) => {
      const nextScale = Math.max(0.65, Math.min(4.5, zoomState.scale * factor));
      const ratio = zoomState.scale / nextScale;
      zoomState.cx = focusX + (zoomState.cx - focusX) * ratio;
      zoomState.cy = focusY + (zoomState.cy - focusY) * ratio;
      zoomState.scale = nextScale;
    };

    const drawGraph = (evaluated, links) => {
      const width = 960, height = 680, cx = 480, cy = 340;
      const vw = width / zoomState.scale;
      const vh = height / zoomState.scale;
      zoomState.cx = Math.max(80, Math.min(width - 80, zoomState.cx));
      zoomState.cy = Math.max(60, Math.min(height - 60, zoomState.cy));
      const vx = zoomState.cx - vw / 2;
      const vy = zoomState.cy - vh / 2;

      zoomToolbar.textContent = "";
      const zoomReadout = el("span", { class: "vt-badge", text: `${Math.round(zoomState.scale * 100)}%` });
      zoomToolbar.append(
        el("button", { type: "button", class: "vt-chipbtn", text: "Zoom −", onclick: () => { applyZoomStep(1 / 1.25); drawGraph(evaluated, links); } }),
        zoomReadout,
        el("button", { type: "button", class: "vt-chipbtn", text: "Zoom +", onclick: () => { applyZoomStep(1.25); drawGraph(evaluated, links); } }),
        el("button", { type: "button", class: "vt-chipbtn", text: "Reset view", onclick: () => { zoomState = { scale: 1, cx: 480, cy: 340 }; drawGraph(evaluated, links); } }),
        el("span", { class: "vt-empty", text: "Scroll to zoom · Drag background to pan · Hover any person for 2×2 Human Quality + 3-radar tooltip" }),
      );

      const defs = svg("defs", {},
        svg("marker", { id: "vt-arrow-pos", viewBox: "0 0 10 10", refX: "8.5", refY: "5", markerWidth: "6.5", markerHeight: "6.5", orient: "auto" },
          svg("path", { d: "M 0 1.5 L 9 5 L 0 8.5 z", fill: "#8fe0a8" })),
        svg("marker", { id: "vt-arrow-neg", viewBox: "0 0 10 10", refX: "8.5", refY: "5", markerWidth: "6.5", markerHeight: "6.5", orient: "auto" },
          svg("path", { d: "M 0 1.5 L 9 5 L 0 8.5 z", fill: "#ff8f8f" })),
        svg("marker", { id: "vt-arrow-neu", viewBox: "0 0 10 10", refX: "8.5", refY: "5", markerWidth: "6.5", markerHeight: "6.5", orient: "auto" },
          svg("path", { d: "M 0 1.5 L 9 5 L 0 8.5 z", fill: "#c9cddc" })));

      const root = svg("svg", {
        viewBox: `${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`,
        class: "vt-graph", role: "img",
        "aria-label": "Web of connections: me in the centre, proportional hubs per group, ranked ties, and directed inter-person edges.",
      }, defs);

      // Interactive wheel zoom & background drag pan
      root.addEventListener("wheel", (ev) => {
        ev.preventDefault();
        const rect = root.getBoundingClientRect();
        const fx = vx + ((ev.clientX - rect.left) / (rect.width || 1)) * vw;
        const fy = vy + ((ev.clientY - rect.top) / (rect.height || 1)) * vh;
        applyZoomStep(ev.deltaY < 0 ? 1.16 : 1 / 1.16, fx, fy);
        drawGraph(evaluated, links);
      }, { passive: false });

      let dragStart = null;
      root.addEventListener("pointerdown", (ev) => {
        if (ev.target.closest && ev.target.closest(".vt-node")) return;
        dragStart = { x: ev.clientX, y: ev.clientY, cx: zoomState.cx, cy: zoomState.cy };
        root.classList.add("is-panning");
        if (root.setPointerCapture) root.setPointerCapture(ev.pointerId);
      });
      root.addEventListener("pointermove", (ev) => {
        if (!dragStart) return;
        const rect = root.getBoundingClientRect();
        const dx = ((ev.clientX - dragStart.x) / (rect.width || 1)) * vw;
        const dy = ((ev.clientY - dragStart.y) / (rect.height || 1)) * vh;
        zoomState.cx = Math.max(80, Math.min(width - 80, dragStart.cx - dx));
        zoomState.cy = Math.max(60, Math.min(height - 60, dragStart.cy - dy));
        const nx = zoomState.cx - vw / 2;
        const ny = zoomState.cy - vh / 2;
        root.setAttribute("viewBox", `${nx.toFixed(1)} ${ny.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`);
      });
      const endPan = () => { dragStart = null; root.classList.remove("is-panning"); };
      root.addEventListener("pointerup", endPan);
      root.addEventListener("pointercancel", endPan);

      const allGroups = groupsNow();
      const nonEmpty = allGroups.filter((g) => evaluated.some((e) => e.person.group === g));
      const groups = nonEmpty.length ? nonEmpty : allGroups.slice(0, 4);
      const weights = groups.map((g) => Math.max(2, evaluated.filter((e) => e.person.group === g).length));
      const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;

      const spot = new Map();
      const nodeRadius = new Map();
      const edges = svg("g");
      const nodes = svg("g");
      let cursorAngle = -Math.PI / 2;

      groups.forEach((groupName, index) => {
        const sector = (weights[index] / totalWeight) * 2 * Math.PI;
        const angle = cursorAngle + sector / 2;
        cursorAngle += sector;
        const gx = cx + 142 * Math.cos(angle), gy = cy + 122 * Math.sin(angle);
        const colour = COLOURS[index % COLOURS.length];
        const members = evaluated
          .filter((e) => e.person.group === groupName)
          .sort((a, b) => a.rank - b.rank);
        edges.append(svg("line", { x1: cx, y1: cy, x2: gx, y2: gy, stroke: colour, "stroke-width": 1.6, opacity: members.length ? 0.65 : 0.2 }));

        const usableSpan = Math.min(sector * 0.84, 0.24 * Math.max(1, members.length - 1));
        const rings = members.length > 8 ? [0.74, 0.89, 1.03] : members.length > 4 ? [0.80, 0.98] : [0.92];

        members.forEach((entry, i) => {
          const { person, state, rank, quality } = entry;
          const offset = members.length === 1 ? 0 : -usableSpan / 2 + (usableSpan * i) / (members.length - 1);
          const theta = angle + offset;
          const ring = rings[i % rings.length];
          const px = cx + 332 * ring * Math.cos(theta), py = cy + 272 * ring * Math.sin(theta);
          spot.set(person.key, [px, py]);
          const s = state.current;
          const mag = Math.min(50, Math.abs(s));
          const isNeg = s < -0.05;
          const nodeCol = isNeg ? "#ff8f8f" : colour;
          const r = 5.5 + mag * 0.28;
          nodeRadius.set(person.key, r);
          edges.append(svg("line", {
            x1: gx, y1: gy, x2: px, y2: py,
            stroke: nodeCol,
            "stroke-width": (0.7 + mag * 0.095).toFixed(2),
            "stroke-dasharray": isNeg ? "5 4" : null,
            opacity: (0.24 + Math.min(0.72, mag * 0.025)).toFixed(2),
          }));
          const pick = (ev) => {
            selected = person.key;
            if (ev && typeof ev.clientX === "number") showHumanTooltip(entry, ev.clientX, ev.clientY, true);
            draw();
          };
          const cosT = Math.cos(theta);
          const anchor = cosT > 0.32 ? "start" : cosT < -0.32 ? "end" : "middle";
          const tx = anchor === "start" ? px + r + 5 : anchor === "end" ? px - r - 5 : px;
          const ty = anchor === "middle" ? py + r + 13 : py + 4;
          const rankPrefix = rank <= 5 ? `#${rank} ` : "";
          const hqSuffix = quality.imdb != null ? ` ★${quality.imdb.toFixed(1)}` : "";
          const gNode = svg("g", {
            class: `vt-node${selected === person.key ? " is-selected" : ""}`, tabindex: 0, role: "button",
            "aria-label": `Rank ${rank}, ${person.name}, ${groupName}, score ${fmtSigned(s)} of 50`,
            onclick: pick,
            onmouseenter: (ev) => { if (!pinnedTooltipKey || pinnedTooltipKey === person.key) showHumanTooltip(entry, ev.clientX, ev.clientY, false); },
            onmousemove: (ev) => { if (!pinnedTooltipKey) positionTooltip(ev.clientX, ev.clientY); },
            onmouseleave: hideHumanTooltip,
            onkeydown: (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); pick(event); } },
          },
          svg("circle", {
            cx: px.toFixed(1), cy: py.toFixed(1), r: r.toFixed(1),
            fill: nodeCol, opacity: state.active ? 0.92 : 0.35,
            stroke: quality.score != null ? quality.bg : (s >= 15 ? "#eef0f8" : "#0d101b"),
            "stroke-width": quality.score != null ? 2.6 : (s >= 15 ? 2.0 : 1.5),
          }),
          svg("text", {
            x: tx.toFixed(1), y: ty.toFixed(1), "text-anchor": anchor,
            fill: isNeg ? "#ffb3b3" : "#dfe3f2",
            text: `${rankPrefix}${members.length > 6 ? shortPersonLabel(person.name) : person.name} (${fmtSigned(s)})${hqSuffix}`,
          }));
          nodes.append(gNode);
        });

        nodes.append(
          svg("circle", { cx: gx.toFixed(1), cy: gy.toFixed(1), r: 8.5, fill: "#0d101b", stroke: colour, "stroke-width": 2.4 }),
          svg("text", { x: gx.toFixed(1), y: (gy - 13).toFixed(1), "text-anchor": "middle", fill: colour, "font-weight": 700, text: `${groupName} (${members.length})` }),
        );
      });

      links.forEach((link) => {
        const a = spot.get(link.a), b = spot.get(link.b);
        if (!a || !b) return;
        const w = Number(link.weight) || 0;
        if (link.directed) {
          const dx = b[0] - a[0], dy = b[1] - a[1];
          const dist = Math.hypot(dx, dy) || 1;
          const ux = dx / dist, uy = dy / dist;
          const nx = -uy, ny = ux;
          const ra = (nodeRadius.get(link.a) || 7) + 3;
          const rb = (nodeRadius.get(link.b) || 7) + 7;
          const sx = a[0] + ux * ra + nx * 3.5;
          const sy = a[1] + uy * ra + ny * 3.5;
          const ex = b[0] - ux * rb + nx * 3.5;
          const ey = b[1] - uy * rb + ny * 3.5;
          const curveBulge = Math.min(42, Math.max(18, dist * 0.18));
          const qx = (sx + ex) / 2 + nx * curveBulge;
          const qy = (sy + ey) / 2 + ny * curveBulge;
          const lx = 0.25 * sx + 0.5 * qx + 0.25 * ex;
          const ly = 0.25 * sy + 0.5 * qy + 0.25 * ey;
          const strokeCol = w < 0 ? "#ff8f8f" : w > 0 ? "#8fe0a8" : "#c9cddc";
          const markerId = w < 0 ? "url(#vt-arrow-neg)" : w > 0 ? "url(#vt-arrow-pos)" : "url(#vt-arrow-neu)";
          const magW = Math.min(20, Math.abs(w));
          edges.append(
            svg("path", {
              d: `M${sx.toFixed(1)} ${sy.toFixed(1)} Q${qx.toFixed(1)} ${qy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`,
              fill: "none", stroke: strokeCol,
              "stroke-dasharray": w < 0 ? "5 3" : null,
              "stroke-width": (1.3 + magW * 0.12).toFixed(2),
              opacity: "0.86",
              "marker-end": markerId,
            }, svg("title", { text: `Directed edge (${fmtSigned(w, 0)})${link.note ? `: ${link.note}` : ""}` })),
            svg("rect", {
              x: (lx - 13).toFixed(1), y: (ly - 8).toFixed(1), width: "26", height: "15", rx: "7",
              fill: "#0d1220e8", stroke: strokeCol, "stroke-width": "1",
            }),
            svg("text", {
              x: lx.toFixed(1), y: (ly + 3).toFixed(1), "text-anchor": "middle",
              fill: strokeCol, "font-size": "9.5", "font-weight": "700", text: fmtSigned(w, 0),
            }),
          );
        } else {
          const magW = Math.max(1, Math.min(10, Math.abs(w) || 1));
          edges.append(svg("path", {
            d: `M${a[0].toFixed(1)} ${a[1].toFixed(1)} Q${cx} ${cy} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`,
            fill: "none", stroke: "#ffffff", "stroke-dasharray": "5 4",
            "stroke-width": (0.5 + magW * 0.28).toFixed(2), opacity: (0.12 + magW * 0.04).toFixed(2),
          }));
        }
      });

      nodes.append(
        svg("circle", { cx, cy, r: 25, fill: "#eef0f8" }),
        svg("text", { x: cx, y: cy + 4, "text-anchor": "middle", fill: "#0d101b", "font-weight": 800, text: "Me" }),
      );
      root.append(edges, nodes);
      graph.textContent = "";
      graph.append(root);
    };

    const drawDetail = (evaluated) => {
      detail.textContent = "";
      const entry = evaluated.find((e) => e.person.key === selected) || evaluated[0];
      if (!entry) {
        detail.append(el("h3", { text: "Pick a person" }), el("p", { class: "vt-empty", text: "Select a circle or a row to inspect decay, bounceback, ELP rhetoric and notes." }));
        return;
      }
      selected = entry.person.key;
      const { person, state, notes, rank, traits, quality } = entry;

      const series = dailySeriesForPerson(person, notes, viewDate);
      const vals = series.map((p) => p.value).concat([0, state.baseline]);
      const low = Math.min(-2, ...vals), high = Math.max(5, ...vals);
      const span = (high - low) || 1;
      const yOf = (v) => 80 - ((v - low) / span) * 68;
      const xOf = (i) => (series.length === 1 ? 140 : 10 + (i * 260) / (series.length - 1));
      const zeroY = yOf(0);
      const spark = svg("svg", { viewBox: "0 0 280 92", width: "100%", height: "92", role: "img", "aria-label": `Decay and bounceback trajectory for ${person.name}` },
        svg("line", { x1: 8, x2: 272, y1: zeroY.toFixed(1), y2: zeroY.toFixed(1), stroke: "#ffffff2e", "stroke-dasharray": "3 3" }),
        svg("polyline", {
          fill: "none", stroke: state.current < 0 ? "#ff8f8f" : "#69d4cf", "stroke-width": 2.2,
          points: series.map((pt, i) => `${xOf(i).toFixed(1)},${yOf(pt.value).toFixed(1)}`).join(" "),
        }),
        state.steps.map((st) => {
          const idx = series.findIndex((p) => p.date >= st.date);
          const x = idx >= 0 ? xOf(idx) : 270;
          return svg("circle", { cx: x.toFixed(1), cy: yOf(st.computedStrength).toFixed(1), r: 3.3, fill: st.change < 0 ? "#ff8f8f" : "#f7ab65" },
            svg("title", { text: `${dayLabel(st.date)}: ${fmtSigned(st.change, 1)}${st.bounce ? ` (bounce ${fmtSigned(st.bounce, 2)})` : ""} → ${fmtSigned(st.computedStrength, 2)}` }));
        }));

      const noteDate = el("input", { type: "date", value: todayIso });
      const customDelta = el("input", { type: "number", min: "-20", max: "20", step: "0.5", value: "1" });
      const chkE = el("input", { type: "checkbox" });
      const chkL = el("input", { type: "checkbox" });
      const chkP = el("input", { type: "checkbox", checked: true });
      const noteText = el("textarea", { maxlength: "1200", placeholder: "Context & vibe note (or why ELP landed / missed)…" });
      const previewText = el("p", { class: "vt-empty", style: "margin:6px 0 0" });

      const computeNextPreview = (deltaNum) => {
        const dIso = noteDate.value || todayIso;
        const stAtDate = evaluatePerson(person, notes, addDays(dIso, -1));
        const missed = dIso <= state.anchorDate ? 0 : Math.max(0, daysBetween(state.anchorDate, dIso) - 1);
        const vBefore = state.anchor;
        const vNow = dIso <= state.anchorDate ? stAtDate.current : vBefore * Math.pow(DECAY_FACTOR, missed);
        const bounce = deltaNum * vBefore > 0 ? BOUNCEBACK * (vBefore - vNow) : 0;
        const vAfter = clampScore(vNow + deltaNum + bounce);
        return { missed, vBefore, vNow, bounce, vAfter };
      };
      const updatePreview = () => {
        const dVal = Number(customDelta.value || 0);
        const p = computeNextPreview(dVal);
        previewText.textContent = `Preview on ${dayLabel(noteDate.value || todayIso)}: ${fmtSigned(p.vNow, 2)} decayed (${p.missed}d idle) ${dVal >= 0 ? "+" : "−"} ${Math.abs(dVal)} vibe`
          + (Math.abs(p.bounce) >= 0.01 ? ` + (${fmtSigned(p.bounce, 2)} bounceback)` : "")
          + ` = ${fmtSigned(p.vAfter, 2)} / 50`;
      };
      customDelta.addEventListener("input", updatePreview);
      noteDate.addEventListener("change", updatePreview);
      updatePreview();

      const submitInteraction = async (deltaNum) => {
        const dIso = noteDate.value || todayIso;
        const appeal = `${chkE.checked ? "E" : ""}${chkL.checked ? "L" : ""}${chkP.checked ? "P" : ""}`;
        const p = computeNextPreview(deltaNum);
        await records.put("web.note", records.newKey(), {
          person: person.key, date: dIso, change: deltaNum, appeal,
          missedDays: p.missed, vBefore: Number(p.vBefore.toFixed(3)), vDecayed: Number(p.vNow.toFixed(3)),
          bounce: Number(p.bounce.toFixed(3)), strength: Number(p.vAfter.toFixed(3)), text: noteText.value.trim(),
        });
        const nextPerson = {
          ...person,
          name: person.name, group: person.group,
          baseline: state.baseline, baselineDate: state.baselineDate,
          strength: Number(p.vAfter.toFixed(3)), anchorDate: dIso, groupLocked: Boolean(person.groupLocked),
        };
        await records.put("web.person", person.key, nextPerson);
        noteText.value = "";
        if (viewDate < dIso) viewDate = dIso;
      };

      const moveTo = el("select");
      options(moveTo, groupsNow(), person.group);

      const paramInputs = PARAM_SPECS.map((spec, idx) => {
        const inp = el("input", { type: "number", min: "0", max: "100", step: "1", value: String(traits[idx]) });
        return { spec, inp };
      });
      const paramEditor = el("details", { class: "vt-param-details", style: "margin-top:12px" },
        el("summary", {
          text: `21 Human Parameters (${quality.measured}/21 measured · ${quality.imdb != null ? `★ ${quality.imdb.toFixed(1)} ${quality.tier}` : "70○ default"})`,
        }),
        el("div", { class: "vt-param-grid" }, paramInputs.map(({ spec, inp }) => el("label", {},
          el("span", { style: `color:${spec[3]}`, text: spec[0] }), inp))),
        el("div", { class: "vt-actions", style: "margin-top:10px" },
          el("button", {
            class: "button primary", type: "button", text: "Save 21 parameters",
            onclick: async () => {
              const updated = paramInputs.map(({ inp }) => Math.max(0, Math.min(100, Math.round(Number(inp.value) || DEFAULT_PARAM))));
              await records.put("web.person", person.key, { ...person, traits: updated, traitsLocked: true });
            },
          }),
          el("button", {
            class: "vt-chipbtn", type: "button", text: "Open 2×2 radar card",
            onclick: (ev) => showHumanTooltip(entry, ev.clientX || 320, ev.clientY || 220, true),
          }),
          el("button", {
            class: "vt-chipbtn", type: "button", text: "Reset all to 70○",
            onclick: async () => {
              const clone = { ...person };
              delete clone.traits;
              delete clone.traitsLocked;
              await records.put("web.person", person.key, clone);
            },
          })));

      const hqInline = el("span", {
        class: "vt-imdb-pill",
        style: `background:${quality.bg};color:${quality.fg};border-color:${quality.border};cursor:pointer`,
        text: quality.imdb != null ? `★ ${quality.imdb.toFixed(1)} · ${quality.tier}` : "70○ Unscored",
        onclick: (ev) => showHumanTooltip(entry, ev.clientX || 320, ev.clientY || 220, true),
      });

      detail.append(
        el("h3", { text: `#${rank} ${person.name} · ${fmtSigned(state.current, 2)} / 50 ` }, hqInline),
        el("p", { class: "vt-empty", text: `${person.group} · Baseline ${fmtSigned(state.baseline, 1)} (${dayLabel(state.baselineDate)}) · Last anchor ${fmtSigned(state.anchor, 2)} (${state.idleDays}d idle)` }),
        el("div", { style: "margin-bottom:8px" },
          el("span", { class: "vt-badge", text: `Ethos (E): ${state.appeals.E}` }),
          el("span", { class: "vt-badge", text: `Logos (L): ${state.appeals.L}` }),
          el("span", { class: "vt-badge", text: `Pathos (P): ${state.appeals.P}` })),
        spark,
        paramEditor,
        el("div", { class: "vt-form", style: "margin-top:10px" },
          field("Note / Context", noteText, true),
          field("Date", noteDate),
          field("Custom delta (±)", customDelta),
          el("div", { class: "vt-wide vt-elp-pills" },
            el("strong", { style: "font-size:12px;color:#c9cddc", text: "Rhetoric:" }),
            el("label", { style: "display:inline-flex;gap:5px;align-items:center" }, chkE, "E (Ethos)"),
            el("label", { style: "display:inline-flex;gap:5px;align-items:center" }, chkL, "L (Logos)"),
            el("label", { style: "display:inline-flex;gap:5px;align-items:center" }, chkP, "P (Pathos)")),
          el("div", { class: "vt-actions vt-wide" },
            [-2, -1, 0, 1, 2].map((d) => el("button", {
              class: "vt-chipbtn", type: "button",
              text: d === 0 ? "0 (Reset decay)" : fmtSigned(d, 0),
              onclick: () => { customDelta.value = String(d); submitInteraction(d); },
            })),
            el("button", { class: "button primary", type: "button", text: "Save custom", onclick: () => submitInteraction(Number(customDelta.value || 0)) })),
          el("div", { class: "vt-wide" }, previewText)),
        el("div", { class: "vt-form", style: "margin-top:12px" }, field("Move to group", moveTo),
          el("div", { class: "vt-actions" },
            el("button", { class: "vt-chipbtn", type: "button", text: "Move", onclick: () => records.put("web.person", person.key, {
              ...person, group: moveTo.value, groupLocked: true,
            }) }),
            el("button", { class: "vt-chipbtn", type: "button", text: "Remove person", onclick: async () => {
              if (!window.confirm(`Remove ${person.name} from the web? The notes stay in the history.`)) return;
              selected = null;
              await records.remove("web.person", person.key);
            } }))),
        el("ul", { class: "vt-history" }, [...state.steps].reverse().map((n) => el("li", { class: n.change > 0 ? "is-up" : n.change < 0 ? "is-down" : null },
          el("small", {
            text: `${dayLabel(n.date)} · vibe ${fmtSigned(n.change, 1)}`
              + (Math.abs(n.bounce) >= 0.01 ? ` · bounce ${fmtSigned(n.bounce, 2)} (${n.missedDays}d decay)` : n.missedDays ? ` (${n.missedDays}d decay)` : "")
              + ` → ${fmtSigned(n.computedStrength, 2)}`
              + (n.appealClean ? ` · [${n.appealClean}]` : ""),
          }),
          n.text || "Routine / neutral contact."))));
    };

    const draw = () => {
      const list = people();
      const links = records.list("web.link").filter((l) => l.a && l.b);
      const names = new Map(list.map((p) => [p.key, p.name]));
      const evaluated = list.map((person) => {
        const notes = notesFor(person.key);
        const traits = getPersonTraits(person);
        return { person, notes, traits, quality: computeHumanQuality(traits), state: evaluatePerson(person, notes, viewDate), rank: 0 };
      });
      evaluated.sort((a, b) => (
        b.state.current - a.state.current
        || ((b.quality.score ?? -1) - (a.quality.score ?? -1))
        || a.person.name.localeCompare(b.person.name)
      ));
      evaluated.forEach((entry, idx) => { entry.rank = idx + 1; });

      const earliest = evaluated.reduce((acc, e) => (e.state.baselineDate < acc ? e.state.baselineDate : acc), "2026-11-30");
      options(group, groupsNow(), group.value || GROUPS[0]);
      [linkA, linkB].forEach((select) => {
        const chosen = select.value;
        select.textContent = "";
        list.forEach((p) => select.append(el("option", { value: p.key, selected: p.key === chosen, text: p.name })));
      });
      drawScrubber(earliest);
      drawKpis(evaluated);
      drawGraph(evaluated, links);
      drawDetail(evaluated);
      tableWrap.textContent = "";
      if (!evaluated.length) {
        tableWrap.append(el("p", { class: "vt-empty", text: "Nobody yet. Add the first person below." }));
      } else {
        const body = el("tbody");
        evaluated.forEach((entry) => {
          const { person: p, state: st, rank, quality } = entry;
          const latest = st.steps[st.steps.length - 1];
          const elp = `E:${st.appeals.E} L:${st.appeals.L} P:${st.appeals.P}`;
          const rankClass = rank === 1 ? "is-gold" : rank === 2 ? "is-silver" : rank === 3 ? "is-bronze" : "";
          const hqCell = el("span", {
            class: "vt-imdb-pill",
            style: `background:${quality.bg};color:${quality.fg};border-color:${quality.border};cursor:pointer`,
            text: quality.imdb != null ? `★ ${quality.imdb.toFixed(1)} (${quality.score.toFixed(0)})` : "70○",
            onmouseenter: (ev) => { if (!pinnedTooltipKey) showHumanTooltip(entry, ev.clientX, ev.clientY, false); },
            onmousemove: (ev) => { if (!pinnedTooltipKey) positionTooltip(ev.clientX, ev.clientY); },
            onmouseleave: hideHumanTooltip,
            onclick: (ev) => showHumanTooltip(entry, ev.clientX, ev.clientY, true),
          });
          body.append(el("tr", {},
            el("td", { class: "vt-num" }, el("span", { class: `vt-rank-pill ${rankClass}`, text: `#${rank}` })),
            el("td", {}, el("button", { type: "button", text: p.name, style: "padding:0", onclick: () => { selected = p.key; draw(); } })),
            el("td", { text: p.group }),
            el("td", { class: "vt-num" }, hqCell),
            el("td", { class: "vt-num", text: fmtSigned(st.baseline, 1) }),
            el("td", { class: "vt-num", text: fmtSigned(st.anchor, 2) }),
            el("td", { class: "vt-num", text: `${st.idleDays}d` }),
            el("td", { class: "vt-num" }, el("span", { class: `vt-badge ${st.current < -0.05 ? "is-neg" : st.current > 0.05 ? "is-pos" : ""}`, text: `${fmtSigned(st.current, 2)}` })),
            el("td", { text: elp }),
            el("td", { text: latest ? dayLabel(latest.date) : dayLabel(st.baselineDate) }),
            el("td", { class: "vt-num", text: String(st.steps.length) })));
        });
        tableWrap.append(el("table", { class: "vt-table" }, el("caption", { text: `Power rankings across ${evaluated.length} people as of ${dayLabel(viewDate)} (−50 to +50, 0.98^N decay, 0.33 bounceback & IMDb Human Quality).` }),
          el("thead", {}, el("tr", {},
            el("th", { class: "vt-num", text: "Rank" }),
            el("th", { text: "Person" }), el("th", { text: "Group" }),
            el("th", { class: "vt-num", text: "Human Quality" }),
            el("th", { class: "vt-num", text: "Base" }), el("th", { class: "vt-num", text: "Last Anchor" }),
            el("th", { class: "vt-num", text: "Idle" }), el("th", { class: "vt-num", text: "Live Score" }),
            el("th", { text: "ELP" }), el("th", { text: "Last Contact" }), el("th", { class: "vt-num", text: "Logs" }))), body));
      }
      linksWrap.textContent = "";
      const shown = links.filter((l) => names.has(l.a) && names.has(l.b));
      if (shown.length) {
        const body = el("tbody");
        shown.forEach((l) => {
          const isDir = Boolean(l.directed);
          const wText = isDir ? fmtSigned(l.weight, 0) : `${l.weight} / 10`;
          body.append(el("tr", {},
            el("td", { text: names.get(l.a) }),
            el("td", { text: isDir ? `→ ${names.get(l.b)}` : `↔ ${names.get(l.b)}` }),
            el("td", { class: "vt-num" }, el("span", { class: `vt-badge ${l.weight < 0 ? "is-neg" : "is-pos"}`, text: wText })),
            el("td", { text: l.note || (isDir ? "Directed attitude" : "Mutual link") }),
            el("td", {}, el("button", { type: "button", text: "Remove", onclick: () => records.remove("web.link", l.key || linkKey(l.a, l.b, isDir)) }))));
        });
        linksWrap.append(el("table", { class: "vt-table" }, el("caption", { text: "Inter-person edges (directed A → B attitudes & mutual ties)." }),
          el("thead", {}, el("tr", {}, el("th", { text: "From" }), el("th", { text: "To / Relation" }), el("th", { class: "vt-num", text: "Weight" }), el("th", { text: "Context" }), el("th", { text: "" }))), body));
      }
    };
    records.onChange(draw);
    mount.append(el("div", { class: "vt-app" },
      statusBar(),
      kpiStrip,
      scrubberWrap,
      el("div", { class: "vt-two" }, el("section", { class: "vt-card" }, el("h3", { text: "The web (−50 to +50 · Ranked & Zoomable)" }), zoomToolbar, graph), detail),
      el("section", { class: "vt-card" }, el("h3", { text: "Network Rankings" }), tableWrap),
      el("section", { class: "vt-card" }, el("h3", { text: "Add a person" }), addForm),
      el("section", { class: "vt-card" }, el("h3", { text: "Inter-person edges (A → B)" }), linkForm, linksWrap),
      tooltipEl));
    draw();
  };

  const apps = { "time-tracker": mountTracker, connections: mountConnections };
  let started = false;
  V.onChange(async (unlocked) => {
    const mounts = [...document.querySelectorAll("[data-vault-app]")];
    if (!unlocked || started || !mounts.length) return;
    started = true;
    await records.loadLocal();
    mounts.forEach((mount) => {
      const app = apps[mount.dataset.vaultApp];
      if (!app) return;
      mount.textContent = "";
      app(mount);
    });
    records.refresh();
  });
})();
