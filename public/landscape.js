// Decide WebGL vs 2D Canvas once per session so navigation never flips between modes.
let gpuMode = null;
let waterMapImage = null;

export default function mount(signal) {
  const hero = document.querySelector(".hero"),
    canvas = document.querySelector("canvas"),
    ctx = canvas.getContext("2d"),
    pref = matchMedia("(prefers-reduced-motion: reduce)");
  let w,
    h,
    mobile,
    t = 0,
    mx = 0,
    my = 0,
    x = 0,
    y = 0,
    paused = document.documentElement.classList.contains("still"),
    visible = true,
    last = 0,
    raf = 0,
    seed = 41;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
    { sin, cos, PI } = Math;
  function layer() {
    const l = document.createElement("canvas");
    l.width = canvas.width;
    l.height = canvas.height;
    let c = l.getContext("2d");
    c.scale(l.width / w, l.height / h);
    return l;
  }
  function show(l, dx = 0, dy = 0) {
    ctx.drawImage(l, dx, dy, w, h);
  }
  let hills, sky, birds;
  // Cache a small paper-grain tile instead of issuing tens of thousands of fillRect calls per load.
  function makeGrainPattern(targetCtx, count, darkInk, lightInk, maxW) {
    const size = 160;
    const tile = document.createElement("canvas");
    tile.width = tile.height = size;
    const g = tile.getContext("2d");
    for (let i = 0; i < count; i++) {
      g.fillStyle = rand() > 0.5 ? darkInk : lightInk;
      g.fillRect(rand() * size, rand() * size, rand() * maxW, 1);
    }
    return targetCtx.createPattern(tile, "repeat");
  }
  function setupWood() {
    sky = layer();
    let c = sky.getContext("2d");
    let gradient = c.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, "#f6ecd7");
    gradient.addColorStop(0.55, "#fff4dd");
    gradient.addColorStop(1, "#f0ae7d");
    c.fillStyle = gradient;
    c.fillRect(0, 0, w, h);
    const horizon = h - (mobile ? 200 : Math.min(h * 0.29, 320)),
      sun = mobile ? 0.71 : 0.775;
    c.fillStyle = "#db5330";
    c.beginPath();
    c.arc(w * sun, horizon, Math.min(w * 0.115, h * 0.114), 0, 7);
    c.fill();
    c.fillStyle = "#fff3d65c";
    for (let i = 0; i < 70; i++) {
      c.fillRect(rand() * w, horizon - 70 + rand() * 130, rand() * w * 0.13, rand() * 2);
    }
    const skyGrain = makeGrainPattern(c, 3600, "#3c1c0012", "#ffffff55", 1.8);
    if (skyGrain) {
      c.fillStyle = skyGrain;
      c.fillRect(0, 0, w, h);
    }
    let hillGrain = null;
    hills = ["#dc9775", "#b56f57", "#7e6252", "#46534a", "#283e36", "#142d28"].map((color, k) => {
      // Pre-compute hill ridge + pine trees so we only allocate/blit the painted band
      // instead of blitting 6 full-height canvases with mostly empty sky every frame.
      const cols = [];
      let minV = h;
      let noise = 0;
      for (let i = -30; i < w + 30; i++) {
        let u = i / w;
        noise = noise * 0.94 + rand() * 3 - 1.5;
        let v =
          horizon +
          24 +
          k * (mobile ? 24 : 30) +
          noise +
          sin(21 * u + k * 3) * 13 +
          cos(40 * u + k) * 4 +
          sin(8 * u - k) * 22 -
          Math.pow(Math.abs(u - 0.5) * 2, 2) * (mobile ? 44 : 122);
        v = Math.min(v, h - 76);
        let height = 0;
        if (k > 1 && rand() < 0.22) {
          height = (k - 1) * (2 + rand() * 6) * (1 + Math.abs(u - 0.5) * 2);
        }
        if (v - height < minV) minV = v - height;
        cols.push([i, v, height]);
      }
      const bandTop = Math.max(0, Math.floor(minV - 8));
      const bandH = Math.max(1, h - bandTop);
      const l = document.createElement("canvas");
      l.width = canvas.width;
      l.height = Math.ceil(bandH * (canvas.height / h));
      const b = l.getContext("2d");
      b.scale(l.width / w, l.height / bandH);
      b.fillStyle = color;
      for (const [i, v, height] of cols) {
        b.fillRect(i, v - bandTop, 1.2, h - v);
        if (height > 0) {
          for (let j = 0; j < height; j += 1.5) {
            let d = (0.05 + rand() * 0.14) * j;
            b.fillRect(i - d, v - bandTop - height + j, d * 2 + 1, 2);
          }
        }
      }
      if (!hillGrain) hillGrain = makeGrainPattern(b, 800, "#ffecd229", "#0c1e191c", 4);
      if (hillGrain) {
        b.globalCompositeOperation = "source-atop";
        b.fillStyle = hillGrain;
        b.fillRect(0, Math.max(0, h - 400 - bandTop), w, bandH);
        b.globalCompositeOperation = "source-over";
      }
      return { canvas: l, top: bandTop, height: bandH };
    });
    birds = Array.from({ length: 7 }, (_, i) => [rand() * 70 + i * 10, rand() * 45, 3 + rand() * 5]);
  }
  function leaf(c, X, Y, r, a, color) {
    c.save();
    c.translate(X, Y);
    c.rotate(a);
    c.scale(r, r);
    c.fillStyle = color;
    c.beginPath();
    for (let j = 0; j < 7; j++) {
      let u = (j - 3) * 0.71,
        sz = [0.43, 0.72, 0.92, 1.15, 0.92, 0.72, 0.43][j];
      for (let [offset, l] of [
        [-0.36, 0.32],
        [-0.23, 0.62],
        [-0.17, 0.5],
        [-0.1, 0.72],
        [0, 1],
        [0.12, 0.71],
        [0.17, 0.52],
        [0.25, 0.61],
        [0.36, 0.32],
      ]) {
        c.lineTo(sin(u + offset) * l * sz, -cos(u + offset) * l * sz);
      }
    }
    c.closePath();
    c.fill();
    c.strokeStyle = "#6f1e1566";
    c.lineWidth = 0.033;
    c.beginPath();
    c.moveTo(-0.07, 0.58);
    c.lineTo(0, 0);
    for (let j = -2; j <= 2; j++) {
      c.moveTo(0, 0);
      c.lineTo(0.65 * sin(j * 0.71), -0.65 * cos(j * 0.71));
    }
    c.stroke();
    c.restore();
  }
  const inks = ["#d76526", "#a8361b", "#e09537", "#c34620", "#943c28"];
  const leafSprites = new Map();
  function getLeafSprite(color) {
    let sprite = leafSprites.get(color);
    if (!sprite) {
      sprite = document.createElement("canvas");
      sprite.width = sprite.height = 64;
      leaf(sprite.getContext("2d"), 32, 32, 24, 0, color);
      leafSprites.set(color, sprite);
    }
    return sprite;
  }
  let leaves = [],
    mist = [],
    gust = [],
    safe = [],
    ridge = 0,
    scrollDepth = 0;
  function prepareWind() {
    ridge = h - (mobile ? 200 : Math.min(h * 0.29, 320));
    const origin = hero.getBoundingClientRect();
    safe = [...hero.querySelectorAll("h1,.intro,.actions,.explore"), document.querySelector("header")].map(
      (el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const b = range.getBoundingClientRect();
        return [b.left, b.top - origin.top, b.right, b.bottom - origin.top];
      },
    );
    leaves = Array.from({ length: mobile ? 21 : 34 }, (_, i) => ({
      u: (i * 0.618 + rand() * 0.07) % 1,
      v: (i * 0.291 + rand() * 0.14) % 1,
      depth: rand(),
      phase: rand() * 6.28,
      color: inks[i % inks.length],
    }));
    mist = Array.from({ length: 16 }, () => [rand(), rand(), rand(), rand()]);
    gust = [];
  }
  function clearance(X, Y) {
    let opacity = 1;
    for (const [a, b, c, d] of safe) {
      const gap = Math.max(a - X, X - c, b - Y, Y - d) - 8;
      opacity = Math.min(opacity, Math.max(0.055, Math.min(1, gap / 32 + 0.065)));
    }
    return opacity;
  }
  function flutter(X, Y, r, phase, color, opacity) {
    ctx.save();
    ctx.translate(X, Y);
    ctx.rotate(phase * 0.57 + 0.67 * sin(phase));
    ctx.scale(0.27 + 0.73 * Math.abs(cos(phase * 0.82)), 1);
    ctx.globalAlpha = opacity * clearance(X, Y);
    const drawSize = r * (64 / 24);
    ctx.drawImage(getLeafSprite(color), -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
    ctx.restore();
  }
  function drawWood() {
    // sky is fully opaque and covers the entire canvas.
    show(sky);
    for (const [u, v, q, p] of mist) {
      let len = w * (0.05 + 0.16 * q),
        X = ((u + t * (0.009 + 0.009 * p)) % 1) * (w + len) - len;
      let Y = ridge - (0.015 + 0.085 * v) * h + 3 * sin(t * 0.38 + q * 8);
      ctx.fillStyle = "rgba(255,243,214," + (0.25 + p * 0.35) + ")";
      ctx.beginPath();
      ctx.ellipse(X + len * 0.5, Y, len * 0.5, 1 + q * 2, 0, 0, 7);
      ctx.fill();
    }
    const breeze = sin(t * 0.47) * 0.22 + sin(t * 0.21) * 0.15;
    hills.forEach((layerData, i) => {
      const dx = (i + 1) * (x * 7 + breeze * 1.35),
        dy = (i + 1) * (y * 2.5 - scrollDepth * 11);
      const syScale = (h + 34 + scrollDepth * 50) / h;
      // Extend the painted edges so the parallax cannot expose the sky beneath the forest.
      ctx.drawImage(
        layerData.canvas,
        dx - 28,
        layerData.top * syScale + dy - 5,
        w + 56,
        layerData.height * syScale + 34,
      );
    });
    ctx.strokeStyle = "#293329";
    ctx.lineWidth = mobile ? 1.45 : 1.85;
    ctx.lineCap = "round";
    for (let [a, b, s] of birds) {
      const speed = mobile ? 14 : 25;
      let X = ((w * 0.14 + t * speed + 160) % (w + 340)) - 160 + a * (mobile ? 0.63 : 1);
      let Y = ridge - (mobile ? 54 : 65) - b + sin(t * 0.88 + a * 0.015) * 12 + sin(t * 0.38) * 13;
      let flap = sin(4.8 * t + a) * s * 0.8;
      ctx.globalAlpha = clearance(X, Y);
      ctx.beginPath();
      ctx.moveTo(X - s, Y - flap);
      ctx.quadraticCurveTo(X - s * 0.35, Y - 3, X, Y + 2);
      ctx.quadraticCurveTo(X + s * 0.35, Y - 3, X + s, Y - flap);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const { u, v, depth, phase, color } of leaves) {
      const f = phase + t * (1.05 + depth * 0.75);
      let X = ((u + t * (0.008 + 0.014 * depth)) % 1) * (w + 110) - 55 + sin(f) * 32 + x * depth * 55;
      let Y = ((v + t * (0.043 + 0.039 * depth)) % 1) * (h + 80) - 40 + cos(f * 2) * 6;
      let r = (mobile ? 5 : 6) + depth * (mobile ? 9 : 14);
      flutter(X, Y, r, f * 1.44, color, 0.47 + depth * 0.51);
    }
    gust = gust.filter((g) => t - g.start < 2.9);
    for (const g of gust) {
      const age = t - g.start,
        z = 1 - Math.exp(-age * 1.85);
      const X = g.X + g.speed * z + 18 * sin(4 * age + g.phase);
      const Y = g.Y - g.lift * z + 45 * age * age;
      flutter(X, Y, g.size, age * 5 + g.phase, g.color, Math.min(1, age * 8, (2.9 - age) * 2));
    }
  }
  hero.addEventListener("pointerdown", (e) => {
    if (dark || paused || e.button !== 0 || e.target.closest("a,button")) return;
    const X = e.clientX,
      Y = e.clientY - hero.getBoundingClientRect().top;
    for (let i = 0; i < 12; i++) {
      gust.push({
        X,
        Y,
        start: t,
        speed: (X > w / 2 ? -1 : 1) * (rand() * 310 - 65),
        lift: 60 + rand() * 200,
        size: 6 + rand() * 11,
        phase: rand() * 6,
        color: inks[i % inks.length],
      });
    }
    gust = gust.slice(-48);
  });

  let water,
    lights,
    rings = [];
  const c = ctx;
  function riverbed(b) {
    const unit = Math.min(w / 1024, h / 640);
    const forms = mobile
      ? [
          [0.02, 0.15, 83],
          [0.14, 0.134, 45],
          [0.98, 0.26, 70],
          [0.03, 0.77, 73],
          [0.94, 0.9, 94],
          [0.79, 0.93, 42],
        ]
      : [
          [0.014, 0.198, 64],
          [0.086, 0.184, 35],
          [0.968, 0.155, 70],
          [0.892, 0.185, 31],
          [0.006, 0.59, 48],
          [0.025, 0.862, 68],
          [0.099, 0.892, 44],
          [0.932, 0.896, 65],
          [0.994, 0.785, 57],
        ];
    for (const [u, v, s] of forms) {
      const r = s * unit;
      b.save();
      b.translate(u * w, v * h);
      b.rotate(1.4 * rand() - 0.7);
      b.scale(1, 0.77 + rand() * 0.18);
      b.fillStyle = "#00101685";
      b.beginPath();
      b.ellipse(0, 9, r * 1.09, r, 0, 0, 7);
      b.fill();
      const g = b.createRadialGradient(-r * 0.29, -r * 0.4, 0, 0, 0, r);
      g.addColorStop(0, "#546a70");
      g.addColorStop(0.45, "#374e57");
      g.addColorStop(0.88, "#1b333f");
      g.addColorStop(1, "#102530");
      b.fillStyle = g;
      b.beginPath();
      b.arc(0, 0, r, 0, 7);
      b.fill();
      b.clip();
      for (let n = 0; n < r * r * 0.6; n++) {
        b.fillStyle = n % 2 ? "#cee1c919" : "#05131f22";
        b.fillRect((rand() * 2 - 1) * r, (rand() * 2 - 1) * r, rand() * 2, 1);
      }
      b.restore();
    }
  }
  function floatPads() {
    const pads = mobile
      ? [
          [0.155, 0.685, 58, 0.55],
          [0.07, 0.728, 31, 0.2],
          [0.86, 0.76, 62, 2.3],
          [0.94, 0.696, 29, 4.1],
          [0.19, 0.88, 40, 5],
        ]
      : [
          [0.137, 0.327, 43, 0.45],
          [0.096, 0.393, 25, 1.1],
          [0.862, 0.308, 49, 2.6],
          [0.906, 0.248, 24, 3.6],
          [0.738, 0.795, 47, 4.42],
          [0.679, 0.839, 23, 3.7],
          [0.166, 0.73, 32, 5.1],
        ];
    const unit = Math.min(w / 1024, h / 640);
    for (const [u, v, s, a] of pads) {
      const r = s * unit;
      c.save();
      c.translate(u * w + 3 * sin(0.48 * t + a), v * h + 3 * cos(0.64 * t + a));
      c.rotate(a + 0.048 * sin(t * 0.38 + a));
      c.scale(r, r * 0.92);
      c.beginPath();
      c.moveTo(0, 0);
      c.arc(0, 0, 1, 0.21, 2 * PI - 0.21);
      c.closePath();
      c.save();
      c.shadowColor = "#001b1ce0";
      c.shadowOffsetY = 6 * unit;
      c.shadowBlur = 7 * unit;
      let g = c.createLinearGradient(
        -cos(a) * 0.7 - sin(a),
        sin(a) * 0.7 - cos(a),
        cos(a) * 0.7 + sin(a),
        -sin(a) * 0.7 + cos(a),
      );
      g.addColorStop(0, "#88ad62");
      g.addColorStop(0.48, "#417e50");
      g.addColorStop(1, "#1a5546");
      c.fillStyle = g;
      c.fill();
      c.restore();
      c.clip();
      c.lineWidth = 0.013;
      c.strokeStyle = "#d4e59542";
      for (let j = 0; j < 13; j++) {
        let f = (j * 2 * PI) / 13;
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(0.62 * cos(f + 0.12), 0.62 * sin(f + 0.12), cos(f), sin(f));
        c.stroke();
      }
      c.fillStyle = "#efffdd88";
      c.beginPath();
      c.arc(-0.24, 0.39, 0.052, 0, 7);
      c.fill();
      c.restore();
    }
  }

  function setupPond() {
    prepareSurface();
    water = layer();
    let a = water.getContext("2d"),
      g = a.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.52);
    g.addColorStop(0, "#0b5056");
    g.addColorStop(0.48, "#093643");
    g.addColorStop(1, "#04141e");
    a.fillStyle = g;
    a.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      let X = rand() * w,
        Y = rand() * h,
        r = 20 + rand() * 175,
        f = a.createRadialGradient(X, Y, 0, X, Y, r);
      f.addColorStop(0, rand() > 0.49 ? "#71d6bf11" : "#02172943");
      f.addColorStop(1, "#00303400");
      a.fillStyle = f;
      a.fillRect(X - r, Y - r, r * 2, r * 2);
    }
    riverbed(a);
    for (let i = 0; i < (w * h) / 9; i++) {
      a.fillStyle = rand() < 0.5 ? "#e0fddf16" : "#00131538";
      a.fillRect(rand() * w, rand() * h, 1, 1);
    }
    lights = Array.from({ length: 140 }, () => [rand() * w, rand() * h, rand() * 8, rand() * 2]);
  }
  function paint(d, color) {
    c.fillStyle = color;
    c.fill(new Path2D(d));
  }
  function fish(X, Y, angle, scale, phase, pattern, turn) {
    c.save();
    c.translate(X, Y);
    c.rotate(angle);
    c.scale(scale, scale);
    // Bend the outline and markings with a wave travelling from head to tail.
    const bend = (q) => {
      const u = Math.max(0, (q + 64) / 137);
      return u * u * (21 * sin(phase - 4.5 * u) + turn * 90);
    };
    const curve = (d) => d.replace(/(-?\d+) (-?\d+)/g, (_, q, v) => q + " " + (+v + bend(+q)));
    const body = curve("M-72 0C-71 -23 -29 -32 7 -20Q45 -7 73 -4L73 4Q40 7 8 20C-32 32 -71 22 -72 0Z");
    c.save();
    c.translate(8, 14);
    paint(body, "#000c1470");
    c.restore();
    c.save();
    c.translate(65, bend(65));
    c.rotate(Math.atan2(bend(70) - bend(60), 10) * 0.75);
    paint("M0 0Q20-17 49-21Q35-4 24 0Q38 6 49 22Q17 18 0 0", "#fff1cbac");
    for (let side of [-1, 1])
      for (let j = 0; j < 4; j++)
        paint("M0 0L40 " + side * (10 + j * 3) + "L33 " + side * (10 + j * 3) + "Z", "#fff5dd99");
    c.restore();
    for (let side of [-1, 1]) {
      c.save();
      c.scale(1, side);
      c.translate(-31, 14);
      c.rotate(0.23 * sin(phase + side * 0.4));
      c.scale(1, 0.86 + 0.15 * cos(phase + side * 0.3));
      paint("M0 0Q-10 20 29 33Q28 13 9 0", "#ffeac7b5");
      for (let j = 1; j < 6; j++) paint("M0 0Q4 15 " + j * 5 + " 29L" + (j * 5 - 2) + " 27Z", "#fff8df77");
      c.restore();
    }
    paint(body, "#ffeed4");
    c.clip(new Path2D(body));
    let red = pattern === 1 ? "#efa73d" : "#f45325";
    paint(curve("M-75 -10Q-62 -23 -46 -14T-28 -7Q-22 8 -40 7Q-44 18 -57 16T-76 10Z"), red);
    paint(curve("M-21 -26Q-25 -10 -11 -9Q-18 6 -2 8Q9 7 13 -4Q30 -6 20 -27Z"), red);
    paint(curve("M12 23Q6 10 17 6T42 9L52 18ZM46 -13Q45 0 54 3T66 -7Z"), red);
    if (pattern === 2) paint(curve("M-36 25Q-32 2 -16 5T-7 22ZM20 -15Q22 4 34 0T48 -15Z"), "#213237");
    paint(curve("M-19 0Q14 -8 41 2Q19 0 -18 5"), "#fff5e388");
    const shade = c.createLinearGradient(0, -23, 0, 23);
    shade.addColorStop(0, "#003d4c58");
    shade.addColorStop(0.42, "#fff6ca10");
    shade.addColorStop(1, "#002d4982");
    c.fillStyle = shade;
    c.fillRect(-75, -45, 151, 90);
    for (let i of [-1, 1]) {
      c.fillStyle = "#272d2f";
      c.beginPath();
      c.arc(-55, i * 17, 2.8, 0, 7);
      c.fill();
    }
    c.restore();
  }
  // A small light map keeps the moving reflections independent of display resolution.
  let surface,
    pixels,
    lightTime = -1;
  function prepareSurface() {
    const plane = document.createElement("canvas");
    const ratio = Math.min(0.36, Math.sqrt(76000 / (w * h)));
    plane.width = Math.ceil(w * ratio);
    plane.height = Math.ceil(h * ratio);
    surface = plane.getContext("2d");
    pixels = surface.createImageData(plane.width, plane.height);
    lightTime = -1;
  }
  function shimmer() {
    const { width: cols, height: rows, data } = pixels;
    if (t - lightTime > 0.05) {
      lightTime = t;
      const unit = mobile ? 38 : 59;
      for (let j = 0; j < rows; j++) {
        const v = (j * h) / rows / unit,
          drift = sin(v * 0.91 + t * 0.41),
          swell = cos(v * 1.47 - t * 0.27);
        for (let i = 0; i < cols; i++) {
          const u = (i * w) / cols / unit;
          const a = u + 0.63 * drift + 0.28 * sin(1.76 * u + v + t * 0.47);
          const b = v + 0.59 * cos(u * 0.93 - t * 0.32) + 0.34 * sin(2 * v - u + t * 0.53);
          const wave =
            sin(a * 2.85 + b + t * 0.47) +
            cos(b * 3.6 - a * 0.73 - t * 0.49) +
            0.55 * sin(4 * a - 2 * b + swell);
          const gleam = 1 / (1 + wave * wave * 49);
          const light =
            (0.6 + 0.4 * sin(a * 0.65 + b * 0.84 + t * 0.28)) * (0.42 + 0.58 * Math.abs((i * 2) / cols - 1));
          const k = (j * cols + i) * 4;
          data[k] = 100;
          data[k + 1] = 220;
          data[k + 2] = 215;
          data[k + 3] = (6 + 21 * gleam + 3 * wave) * light;
        }
      }
      surface.putImageData(pixels, 0, 0);
    }
    c.drawImage(surface.canvas, 0, 0, w, h);
  }
  const school = [
    [0.4, 1.2, 0, 0.113, 0.02],
    [0.95, 0.78, 1, 0.102, -0.06],
    [2.89, 1.06, 2, 0.126, 0.03],
    [3.62, 0.87, 0, 0.115, -0.09],
    [5.18, 0.73, 2, 0.094, 0.01],
  ];
  function position(koi, time) {
    const [offset, , , rate, lane] = koi;
    const u =
      offset + time * 0.113 + 0.075 * sin(rate * 5 * time + offset * 5) + 0.019 * sin(time * 1.14 + offset);
    const radius = 0.99 + lane + 0.045 * sin(3 * u + offset * 4) + 0.017 * cos(5 * u + offset);
    return [
      w * (0.5 + (mobile ? 0.399 : 0.386) * radius * cos(u)) + x * 12,
      h * (0.51 + 0.36 * radius * sin(u)) + y * 10 - scrollDepth * (28 + offset * 9),
    ];
  }
  function strokeArc(X, Y, r, start, end, alpha, width) {
    c.beginPath();
    c.arc(X, Y, r, start, end);
    c.strokeStyle = "rgba(172,235,225," + alpha + ")";
    c.lineWidth = width;
    c.stroke();
  }
  function wake(koi, s) {
    const [offset] = koi;
    // The wake follows positions the tail has already passed.
    for (let j = 0; j < 5; j++) {
      let age = ((t + offset * 3) % 0.52) + j * 0.52,
        when = t - age;
      let [X, Y] = position(koi, when),
        [U, V] = position(koi, when - 0.08);
      let a = Math.atan2(V - Y, U - X),
        r = (9 + age * 26) * s;
      X += cos(a) * 85 * s;
      Y += sin(a) * 85 * s;
      let alpha = 0.18 * sin((PI * age) / 2.6) * clearance(X, Y);
      strokeArc(X, Y, r, a - 1.9, a + 1.9, alpha, 1.15);
      strokeArc(X, Y, r + 2, a - 0.76, a + 0.76, alpha * 0.56, 0.74);
    }
  }
  // Only Pond needs the extra rendering surface. The original canvas stays underneath.
  let gpu = null;
  function useCanvas() {
    gpuMode = "canvas";
    const previous = gpu;
    gpu = null;
    previous?.dispose();
    if (dark) drawPond();
  }
  function prepareGPU() {
    if (gpuMode === "canvas") return;
    if (
      gpuMode === null &&
      (navigator.connection?.saveData || navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2)
    ) {
      gpuMode = "canvas";
      return;
    }
    try {
      if (gpu?.isLost()) {
        gpu.dispose();
        gpu = null;
      }
      gpu ??= buildWater();
      gpu.resize();
      gpuMode = "webgl";
    } catch (error) {
      console.info("Pond is using Canvas.", error.message);
      useCanvas();
    }
  }
  function buildWater() {
    const view = document.createElement("canvas");
    view.setAttribute("aria-hidden", "true");
    const gl = view.getContext("webgl2", {
      alpha: false,
      depth: false,
      antialias: false,
      powerPreference: "low-power",
      failIfMajorPerformanceCaveat: true,
      preserveDrawingBuffer: true,
    });
    if (!gl) throw Error("WebGL 2 unavailable");
    let uploadCurrents = null;
    const onContextLost = (e) => {
      e.preventDefault();
    };
    const onContextRestored = () => {
      if (!signal.aborted && dark) {
        lastDark = null;
        resize();
      }
    };
    function dispose() {
      view.removeEventListener("webglcontextlost", onContextLost);
      view.removeEventListener("webglcontextrestored", onContextRestored);
      if (uploadCurrents) waterMapImage?.removeEventListener("load", uploadCurrents);
      view.remove();
      if (!gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
    try {
      if (!gl.getExtension("EXT_color_buffer_float")) throw Error("Float rendering unavailable");
      const vert = `#version 300 es
 out vec2 uv;
 void main(){
   vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
   uv=vec2(p.x,1.-p.y);
   gl_Position=vec4(p*2.-1.,0.,1.);
 }`;
      function program(source, names) {
        const p = gl.createProgram();
        for (const [type, code] of [
          [gl.VERTEX_SHADER, vert],
          [gl.FRAGMENT_SHADER, source],
        ]) {
          const shader = gl.createShader(type);
          gl.shaderSource(shader, code);
          gl.compileShader(shader);
          if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
          gl.attachShader(p, shader);
          gl.deleteShader(shader);
        }
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
        return { p, ...Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(p, name)])) };
      }
      // Each cell stores height and vertical velocity. Neighboring cells exchange energy.
      const step = program(
        `#version 300 es
 precision highp float;
 uniform highp sampler2D state;
 uniform vec2 size;
 uniform vec4 sources[6];
 out vec2 nextState;
 void main(){
   vec2 dp=1./vec2(textureSize(state,0));
   vec2 q=gl_FragCoord.xy*dp;
   vec2 s=texture(state,q).rg;
   float lap=texture(state,q+vec2(dp.x,0)).r+texture(state,q-vec2(dp.x,0)).r
            +texture(state,q+vec2(0,dp.y)).r+texture(state,q-vec2(0,dp.y)).r-4.*s.r;
   float v=(s.g+.42*lap)*.977;
   for(int i=0;i<6;i++){
     vec2 d=(q*size-sources[i].xy)*sources[i].z;
     float f=max(0.,1.-dot(d,d));
     v+=f*f*sources[i].w;
   }
   vec2 edge=min(q,1.-q)*size;
   float damping=mix(.78,.998,smoothstep(0.,40.,min(edge.x,edge.y)));
   nextState=vec2(clamp(s.r+v,-3.,3.),v)*damping;
 }`,
        ["size", "sources[0]"],
      );
      const shade = program(
        `#version 300 es
 precision highp float;
 uniform highp sampler2D state;
 uniform sampler2D scene, currents;
 uniform vec2 size;
 uniform float time;
 in vec2 uv;
 out vec4 color;
 void main(){
   vec2 stepSize=1./vec2(textureSize(state,0));
   vec2 dx=vec2(stepSize.x,0),dy=vec2(0,stepSize.y);
   vec2 slope=vec2(texture(state,uv+dx).r-texture(state,uv-dx).r,
                   texture(state,uv+dy).r-texture(state,uv-dy).r);
   // Counter-moving samples of the test scene's water normal map.
   vec2 pos=vec2(uv.x,1.-uv.y)*size/max(size.y,480.)*1.8;
   vec3 first=texture(currents,pos+time*vec2(.064,.098),1.25).rgb;
   vec3 second=texture(currents,pos*1.333-time*vec2(.064,.013),1.25).rgb;
   vec2 flow=normalize(vec3(2.*(first.xy+second.xy-1.),max(.25,first.z*2.-1.))).xy;
   float mask=1.-smoothstep(.34,.63,length(uv-.5));
   float unit=clamp(min(size.x,size.y)/800.,.46,1.25);
   vec2 bend=(flow*6.5*mask+slope*13.)*unit;
   vec3 base=texture(scene,uv+bend/size).rgb;
   float rim=clamp(dot(slope+.055*flow*mask,vec2(-.54,-.84)),-.42,.52);
   color=vec4(base*(1.+min(0.,rim)*.92)+vec3(.38,.75,.72)*max(0.,rim)*.55,1.);
 }`,
        ["scene", "currents", "size", "time"],
      );
      function texture() {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
          gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
        for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
          gl.texParameteri(gl.TEXTURE_2D, key, gl.LINEAR);
        return tex;
      }
      const scene = texture(),
        targets = [0, 1].map(() => ({ tex: texture(), fb: gl.createFramebuffer() }));
      /* webgl-water-ripple 0.1.4 normal map, https://github.com/taiyuuki/webgl-water-ripple
Copyright (c) taiyuuki <taiyuuki@qq.com>
MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE. */
      const currents = texture(),
        mapImage = (waterMapImage ??= new Image());
      uploadCurrents = () => {
        if (gpu?.view !== view || gl.isContextLost()) return;
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, currents);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mapImage);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        if (dark && paused) drawPond();
      };
      for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, wrap, gl.REPEAT);
      if (mapImage.complete && mapImage.naturalWidth > 0) {
        uploadCurrents();
      } else {
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          1,
          1,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          new Uint8Array([128, 128, 255, 255]),
        );
        mapImage.addEventListener("load", uploadCurrents, { once: true });
      }
      if (!mapImage.src) mapImage.src =
        "/assets/water-map.webp";
      const sources = new Float32Array(24);
      let W,
        H,
        current = 0,
        prev = t,
        accumulator = 0;
      function resize() {
        const scale = Math.min(devicePixelRatio, 1.4, Math.sqrt(1650000 / (w * h)));
        view.width = Math.round(w * scale);
        view.height = Math.round(h * scale);
        const grid = Math.min(0.38, Math.sqrt(92000 / (w * h)));
        W = Math.ceil(w * grid);
        H = Math.ceil(h * grid);
        gl.activeTexture(gl.TEXTURE0);
        for (const { tex, fb } of targets) {
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, W, H, 0, gl.RG, gl.HALF_FLOAT, null);
          gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
          if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
            throw Error("Invalid water buffer");
          gl.clear(gl.COLOR_BUFFER_BIT);
        }
        prev = t;
        accumulator = 0;
        if (view.previousElementSibling !== canvas) canvas.after(view);
      }
      function render(scale) {
        if (gl.isContextLost()) return;
        accumulator += Math.min(0.05, t - prev);
        prev = t;
        gl.useProgram(step.p);
        gl.uniform2f(step.size, w, h);
        gl.viewport(0, 0, W, H);
        gl.activeTexture(gl.TEXTURE0);
        while (accumulator >= 1 / 60) {
          accumulator -= 1 / 60;
          const at = t - accumulator;
          school.forEach((koi, i) => {
            const [X, Y] = position(koi, at),
              [U, V] = position(koi, at - 0.16);
            const s = koi[1] * scale,
              beat = sin(at * (3.55 + koi[0] * 0.14) + koi[0] * 4 + 0.6 * sin(at * 1.4 + koi[0]) - 4.5);
            const angle = Math.atan2(V - Y, U - X) + beat * 0.2;
            sources.set(
              [X + cos(angle) * 92 * s, Y + sin(angle) * 92 * s, 1 / Math.max(9, 15 * s), 0.048 * beat],
              4 * i,
            );
          });
          const hit = rings.find((r) => !r.sent);
          if (hit) {
            sources.set([hit[0], hit[1], 1 / 18, 0.92], 20);
            hit.sent = true;
          } else sources[23] = 0;
          gl.uniform4fv(step["sources[0]"], sources);
          gl.bindTexture(gl.TEXTURE_2D, targets[current].tex);
          current = 1 - current;
          gl.bindFramebuffer(gl.FRAMEBUFFER, targets[current].fb);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, view.width, view.height);
        gl.useProgram(shade.p);
        gl.bindTexture(gl.TEXTURE_2D, targets[current].tex);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, scene);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, currents);
        gl.uniform1i(shade.currents, 2);
        gl.uniform1i(shade.scene, 1);
        gl.uniform2f(shade.size, w, h);
        gl.uniform1f(shade.time, t);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      view.addEventListener("webglcontextlost", onContextLost);
      view.addEventListener("webglcontextrestored", onContextRestored);
      return { render, resize, dispose, view, isLost: () => gl.isContextLost() };
    } catch (err) {
      dispose();
      throw err;
    }
  }

  function drawPond() {
    show(water);
    if (!gpu) shimmer();
    for (let [u, v, p, r] of lights) {
      c.fillStyle = "rgba(209,249,226," + (0.21 + 0.19 * sin(t + p)) + ")";
      c.beginPath();
      c.arc(u + 9 * sin(t * 0.44 + p), v + 6 * cos(p + t * 0.65), r * 0.8, 0, 7);
      c.fill();
    }
    const scale = Math.min(w / 1270, h / 820) * (mobile ? 1.49 : 1);
    if (!gpu) for (const koi of school) wake(koi, scale * koi[1]);
    for (const koi of school) {
      const [offset, size, type] = koi;
      const [X, Y] = position(koi, t),
        [U, V] = position(koi, t - 0.16),
        [A, B] = position(koi, t - 0.65);
      const angle = Math.atan2(V - Y, U - X),
        turn = Math.sin(Math.atan2(B - V, A - U) - angle);
      const phase = t * (3.55 + offset * 0.14) + offset * 4 + 0.6 * sin(t * 1.4 + offset);
      c.globalAlpha = (0.13 + 0.87 * clearance(X, Y)) * (0.9 + 0.09 * sin(t * 0.71 + offset));
      fish(X, Y, angle, scale * size, phase, type, turn);
      c.globalAlpha = 1;
    }
    floatPads();
    rings = rings.filter((r) => t - r[2] < 3.2);
    if (gpu) {
      try {
        gpu.render(scale);
      } catch {
        useCanvas();
      }
      return;
    }
    for (let [X, Y, start] of [
      [0.18 * w, h * 0.65, t - ((t + 1.1) % 5)],
      [0.79 * w, h * 0.28, t - ((t + 2) % 6)],
      ...rings,
    ]) {
      for (let k = 0; k < 4; k++) {
        let d = t - start - k * 0.23;
        if (d <= 0 || d > 2.5) continue;
        let r = 85 * Math.log(1 + 2 * d),
          strength = 0.46 * (1 - d / 2.5) * (1 - k * 0.16);
        c.save();
        c.translate(X, Y);
        c.scale(1, 0.88);
        strokeArc(0, 0, r, 0, 2 * PI, strength * 0.58, 1.3);
        strokeArc(0, 0, r + 1.8, 0.42, 2.22, strength, 1.1);
        strokeArc(0, 0, r - Math.min(1.7, r * 0.5), 3.65, 5.4, strength, 0.9);
        c.restore();
      }
    }
  }
  hero.addEventListener("pointerdown", (e) => {
    if (dark && !paused && !e.target.closest("a,button"))
      rings.push([e.clientX, e.clientY - hero.getBoundingClientRect().top, t]);
  });

  let dark = document.documentElement.classList.contains("dark");
  let lastW = 0,
    lastH = 0,
    lastDpr = 0,
    lastDark = null;
  window.addEventListener("palette", () => {
    dark = document.documentElement.classList.contains("dark");
    resize();
    update();
  }, { signal });
  window.addEventListener("movement", () => {
    paused = document.documentElement.classList.contains("still");
    update();
  }, { signal });
  function draw() {
    if (dark) drawPond();
    else drawWood();
  }
  function resize() {
    const nextW = hero.clientWidth;
    const nextH = hero.clientHeight;
    const nextDpr = Math.min(devicePixelRatio, 1.6);
    if (nextW === lastW && nextH === lastH && nextDpr === lastDpr && dark === lastDark) return;
    lastW = w = nextW;
    lastH = h = nextH;
    lastDpr = nextDpr;
    lastDark = dark;
    hero.style.setProperty("--pond-height", h + "px");
    mobile = w <= 760;
    canvas.width = w * nextDpr;
    canvas.height = h * nextDpr;
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    seed = 41;
    rings = [];
    if (dark) {
      sky = null;
      hills = [];
      setupPond();
      prepareWind();
      prepareGPU();
    } else {
      gpu?.view.remove();
      water = surface = pixels = null;
      setupWood();
      prepareWind();
    }
    draw();
  }
  function animate(now) {
    raf = 0;
    if (paused || (!visible && !dark) || document.hidden) return;
    // Keep the scene frame stable during theme transitions instead of competing for GPU time.
    if (document.documentElement.classList.contains("inking")) {
      raf = requestAnimationFrame(animate);
      return;
    }
    if (now - last >= (visible ? 32 : 66)) {
      t += Math.min(0.05, (now - last) / 1000);
      last = now;
      scrollDepth += (Math.min(1, window.scrollY / h) - scrollDepth) * 0.12;
      x += (mx - x) * 0.05;
      y += (my - y) * 0.05;
      draw();
    }
    raf = requestAnimationFrame(animate);
  }
  function update() {
    if (!raf && !paused && (visible || dark) && !document.hidden) raf = requestAnimationFrame(animate);
  }
  document.addEventListener("visibilitychange", () => resumeScene(true), { signal });
  function resumeScene(checkContext = false) {
    if (checkContext && visible && !document.hidden && !dark && sky) {
      const background = sky.getContext("2d");
      if (background.isContextLost?.() || background.getImageData(0, 0, 1, 1).data[3] === 0) {
        resize();
      } else {
        drawWood();
      }
    }
    update();
  }
  canvas.addEventListener("contextrestored", resize);
  hero.onpointermove = (e) => {
    mx = e.clientX / w - 0.5;
    my = (e.clientY - hero.getBoundingClientRect().top) / h - 0.5;
  };
  hero.onpointerleave = () => {
    mx = my = 0;
  };
  const visibility = new IntersectionObserver(([entry]) => {
    if (signal.aborted) return;
    visible = entry.isIntersecting;
    resumeScene();
  });
  visibility.observe(hero);
  const sizing = new ResizeObserver(resize);
  sizing.observe(hero);
  resize();
  update();
  document.fonts.ready.then(() => { if (!signal.aborted) prepareWind(); });
  signal.addEventListener("abort", () => {
    visibility.disconnect();
    sizing.disconnect();
    cancelAnimationFrame(raf);
    gpu?.dispose();
    gpu = null;
  });
}
