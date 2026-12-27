import landscape from "./landscape.js";
import editions from "./editions.js";
import journey, { createCheckpoint } from "./journey.js";
import { prepare as prepareInk } from "./opening-ink.js";
import { prepare as preparePond } from "./opening-pond.js";

(() => {
  const root = document.documentElement;
  const $ = (selector) => document.querySelector(selector);
  const all = (selector) => [...document.querySelectorAll(selector)];
  const mast = $(".mast"),
    menu = $(".menu"),
    theme = $("#theme");
  const dark = () => root.classList.contains("dark");
  const still = () => root.classList.contains("still");
  const write = (key, value) => {
    try {
      localStorage.setItem("portfolio-" + key, value);
    } catch {}
  };
  const modes = ["light", "dark", "device"];
  const nextMode = () => modes[(modes.indexOf(root.dataset.mode) + 1) % modes.length];
  const icon = theme.querySelector("svg");
  icon.insertAdjacentHTML("beforeend", '<g class="device"><rect x="3" y="4" width="18" height="13" rx="2"></rect><path d="M8 21h8M12 17v4"></path></g>');
  theme.removeAttribute("aria-pressed");
  function reflect() {
    theme.title = "Theme: " + root.dataset.mode + ". Switch to " + nextMode();
    theme.setAttribute("aria-label", theme.title);
    // File URLs can have independent local storage for each document.
    if (location.protocol === "file:") {
      all('a[href*=".html"]')
        .filter((a) => a.protocol === "file:")
        .forEach((a) => {
          const u = new URL(a.href);
          u.searchParams.set("theme", root.dataset.mode);
          u.searchParams.set("motion", still() ? "off" : "on");
          a.href = u;
        });
    }
  }
  let changing = false;
  function apply(mode) {
    const changed = dark() !== window.pondActive(mode);
    root.dataset.mode = mode;
    root.classList.toggle("dark", window.pondActive(mode));
    reflect();
    if (changed) window.dispatchEvent(new Event("palette"));
  }

  // Preload & decode the button-centered watercolor ink-drop sprite mask
  // (5x5 grid of 25 zoom-normalized 512px lossless WebP frames, zero holes).
  const INK_MASK_URL = "/assets/ink-drop-mask.webp?v=2";
  const INK_COLS = 5;
  const INK_ROWS = 5;
  const INK_FRAMES = INK_COLS * INK_ROWS;
  const INK_ZOOMS = [
    0.18, 0.18, 0.18, 0.2116, 0.2696,
    0.3303, 0.3932, 0.4581, 0.5247, 0.5927,
    0.6622, 0.7329, 0.8048, 0.8778, 0.9518,
    1, 1, 1, 1, 1,
    1, 1, 1, 1, 1,
  ];
  let inkMaskPromise = null;
  let inkMaskReady = false;
  function loadInkMask() {
    if (!inkMaskPromise) {
      inkMaskPromise = new Promise((resolve) => {
        const img = new Image();
        img.decoding = "async";
        let settled = false;
        const done = (ok) => {
          if (settled) return;
          settled = true;
          inkMaskReady = ok;
          if (!ok) inkMaskPromise = null;
          resolve(ok);
        };
        img.addEventListener("load", () => {
          if (img.decode) img.decode().then(() => done(true), () => done(true));
          else done(true);
        }, { once: true });
        img.addEventListener("error", () => done(false), { once: true });
        img.src = INK_MASK_URL;
      });
    }
    return inkMaskPromise;
  }
  if (!still()) {
    // Warm eagerly on idle (after load) so the first dark->light tap never stalls
    // waiting on fetch/decode, while staying completely off the critical path.
    const scheduleWarm = () => {
      if ("requestIdleCallback" in window) requestIdleCallback(() => loadInkMask(), { timeout: 2500 });
      else setTimeout(() => loadInkMask(), 200);
    };
    if (document.readyState === "complete") scheduleWarm();
    else window.addEventListener("load", scheduleWarm, { once: true });
    const warmInkMask = () => loadInkMask();
    theme.addEventListener("pointerenter", warmInkMask, { once: true, passive: true });
    theme.addEventListener("focus", warmInkMask, { once: true, passive: true });
    theme.addEventListener("touchstart", warmInkMask, { once: true, passive: true });
  }

  // Single-layer ink-drop reveal on ::view-transition-new(root) using the sprite mask.
  // clip-path crops strictly to the active tile so adjacent grid frames never show.
  // Keeping old(root) unclipped underneath avoids any racing rim layer or gap.
  function paperWash(x, y, reach, getRootBox) {
    const fullSize = Math.ceil(reach * 2.15);
    let lastFrame = -1;
    const setFrame = (idx, force = false) => {
      if (!force && idx === lastFrame) return;
      lastFrame = idx;
      const [rx, ry, rw, rh] = getRootBox();
      const size = fullSize * INK_ZOOMS[idx];
      const col = idx % INK_COLS;
      const row = Math.floor(idx / INK_COLS);
      const tileLeft = x - rx - size / 2;
      const tileTop = y - ry - size / 2;
      const cropT = Math.max(0, tileTop).toFixed(1);
      const cropR = Math.max(0, rw - (tileLeft + size)).toFixed(1);
      const cropB = Math.max(0, rh - (tileTop + size)).toFixed(1);
      const cropL = Math.max(0, tileLeft).toFixed(1);
      const px = (tileLeft - col * size).toFixed(1);
      const py = (tileTop - row * size).toFixed(1);
      root.style.setProperty("--wash-crop", "inset(" + cropT + "px " + cropR + "px " + cropB + "px " + cropL + "px)");
      root.style.setProperty("--wash-size", (size * INK_COLS).toFixed(1) + "px " + (size * INK_ROWS).toFixed(1) + "px");
      root.style.setProperty("--wash-pos", px + "px " + py + "px");
    };
    root.style.setProperty("--wash-mask", 'url("' + INK_MASK_URL + '")');
    setFrame(0, true);
    return (t, force = false) => {
      // Compensates for the ink blot's irregular lobes + feathered halo so
      // visible viewport coverage matches the burn reveal millisecond-for-millisecond.
      const eased = t ** 1.32;
      const idx = Math.min(INK_FRAMES - 1, Math.floor(eased * INK_FRAMES));
      setFrame(idx, force);
    };
  }

  // Draw the burn above both snapshots so the old page cannot clip the glow.
  async function reveal(mode) {
    const rect = theme.getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    const burning = !dark();
    if (!burning && !inkMaskReady) {
      changing = true;
      const ok = await loadInkMask();
      changing = false;
      if (!ok) {
        apply(mode);
        return;
      }
    }
    const viewportWidth = innerWidth, viewportHeight = innerHeight;
    const reach = Math.hypot(Math.max(x, viewportWidth - x), Math.max(y, viewportHeight - y));
    // Use an inline SVG overlay for the burn rim only; ink-drop uses a single mask layer.
    const svgNS = "http://www.w3.org/2000/svg";
    let rim = null;
    if (burning) {
      rim = document.createElementNS(svgNS, "svg");
      rim.setAttribute("aria-hidden", "true");
      rim.setAttribute("class", "ink-rim");
      rim.setAttribute("viewBox", "0 0 " + viewportWidth + " " + viewportHeight);
      rim.setAttribute("preserveAspectRatio", "none");
      rim.style.viewTransitionName = "burn-rim";
      rim.style.width = viewportWidth + "px";
      rim.style.height = viewportHeight + "px";
    }

    let boxOffsetX = 0, boxOffsetY = 0;
    let rootOriginX = 0, rootOriginY = 0, rootWidth = viewportWidth, rootHeight = viewportHeight;
    const getRootBox = () => [rootOriginX, rootOriginY, rootWidth, rootHeight];

    const rays = Array.from({ length: 240 }, (_, i) => {
      const a = (i * Math.PI) / 120;
      return { a, dx: Math.cos(a), dy: Math.sin(a), grit: Math.random() };
    });
    const lead = 3.5;
    const flamePts = new Array(rays.length);
    const charOuterPts = new Array(rays.length);
    const charInnerPts = new Array(rays.length);
    const grown = new Array(rays.length);

    let charOuterEl = null;
    let charInnerEl = null;
    const burnLayers = [];
    if (burning) {
      root.style.setProperty("--burn-clip", "circle(0px at " + x + "px " + y + "px)");
      const wrap = document.createElementNS(svgNS, "g");
      wrap.setAttribute("fill", "none");
      wrap.setAttribute("stroke-linejoin", "round");
      wrap.setAttribute("stroke-linecap", "round");
      const addBand = (w, color, opacity) => {
        const p = document.createElementNS(svgNS, "path");
        p.setAttribute("stroke", color);
        if (opacity !== undefined) p.setAttribute("stroke-opacity", String(opacity));
        wrap.append(p);
        return p;
      };
      // Inset char strokes keep the char strictly on the revealed side without
      // an SVG <clipPath> mask that causes tile flicker on Android Chromium.
      charOuterEl = addBand(13, "#502612");
      charInnerEl = addBand(10, "#1b100d");
      // Opaque char sits on the cut; layered strokes give the glow cleanly in SVG.
      for (const [w, color, opacity] of [
        [9, "#1b100d"],
        [5, "#3a160c"],
        [22, "#ff550c", 0.095],
        [14, "#ff600c", 0.22],
        [8, "#ff510b", 0.5],
        [4.2, "#ff460e"],
        [2.4, "#ff9d3b", 0.53],
        [1.6, "#ffe59d"],
      ]) {
        burnLayers.push([addBand(w, color, opacity), w]);
      }
      rim.append(wrap);
    }

    const wash = burning ? null : paperWash(x, y, reach, getRootBox);
    function paint(t, force = false) {
      if (wash) return wash(t, force);
      const size = reach * 1.14 * t ** 1.18;
      const width = Math.min(1, size / 70);
      if (size <= 0.5) {
        charOuterEl.removeAttribute("d");
        charInnerEl.removeAttribute("d");
        for (const [p] of burnLayers) p.removeAttribute("d");
        root.style.setProperty("--burn-clip", "circle(0px at " + (x + boxOffsetX) + "px " + (y + boxOffsetY) + "px)");
        return;
      }
      const outerInset = 6.5 * width;
      const innerInset = 5 * width;
      for (let i = 0; i < rays.length; i++) {
        const { a, dx, dy, grit } = rays[i];
        const radius =
          size * (1 + 0.032 * Math.sin(7 * a + 2 * t) + 0.019 * Math.cos(17 * a - 3 * t)) +
          width * (5 * Math.sin(41 * a + 7 * t) + 3 * Math.cos(99 * a - 12 * t) + 6 * grit);
        flamePts[i] = (x + dx * radius).toFixed(1) + " " + (y + dy * radius).toFixed(1);
        const ro = Math.max(0, radius - outerInset);
        const ri = Math.max(0, radius - innerInset);
        charOuterPts[i] = (x + dx * ro).toFixed(1) + " " + (y + dy * ro).toFixed(1);
        charInnerPts[i] = (x + dx * ri).toFixed(1) + " " + (y + dy * ri).toFixed(1);
        const r = radius + lead;
        grown[i] = (x + boxOffsetX + dx * r).toFixed(1) + " " + (y + boxOffsetY + dy * r).toFixed(1);
      }
      const d = "M" + flamePts.join("L") + "Z";
      charOuterEl.setAttribute("d", "M" + charOuterPts.join("L") + "Z");
      charOuterEl.setAttribute("stroke-width", Math.max(0.1, 13 * width).toFixed(2));
      charInnerEl.setAttribute("d", "M" + charInnerPts.join("L") + "Z");
      charInnerEl.setAttribute("stroke-width", Math.max(0.1, 10 * width).toFixed(2));
      for (const [p, baseW] of burnLayers) {
        p.setAttribute("d", d);
        p.setAttribute("stroke-width", (Math.max(0.1, baseW * width)).toFixed(2));
      }
      root.style.setProperty("--burn-clip", 'path("M' + grown.join("L") + 'Z")');
    }
    let transition;
    let applied = false;
    changing = true;
    // Snapshot holes otherwise show the incoming page. Hold the outgoing paper
    // behind the transition until the reveal finishes.
    const heldPaper = getComputedStyle(document.body).backgroundColor;
    root.style.backgroundColor = heldPaper;
    try {
      root.classList.add("inking");
      root.classList.toggle("burning", burning);
      transition = document.startViewTransition(() => {
        apply(mode);
        applied = true;
        root.style.backgroundColor = heldPaper;
        if (rim) document.body.append(rim);
      });
      await transition.ready;
      const groupBox = (pseudo) => {
        const s = getComputedStyle(root, pseudo);
        const m = s.transform && s.transform !== "none" ? new DOMMatrix(s.transform) : null;
        return [m ? m.m41 : 0, m ? m.m42 : 0, parseFloat(s.width) || viewportWidth, parseFloat(s.height) || viewportHeight];
      };
      const [rx, ry, rw, rh] = groupBox("::view-transition-group(root)");
      rootOriginX = rx;
      rootOriginY = ry;
      rootWidth = rw;
      rootHeight = rh;
      if (rim) {
        const [ix, iy] = groupBox("::view-transition-group(burn-rim)");
        boxOffsetX = ix - rx;
        boxOffsetY = iy - ry;
      }
      if (burning) root.style.setProperty("--burn-clip", "circle(0px at " + (x + boxOffsetX) + "px " + (y + boxOffsetY) + "px)");
      else paint(0, true);
      let start;
      let rafId = 0;
      const duration = burning ? 1320 : 1560;
      await new Promise((resolve) => {
        const abort = () => {
          cancelAnimationFrame(rafId);
          resolve();
        };
        document.addEventListener("astro:before-swap", abort, { once: true });
        function frame(now) {
          // Anchor start to the first painted frame so snapshot/shader setup
          // stalls on mobile do not skip the opening of the reveal.
          if (start === undefined) start = now;
          const t = Math.min(1, Math.max(0, (now - start) / duration));
          paint(t);
          if (t < 1) {
            rafId = requestAnimationFrame(frame);
          } else {
            // Wait one frame so t=1 paints before skipTransition tears down snapshots.
            rafId = requestAnimationFrame(() => {
              document.removeEventListener("astro:before-swap", abort);
              resolve();
            });
          }
        }
        rafId = requestAnimationFrame(frame);
      });
    } catch {
      if (!applied) {
        apply(mode);
        applied = true;
      }
    } finally {
      transition?.skipTransition();
      rim?.remove();
      root.classList.remove("inking", "burning");
      root.style.removeProperty("background-color");
      root.style.removeProperty("--burn-clip");
      root.style.removeProperty("--wash-crop");
      root.style.removeProperty("--wash-mask");
      root.style.removeProperty("--wash-size");
      root.style.removeProperty("--wash-pos");
      changing = false;
      if (!applied) apply(mode);
      syncTheme();
    }
  }
  theme.onclick = () => {
    if (changing) return;
    const mode = nextMode();
    write("theme", mode);
    if (location.protocol === "file:") {
      const url = new URL(location.href);
      url.searchParams.set("theme", mode);
      try { history.replaceState(null, "", url); } catch {}
    }
    if (!still() && document.startViewTransition && dark() !== window.pondActive(mode)) reveal(mode);
    else apply(mode);
  };
  function syncTheme() {
    if (!changing && dark() !== window.pondActive(root.dataset.mode)) apply(root.dataset.mode);
  }
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", syncTheme);
  document.addEventListener("visibilitychange", syncTheme);
  function movement(stop) {
    root.classList.toggle("still", stop);
    write("motion", stop ? "off" : "on");
    reflect();
    window.dispatchEvent(new Event("movement"));
  }
  matchMedia("(prefers-reduced-motion: reduce)").onchange = (e) => movement(e.matches);
  const nav = $("#nav");
  const navIcons = {
    "/": "M3 10 12 3l9 7v10H3z M9 20v-7h6v7",
    "/experience": "M3 7h18v13H3z M8 7V4h8v3 M3 11q9 5 18 0 M12 12v3",
    "/blogs": "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
    "/resume": "M5 3h10l4 4v14H5z M14 3v5h5 M9 12h6 M9 16h5",
    "/contact": "M2 5h20v14H2z M2 6l10 8L22 6",
  };
  const glyph = (paths) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
  menu.innerHTML = glyph(`
    <path class="menu-leaf" d="M3 6h11M3 12h8M3 18h17M14 14q-2-7 7-10 1 10-7 10l4-6"/>
    <path class="menu-waves" d="M2 6q5-4 10 0t10 0M2 12q5-4 10 0t10 0M2 18q5-4 10 0t10 0"/>
    <path class="menu-close" d="M5 5l14 14M19 5 5 19"/>`);
  for (const link of nav.querySelectorAll("a")) {
    const path = navIcons[link.pathname];
    if (path) link.insertAdjacentHTML("afterbegin", glyph(`<path d="${path}"/>`));
    link.insertAdjacentHTML("beforeend", glyph(`
        <path class="nav-maple" fill="currentColor" stroke="none" d="M12 1l2 6 3-2-1 6 5-3-1 4 3 1-7 4 1 2-4-1v5h-2v-5l-4 1 1-2-7-4 3-1-1-4 5 3-1-6 3 2z"/>
        <g class="nav-koi" stroke="none">
          <path fill="currentColor" d="M1 6q4 1 6 5C13 3 23 7 23 12s-10 9-16 1q-2 4-6 5l2-6z"/>
          <path fill="#ef794c" d="M12 7q6-2 7 2-1 5-5 3t-2-5M9 13q4-2 5 4-3 0-5-4"/>
          <circle cx="20" cy="11" r="1" fill="var(--paper)"/>
        </g>`));
  }
  function menuState(open) {
    mast.classList.toggle("open", open);
    menu.setAttribute("aria-expanded", String(open));
    menu.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
  }
  const mobileNav = matchMedia("(max-width: 870px)");
  function arrangeNavigation() {
    menuState(false);
    // Match tab order to the visible controls and menu on each layout.
    if (mobileNav.matches) menu.after(nav);
    else theme.before(nav);
  }
  arrangeNavigation();
  mobileNav.addEventListener("change", arrangeNavigation);
  menu.onclick = () => menuState(!mast.classList.contains("open"));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && mast.classList.contains("open")) {
      menuState(false);
      menu.focus();
    }
  });
  document.addEventListener("click", (e) => {
    if (!mast.contains(e.target) || e.target.closest("a")) menuState(false);
  });
  mast.addEventListener("focusout", (e) => {
    if (e.relatedTarget && !mast.contains(e.relatedTarget)) menuState(false);
  });
  reflect();

  let page;
  const persist = "data-astro-transition-persist";
  mast.setAttribute(persist, "mast");
  document.addEventListener("astro:before-swap", ({ newDocument }) => {
    page.abort();
    menuState(false);
    newDocument.querySelector(".opening-motion")?.remove();
    const incoming = newDocument.querySelector(".mast");
    incoming.setAttribute(persist, "mast");
    const current = incoming.querySelector("nav [aria-current]")?.getAttribute("href");
    for (const link of nav.querySelectorAll("a")) {
      if (link.getAttribute("href") === current) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    const next = newDocument.documentElement;
    next.dataset.mode = root.dataset.mode;
    next.classList.toggle("dark", dark());
    next.classList.toggle("still", still());
  });

  // On a fresh document, wait for the browser's load event as well as the
  // renderer's own asynchronous work (including the pond texture).
  async function openPage(body, scene, signal) {
    const motion = $(".opening-motion");
    const canvas = document.createElement("canvas");
    motion.append(canvas);
    let timer;
    const effects = new AbortController();
    const stop = () => {
      clearTimeout(timer);
      effects.abort();
      delete body.dataset.opening;
      motion.remove();
      signal.removeEventListener("abort", stop);
    };
    signal.addEventListener("abort", stop, { once: true });
    body.dataset.opening = "loading";
    const night = dark();
    let reveal;
    try {
      reveal = (night ? preparePond : prepareInk)(canvas, effects.signal);
    } catch (error) {
      console.warn("Opening effect unavailable", error);
    }
    const loaded = document.readyState === "complete" ? Promise.resolve() :
      new Promise(resolve => window.addEventListener("load", resolve, { once: true }));
    await Promise.all([scene, loaded]);
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (signal.aborted) return;
    timer = setTimeout(stop, 1120);
    if (reveal) {
      if (!night) motion.classList.add("ink-ready");
      reveal();
    }
    body.dataset.opening = "revealing";
    body.dispatchEvent(new Event("scene-ready"));
  }

  function mountPage() {
    page = new AbortController();
    const { signal } = page;
    const body = document.body;
    const render = body.classList.contains("home") ? landscape : editions;
    const scene = Promise.resolve().then(() => !signal.aborted && render(signal))
      .catch(error => console.error("Could not draw the background", error));
    if (body.dataset.opening === "waiting") openPage(body, scene, signal);
    if ($("[data-journey]")) journey(signal);
    if ($("#inquiry")) mountContact(signal);
    mountScroll(signal);
  }
  document.addEventListener("astro:after-swap", mountPage);
  mountPage();

  function mountContact(signal) {
    const callingCode = new URL("/calling-code.js", window.location.origin).href;
    import(/* @vite-ignore */ callingCode).then(({ default: mount }) => {
      if (!signal.aborted) mount(signal);
    });
    const target = $("#verify");
    const token = $("#turnstileToken");
    if (!target?.dataset.sitekey) return;
    function render() {
      if (signal.aborted) return;
      const widget = window.turnstile.render(target, {
        sitekey: target.dataset.sitekey,
        action: "contact",
        callback: (value) => { token.value = value; },
      });
      signal.addEventListener("abort", () => window.turnstile.remove(widget));
    }
    if (window.turnstile) window.turnstile.ready(render);
    else {
      let script = document.querySelector("#turnstile-api");
      if (!script) {
        script = document.createElement("script");
        script.id = "turnstile-api";
        script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        document.head.append(script);
      }
      script.addEventListener("load", render, { once: true, signal });
    }
  }

  function mountScroll(signal) {
    // Scenic layers move only in response to scroll. CSS handles the small ambient details.
    const air = $(".air");
    for (let i = 0; i < 12; i++) {
      const piece = document.createElement("i");
      piece.style.cssText =
        "--left:" +
        (i % 2 ? 96 - ((i * 7) % 10) : (i * 7) % 11) +
        "%;--top:" +
        ((i * 41) % 99) +
        "%;--period:" +
        (11 + (i % 5) * 3) +
        "s;--delay:-" +
        i * 3 +
        "s;--tilt:" +
        i * 43 +
        "deg";
      air.append(piece);
    }
    const layers = all("[data-depth]"),
      intro = $(".copy"),
      explore = $(".hero .explore, .identity .explore"),
      pathway = $(".worklist");
    const workHeadings = pathway ? [...pathway.querySelectorAll("article h3")] : [];
    let workCheckpoints = [];
    if (pathway) {
      const line = $(".selection .trackline");
      workCheckpoints = workHeadings.map(() => {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "-12 -12 24 24");
        svg.setAttribute("aria-hidden", "true");
        svg.classList.add("work-checkpoint");
        const mark = createCheckpoint();
        svg.append(mark);
        line.append(svg);
        return { svg, mark };
      });
      signal.addEventListener("abort", () => workCheckpoints.forEach(({ svg }) => svg.remove()), { once: true });
    }
    const steps = all("[data-step]"),
      links = all(".contents a,.experience-section-nav a").map((a) => [
        a,
        document.getElementById(a.hash.slice(1)),
      ]);
    const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
    let queued = false, frame = 0;
    function update() {
      queued = false;
      const y = Math.max(0, scrollY),
        vh = innerHeight;
      const percent = y / Math.max(1, root.scrollHeight - vh);
      const staticPage = still();
      const progress = pathway?.getBoundingClientRect();
      const transforms = layers.map((el) => {
        const r = el.parentElement.getBoundingClientRect();
        return staticPage
          ? 0
          : (clamp((vh - r.top) / (r.height + vh)) - 0.5) *
              Number(el.dataset.depth) *
              (innerWidth < 700 ? 0.62 : 1);
      });
      const states = steps.map((el) => el.getBoundingClientRect().top < vh * 0.61);
      const current = links.filter(([, el]) => el && el.getBoundingClientRect().top < vh * 0.36).pop();
      root.style.setProperty("--read", clamp(percent));
      root.style.setProperty("--shift", staticPage ? "0px" : -percent * 128 + "px");
      mast.classList.toggle("scrolled", y > 38);
      explore?.classList.toggle("is-hidden", y > 60);
      if (intro) {
        intro.style.transform = staticPage ? "none" : "translateY(" + Math.min(vh, y) * 0.235 + "px)";
        intro.style.opacity = staticPage ? 1 : clamp(1 - (y / vh - 0.14) * 3);
      }
      layers.forEach((el, i) => el.style.setProperty("--drift", transforms[i].toFixed(1) + "px"));
      if (pathway) {
        const amount = clamp((vh * 0.54 - progress.top) / progress.height);
        pathway.closest(".selection").style.setProperty("--path", amount);
        workCheckpoints.forEach(({ svg, mark }, index) => {
          const heading = workHeadings[index].getBoundingClientRect();
          const position = clamp((heading.top + heading.height / 2 - progress.top) / progress.height);
          svg.style.top = position * 100 + "%";
          mark.classList.toggle("passed", staticPage || amount >= position);
        });
      }
      steps.forEach((el, i) => el.classList.toggle("passed", states[i]));
      links.forEach(([a]) => {
        if (current?.[0] === a) a.setAttribute("aria-current", "location");
        else a.removeAttribute("aria-current");
      });
    }
    const queue = () => {
      if (!signal.aborted && !queued) {
        queued = true;
        frame = requestAnimationFrame(update);
      }
    };
    window.addEventListener("scroll", queue, { passive: true, signal });
    window.addEventListener("resize", queue, { signal });
    window.addEventListener("pageshow", queue, { signal });
    window.addEventListener("movement", queue, { signal });
    document.addEventListener("toggle", queue, { capture: true, signal });
    signal.addEventListener("abort", () => cancelAnimationFrame(frame));
    document.fonts.ready.then(queue);
    update();
  }
})();
