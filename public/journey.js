export function createCheckpoint() {
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  group.classList.add('journey-checkpoint');
  group.innerHTML = '<g class="checkpoint-sun"><circle r="5"/><path d="M0-9v2M0 7v2M-9 0h2M7 0h2M-6.4-6.4l1.4 1.4M5 5l1.4 1.4M6.4-6.4L5-5M-5 5l-1.4 1.4"/></g><g class="checkpoint-ripple"><ellipse rx="9" ry="5"/><ellipse rx="5.5" ry="2.8"/><circle r="1.5"/></g>';
  return group;
}

export default function mount(signal) {
  const track = document.querySelector('[data-journey]');
  if (!track) return;
  const svg = track.querySelector('.journey-line');
  const base = svg.querySelector('.journey-base');
  const fill = svg.querySelector('.journey-fill');
  const pointer = svg.querySelector('.journey-pointer');
  const experience = track.hasAttribute('data-journey-experience');
  const headings = [...track.querySelectorAll(experience ? '.experience-role .experience-company h3' : '.journey-stage h3')];
  if (!headings.length) return;
  const checkpoints = headings.map(() => {
    const group = createCheckpoint();
    svg.insertBefore(group, pointer);
    return group;
  });
  let length, firstY, lastY, frame;

  // Draw in CSS pixels so the pointer keeps its proportions on narrow screens.
  function layout() {
    const { width, height, top } = svg.getBoundingClientRect();
    if (!width || !height) return;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const points = headings.map((heading) => {
      const box = heading.getBoundingClientRect();
      return {
        x: width / 2,
        y: box.top - top + box.height / 2,
      };
    });
    firstY = points[0].y;
    lastY = points.at(-1).y;
    points.forEach((point, index) => {
      if (checkpoints[index]) {
        checkpoints[index].setAttribute('transform', `translate(${point.x} ${point.y})`);
        checkpoints[index].dataset.y = point.y;
      }
    });
    let d = `M${points[0].x} ${firstY}`;
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1], next = points[i];
      const mid = (prev.y + next.y) / 2;
      d += ` C${prev.x} ${mid} ${next.x} ${mid} ${next.x} ${next.y}`;
    }
    base.setAttribute('d', d);
    fill.setAttribute('d', d);
    length = fill.getTotalLength();
    fill.style.strokeDasharray = String(length);
    update();
    svg.style.visibility = 'visible';
  }

  function update() {
    frame = 0;
    if (!length) return;
    const still = document.documentElement.classList.contains('still');
    const y = innerHeight * .55 - track.getBoundingClientRect().top;
    let distance = 0;
    if (still || y >= lastY) distance = length;
    else if (y > firstY) {
      // Match the scroll height even when a stage wraps onto extra lines.
      let low = 0, high = length;
      while (high - low > .25) {
        const mid = (low + high) / 2;
        if (fill.getPointAtLength(mid).y < y) low = mid;
        else high = mid;
      }
      distance = (low + high) / 2;
    }
    fill.style.strokeDashoffset = String(length - distance);
    checkpoints.forEach((checkpoint) => {
      checkpoint.classList.toggle('passed', still || y >= Number(checkpoint.dataset.y));
    });
    const point = fill.getPointAtLength(distance);
    const from = fill.getPointAtLength(Math.max(0, distance - 2));
    const to = fill.getPointAtLength(Math.min(length, distance + 2));
    const angle = Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI;
    pointer.setAttribute('transform', `translate(${point.x} ${point.y}) rotate(${angle})`);
  }

  function queue() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  const observer = new ResizeObserver(layout);
  observer.observe(track);
  headings.forEach(heading => observer.observe(heading));
  track.addEventListener('toggle', layout, { capture: true, signal });
  addEventListener('resize', layout, { signal });
  addEventListener('scroll', queue, { passive: true, signal });
  addEventListener('movement', queue, { signal });
  addEventListener('pageshow', layout, { signal });
  layout();
  signal.addEventListener("abort", () => {
    observer.disconnect();
    checkpoints.forEach(checkpoint => checkpoint.remove());
    cancelAnimationFrame(frame);
  });
}
