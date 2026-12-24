// Four printed planes. Rasterize only on size or palette changes.
export default function mount(signal) {
  const root = document.documentElement,
    scene = document.querySelector(".scene"),
    sheets = [...scene.children],
    cover = document.querySelector(".opening");
  const page = document.body.classList[1],
    still = () => root.classList.contains("still");
  let seed, w, h, c;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function path(points, color, width = 0) {
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    if (width) {
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke();
    } else {
      c.fillStyle = color;
      c.fill();
    }
  }
  function disc(x, y, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
  }
  function pine(x, y, size, ink) {
    path(
      [
        [x - size * 0.016, y],
        [x, y - size],
        [x + size * 0.014, y],
      ],
      ink,
    );
    for (let i = 0; i < 15; i++) {
      const t = i / 18,
        cy = y - size * (1 - t);
      for (const side of [-1, 1]) {
        const dx = size * (0.027 + t * 0.18) * side * (rand() * 0.5 + 0.7);
        path(
          [
            [x, cy - size * 0.02],
            [x + dx * 0.44, cy + size * 0.067],
            [x + dx, cy + size * 0.105],
            [x + dx * 0.57, cy + size * 0.1],
            [x + dx * 0.72, cy + size * 0.126],
            [x, cy + size * 0.09],
          ],
          ink,
        );
      }
    }
  }
  function draw() {
    seed = page.split("").reduce((n, ch) => n * 3 + ch.charCodeAt(0), 1);
    const dark = root.classList.contains("dark"),
      ratio = Math.min(1.5, devicePixelRatio);
    w = scene.clientWidth;
    h = scene.clientHeight;
    const framed = w < innerWidth * 0.8,
      u = Math.min(w, h),
      sea = h * 0.81,
      flip = ["ed-website", "ed-contact", "ed-custom", "ed-missing"].includes(
        page,
      );
    const [sun, mist, far, near, ink, white, water] = dark
      ? [
          "#ffe3ad",
          "#193e45",
          "#285259",
          "#40716e",
          "#021619",
          "#b5dace",
          "#103a41",
        ]
      : [
          "#dc4d29",
          "#e8dabe",
          "#b5b79a",
          "#69877b",
          "#193d39",
          "#fff5d8",
          "#a4b9a6",
        ];
    const plane = (i) => {
      const a = sheets[i];
      a.width = w * ratio;
      a.height = h * ratio;
      c = a.getContext("2d");
      c.scale(ratio, ratio);
      if (flip) {
        c.translate(w, 0);
        c.scale(-1, 1);
      }
    };
    plane(0);
    const x = w * (framed ? 0.68 : page === "ed-blog" ? 0.84 : 0.79),
      y = h * (framed ? 0.48 : w < 760 ? 0.716 : 0.615),
      r = u * (framed ? 0.15 : w < 760 ? 0.102 : 0.085);
    disc(x, y, r, sun);
    if (dark)
      for (let i = 0; i < 120; i++)
        disc(rand() * w, rand() * sea, rand() * 1.1, white);
    for (let i = 0; i < 14; i++) {
      let a = rand() * w,
        b = (0.15 + rand() * 0.53) * h;
      c.globalAlpha = 0.58;
      for (let j = 0; j < 7; j++) {
        const l = u * (0.04 + rand() * 0.23),
          v = b + j * 2;
        path(
          [
            [a - l, v],
            [a, v - 1.6],
            [a + l * 0.6, v],
            [a, v + 1],
          ],
          mist,
        );
      }
    }
    c.globalAlpha = 1;
    for (let i = 0; i < 8; i++) {
      const a = x - u * (0.08 + rand() * 0.21),
        b = y - u * 0.1 + rand() * u * 0.09,
        d = u * (0.006 + rand() * 0.01);
      path(
        [
          [a - d, b - d * 0.46],
          [a - d * 0.4, b - d * 0.39],
          [a, b],
          [a + d * 0.45, b - d * 0.66],
          [a + d, b - d * 0.76],
          [a + d * 0.48, b - d * 0.46],
          [a, b + d * 0.23],
        ],
        dark ? white : ink,
      );
    }
    plane(1);
    for (let j = 0; j < 3; j++) {
      let points = [],
        noise = 0;
      const col = [mist, far, near][j];
      for (let i = 0; i <= w + 4; i += 3) {
        const q = i / w;
        noise = noise * 0.94 + (rand() - 0.5) * 4;
        let v =
          sea -
          u *
            ((0.23 - j * 0.078) * (0.6 + 0.4 * Math.cos(q * 8 + j * 2)) +
              0.035 * Math.sin(q * 24 + j) +
              Math.pow(Math.abs(q - 0.51) * 2, 5) * 0.11) +
          noise;
        points.push([i, v]);
        if (j === 2 && rand() < 0.58)
          pine(i, v + 4, 7 + rand() * u * 0.031, col);
      }
      path([...points, [w, h], [0, h]], col);
      for (let i = 0; i < 520; i++) {
        const [a, b] = points[Math.floor(rand() * points.length)];
        c.globalAlpha = rand() * 0.33;
        path(
          [
            [a, b + 1],
            [a - 10, b + 17],
            [a - 35, b + 48],
          ],
          white,
          0.7,
        );
      }
      c.globalAlpha = 1;
    }
    if (page === "experience" || page === "ed-website") {
      const peak = w * (page === "experience" ? 0.69 : 0.82),
        top = sea - u * (page === "experience" ? 0.32 : 0.246);
      path(
        [
          [peak - u * 0.55, sea],
          [peak - u * 0.19, top + u * 0.14],
          [peak - u * 0.04, top],
          [peak + u * 0.04, top],
          [peak + u * 0.2, top + u * 0.14],
          [peak + u * 0.55, sea],
        ],
        near,
      );
      path(
        [
          [peak - u * 0.19, top + u * 0.14],
          [peak - u * 0.04, top],
          [peak + u * 0.04, top],
          [peak + u * 0.2, top + u * 0.14],
          [peak + u * 0.034, top + u * 0.054],
          [peak + u * 0.055, top + u * 0.105],
          [peak, top + u * 0.05],
          [peak - u * 0.046, top + u * 0.12],
          [peak - u * 0.03, top + u * 0.04],
        ],
        white,
      );
      for (let i = 0; i < 100; i++) {
        let a = (rand() - 0.5) * u * 0.7;
        c.globalAlpha = 0.21 * rand();
        path(
          [
            [peak + a * 0.11, top + u * 0.01],
            [peak + a, sea],
          ],
          ink,
          rand() * 2,
        );
      }
      c.globalAlpha = 1;
    }
    plane(2);
    c.fillStyle = water;
    c.fillRect(0, sea, w, h - sea);
    for (let i = 0; i < 1100; i++) {
      const a = rand() * w,
        b = sea + rand() * (h - sea),
        d = rand() * u * 0.08;
      c.globalAlpha = 0.16 + rand() * 0.55;
      path(
        [
          [a - d, b],
          [a, b - 1],
          [a + d, b],
          [a, b + 1],
        ],
        Math.abs(x - a) < rand() * r ? sun : i % 3 ? white : near,
      );
    }
    c.globalAlpha = 1;
    c.save();
    c.translate(w * 0.72, sea + u * 0.08);
    c.scale(u / 680, u / 680);
    if (["ed-services", "ed-custom", "cv"].includes(page)) {
      for (let i = -165; i <= 165; i += 15) {
        const v = -59 + i * i * 0.002;
        path(
          [
            [i, v - 13],
            [i, v + 2],
          ],
          ink,
          2,
        );
        if (i % 3 === 0 && Math.abs(i) > 80)
          path(
            [
              [i, v],
              [i, 0],
            ],
            ink,
            4,
          );
      }
      for (const dy of [0, -13])
        path(
          Array.from({ length: 331 }, (_, i) => [
            i - 165,
            dy - 59 + (i - 165) ** 2 * 0.002,
          ]),
          dy ? sun : ink,
          dy ? 3 : 8,
        );
    } else if (["experience", "ed-story", "ed-website"].includes(page)) {
      path(
        [
          [-98, 0],
          [-54, -12],
          [35, -17],
          [84, 0],
        ],
        ink,
      );
      for (let i = 0; i < 3; i++) {
        const v = -10 - i * 32,
          d = 53 - i * 7;
        c.fillStyle = ink;
        c.fillRect(-d * 0.48, v - 30, d * 0.96, 32);
        for (let j = -1; j <= 1; j++) {
          c.fillStyle = sun;
          c.fillRect(j * 9 - 2, v - 17, 4, 9);
        }
        path(
          [
            [-d, v - 33],
            [-d * 0.6, v - 32],
            [0, v - 54],
            [d * 0.6, v - 32],
            [d, v - 33],
            [d * 0.65, v - 24],
            [-d * 0.65, v - 24],
          ],
          ink,
        );
      }
      path(
        [
          [0, -115],
          [0, -158],
        ],
        ink,
        2,
      );
    } else {
      path(
        [
          [-51, -10],
          [52, -10],
          [34, 0],
          [-36, 0],
        ],
        ink,
      );
      path(
        [
          [0, -8],
          [0, -124],
        ],
        ink,
        2,
      );
      path(
        [
          [4, -120],
          [39, -70],
          [46, -20],
          [4, -17],
        ],
        sun,
      );
      path(
        [
          [-4, -91],
          [-37, -18],
          [-4, -17],
        ],
        white,
      );
    }
    c.restore();
    plane(3);
    for (let j = 0; j < 2; j++) {
      c.save();
      if (j) {
        c.translate(w, 0);
        c.scale(-1, 1);
      }
      const span = w * (j ? 0.175 : 0.36);
      for (let i = 0; i < span; i += 2) {
        let v =
          h * (j ? 0.84 : 0.78) +
          Math.pow(i / span, 0.72) * h * (j ? 0.16 : 0.22) +
          Math.sin(i / 34) * 4 +
          rand() * 5;
        c.fillStyle = ink;
        c.fillRect(i, v, 3, h - v);
        if (rand() < 0.17)
          pine(
            i,
            v + 5,
            u * (1 - i / span) ** 2 * (0.05 + rand() * 0.155),
            ink,
          );
      }
      c.restore();
    }
    // Break up the solid inks with fine paper grain.
    c.globalAlpha = 0.085;
    for (let i = 0; i < (w * h) / 21; i++) {
      c.fillStyle = i % 2 ? "#fff" : "#000";
      c.fillRect(rand() * w, rand() * h, 1.4, 0.9);
    }
    c.globalAlpha = 1;
    move();
  }
  // Continue the scene along the margins as readers move through the page.
  const margins = document.createElement("div");
  margins.className = "margin-art";
  margins.setAttribute("aria-hidden", "true");
  for (let side = 0; side < 2; side++) {
    const sprigs = [
      [30, 85, -44, 1],
      [66, 70, 28, 0.72],
      [93, 32, 20, 0.9],
      [84, 112, 40, 1],
      [115, 90, -15, 0.55],
      [44, 133, -18, 0.9],
      [139, 64, 50, 0.66],
      [108, 155, 30, 0.67],
    ];
    const leaves = sprigs
      .map(
        (
          [px, py, angle, size],
          i,
        ) => `<g transform="translate(${px} ${py}) rotate(${angle + side * 18}) scale(${size})" opacity="${0.45 + 0.15 * (i % 4)}">
 <path fill="currentColor" d="M0 0L-18 6L-14 0L-29-9L-18-10L-20-15L-8-9L-11-22L-6-19L0-37L5-19L10-23L8-8L22-17L20-11L30-10L15-1L18 6Z"/>
 <path stroke="var(--bg)" fill="none" d="M0 0V-26M-16-9L0 0L14-10"/></g>`,
      )
      .join("");
    margins.insertAdjacentHTML(
      "beforeend",
      `<svg viewBox="0 0 200 300">
 <g class="maple"><path fill="var(--ink)" d="M0 187L28 141L36 86L32 134L76 81L95 26L80 79L146 58L80 84L57 114L112 92L54 118L25 159L85 142L112 158L82 147L22 166L0 212Z"/>${leaves}</g>
 <g class="fish" transform="rotate(23 90 150)">
 <g fill="none" stroke="currentColor" opacity=".45"><ellipse cx="78" cy="80" rx="72" ry="46"/><ellipse cx="78" cy="80" rx="94" ry="60"/></g>
 <path fill="#f8e4c1" d="M71 37C105 31 121 90 88 143Q61 190 105 232Q84 229 66 211Q50 241 29 246Q60 205 54 179C44 120 30 53 71 37Z"/>
 <path fill="#d75128" d="M53 52Q69 25 88 47Q107 65 77 80Q41 71 53 52M45 99Q62 83 78 112L97 123Q79 166 53 152Z"/>
 <path fill="#e8c697" d="M49 89Q11 94 25 134Q56 124 49 89M102 99Q142 104 126 140Q101 124 102 99"/>
 <circle cx="51" cy="64" r="3"/><circle cx="95" cy="63" r="3"/></g></svg>`,
    );
  }
  scene.after(margins);
  const sections = [
    ...document.querySelectorAll(
      ".chapter,.cv article section,.experience-role,.paths section",
    ),
  ];

  let tick = 0;
  function move() {
    tick = 0;
    const overflow = Math.max(0, cover.offsetHeight - scene.clientHeight);
    const framed = scene.clientWidth < innerWidth * 0.8;
    const y = framed ? scrollY : Math.max(0, scrollY - overflow);
    const t = Math.min(1, y / (scene.clientHeight * 0.72));
    const paused = still();
    const drift = paused ? 0 : t;
    const phase = paused ? 0 : y * 0.0019;
    const positions = sections.map((el) => el.getBoundingClientRect());
    sections.forEach((el, i) => {
      const box = positions[i];
      const fraction = Math.min(
        1,
        Math.max(0, (innerHeight * 0.53 - box.top) / box.height),
      );
      el.style.setProperty("--chapter", paused ? 0 : fraction);
      el.style.setProperty(
        "--glide",
        paused ? "0px" : (fraction - 0.5) * 64 + "px",
      );
    });
    margins.style.opacity = t * 0.76;
    for (let i = 0; i < 2; i++)
      margins.children[i].style.transform =
        "translateY(" +
        Math.sin(phase + i * 3) * 66 +
        "px) rotate(" +
        Math.cos(phase + i) * 7 +
        "deg)";
    scene.style.translate =
      "0 " + (framed ? 0 : Math.max(0, overflow - scrollY)) + "px";
    sheets.forEach(
      (el, i) =>
        (el.style.transform =
          "translateY(" +
          (-drift * [54, 32, 15, 0][i] + Math.sin(phase) * [16, 9, 3, 0][i]) +
          "px)"),
    );
    scene.style.opacity = 1 - t * 0.84;
    cover.style.setProperty("--lift", drift * 85 + "px");
  }
  const reveal = document.querySelectorAll(
    ".opening h1,.choices a,.paths section,.build li,.questions section,.send,.experience-project,.experience-role,.experience-toolkit>div,.experience-credential,.experience-section-heading,.chapter,.preamble,.contents li,.identity img,.cv article section,.binding,.blurb",
  );
  const watch = new IntersectionObserver(
    (entries) =>
      entries.forEach(({ target, isIntersecting }) => {
        if (isIntersecting) {
          target.classList.add("printed");
          watch.unobserve(target);
        }
      }),
    { rootMargin: "0px 0px -5%" },
  );
  reveal.forEach((el) => {
    el.classList.add("print");
    watch.observe(el);
  });
  window.addEventListener(
    "scroll",
    () => {
      if (!tick) tick = requestAnimationFrame(move);
    },
    { passive: true, signal },
  );
  window.addEventListener("palette", draw, { signal });
  window.addEventListener("movement", move, { signal });
  const sceneSize = new ResizeObserver(draw);
  const coverSize = new ResizeObserver(move);
  sceneSize.observe(scene);
  coverSize.observe(cover);
  signal.addEventListener("abort", () => {
    watch.disconnect();
    sceneSize.disconnect();
    coverSize.disconnect();
    cancelAnimationFrame(tick);
  });
  draw();
}
