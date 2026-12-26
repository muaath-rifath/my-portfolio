// Precompute when the ink reaches each fibre, then advance a single threshold.
export function prepare(canvas, signal) {
  const ctx = canvas.getContext("2d");
  const ratio = Math.min(1, 600 / Math.max(innerWidth, innerHeight));
  const w = canvas.width = Math.ceil(innerWidth * ratio);
  const h = canvas.height = Math.ceil(innerHeight * ratio);
  const image = ctx.createImageData(w, h);
  const arrival = new Float32Array(w * h);
  const unit = Math.min(w, h);
  // Overlapping pools, starting beside the falling leaf and in the two margins.
  const pools = [[.44, .47, .08], [.86, .7, .15], [.09, .23, .2]];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let nearest = Infinity;
      for (const [u, v, delay] of pools) {
        const dx = x - w*u, dy = y - h*v;
        nearest = Math.min(nearest, Math.sqrt(dx*dx + dy*dy)/unit + delay);
      }
      arrival[y*w+x] = nearest;
    }
  }
  // Coarse blooms, branching edges and fine paper grain.
  let seed = 23;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let size = unit/6; size > .75; size /= 2) {
    const stride = Math.ceil(w/size) + 1;
    const noise = Float32Array.from({length: stride * (Math.ceil(h/size) + 1)}, () => random() - .5);
    const strength = .17 * Math.pow(6*size/unit, .53);
    for (let y = 0; y < h; y++) {
      const row = Math.floor(y/size), v = y/size - row;
      for (let x = 0; x < w; x++) {
        const col = Math.floor(x/size), u = x/size - col;
        const i = row*stride + col;
        arrival[y*w+x] += strength * (
          (1-v)*((1-u)*noise[i] + u*noise[i+1]) +
          v*((1-u)*noise[i+stride] + u*noise[i+stride+1]));
      }
    }
  }
  let end = 0;
  for (let i = 0; i < arrival.length; i++) {
    arrival[i] += .024*random();
    end = Math.max(end, arrival[i]);
  }
  ctx.fillStyle = "#f7efdc";
  ctx.fillRect(0, 0, w, h);
  return () => {
    const start = performance.now();
    function spread(now) {
      if (signal.aborted) return;
      const t = Math.min(1, Math.max(0, (now - start - 180)/865));
      if (t === 1) {
        ctx.clearRect(0, 0, w, h);
        return;
      }
      requestAnimationFrame(spread);
      if (!t) return;
      const front = (end + .1) * t * t * (2-t) - .06;
      const pixels = image.data;
      for (let i = 0; i < arrival.length; i++) {
        const d = (arrival[i] - front)*17;
        const rim = Math.max(0, 1 - Math.abs(d - .56));
        pixels[4*i] = 247 - 59*rim;
        pixels[4*i+1] = 239 - 89*rim;
        pixels[4*i+2] = 220 - 92*rim;
        pixels[4*i+3] = 255*d;
      }
      ctx.putImageData(image, 0, 0);
    }
    requestAnimationFrame(spread);
  };
}
