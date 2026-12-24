// Apply preferences before loading the stylesheet to avoid a flash on navigation.
(() => {
  const params = new URLSearchParams(location.search);
  const read = (key) => {
    if (location.protocol === "file:" && params.has(key)) return params.get(key);
    try {
      return localStorage.getItem("portfolio-" + key);
    } catch {
      return null;
    }
  };
  const choice = read("theme"),
    motion = read("motion");
  const system = matchMedia("(prefers-color-scheme: dark)");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const root = document.documentElement;
  root.dataset.mode = ["light", "dark"].includes(choice) ? choice : "device";
  window.pondActive = (mode) => mode === "device" ? system.matches : mode === "dark";
  root.classList.toggle("dark", window.pondActive(root.dataset.mode));
  document.documentElement.classList.toggle("still", motion ? motion === "off" : reduced.matches);
})();
