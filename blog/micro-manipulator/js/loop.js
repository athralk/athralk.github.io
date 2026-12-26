/* One motor with and without feedback: a small simulation, not measured data. */
function startLoop() {
  const $ = id => document.getElementById(id), canvas = $('loopChart'), SPAN = 8, TARGETS = [30, 34, 27, 32, 25, 36];
  let time = 0, n = 0, target = 30, goal = 30, place = 30, slip = 0, seen = false, log = [];
  const on = () => $('feedback').checked;
  $('feedback').onchange = () => { $('feedbackText').textContent = on() ? 'on' : 'off'; };
  $('target').onclick = () => { target = TARGETS[++n % TARGETS.length]; };
  $('shove').onclick = () => { slip += slip > 0 ? -2.2 : 2.2; };
  function step(dt) {
    time += dt;
    const way = target - goal, move = clamp(way, -9 * dt, 9 * dt); goal += move;                 // moves at a fixed speed
    if (Math.abs(way) > 0.01) slip += (-Math.sign(way) * 0.9 - slip) * dt * (on() ? 0.6 : 1.2);  // friction keeps the horn behind
    if (on()) slip *= Math.exp(-dt * 3.2);                                                        // the encoder sees the gap, the motor closes it
    place += (goal + slip - place) * (1 - Math.exp(-dt * 14));
    log.push([time, goal, place]); while (log[0][0] < time - SPAN) log.shift();
  }
  function draw() {
    const [c, w, h] = paper(canvas), X = t => 8 + (t - time + SPAN) / SPAN * (w - 90), Y = v => h - 16 - (v - 22) / 17 * (h - 32);
    const line = (k, col, wide, dash) => { c.strokeStyle = col; c.lineWidth = wide; c.setLineDash(dash); c.beginPath(); log.forEach((p, i) => i ? c.lineTo(X(p[0]), Y(p[k])) : c.moveTo(X(p[0]), Y(p[k]))); c.stroke(); c.setLineDash([]); };
    c.fillStyle = AXIS_COLOR[1]; c.globalAlpha = 0.16; c.beginPath(); log.forEach((p, i) => i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1]))); for (let i = log.length - 1; i >= 0; i--) c.lineTo(X(log[i][0]), Y(log[i][2])); c.fill(); c.globalAlpha = 1;
    line(1, INK, 2, [3, 7]); line(2, AXIS_COLOR[1], 4, []);
    const gap = Math.abs(goal - place), y1 = Y(goal), y2 = Y(place), apart = Math.abs(y1 - y2) < 22;
    c.fillStyle = AXIS_COLOR[1]; c.beginPath(); c.arc(X(time), y2, 8, 0, 7); c.fill();
    c.font = 'italic 17px "Instrument Sans", sans-serif'; c.fillText('Horn', X(time) + 16, y2 + (apart && y2 >= y1 ? 18 : 0) + 5);
    c.fillStyle = INK; c.fillText('Target', X(time) + 16, y1 - (apart ? (y2 >= y1 ? 6 : -18) : 0) + 5);
    $('error').textContent = `Off by ${gap.toFixed(2)}°`;
  }
  new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; }).observe(canvas);
  for (let i = 0; i < SPAN * 60; i++) step(1 / 60);
  let last = performance.now();
  requestAnimationFrame(function loop(now) { const dt = clamp((now - last) / 1000, 0, 0.05); last = now; if (seen) { step(dt); draw(); } requestAnimationFrame(loop); });
}
