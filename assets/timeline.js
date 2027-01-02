(() => {
  const timeline = document.querySelector("#timeline");
  const controls = timeline.querySelector(".timeline-controls");
  const buttons = controls.querySelectorAll("button");
  const events = timeline.querySelectorAll("[data-source]");
  function select(button) {
    const source = button.textContent;
    let shown = 0;
    for (const event of events) {
      event.hidden = source !== "All" && event.dataset.source !== source;
      if (!event.hidden) shown++;
    }
    for (const option of buttons) option.setAttribute("aria-pressed", String(option === button));
    controls.querySelector("output").textContent = `${shown} of ${events.length}`;
    timeline.querySelector("ol").scrollTop = 0;
  }
  const notes = timeline.querySelectorAll(".listening");
  for (const button of buttons) button.addEventListener("click", () => {
    for (const note of notes) note.open = false;
    select(button);
    if (location.hash.startsWith("#memo-")) history.replaceState(null, "", "#timeline");
  });
  for (const note of notes) {
    note.addEventListener("toggle", () => {
      const row = note.closest("li");
      if (!note.open || row.hidden) return;
      for (const other of notes) if (other !== note) other.open = false;
      row.scrollIntoView({block: "start", behavior: "instant"});
    });
  }
  function showMemo() {
    const note = document.getElementById(location.hash.slice(1));
    if (!note?.matches("#timeline .listening")) return;
    select([...buttons].find(button => button.textContent === "Audio"));
    note.open = true;
    note.querySelector("summary").focus({preventScroll: true});
    note.closest("li").scrollIntoView({block: "start", behavior: "instant"});
  }
  window.addEventListener("hashchange", showMemo);
  for (const link of timeline.querySelectorAll('.listening-threads a')) {
    link.addEventListener("click", event => {
      if (link.hash === location.hash) {
        event.preventDefault();
        showMemo();
      }
    });
  }
  select(buttons[0]);
  controls.hidden = false;
  showMemo();
})();
