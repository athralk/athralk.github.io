/* The film: one scene, one camera, one clock. Every picture depends only on the time, so it can be moved freely. */
function startFilm() {
  const $ = id => document.getElementById(id), box = $('film');
  const view = new View('scene'), build = makeBuild(view, 3), { m } = build, S = build.STEPS, read = makeReader(box);
  const closeup = group(view.scene), pivot = makeHorn(closeup);          // horn 1 again, with the poles of its magnets coloured
  closeup.position.copy(ARM[0].C); closeup.rotation.z = Math.PI / 2;

  /* ---------- helpers ---------- */
  const span = (t, a, b, soft = 0.25) => smooth((t - a) / soft) * smooth((b - t) / soft);          // fades in at a, out at b
  const keys = (t, list) => { let i = 0; while (i < list.length - 2 && t > list[i + 1][0]) i++; const [a, x] = list[i], [b, y] = list[i + 1]; return mix(x, y, smooth((t - a) / (b - a))); };
  const pieces = () => [[m.frame.block, V(60, 60, -330)], [m.frame.base, V(0, 0, -330)],
    ...ARM.flatMap(({ a, d, n, C }) => [[m.units[a], a === 1 ? V(0, 0, -330) : d.clone().multiplyScalar(-330), 0], [m.horns[a], n.clone().multiplyScalar(300), C]])];
  function scatter(q, keep) {                                              // 0 = assembled, 1 = everything but `keep` has left
    for (const [g, v, home] of pieces()) {
      const k = g === keep ? 0 : q; g.visible = k < 0.995; g.position.copy(v).multiplyScalar(k); if (home) g.position.add(home);
    }
  }
  function assembled(rods) {
    build.demo.visible = closeup.visible = false; m.root.visible = true; m.moving.visible = rods; view.floor.visible = true;
    m.moving.position.set(0, 0, 0); for (const { a } of ARM) { m.arms[a].visible = true; m.arms[a].position.set(0, 0, 0); }
    scatter(0);
  }
  const ISO = { az: 45, el: 35.264 }, WHOLE = { t: [0, 0, 0], half: 126, ...ISO };

  /* ---------- the parts of the film ---------- */
  const say = (a, title, text, big = '', note = '') => ({ a, title, text, big, note });
  const first = 2;                                                          // in the build's own time: the block is already there
  const run = (t, list) => { let i = list.length - 1; while (i && list[i][0] > t) i--; const [a, b, from, to] = list[i]; return mix(from, to, clamp((t - a) / (b - a))); };
  const OPEN = 5, BUILD = 11, JOINT = 9, LADDER = 14.5, RODS = 19, SPIN = 15, MOVE = 10;         // seconds
  const film = [
    { time: OPEN, words: [say(0.1, 'Moves too small to see', 'Three motors and six rods carry one small block.', '< 5 µm', 'least count, our smallest step')],
      draw(t) {
        t *= 4 / OPEN; assembled(true); const q = smooth((t - 2.3) / 1.7) ** 1.4, w = 2.2 * t;
        m.pose(V(Math.sin(w), 1 - Math.cos(w), Math.sin(w * 0.7)).multiplyScalar(4 * smooth((2.4 - t) / 0.8)));
        scatter(q, m.frame.block); m.moving.position.set(0, 0, 330 * q); m.moving.visible = q < 0.995; view.floor.visible = q < 0.25;
        const c = S[0].cam, f = smooth((t - 2.4) / 1.6); return { t: c.t.map(x => x * f), half: mix(WHOLE.half, c.half, f), ...ISO };
      } },
    { time: BUILD, words: [say(0, 'Built around one block', 'Each motor brings its own horn and its own row of magnets.', '3', 'motors, one for each direction'),
      say(0.784 * BUILD, 'On a solid base', 'The base comes up from below and holds everything steady.', '1', 'base carries all three motors')],
      draw(t) { closeup.visible = false; return build.draw(run(t, [[0, BUILD, first, S[4].start - 0.01]])); } },
    { time: SPIN, words: [say(0.3, 'The magnetic field', 'Every horn carries a row of magnets, each one flipped against the next. The needles show the field between them.', '17', 'magnets on every horn'),
      say(7, 'What the encoder sees', 'The chip stays still. As the magnets pass, the field turns, and the arrow shows the direction it sees.', '11.25°', 'of horn turns the field full circle')],
      draw(t) {
        assembled(false); m.pose(V());
        const q = smooth(t / 1.7) * smooth((SPIN - t) / 1.4), horn = keys(t, [[1.4, 42.25], [7.2, 62], [13.6, 42.25], [SPIN, 42.25]]);
        scatter(q); m.horns[1].visible = false; closeup.visible = true; pivot.rotation.z = (horn - MID) * Math.PI / 180; view.floor.visible = q < 0.2;
        read(horn, horn);
        if (t > 1.7 && t < 13.5) { view.tag('Magnets', closeup.localToWorld(V(-30 * Math.cos(0.5), 30 * Math.sin(0.5), -6.5))); view.tag('Encoder chip', closeup.localToWorld(V(-34.4, -1, -3))); }
        const c = closeup.localToWorld(V(-16, 0, -5));
        return { t: [c.x, c.y, c.z].map(x => x * q), half: mix(WHOLE.half, 50, q), az: mix(45, -65, q), el: mix(ISO.el, 38, q), left: q };
      } },
    { time: RODS, words: [say(0.1, 'Rods on balls', 'A stretched cord holds each rod on its ball: pull up, slide in, let go.', '12', 'joints, one at each end of six rods'),
      say(JOINT, 'Back together', 'Three pairs of rods carry the end effector.', '6', 'rods, all the same length')],
      draw(t) {
        closeup.visible = false;
        return build.draw(run(t, [[0, JOINT, S[5].start + 0.2, S[5].start + 10], [JOINT, LADDER, S[6].start, S[6].start + 6.6], [LADDER, RODS, S[7].start, S[7].start + 4.8]]));
      } },
    { time: MOVE, words: [say(0.1, 'How it moves', 'One horn for each direction. The paired rods stay parallel, so the block slides without turning.')],
      draw(t) {
        assembled(true); m.pose(path(t));
        const zoom = smooth(t / 1) * smooth((MOVE - t) / 0.8); return { t: [22 * zoom, 22 * zoom, 20 * zoom], half: mix(WHOLE.half, 104, zoom), ...ISO };
      } },
  ];
  function path(t) {                                                        // along x, y and z, then a circle
    const p = V(), one = (a, i) => { const u = (t - a) / 1.6; if (u > 0 && u < 1) p.setComponent(i, 6 * Math.sin(2 * Math.PI * u) * smooth(u * 5) * smooth((1 - u) * 5)); };
    one(0.2, 0); one(1.8, 1); one(3.4, 2);
    const c = span(t, 5, MOVE - 0.3, 0.7) * 5, w = (t - 5) * 2.9; return p.add(V(Math.cos(w) * c, Math.sin(w) * c, 0));
  }
  let total = 0; for (const f of film) { f.start = total; total += f.time; }
  const at = i => film[i].start, words = film.flatMap(f => f.words.map(w => ({ ...w, a: f.start + w.a })));
  words.forEach((w, i) => { w.b = words[i + 1]?.a ?? total - 0.3; });
  const cuts = [0, JOINT, LADDER].map(t => at(3) + t);                      // scene changes, softened

  /* ---------- one picture ---------- */
  const caption = $('caption'), [head, text] = [caption.children[0], caption.children[1]], axes = [...$('position').querySelectorAll('p')];
  axes.forEach((p, i) => { p.style.color = AXIS_COLOR[i + 1]; });
  let said = null;
  function picture(T) {
    let i = film.length - 1; while (film[i].start > T) i--;
    const f = film[i], t = T - f.start, cam = f.draw(t), wide = innerWidth > 800;
    const near = cam.left || 0;
    view.look({ ...cam, half: cam.half * (wide ? 1.16 : mix(0.96, 1.1, near)), rise: wide ? mix(0.02, 0.06, near) : mix(0, 0.22, near) });

    const w = words.find(o => T >= o.a && T < o.b);
    if (w && w !== said) { said = w; head.textContent = w.title; text.textContent = w.text; $('fact').children[0].textContent = w.big; $('fact').children[1].textContent = w.note; }
    caption.style.opacity = w ? span(T, w.a, w.b, 0.2) : 0;
    $('fact').style.opacity = w && w.big ? span(T, w.a, w.b, 0.2) : 0;
    const inside = i === 2, show = (id, a, b) => { $(id).style.opacity = inside ? span(t, a, b, 0.35) : 0; };
    show('fieldView', 2, 13.7);
    const moving = i === 4 ? span(t, 0.2, MOVE - 0.3, 0.4) : 0; $('position').style.opacity = moving;
    if (moving) {
      const p = path(t), trail = []; for (let k = 60; k >= 0; k--) trail.push(path(Math.max(0, t - k * 0.033)));
      axes.forEach((e, k) => { e.innerHTML = `<span>${'XYZ'[k]}</span><span>${(p.getComponent(k) + 0).toFixed(2)} mm</span>`; }); drawPath($('path'), p, trail);
    }
    $('veil').style.opacity = Math.max(...cuts.map(c => 1 - smooth(Math.abs(T - c) / 0.5)), 1 - smooth(T / 0.3), 1 - smooth((total - T) / 0.2));
    $('seek').value = T / total * 1000;
  }

  /* ---------- player ---------- */
  let T = 0, playing = !STILL, idle;
  for (const f of film.slice(1)) { const i = document.createElement('i'); i.style.left = f.start / total * 100 + '%'; $('track').append(i); }
  const toggle = () => { playing = !playing; };
  $('play').onclick = toggle; view.el.onclick = toggle;
  $('seek').oninput = e => { T = Math.min(total - 0.01, e.target.value / 1000 * total); };
  $('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : box.requestFullscreen();
  const awake = () => { box.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => playing && box.classList.add('idle'), 1500); };
  for (const e of ['pointermove', 'pointerdown', 'keydown']) box.addEventListener(e, awake); awake();
  addEventListener('keydown', e => {                                        // only while the film is what you look at
    if (scrollY > innerHeight / 2 || /INPUT|BUTTON|A|SUMMARY/.test(e.target.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); toggle(); }
    if (/Arrow(Left|Right)/.test(e.key)) T = clamp(T + (e.key === 'ArrowRight' ? 2 : -2), 0, total - 0.01);
  });
  const still = parseFloat(new URLSearchParams(location.search).get('t'));  // ?t=40 opens paused at 40 seconds
  if (!isNaN(still)) { T = Math.min(still, total - 0.01); playing = false; }
  view.frame = dt => {
    if (playing) T = (T + dt) % total;
    picture(T); $('play').textContent = playing ? 'Pause' : 'Play';
  };
}
