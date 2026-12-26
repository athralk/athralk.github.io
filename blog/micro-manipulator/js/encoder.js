/* What the AS5600 sees. The field is the sum of 17 small magnets (dipoles) at their CAD positions.
 * Horn frame: shaft along z, chip on the -x side. Angles in degrees. */
const COUNTS = 4096, TRAVEL = 84.5, PAIR = 11.25, MID = TRAVEL / 2;
const CHIP_R = 32.7, CHIP_UP = 2.6;             // sensor distance from the shaft, and height above the middle of the magnets
const MAGNETS = Array.from({ length: 17 }, (_, i) => ({ at: (i - 8) * PAIR / 2, up: i % 2 ? -1 : 1 }));

function field(tangent, height, turnDeg) {       // [outwards, along the row, up] at a point of the chip's plane
  let bx = 0, by = 0, bz = 0;
  for (const g of MAGNETS) {
    const a = (g.at + turnDeg) * Math.PI / 180, x = CHIP_R - 30 * Math.cos(a), y = tangent - 30 * Math.sin(a), z = CHIP_UP + height;
    const r2 = x * x + y * y + z * z, r = Math.sqrt(r2), k = 3 * z * g.up / (r2 * r2 * r);
    bx += k * x; by += k * y; bz += k * z - g.up / (r2 * r);
  }
  return [bx, by, bz];
}
function chip(turnDeg) {                         // four Hall sensors, 1 mm from the centre, each feeling the push through the chip
  const hall = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([t, h]) => field(t, h, turnDeg)[0]);
  const a = Math.atan2(hall[0] - hall[2], hall[1] - hall[3]);
  // DIR is wired to GND: the number grows clockwise seen from the chip's front. We look from behind, so it grows the other way.
  return { hall, a, raw: Math.floor(((-a / (2 * Math.PI)) % 1 + 1) % 1 * COUNTS) };
}
const wrap = d => ((d + COUNTS / 2) % COUNTS + COUNTS) % COUNTS - COUNTS / 2;   // same as the firmware

/* the horn with its magnets, and the chip */
function makeHorn(parent) {
  const pivot = group(parent);
  part('motor_horn', pivot, AXIS_COLOR[1]);
  const half = new THREE.CylinderGeometry(1.5, 1.5, 0.75, 28).rotateX(Math.PI / 2);
  for (const g of MAGNETS) { const a = Math.PI + g.at * Math.PI / 180; for (const s of [1, -1]) solid(half, s === g.up ? INK : '#ffffff', pivot, 30 * Math.cos(a), 30 * Math.sin(a), -7.25 + s * 0.375); }
  solid(new THREE.BoxGeometry(1.5, 3.9, 4.9), '#2d2f33', parent, -33.6, 0, -4.65).add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.5, 3.9, 4.9)), penLine));
  const pcb = new THREE.Mesh(new THREE.BoxGeometry(1.5, 23.3, 22.9), new THREE.MeshStandardMaterial({ color: new THREE.Color('#5f7d6d').convertSRGBToLinear(), transparent: true, opacity: 0.28, depthWrite: false })); pcb.position.set(-35.2, 0, -4.65); parent.add(pcb);
  pcb.add(new THREE.LineSegments(new THREE.EdgesGeometry(pcb.geometry), penLine));
  return pivot;
}

