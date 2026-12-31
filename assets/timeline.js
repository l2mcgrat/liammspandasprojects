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
  for (const button of buttons) button.addEventListener("click", () => select(button));
  select(buttons[0]);
  controls.hidden = false;
})();
