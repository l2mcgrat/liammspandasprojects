(() => {
  "use strict";
  // Industry atlas: show one scorecard at a time, and follow links into any pillar.
  const items = [...document.querySelectorAll("[data-industry]")];
  if (!items.length) return;
  const all = document.getElementById("kpi-all");
  const links = [...document.querySelectorAll(".kpi-picker a")];
  let chosen = items[0], everything = false;
  function render() {
    for (const item of items) item.hidden = !everything && item !== chosen;
    for (const link of links) {
      if (!everything && link.hash === `#${chosen.id}`) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
    all.textContent = everything ? "One at a time" : `Show all ${items.length}`;
    all.setAttribute("aria-pressed", String(everything));
  }
  function follow(scroll) {
    const target = location.hash.length > 1 ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    const owner = target?.closest("[data-industry]");
    if (owner) chosen = owner;
    render();
    if (!owner) return;
    if (target.tagName === "DETAILS") target.open = true;
    if (scroll) target.scrollIntoView({block: "start"});
  }
  all.addEventListener("click", () => {
    everything = !everything;
    render();
  });
  window.addEventListener("hashchange", () => follow(true));
  all.hidden = false;
  follow(location.hash.length > 1);
})();