/* reads the chip and draws the field, the dial, the number and the chart */
function makeReader(root) {                       // root holds the elements marked data-r; with only a field, only the field is drawn
  const $ = name => root.querySelector(`[data-r=${name}]`);
  /* calibration: sweep once, remember the count at every angle */
  const table = []; { let sum = 0, last = chip(-MID).raw; for (let d = 0; d <= TRAVEL; d += 0.1) { const r = chip(d - MID).raw; sum += wrap(r - last); last = r; table.push([sum, d]); } }
  const direction = Math.sign(table[table.length - 1][0]);
  const lookup = c => { let a = 0, b = table.length - 1; while (b - a > 1) { const m = (a + b) >> 1; (table[m][0] - c) * direction > 0 ? b = m : a = m; } const [p, q] = [table[a], table[b]]; return p[1] + (q[1] - p[1]) * clamp((c - p[0]) / (q[0] - p[0] || 1)); };

  let at = 0, raw = chip(-MID).raw, sum = 0;                 // starts at the left stop, like the machine
  function follow(to) {                                       // read often enough never to miss a turn
    const n = Math.ceil(Math.abs(to - at) / 0.5) || 1, from = at;
    for (let i = 1; i <= n; i++) { const r = chip(mix(from, to, i / n) - MID).raw; sum += wrap(r - raw); raw = r; }
    at = to;
  }

  const flat = document.createElement('canvas'); $('field').append(flat);
  flat.setAttribute('role', 'img'); flat.setAttribute('aria-label', 'Compass needles around the chip, turning as the magnets pass');
  const bits = $('bits'); if (bits) bits.innerHTML = '<i></i>'.repeat(12);
  function drawField(turnDeg, seen) {
    const [c, w, h] = paper(flat), S = Math.min(w / 17, h / 11.5), X = t => w / 2 + t * S, Y = z => h * 0.46 - z * S;
    for (const g of MAGNETS) {
      const a = (g.at + turnDeg) * Math.PI / 180, t = 30 * Math.sin(a), wide = 1.5 * Math.cos(a); if (Math.abs(t) > w / S / 2 + 2) continue;
      for (const s of [1, -1]) {
        const top = -CHIP_UP + (s > 0 ? 0.75 : 0), north = s === g.up;
        c.fillStyle = north ? INK : '#fff'; c.fillRect(X(t - wide), Y(top), 2 * wide * S, 0.75 * S);
      }
      c.strokeStyle = INK; c.lineWidth = 1.5; c.strokeRect(X(t - wide), Y(-CHIP_UP + 0.75), 2 * wide * S, 1.5 * S);
      c.fillStyle = INK; c.font = `italic 500 ${Math.max(S < 14 ? 11 : 13, 0.75 * S)}px "Instrument Sans", sans-serif`; c.textAlign = 'center'; c.fillText(S < 14 ? (g.up > 0 ? 'N↑' : 'N↓') : g.up > 0 ? 'N up' : 'N down', X(t), Y(-CHIP_UP - 0.75) + Math.max(17, S));
    }
    const nx = Math.floor(w / S / 2), L = 0.4 * S;
    for (let t = -nx; t <= nx; t++) for (let z = -1; z <= 5; z++) {
      if (Math.abs(t) < 3 && z > -3 && z < 3) continue;
      const [, b, u] = field(t, z, turnDeg), n = Math.hypot(b, u) || 1, dx = b / n * L, dy = -u / n * L;
      c.globalAlpha = clamp(0.4 + n * 40); c.lineWidth = Math.max(2, 0.12 * S);
      c.strokeStyle = '#a39c8b'; c.beginPath(); c.moveTo(X(t) - dx, Y(z) - dy); c.lineTo(X(t), Y(z)); c.stroke();
      c.strokeStyle = AXIS_COLOR[1]; c.beginPath(); c.moveTo(X(t), Y(z)); c.lineTo(X(t) + dx, Y(z) + dy); c.stroke();
    }
    c.globalAlpha = 1; c.fillStyle = '#fbfaf6'; c.strokeStyle = INK; c.lineWidth = 1.5;
    const r = [X(-2.45), Y(1.65), 4.9 * S, 3.3 * S]; c.fillRect(...r); c.strokeRect(...r);
    seen.hall.forEach((v, i) => {
      const [t, z] = [[1, 0], [0, 1], [-1, 0], [0, -1]][i], R = S * clamp(0.1 + Math.abs(v) * 14, 0.1, 0.42);
      c.beginPath(); c.arc(X(t * 1.15), Y(z * 1.05), R, 0, 7); c.fillStyle = v > 0 ? INK : '#fff'; c.fill(); c.stroke();
    });
    arrow(c, X(0), Y(0), seen.a, 1.45 * S, Math.max(4, 0.2 * S));
  }
  function arrow(c, x, y, a, l, wide) {                      // a = 0 points up, grows clockwise
    const dx = Math.sin(a), dy = -Math.cos(a); c.strokeStyle = c.fillStyle = AXIS_COLOR[1]; c.lineWidth = wide;
    c.beginPath(); c.moveTo(x - dx * l * 0.75, y - dy * l * 0.75); c.lineTo(x + dx * l * 0.7, y + dy * l * 0.7); c.stroke();
    c.beginPath(); c.moveTo(x + dx * l, y + dy * l); c.lineTo(x + dx * l * 0.55 - dy * wide * 1.6, y + dy * l * 0.55 + dx * wide * 1.6); c.lineTo(x + dx * l * 0.55 + dy * wide * 1.6, y + dy * l * 0.55 - dx * wide * 1.6); c.fill();
  }
  function drawDial(a) {
    const [c, w, h] = paper($('dial')), R = w / 2 - 4; c.translate(w / 2, h / 2);
    c.strokeStyle = INK; for (let i = 0; i < 64; i++) { const q = i / 64 * 2 * Math.PI, l = i % 16 ? (i % 4 ? 6 : 11) : 18; c.lineWidth = i % 16 ? 1 : 2; c.beginPath(); c.moveTo(Math.sin(q) * R, -Math.cos(q) * R); c.lineTo(Math.sin(q) * (R - l), -Math.cos(q) * (R - l)); c.stroke(); }
    const full = ((-a / (2 * Math.PI)) % 1 + 1) % 1 * 2 * Math.PI; c.fillStyle = AXIS_COLOR[1]; c.globalAlpha = 0.14; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R - 24, -Math.PI / 2, -Math.PI / 2 - full, true); c.fill(); c.globalAlpha = 1;
    arrow(c, 0, 0, a, R - 26, 6);
  }
  const curve = []; for (let d = 0; d <= TRAVEL; d += 0.15) curve.push([d, chip(d - MID).raw]);
  function drawChart() {
    const [c, w, h] = paper($('chart')), X = d => 6 + d / TRAVEL * (w - 12), Y = f => h - 28 - f * (h - 42);
    c.strokeStyle = '#cfc8b8'; c.lineWidth = 1; c.beginPath(); c.moveTo(6, Y(0)); c.lineTo(w - 6, Y(0)); c.stroke();
    c.strokeStyle = AXIS_COLOR[1]; c.lineWidth = 2; c.beginPath();
    curve.forEach(([d, r], i) => { const jump = i && Math.abs(r - curve[i - 1][1]) > 2000; i && !jump ? c.lineTo(X(d), Y(r / COUNTS)) : c.moveTo(X(d), Y(r / COUNTS)); }); c.stroke();
    const last = table[table.length - 1][0]; c.strokeStyle = INK; c.beginPath(); table.forEach(([n, d], i) => i ? c.lineTo(X(d), Y(n / last)) : c.moveTo(X(d), Y(0))); c.stroke();
    for (const [f, col] of [[raw / COUNTS, AXIS_COLOR[1]], [sum / last, INK]]) { c.fillStyle = col; c.beginPath(); c.arc(X(at), Y(f), 6, 0, 7); c.fill(); }
    c.fillStyle = '#6b6961'; c.font = 'italic 14px "Instrument Sans", sans-serif'; c.textAlign = 'left'; c.fillText('Left stop', 6, h - 6); c.textAlign = 'right'; c.fillText('Right stop, 84.5°', w - 6, h - 6);
  }
  return (horn, goal) => {
    const seen = chip(horn - MID); drawField(horn - MID, seen);
    if (!bits) return;
    follow(horn); const measured = lookup(sum);
    $('count').textContent = raw; [...bits.children].forEach((b, i) => b.classList.toggle('on', raw >> (11 - i) & 1));
    $('turns').textContent = Math.floor(Math.abs(sum) / COUNTS); $('deg').textContent = measured.toFixed(2) + '°'; $('off').textContent = Math.abs(measured - goal).toFixed(2) + '°';
    drawDial(seen.a); drawChart();
  };
}

