import { drawKoi } from "./koi.js";

export function prepare(canvas, signal) {
  const c = canvas.getContext("2d");
  const { sin, cos, PI } = Math;
  const size = Math.min(1100, Math.ceil(canvas.clientWidth * devicePixelRatio));
  canvas.width = canvas.height = size;
  c.scale(size/600, size/600);
  c.translate(300, 300);
  const start = performance.now();
  let exit = Infinity;
  let frame;
  const motes = Array.from({ length: 58 }, (_, i) => [i*2.4, 250*Math.sqrt(i/58), .6 + i%4*.45]);

  // Opposite points on one orbit. As the water clears, both follow outward paths.
  function position(t, offset) {
    const leaving = Math.max(0, t - exit);
    const angle = offset + t * 1.53 - .74;
    const radius = 87 + 9*sin(2*angle) + 196*leaving*leaving;
    return [radius*cos(angle), radius*sin(angle)];
  }
  function swim(t, offset, scale, pattern) {
    const [x,y] = position(t, offset);
    const [px,py] = position(t-.1, offset);
    const heading = Math.atan2(py-y, px-x);
    const phase = t*5.5 + offset;
    // Fine broken arcs linger where the fins passed.
    c.lineWidth = 1.2;
    for (let j = 0; j < 7; j++) {
      const age = (t + j*.09) % .63;
      const [u,v] = position(t-age, offset);
      c.strokeStyle = `rgba(161,230,218,${.23*(1-age/.63)})`;
      c.beginPath();
      c.arc(u, v, 16*scale + age*54, heading+.38, heading+2.12);
      c.stroke();
    }
    drawKoi(c, x, y, heading, scale, phase, pattern, -.32);
  }
  function draw(now) {
    const t = (now-start)/1000;
    c.clearRect(-300,-300,600,600);
    for (const [angle,r,s] of motes) {
      c.fillStyle = `rgba(198,246,214,${.22 + .2*sin(angle + t*2)})`;
      c.beginPath();
      c.arc(r*cos(angle)+8*sin(t+angle), r*sin(angle)+6*cos(t+angle), s, 0, 2*PI);
      c.fill();
    }
    swim(t, 0, .78, 2);
    swim(t, PI, .62, 1);
    frame = requestAnimationFrame(draw);
  }
  draw(start);
  signal.addEventListener("abort", () => cancelAnimationFrame(frame), { once: true });
  return () => { exit = (performance.now() - start)/1000; };
}
