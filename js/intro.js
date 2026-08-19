/* ===========================================================
   OPENING SEQUENCE
   loader → sound gate → 3D corridor reveal → welcome title
   =========================================================== */
(function () {
  const intro       = document.getElementById('intro');
  if (!intro) return;

  const scene       = document.getElementById('tunnelScene');
  const tunnel      = document.getElementById('tunnel');
  const vignette    = document.querySelector('.tunnel-vignette');
  const loader      = document.getElementById('introLoader');
  const ringFill    = document.getElementById('ringFill');
  const loaderPct   = document.getElementById('loaderPct');
  const gate        = document.getElementById('introGate');
  const gateSkip    = document.getElementById('gateSkip');
  const welcome     = document.getElementById('welcome');
  const enterBtn    = document.getElementById('introEnter');
  const soundToggle = document.getElementById('soundToggle');

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const skipIntro    = new URLSearchParams(location.search).has('skipIntro');

  /* ---------- panel artwork -------------------------------------------
     No external images: each panel is a layered gradient "still" built
     from a muted cinematic palette, so the corridor reads like a wall of
     dim frames without shipping a single asset.                        */
  const PALETTES = [
    ['#0d1418', '#2b4750', '#8fa8a2'],
    ['#151009', '#4e321b', '#b3865d'],
    ['#110e17', '#33294c', '#7e6fa8'],
    ['#0d150f', '#2a452c', '#8fa87a'],
    ['#170d0f', '#4f2426', '#b07a70'],
    ['#0d1117', '#243650', '#7290b0'],
    ['#15120b', '#463e1d', '#a89e6e'],
    ['#0b0d0e', '#20262a', '#6b7479'],
    ['#130a10', '#3f1c31', '#a4718c'],
    ['#0a1210', '#1b3f3a', '#6fa79f']
  ];

  const rand  = (a, b) => a + Math.random() * (b - a);
  const pick  = arr => arr[(Math.random() * arr.length) | 0];

  function makeArt() {
    const [dark, mid, light] = pick(PALETTES);
    const a1 = rand(0, 360) | 0;
    const x1 = rand(15, 85) | 0, y1 = rand(15, 85) | 0;
    const x2 = rand(15, 85) | 0, y2 = rand(15, 85) | 0;
    return [
      `radial-gradient(${rand(20, 46) | 0}% ${rand(20, 46) | 0}% at ${x1}% ${y1}%, ${light}${hex(rand(0.16, 0.4))}, transparent 70%)`,
      `radial-gradient(${rand(30, 60) | 0}% ${rand(30, 60) | 0}% at ${x2}% ${y2}%, ${mid}${hex(rand(0.22, 0.5))}, transparent 72%)`,
      `linear-gradient(${a1}deg, ${dark}, ${mid})`
    ].join(', ');
  }
  // 0..1 alpha → 2-digit hex suffix
  const hex = a => Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0');

  /* ---------- corridor -------------------------------------------------
     Panels sit at a random x/y on the corridor walls and travel toward
     the camera on z. Anything that passes the lens is recycled to the far
     end with fresh art, so the flight never ends.                       */
  const Z_FAR   = 4600;   // spawn depth
  const Z_NEAR  = 260;    // recycle once past this
  const COUNT   = window.innerWidth < 700 ? 34 : 74;

  let panels = [];
  let vw = window.innerWidth, vh = window.innerHeight;

  function spread() {
    // bias positions away from dead centre so the title stays readable
    const sx = vw * 0.62, sy = vh * 0.62;
    let x = rand(-sx, sx);
    let y = rand(-sy, sy);
    if (Math.abs(x) < vw * 0.16 && Math.abs(y) < vh * 0.16) {
      x += (x < 0 ? -1 : 1) * vw * 0.2;
      y += (y < 0 ? -1 : 1) * vh * 0.18;
    }
    return { x, y };
  }

  function resetPanel(p, initial) {
    const { x, y } = spread();
    p.x = x;
    p.y = y;
    p.z = initial ? rand(-Z_FAR, Z_NEAR) : p.z + Z_FAR;

    const landscape = Math.random() > 0.28;
    const w = rand(150, 340);
    p.w = w;
    p.h = landscape ? w / rand(1.35, 1.85) : w * rand(1.05, 1.4);

    p.el.style.width  = p.w + 'px';
    p.el.style.height = p.h + 'px';
    p.el.style.marginLeft = (-p.w / 2) + 'px';
    p.el.style.marginTop  = (-p.h / 2) + 'px';
    p.el.style.backgroundImage = makeArt();
    // a handful of brighter frames break up the murk, as in the reference
    p.el.style.filter = `brightness(${Math.random() < 0.18 ? rand(1.9, 2.8) : rand(0.8, 1.4)})`;

    // panels turn to face the corridor's centre line, like the reference
    p.ry = -(p.x / vw) * 34;
    p.rx = (p.y / vh) * 12;
  }

  function buildPanels() {
    scene.innerHTML = '';
    panels = [];
    const frag = document.createDocumentFragment();
    for (let i = 0; i < COUNT; i++) {
      const el = document.createElement('div');
      el.className = 'panel';
      const p = { el };
      resetPanel(p, true);
      frag.appendChild(el);
      panels.push(p);
    }
    scene.appendChild(frag);
  }

  /* travel speed: a fast rush on reveal that settles into a slow drift */
  let speed = 1500;
  const SPEED_CRUISE = 240;
  let flying = false;
  let lastT = 0;

  function drawPanel(p) {
    p.el.style.transform =
      `translate3d(${p.x}px, ${p.y}px, ${p.z}px) rotateY(${p.ry}deg) rotateX(${p.rx}deg)`;

    // fade up out of the dark, then blow past the lens
    let o;
    if (p.z < -Z_FAR * 0.72)      o = (p.z + Z_FAR) / (Z_FAR * 0.28) * 0.9;
    else if (p.z > -Z_NEAR * 1.4) o = Math.max(0, 1 - (p.z + Z_NEAR * 1.4) / 700);
    else                          o = 0.9;
    p.el.style.opacity = Math.max(0, Math.min(0.85, o)).toFixed(3);
  }

  function frame(t) {
    if (!flying) return;
    const dt = Math.min(0.05, (t - lastT) / 1000 || 0);
    lastT = t;

    speed += (SPEED_CRUISE - speed) * Math.min(1, dt * 0.85);

    for (const p of panels) {
      p.z += speed * dt;
      if (p.z > Z_NEAR) resetPanel(p, false);
      drawPanel(p);
    }
    requestAnimationFrame(frame);
  }

  function startFlight() {
    if (reduceMotion) { panels.forEach(drawPanel); return; }
    flying = true;
    lastT = performance.now();
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', () => {
    vw = window.innerWidth; vh = window.innerHeight;
  }, { passive: true });

  /* ---------- ambient pad ---------------------------------------------
     Synthesized in the browser rather than loaded, so the opening keeps
     its sound without shipping an audio file.                          */
  let audioCtx = null, master = null, audioOn = false;

  function startAudio() {
    if (audioCtx) { master.gain.linearRampToValueAtTime(0.07, audioCtx.currentTime + 1.2); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();

    master = audioCtx.createGain();
    master.gain.value = 0;
    master.connect(audioCtx.destination);

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.7;
    filter.connect(master);

    // low drone + fifth + octave, slightly detuned for movement
    [55, 82.5, 110, 164.8].forEach((f, i) => {
      const osc = audioCtx.createOscillator();
      osc.type = i === 3 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      osc.detune.value = rand(-8, 8);
      const g = audioCtx.createGain();
      g.gain.value = i === 3 ? 0.08 : 0.3 / (i + 1);
      osc.connect(g).connect(filter);
      osc.start();
    });

    // slow filter sweep so the pad breathes
    const lfo = audioCtx.createOscillator();
    lfo.frequency.value = 0.05;
    const lfoGain = audioCtx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();

    master.gain.linearRampToValueAtTime(0.07, audioCtx.currentTime + 2.4);
  }

  function stopAudio() {
    if (!audioCtx) return;
    master.gain.linearRampToValueAtTime(0.0001, audioCtx.currentTime + 0.5);
  }

  function setSound(on) {
    audioOn = on;
    soundToggle.setAttribute('aria-pressed', String(on));
    on ? startAudio() : stopAudio();
  }

  soundToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    setSound(!audioOn);
  });

  /* ---------- phase machine ------------------------------------------- */
  let phase = 'loading';

  function runLoader() {
    const started = performance.now();
    const MIN_MS = 1900;
    (function tick(now) {
      const p = Math.min(1, (now - started) / MIN_MS);
      // ease out so the counter slows as it lands
      const eased = 1 - Math.pow(1 - p, 2.2);
      ringFill.style.strokeDashoffset = (81.68 * (1 - eased)).toFixed(2);
      loaderPct.textContent = Math.round(eased * 100);
      if (p < 1) requestAnimationFrame(tick);
      else toGate();
    })(performance.now());
  }

  function toGate() {
    phase = 'gate';
    loader.classList.add('out');
    setTimeout(() => {
      gate.classList.add('live');
      gate.style.pointerEvents = 'auto';
    }, 420);
  }

  function toReveal(withSound) {
    if (phase !== 'gate') return;
    phase = 'reveal';

    if (withSound) setSound(true);

    gate.classList.remove('live');
    gate.classList.add('out');
    gate.style.pointerEvents = 'none';

    setTimeout(() => {
      tunnel.classList.add('live');
      vignette.classList.add('live');
      startFlight();
      welcome.classList.add('live');
      soundToggle.classList.add('live');
    }, 520);

    // the way out appears once the title has landed
    setTimeout(() => enterBtn.classList.add('live'), 3600);
  }

  function toSite() {
    if (phase === 'done') return;
    phase = 'done';

    // a last push down the corridor as the intro lets go
    speed = 2600;
    intro.classList.add('done');
    document.body.classList.remove('intro-active');
    stopAudio();

    setTimeout(() => {
      intro.classList.add('gone');
      flying = false;
      scene.innerHTML = '';
      document.dispatchEvent(new CustomEvent('intro:done'));
    }, 1200);
  }

  /* ---------- input ---------------------------------------------------- */
  intro.addEventListener('click', () => {
    if (phase === 'gate') toReveal(true);
    else if (phase === 'reveal') toSite();
  });

  gateSkip.addEventListener('click', (e) => {
    e.stopPropagation();
    toReveal(false);
  });

  enterBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toSite();
  });

  document.addEventListener('keydown', (e) => {
    if (phase === 'done') return;
    if (e.key === 'Escape') { toReveal(false); toSite(); }
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      phase === 'gate' ? toReveal(true) : toSite();
    }
  });

  // scrolling out of the reveal enters the site, like the reference
  window.addEventListener('wheel', () => { if (phase === 'reveal') toSite(); }, { passive: true });
  window.addEventListener('touchmove', () => { if (phase === 'reveal') toSite(); }, { passive: true });

  /* ---------- go ------------------------------------------------------- */
  if (skipIntro) {
    intro.classList.add('done', 'gone');
    document.body.classList.remove('intro-active');
    phase = 'done';
    document.addEventListener('DOMContentLoaded', () =>
      document.dispatchEvent(new CustomEvent('intro:done')));
  } else {
    buildPanels();
    panels.forEach(drawPanel);
    runLoader();
  }
})();
