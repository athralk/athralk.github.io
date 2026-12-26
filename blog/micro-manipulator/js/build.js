/* The assembly animation. makeBuild draws any moment of it. */
function makeBuild(view, far = 1) {                 // far: how much further away the parts start
  const m = new Machine(view.scene); view.ground(-75.2);
  const whole = { t: [0, 0, 0], half: 122 };

  /* one joint, drawn large: a rod is hooked onto its ball */
  const demo = group(view.scene), rod = group(demo); demo.visible = false;
  part('ball_plate', demo); for (const s of [1, -1]) solid(SPHERE, STEEL, demo, s * PITCH, 0, BALL_Z);
  rod.position.x = PITCH; solid(rodGeometry(1.25, 71), BRASS, rod, 0, 0, ROD_Z + 35.5); part('cord_collet', rod, AXIS_COLOR[1]).position.z = OVAL_Z;
  const cord = solid(new THREE.BufferGeometry(), CORD, demo, PITCH), stops = [0, 1].map(() => solid(SPHERE, STOP, demo));
  const spare = solid(new THREE.BufferGeometry(), CORD, demo, -PITCH), spareStops = [0, 1].map(() => solid(SPHERE, STOP, demo));
  const REST = 11.96, WAY = [[HOLE, REST], [5.3, 13], [5.3, 17.6], [SLOT, 17.6], [SLOT, SEAT]];
  const way = u => { const f = clamp(u) * 4, i = Math.min(3, Math.floor(f)), k = smooth(f - i); return [mix(WAY[i][0], WAY[i + 1][0], k), mix(WAY[i][1], WAY[i + 1][1], k)]; };
  const leg = ([y, z]) => { const l = Math.hypot(y - HOLE, z), p = f => [mix(HOLE, y, f), z * f]; return [p(1 + 2.4 / l), p(1), p(0.66), p(0.33), [HOLE, 0], [HOLE - 0.15, -0.35], [HOLE - 0.5, -0.5]]; };
  function lace(mesh, balls, x, u1, u2) {
    const a = way(u1), b = way(u2), pts = [...leg(a).map(([y, z]) => V(0, y, z)), V(0, 0, -0.5), ...leg(b).reverse().map(([y, z]) => V(0, -y, z))];
    mesh.geometry.dispose(); mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 80, 0.46, 10);
    balls[0].position.set(x + 1.5, a[0], a[1] + 1); balls[1].position.set(x + 1.5, -b[0], b[1] + 1);
  }
  lace(spare, spareStops, -PITCH, 0, 0);

  const frameOn = on => { for (const g of [...Object.values(m.frame), ...m.units.slice(1), ...m.horns.slice(1)]) g.visible = on; };
  const STEPS = [
    { title: 'The middle block', text: 'Everything hangs on this one printed block. It holds the three motors square to each other.', time: 4, cam: { t: [17, 17, 17], half: 62 } },
    { title: 'Three motors', text: 'Each motor sits in its own mount, with its encoder chip already in place.', time: 6.5, cam: { t: [10, 10, 14], half: 122 } },
    { title: 'The horns', text: 'Each horn slides onto its shaft, carrying a row of 17 magnets past the chip.', time: 6, cam: { t: [10, 10, 14], half: 112 } },
    { title: 'The base', text: 'The base comes up from below and holds everything steady.', time: 4, cam: whole },
    { title: 'Calibrate', text: 'Before any rod goes on, each horn swings from stop to stop so the machine can learn its encoder.', time: 6, cam: whole },
    { title: 'The rod joints', text: 'A stretched cord holds each rod on its ball. Pull it up past the oval, slide it in from the side, let go. Then glue.', time: 11, cut: true, cam: { t: [4, 0, 12], half: 18, az: 32, el: 28 } },
    { title: 'Rods to the end effector', text: 'Two rods and two plates make a ladder. One ladder goes on each of three faces.', time: 7.5, cut: true, cam: { t: [22, 22, 22], half: 92 } },
    { title: 'Onto the horns', text: 'The rods come in as one piece, and each ladder meets its horn.', time: 6, cam: whole },
    { title: 'It moves', text: 'Three small turns become one straight, level motion.', time: 7, cam: { t: [20, 20, 20], half: 108 } },
  ];
  let total = 0; for (const s of STEPS) { s.start = total; total += s.time; }
  const away = (g, v, k, home) => { g.visible = k > 0.001; g.position.copy(v).multiplyScalar(1 - k); if (home) g.position.add(home); };
  const from = (x, y, z) => V(x, y, z).multiplyScalar(far);
  function draw(T) {
    let i = STEPS.length - 1; while (STEPS[i].start > T) i--;
    const s = STEPS[i], t = T - s.start, k = (step, a, b) => smooth((T - STEPS[step].start - a) / (b - a));
    demo.visible = i === 5; m.root.visible = i !== 5; view.floor.visible = i > 6 || (i > 2 && i < 5);
    frameOn(i !== 6);
    m.pose(i === 8 ? V(Math.cos(t * 1.8) - 1, Math.sin(t * 1.8), Math.sin(t * 0.9)).multiplyScalar(4.5 * smooth(t) * smooth((s.time - t) / 1)) : V(),
      i === 4 ? [0, 1, 2].map(a => 0.7 * Math.sin(clamp((t - 0.3 - a * 1.75) / 1.7) * 2 * Math.PI)) : undefined);
    if (i !== 6) {
      away(m.frame.block, from(0, 0, 60), k(0, 0, 1.6) || 0.002);
      for (const { a, d, n, C } of ARM) {
        away(m.units[a], d.clone().multiplyScalar(-95 * far), k(1, 0.2 + (a - 1) * 1.3, 2.4 + (a - 1) * 1.3));
        away(m.horns[a], n.clone().multiplyScalar(60 * far), k(2, 0.2 + (a - 1) * 1.2, 2.2 + (a - 1) * 1.2), C);
      }
      away(m.frame.base, from(0, 0, -110), k(3, 0, 2.6));
    }
    m.moving.visible = i >= 6;
    if (i >= 6) {
      const j = k(7, 0.4, 4.4); m.moving.position.set(50, 50, 130).multiplyScalar(i === 6 ? 0 : 1 - j);   // from above: along the view it would look still
      for (const { a, d } of ARM) away(m.arms[a], d.clone().multiplyScalar(-70 * far), i === 6 ? k(6, 0.4 + (a - 1) * 1.6, 2.6 + (a - 1) * 1.6) : 1);
    }
    if (i === 5) {
      const down = smooth(t / 1.8), u1 = clamp((t - 2.2) / 3.4), u2 = clamp((t - 5.9) / 3);
      rod.position.z = 34 * (1 - down); lace(cord, stops, PITCH, u1, u2);
      if (t < 2.2) { view.tag('Joint ball', V(PITCH + 1.6, 0.6, 0.2)); } else if (u1 < 1) view.tag(u1 < 0.45 ? 'Pull up' : 'Slide in', stops[0].position); else if (u2 < 1) view.tag('Other side', stops[1].position.clone().add(V(0, 0, 1.5)));
      else { view.tag('Glue here', stops[0].position); }
      if (t > 1.8 && t < 9.5) view.tag('Oval', V(PITCH + 2.5, 0, OVAL_Z + 1));
    }
    const old = s.cut || !i ? s.cam : STEPS[i - 1].cam, f = smooth(t / 1.6), c = { az: 45, el: 35.264, ...old }, d = { az: 45, el: 35.264, ...s.cam };
    return { t: [0, 1, 2].map(j => mix(c.t[j], d.t[j], f)), half: mix(c.half, d.half, f), az: mix(c.az, d.az, f), el: mix(c.el, d.el, f) };
  }
  return { m, STEPS, total, draw, demo };
}
