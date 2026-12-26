const { sin, cos } = Math;

export function drawKoi(c, X, Y, angle, scale, phase, pattern, turn) {
  function paint(d, color) {
    c.fillStyle = color;
    c.fill(new Path2D(d));
  }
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
  // Project the shadow down onto the riverbed regardless of heading.
  c.rotate(-angle);
  c.translate(4, 10);
  c.rotate(angle);
  paint(body, "#000c144d");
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
