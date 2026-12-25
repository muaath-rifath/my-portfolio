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

  // Trace smooth Marching Squares iso-contours.
  // With closeBoundary=true, pads an Infinity ring so all contours close cleanly along the viewport edges.
  // With closeBoundary=false, extracts only the interior advancing front (never stroking viewport borders).
  function traceContours(field, cols, rows, level, vw, vh, ox, oy, sxScale, syScale, closeBoundary) {
    const dx = vw / (cols - 1);
    const dy = vh / (rows - 1);
    const pCols = cols + 2;
    const pRows = rows + 2;
    const val = (i, j) =>
      i === 0 || i === pCols - 1 || j === 0 || j === pRows - 1
        ? Infinity
        : field[(j - 1) * cols + (i - 1)];
    const px = (i) => ox + Math.max(0, Math.min(cols - 1, i - 1)) * dx * sxScale;
    const py = (j) => oy + Math.max(0, Math.min(rows - 1, j - 1)) * dy * syScale;

    const pts = new Map();
    const adj = new Map();
    const link = (k1, x1, y1, k2, x2, y2) => {
      if (!pts.has(k1)) pts.set(k1, [x1, y1]);
      if (!pts.has(k2)) pts.set(k2, [x2, y2]);
      let a = adj.get(k1);
      if (a) a.push(k2);
      else adj.set(k1, [k2]);
      let b = adj.get(k2);
      if (b) b.push(k1);
      else adj.set(k2, [k1]);
    };
    const interp = (va, vb, a, b) => {
      if (!Number.isFinite(va)) return b;
      if (!Number.isFinite(vb)) return a;
      const denom = vb - va;
      const f = Math.abs(denom) < 1e-6 ? 0.5 : Math.max(0, Math.min(1, (level - va) / denom));
      return a + (b - a) * f;
    };

    const iMin = closeBoundary ? 0 : 1;
    const iMax = closeBoundary ? pCols - 2 : cols - 1;
    const jMin = closeBoundary ? 0 : 1;
    const jMax = closeBoundary ? pRows - 2 : rows - 1;
    const edgeTable = [
      null, [[3, 2]], [[2, 1]], [[3, 1]],
      [[0, 1]], null, [[0, 2]], [[0, 3]],
      [[0, 3]], [[0, 2]], null, [[0, 1]],
      [[3, 1]], [[2, 1]], [[3, 2]], null,
    ];

    for (let j = jMin; j <= jMax; j++) {
      const y0 = py(j), y1 = py(j + 1);
      for (let i = iMin; i <= iMax; i++) {
        const v0 = val(i, j);
        const v1 = val(i + 1, j);
        const v2 = val(i + 1, j + 1);
        const v3 = val(i, j + 1);
        const mask =
          (v0 <= level ? 8 : 0) |
          (v1 <= level ? 4 : 0) |
          (v2 <= level ? 2 : 0) |
          (v3 <= level ? 1 : 0);
        if (mask === 0 || mask === 15) continue;

        let pairs = edgeTable[mask];
        if (!pairs) {
          const avg =
            Number.isFinite(v0) && Number.isFinite(v1) && Number.isFinite(v2) && Number.isFinite(v3)
              ? (v0 + v1 + v2 + v3) * 0.25 <= level
              : false;
          pairs = mask === 5
            ? (avg ? [[0, 1], [3, 2]] : [[0, 3], [2, 1]])
            : (avg ? [[0, 3], [2, 1]] : [[0, 1], [3, 2]]);
        }

        const x0 = px(i), x1 = px(i + 1);
        const edgeInfo = (e) => {
          if (e === 0) return [(j * pCols + i) * 2, interp(v0, v1, x0, x1), y0];
          if (e === 1) return [(j * pCols + i + 1) * 2 + 1, x1, interp(v1, v2, y0, y1)];
          if (e === 2) return [((j + 1) * pCols + i) * 2, interp(v3, v2, x0, x1), y1];
          return [(j * pCols + i) * 2 + 1, x0, interp(v0, v3, y0, y1)];
        };
        for (const [ea, eb] of pairs) {
          const [k1, ax, ay] = edgeInfo(ea);
          const [k2, bx, by] = edgeInfo(eb);
          link(k1, ax, ay, k2, bx, by);
        }
      }
    }

    const popEdge = (u, v) => {
      const list = adj.get(u);
      const idx = list.indexOf(v);
      if (idx !== -1) list.splice(idx, 1);
    };
    const takeNext = (u) => {
      const list = adj.get(u);
      if (!list || !list.length) return undefined;
      const v = list.pop();
      popEdge(v, u);
      return v;
    };
    const formatChain = (keys, closed) => {
      let out = "";
      let lastX = NaN, lastY = NaN;
      for (const k of keys) {
        const [x, y] = pts.get(k);
        if (Math.abs(x - lastX) < 0.05 && Math.abs(y - lastY) < 0.05) continue;
        out += (out ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
        lastX = x;
        lastY = y;
      }
      if (!out) return "";
      return closed ? out + "Z" : out;
    };

    let d = "";
    if (!closeBoundary) {
      for (const start of adj.keys()) {
        while (adj.get(start).length === 1) {
          const chain = [start];
          let cur = start;
          while (true) {
            const nxt = takeNext(cur);
            if (nxt === undefined) break;
            chain.push(nxt);
            cur = nxt;
          }
          if (chain.length >= 2) d += formatChain(chain, false);
        }
      }
    }
    for (const start of adj.keys()) {
      while (adj.get(start).length) {
        const chain = [start];
        let cur = takeNext(start);
        while (cur !== undefined && cur !== start) {
          chain.push(cur);
          cur = takeNext(cur);
        }
        if (chain.length >= 3) d += formatChain(chain, true);
      }
    }
    return d;
  }

  // Smooth organic ink-wash reveal using Marching Squares on a low-res capillary arrival grid.
  function paperWash(x, y, rim, getBox) {
    const svgNS = "http://www.w3.org/2000/svg";
    const washOuter = document.createElementNS(svgNS, "path");
    washOuter.setAttribute("fill", "none");
    washOuter.setAttribute("stroke", "#071c1e");
    washOuter.setAttribute("stroke-opacity", "0.2");
    washOuter.setAttribute("stroke-linejoin", "round");
    washOuter.setAttribute("stroke-linecap", "round");
    const washMid = document.createElementNS(svgNS, "path");
    washMid.setAttribute("fill", "none");
    washMid.setAttribute("stroke", "#071c1e");
    washMid.setAttribute("stroke-opacity", "0.5");
    washMid.setAttribute("stroke-linejoin", "round");
    washMid.setAttribute("stroke-linecap", "round");
    const washEdge = document.createElementNS(svgNS, "path");
    washEdge.setAttribute("fill", "none");
    washEdge.setAttribute("stroke", "#071c1e");
    washEdge.setAttribute("stroke-opacity", "0.92");
    washEdge.setAttribute("stroke-linejoin", "round");
    washEdge.setAttribute("stroke-linecap", "round");
    rim.append(washOuter, washMid, washEdge);

    const viewportWidth = innerWidth, viewportHeight = innerHeight;
    const maxDim = viewportWidth <= 760 ? 78 : 112;
    const ratio = maxDim / Math.max(viewportWidth, viewportHeight);
    const cols = Math.max(24, Math.ceil(viewportWidth * ratio)) + 1;
    const rows = Math.max(24, Math.ceil(viewportHeight * ratio)) + 1;
    const dx = viewportWidth / (cols - 1);
    const dy = viewportHeight / (rows - 1);
    const count = cols * rows;
    const size = Math.min(viewportWidth, viewportHeight);
    const grain = new Float32Array(count);
    for (const span of [size / 4.5, size / 11, size / 26]) {
      const gxCount = Math.ceil(viewportWidth / span) + 2;
      const gyCount = Math.ceil(viewportHeight / span) + 2;
      const grid = Float32Array.from({ length: gxCount * gyCount }, () => Math.random() - 0.5);
      for (let j = 0; j < rows; j++) {
        const py = (j * dy) / span;
        const j0 = Math.floor(py), v = py - j0;
        const sv = v * v * (3 - 2 * v);
        for (let i = 0; i < cols; i++) {
          const px = (i * dx) / span;
          const i0 = Math.floor(px), u = px - i0;
          const su = u * u * (3 - 2 * u);
          const k = j0 * gxCount + i0;
          grain[j * cols + i] +=
            span *
            0.52 *
            ((1 - sv) * ((1 - su) * grid[k] + su * grid[k + 1]) +
              sv * ((1 - su) * grid[k + gxCount] + su * grid[k + gxCount + 1]));
        }
      }
    }

    const arrival = new Float64Array(count).fill(Infinity);
    const cost = Float32Array.from(grain, (g) => Math.exp((11 * g) / size + Math.random() * 0.16));
    const sx = Math.max(0, Math.min(cols - 1, Math.round(x / dx)));
    const sy = Math.max(0, Math.min(rows - 1, Math.round(y / dy)));
    const source = sy * cols + sx;
    arrival[source] = 0;
    const heapD = [0], heapI = [source];
    const stepH = dx, stepV = dy, stepD = Math.hypot(dx, dy);
    while (heapI.length) {
      const d = heapD[0], k = heapI[0];
      const lastD = heapD.pop(), lastI = heapI.pop();
      if (heapI.length) {
        heapD[0] = lastD;
        heapI[0] = lastI;
        let p = 0;
        while (true) {
          const l = p * 2 + 1, r = l + 1;
          let m = p;
          if (l < heapI.length && heapD[l] < heapD[m]) m = l;
          if (r < heapI.length && heapD[r] < heapD[m]) m = r;
          if (m === p) break;
          [heapD[p], heapD[m]] = [heapD[m], heapD[p]];
          [heapI[p], heapI[m]] = [heapI[m], heapI[p]];
          p = m;
        }
      }
      if (d > arrival[k]) continue;
      const cx = k % cols, cy = (k - cx) / cols;
      for (let oy = -1; oy <= 1; oy++) {
        const ny = cy + oy;
        if (ny < 0 || ny >= rows) continue;
        for (let ox = -1; ox <= 1; ox++) {
          if (!ox && !oy) continue;
          const nx = cx + ox;
          if (nx < 0 || nx >= cols) continue;
          const nk = ny * cols + nx;
          const step = ox && oy ? stepD : ox ? stepH : stepV;
          const nd = d + step * cost[nk];
          if (nd < arrival[nk]) {
            arrival[nk] = nd;
            let c = heapI.length;
            heapD.push(nd);
            heapI.push(nk);
            while (c > 0) {
              const p = (c - 1) >> 1;
              if (heapD[p] <= heapD[c]) break;
              [heapD[p], heapD[c]] = [heapD[c], heapD[p]];
              [heapI[p], heapI[c]] = [heapI[c], heapI[p]];
              c = p;
            }
          }
        }
      }
    }
    let maxArrival = 0;
    for (let i = 0; i < count; i++) if (arrival[i] > maxArrival) maxArrival = arrival[i];
    root.style.setProperty("--wash-clip", "circle(0px at " + x + "px " + y + "px)");

    return (t) => {
      const [ox, oy, rw, rh] = getBox();
      if (t <= 0) {
        root.style.setProperty("--wash-clip", "circle(0px at " + (x + ox) + "px " + (y + oy) + "px)");
        for (const p of [washOuter, washMid, washEdge]) p.removeAttribute("d");
        return;
      }
      const level = (maxArrival + 1) * (t ** 1.06);
      const sxScale = rw / viewportWidth;
      const syScale = rh / viewportHeight;
      const clipPath = traceContours(arrival, cols, rows, level, viewportWidth, viewportHeight, ox, oy, sxScale, syScale, true);
      root.style.setProperty("--wash-clip", clipPath ? 'path(evenodd,"' + clipPath + '")' : "circle(0px at " + (x + ox) + "px " + (y + oy) + "px)");

      const edgePath = traceContours(arrival, cols, rows, level, viewportWidth, viewportHeight, 0, 0, 1, 1, false);
      const widthScale = Math.min(1, t * 7) * (1 - Math.max(0, (t - 0.88) / 0.12));
      if (edgePath && widthScale > 0.02) {
        washOuter.setAttribute("d", edgePath);
        washMid.setAttribute("d", edgePath);
        washEdge.setAttribute("d", edgePath);
        washOuter.setAttribute("stroke-width", (22 * widthScale).toFixed(2));
        washMid.setAttribute("stroke-width", (12 * widthScale).toFixed(2));
        washEdge.setAttribute("stroke-width", (5.5 * widthScale).toFixed(2));
      } else {
        for (const p of [washOuter, washMid, washEdge]) p.removeAttribute("d");
      }
    };
  }

  // Draw the burn above both snapshots so the old page cannot clip the glow.
  async function reveal(mode) {
    const rect = theme.getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    const burning = !dark();
    const rimName = burning ? "burn-rim" : "ink-rim";
    const viewportWidth = innerWidth, viewportHeight = innerHeight;
    const reach = Math.hypot(Math.max(x, viewportWidth - x), Math.max(y, viewportHeight - y));
    // Use an SVG overlay for the rim so Chromium commits the rim and root clip-path
    // together on the same Blink/cc frame instead of racing a GPU canvas texture ahead.
    const svgNS = "http://www.w3.org/2000/svg";
    const rim = document.createElementNS(svgNS, "svg");
    rim.setAttribute("aria-hidden", "true");
    rim.setAttribute("class", "ink-rim");
    rim.setAttribute("viewBox", "0 0 " + viewportWidth + " " + viewportHeight);
    rim.setAttribute("preserveAspectRatio", "none");
    rim.style.viewTransitionName = rimName;
    rim.style.width = viewportWidth + "px";
    rim.style.height = viewportHeight + "px";

    let boxOffsetX = 0, boxOffsetY = 0, rootWidth = viewportWidth, rootHeight = viewportHeight;
    const getBox = () => [boxOffsetX, boxOffsetY, rootWidth, rootHeight];

    const rays = Array.from({ length: 240 }, (_, i) => {
      const a = (i * Math.PI) / 120;
      return { a, dx: Math.cos(a), dy: Math.sin(a), grit: Math.random() };
    });
    const lead = 3.5;
    const flamePts = new Array(rays.length);
    const grown = new Array(rays.length);

    let clipEl = null;
    const burnLayers = [];
    if (burning) {
      root.style.setProperty("--burn-clip", "circle(0px at " + x + "px " + y + "px)");
      const defs = document.createElementNS(svgNS, "defs");
      const cp = document.createElementNS(svgNS, "clipPath");
      cp.id = "burn-rim-inside";
      clipEl = document.createElementNS(svgNS, "path");
      cp.append(clipEl);
      defs.append(cp);
      const wrap = document.createElementNS(svgNS, "g");
      wrap.setAttribute("fill", "none");
      wrap.setAttribute("stroke-linejoin", "round");
      wrap.setAttribute("stroke-linecap", "round");
      const inner = document.createElementNS(svgNS, "g");
      inner.setAttribute("clip-path", "url(#burn-rim-inside)");
      wrap.append(inner);
      const addBand = (parent, w, color, opacity) => {
        const p = document.createElementNS(svgNS, "path");
        p.setAttribute("stroke", color);
        if (opacity !== undefined) p.setAttribute("stroke-opacity", String(opacity));
        parent.append(p);
        burnLayers.push([p, w]);
      };
      // Keep the char entirely on the revealed side of the flame.
      addBand(inner, 26, "#502612");
      addBand(inner, 20, "#1b100d");
      // Opaque char sits on the cut; layered strokes give the glow cleanly in SVG.
      addBand(wrap, 9, "#1b100d");
      addBand(wrap, 5, "#3a160c");
      addBand(wrap, 22, "#ff550c", 0.095);
      addBand(wrap, 14, "#ff600c", 0.22);
      addBand(wrap, 8, "#ff510b", 0.5);
      addBand(wrap, 4.2, "#ff460e");
      addBand(wrap, 2.4, "#ff9d3b", 0.53);
      addBand(wrap, 1.6, "#ffe59d");
      rim.append(defs, wrap);
    }

    const wash = burning ? null : paperWash(x, y, rim, getBox);
    function paint(t) {
      if (wash) return wash(t);
      const size = reach * 1.14 * t ** 1.18;
      const width = Math.min(1, size / 70);
      if (size <= 0.5) {
        clipEl.removeAttribute("d");
        for (const [p] of burnLayers) p.removeAttribute("d");
        root.style.setProperty("--burn-clip", "circle(0px at " + (x + boxOffsetX) + "px " + (y + boxOffsetY) + "px)");
        return;
      }
      for (let i = 0; i < rays.length; i++) {
        const { a, dx, dy, grit } = rays[i];
        const radius =
          size * (1 + 0.032 * Math.sin(7 * a + 2 * t) + 0.019 * Math.cos(17 * a - 3 * t)) +
          width * (5 * Math.sin(41 * a + 7 * t) + 3 * Math.cos(99 * a - 12 * t) + 6 * grit);
        flamePts[i] = (x + dx * radius).toFixed(1) + " " + (y + dy * radius).toFixed(1);
        const r = radius + lead;
        grown[i] = (x + boxOffsetX + dx * r).toFixed(1) + " " + (y + boxOffsetY + dy * r).toFixed(1);
      }
      const d = "M" + flamePts.join("L") + "Z";
      clipEl.setAttribute("d", d);
      for (const [p, baseW] of burnLayers) {
        p.setAttribute("d", d);
        p.setAttribute("stroke-width", (Math.max(0.1, baseW * width)).toFixed(2));
      }
      root.style.setProperty("--burn-clip", 'path("M' + grown.join("L") + 'Z")');
    }
    let transition;
    let applied = false;
    changing = true;
    try {
      root.classList.add("inking");
      root.classList.toggle("burning", burning);
      transition = document.startViewTransition(() => {
        apply(mode);
        applied = true;
        document.body.append(rim);
      });
      await transition.ready;
      const groupBox = (pseudo) => {
        const s = getComputedStyle(root, pseudo);
        const m = s.transform && s.transform !== "none" ? new DOMMatrix(s.transform) : null;
        return [m ? m.m41 : 0, m ? m.m42 : 0, parseFloat(s.width) || viewportWidth, parseFloat(s.height) || viewportHeight];
      };
      const [rx, ry, rw, rh] = groupBox("::view-transition-group(root)");
      const [ix, iy] = groupBox("::view-transition-group(" + rimName + ")");
      boxOffsetX = ix - rx;
      boxOffsetY = iy - ry;
      rootWidth = rw;
      rootHeight = rh;
      if (burning) root.style.setProperty("--burn-clip", "circle(0px at " + (x + boxOffsetX) + "px " + (y + boxOffsetY) + "px)");
      else root.style.setProperty("--wash-clip", "circle(0px at " + (x + boxOffsetX) + "px " + (y + boxOffsetY) + "px)");
      let start;
      let rafId = 0;
      const duration = burning ? 1320 : 1200;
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
      rim.remove();
      root.classList.remove("inking", "burning");
      root.style.removeProperty("--burn-clip");
      root.style.removeProperty("--wash-clip");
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
    "/services": "M12 3 2 8l10 5 10-5z M2 12l10 5 10-5 M2 16l10 5 10-5",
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
  const modules = new Map();
  function preload(path) {
    if (!modules.has(path)) {
      const promise = import(path).then((mod) => {
        modules.set(path, mod);
        return mod;
      });
      modules.set(path, promise);
    }
    return modules.get(path);
  }
  mast.setAttribute(persist, "mast");
  document.addEventListener("astro:before-preparation", ({ to }) => {
    const path = new URL(to, location.href).pathname.replace(/\/$/, "") || "/";
    preload(path === "/" ? "./landscape.js" : "./editions.js");
  });
  document.addEventListener("astro:before-swap", ({ newDocument }) => {
    page.abort();
    menuState(false);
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

  function mountPage() {
    page = new AbortController();
    const { signal } = page;
    const load = (path) => {
      const entry = preload(path);
      if (entry && typeof entry.then !== "function") {
        if (!signal.aborted) entry.default(signal);
      } else {
        entry.then((mod) => {
          if (!signal.aborted) mod.default(signal);
        });
      }
    };
    load(document.body.classList.contains("home") ? "./landscape.js" : "./editions.js");
    if ($("[data-journey]")) load("./journey.js");
    if ($("#inquiry")) mountContact(signal);
    mountScroll(signal);
  }
  document.addEventListener("astro:after-swap", mountPage);
  mountPage();

  function mountContact(signal) {
    import("./calling-code.js").then(({ default: mount }) => {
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
    if (pathway) import("./journey.js").then(({ createCheckpoint }) => {
      if (signal.aborted) return;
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
      queue();
    });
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
