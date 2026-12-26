/* The end effector in the readme: it follows a path while the switch is on, or goes where the sliders say. */
/* the path magnified, with the x, y and z part of the position in colour */
function drawPath(canvas, p, trail) {
  const [c, w, h] = paper(canvas), k = Math.min(w / 24, h / 24), at = v => [w / 2 + (v.y - v.x) * 0.7071 * k * 1.25, h / 2 + ((v.x + v.y) * 0.408 - v.z * 0.816) * k * 1.25];
  const line = (a, b, col, wide) => { c.strokeStyle = col; c.lineWidth = wide; c.beginPath(); c.moveTo(...at(a)); c.lineTo(...at(b)); c.stroke(); };
  [V(6.5), V(0, 6.5), V(0, 0, 6.5)].forEach((v, i) => line(v.clone().negate(), v, '#d8d2c4', 1.5));
  const a = V(p.x, 0, 0), b = V(p.x, p.y, 0); line(V(), a, AXIS_COLOR[1], 4); line(a, b, AXIS_COLOR[2], 4); line(b, p, AXIS_COLOR[3], 4);
  c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); trail.forEach((v, i) => i ? c.lineTo(...at(v)) : c.moveTo(...at(v))); c.stroke();
  c.fillStyle = INK; c.beginPath(); c.arc(...at(p), 7, 0, 7); c.fill();
}

function startMotion() {
  const $ = id => document.getElementById(id), view = new View('motionView'), m = new Machine(view.scene); view.ground(-75.2);
  const R = 5, PATHS = {
    Circle: t => V(Math.cos(t) * R, Math.sin(t) * R, 0),
    Square: t => { const f = t / (Math.PI / 2) % 4, i = Math.floor(f), k = smooth(f - i), c = [[1, 1], [-1, 1], [-1, -1], [1, -1]], a = c[i], b = c[(i + 1) % 4]; return V(mix(a[0], b[0], k) * 4.4, mix(a[1], b[1], k) * 4.4, 0); },
    Spiral: t => { const u = t % 25.13 / 25.13, q = 1 - Math.abs(2 * u - 1); return V(Math.cos(t * 2) * R * (0.25 + 0.75 * q), Math.sin(t * 2) * R * (0.25 + 0.75 * q), 5 * (2 * q - 1)); },
    'X only': t => V(Math.sin(t) * 6, 0, 0), 'Y only': t => V(0, Math.sin(t) * 6, 0), 'Z only': t => V(0, 0, Math.sin(t) * 6),
  };
  const p = V(), want = V(), rows = [], toggle = $('moving');
  let path = 'Circle', t = 0, trail = [];
  function move(on) { toggle.checked = on; $('movingText').textContent = on ? 'on' : 'off'; if (!on) want.copy(p); }
  function choose(name) { path = name; t = 0; trail = []; for (const b of $('modes').children) b.setAttribute('aria-pressed', b.textContent === name); }
  toggle.onchange = () => move(toggle.checked);
  for (const n of Object.keys(PATHS)) { const b = document.createElement('button'); b.textContent = n; b.onclick = () => { choose(n); move(true); }; $('modes').append(b); }
  ['X', 'Y', 'Z'].forEach((n, i) => {
    const l = document.createElement('label'), a = document.createElement('span'), o = document.createElement('small'), s = document.createElement('input');
    Object.assign(s, { type: 'range', min: -6, max: 6, step: 0.01, value: 0 }); s.style.setProperty('--c', AXIS_COLOR[i + 1]); s.setAttribute('aria-label', `Move along ${n}, in mm`);
    s.oninput = () => { if (toggle.checked) move(false); want.setComponent(i, +s.value); };
    l.append(a, o, s); $('axes').append(l); rows.push({ n, a, o, s });
  });
  const bare = $('bare');
  bare.onchange = () => { for (const g of [...Object.values(m.frame), ...m.units.slice(1), view.floor]) g.visible = !bare.checked; };
  choose('Circle'); move(!STILL);

  view.frame = dt => {
    if (toggle.checked) { t += dt * 1.1; want.copy(PATHS[path](t)); }
    p.lerp(want, 1 - Math.exp(-dt * 9));
    trail.push(p.clone()); if (trail.length > 420) trail.shift();
    m.pose(p);
    rows.forEach((r, i) => { r.a.textContent = `${r.n}  ${(p.getComponent(i) + 0).toFixed(2)} mm`; r.o.textContent = `horn ${(m.angles[i] * 180 / Math.PI).toFixed(1)}°`; if (toggle.checked) r.s.value = p.getComponent(i); });
    view.look({ t: [6, 6, 4], half: 106 }); drawPath($('inset'), p, trail);
    view.tag('End effector', V(62, 62, 62).add(p));
  };
}