function startEncoder() {
  const view = new View('hornView', { shadow: false }), pivot = makeHorn(view.scene), read = makeReader(document.getElementById('encoder')), $ = id => document.getElementById(id);
  let goal = 42, kick = 0, clock = 0, playing = !STILL;
  const slider = $('hornAngle');
  slider.oninput = () => { goal = +slider.value; playing = false; };
  $('hornPlay').onclick = () => { playing = !playing; if (playing) clock = Math.asin(clamp((goal - 42.25) / 37.5, -1, 1)) / 0.16; };
  $('push').onclick = () => { kick = 1.2; };

  view.seek = d => { goal = d; playing = false; };
  view.frame = dt => {
    if (playing) { clock += dt; goal = 42.25 + 37.5 * Math.sin(clock * 0.16); slider.value = goal; }
    kick *= Math.exp(-dt * 1.6); if (kick < 0.002) kick = 0;
    const horn = clamp(goal + kick, 0, TRAVEL);
    pivot.rotation.z = (horn - MID) * Math.PI / 180; read(horn, goal);
    $('hornPlay').textContent = playing ? 'Pause' : 'Play';
    view.look({ t: [-14.5, 0, -4], half: 28, az: 205, el: 38 });
    view.tag('Encoder chip', V(-34.4, -1, -3)); view.tag('Magnets', V(-30 * Math.cos(0.5), 30 * Math.sin(0.5), -6.5));
  };
}
