/* Loads the parts, starts the film and the readme, and draws whatever is on the screen. */
(async () => {
  startLoop();
  try { await Promise.all([loadParts(), document.fonts.ready]); } catch (e) {
    const notice = document.getElementById('notice'); notice.hidden = false;
    notice.textContent = location.protocol === 'file:' ? 'The 3D parts need a small local server. In this folder run: python -m http.server' : 'The 3D parts did not load: ' + e.message;
    return;
  }
  startFilm(); startMotion(); startEncoder();
  let last = performance.now();
  requestAnimationFrame(function loop(now) {
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000); last = now;
    for (const v of VIEWS) if (v.seen) { v.frame(dt); v.render(); }
    requestAnimationFrame(loop);
  });
})();
