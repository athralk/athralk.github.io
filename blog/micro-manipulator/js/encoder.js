/* What the AS5600 sees. The field is the sum of 17 small magnets (dipoles) at their CAD positions.
 * Horn frame: shaft along z, chip on the -x side. Angles in degrees. */
const TRAVEL = 84.5, PAIR = 11.25, MID = TRAVEL / 2;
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
  return { hall, a };
}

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

/* draws the field around the chip, and what the chip sees */
function makeReader(root) {                       // root holds the element marked data-r=field
  const flat = document.createElement('canvas'); root.querySelector('[data-r=field]').append(flat);
  flat.setAttribute('role', 'img'); flat.setAttribute('aria-label', 'Compass needles around the chip, turning as the magnets pass');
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
  return horn => drawField(horn - MID, chip(horn - MID));
}

function startEncoder() {
  const view = new View('hornView', { shadow: false }), pivot = makeHorn(view.scene), read = makeReader(document.getElementById('encoder')), $ = id => document.getElementById(id);
  let goal = 42, clock = 0, playing = !STILL;
  const slider = $('hornAngle');
  slider.oninput = () => { goal = +slider.value; playing = false; };
  $('hornPlay').onclick = () => { playing = !playing; if (playing) clock = Math.asin(clamp((goal - 42.25) / 37.5, -1, 1)) / 0.16; };

  view.seek = d => { goal = d; playing = false; };
  view.frame = dt => {
    if (playing) { clock += dt; goal = 42.25 + 37.5 * Math.sin(clock * 0.16); slider.value = goal; }
    const horn = goal;
    pivot.rotation.z = (horn - MID) * Math.PI / 180; read(horn);
    $('hornPlay').textContent = playing ? 'Pause' : 'Play';
    view.look({ t: [-14.5, 0, -4], half: 28, az: 205, el: 38 });
    view.tag('Encoder chip', V(-34.4, -1, -3)); view.tag('Magnets', V(-30 * Math.cos(0.5), 30 * Math.sin(0.5), -6.5));
  };
}
