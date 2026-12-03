/* ==========================================================================
   AETHER Ø1 — Main Interactive Application, Scroll Choreography & UI (v2)
   setViewOffset true-center orbiting, continuous keyframe interpolation,
   full 390px mobile framing, non-overlapping clamped pins, WAI-ARIA modal.
   ========================================================================== */
(function () {
  'use strict';

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = prefersReducedMotion.matches;
  prefersReducedMotion.addEventListener('change', (e) => { reducedMotion = e.matches; });

  const state = {
    finish: 'obsidian',
    finishName: 'Obsidian Titanium',
    accentHex: '#d4af7a',
    trim: 'champagne',
    trimName: '24K Champagne',
    engraving: 'AETHER Ø1',
    edition: 'standard',
    editionLabel: 'AETHER Ø1 Flagship',
    price: 890,
    manualExplode: null,
    manualExplodeChapter: null,
    highlightedPart: null,
    engraveFocus: false,
    engraveBlurTimer: null,
    zoomMultiplier: 1.0,
    userDragging3D: false,
    spatialAutoOrbit: true,
    spatialAzimuth: 0,
    spatialDist: 0.65,
    activeChapter: 'hero',
    activeSectionId: 'hero',
    inSolidZone: false,
    solidEnteredAt: 0,
    labVisible: false
  };

  /* ------------------------------------------------------------------------
     1. SMOOTH CALIBRATION LOADER PACING (Item 18a)
     ------------------------------------------------------------------------ */
  const loaderEl = document.getElementById('loader');
  const loaderFill = document.getElementById('loader-ring-fill');
  const loaderStatus = document.getElementById('loader-status');

  function renderLoaderBar(pct, label) {
    if (loaderFill) {
      const offset = 264 - (264 * Math.min(100, pct)) / 100;
      loaderFill.style.strokeDashoffset = String(offset);
    }
    if (loaderStatus) {
      loaderStatus.textContent = `${label} · ${Math.round(pct)}%`;
    }
  }

  function runLoaderSequence() {
    if (reducedMotion) {
      renderLoaderBar(100, 'READY · 60 FPS');
      if (loaderEl) loaderEl.classList.add('is-hidden');
      return;
    }
    const tStart = performance.now();
    const dur = 540;
    function step(now) {
      const p = Math.min(1, (now - tStart) / dur);
      const pct = p * 100;
      const lbl = pct < 38 ? 'COMPILING PBR SHADERS'
        : pct < 75 ? 'SCULPTING TITANIUM UNIBODY'
        : pct < 98 ? 'CALIBRATING SPATIAL DSP'
        : 'READY · 60 FPS';
      renderLoaderBar(pct, lbl);
      if (p < 1) {
        requestAnimationFrame(step);
      } else if (loaderEl) {
        setTimeout(() => loaderEl.classList.add('is-hidden'), 120);
      }
    }
    requestAnimationFrame(step);
  }

  /* ------------------------------------------------------------------------
     2. THREE.JS STUDIO SCENE, BOKEH SPRITES & VIEW-OFFSET CAMERA
     ------------------------------------------------------------------------ */
  const stageEl = document.getElementById('webgl-stage');
  const canvas = document.getElementById('webgl-canvas');

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(stageEl.clientWidth || window.innerWidth, stageEl.clientHeight || window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 60);
  camera.position.set(0, 0.12, 5.7);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  // Balanced 3-Point Studio Lighting (No harsh pinpoint hotspot, Item 13d)
  const keyLight = new THREE.SpotLight(0xfff6ea, 3.1, 28, Math.PI / 3.6, 0.75, 1);
  keyLight.position.set(4.6, 6.4, 5.8);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x98beff, 1.95);
  rimLight.position.set(-5.2, 3.4, -4.6);
  scene.add(rimLight);

  const accentLight = new THREE.DirectionalLight(0xd4af7a, 1.25);
  accentLight.position.set(3.2, -3.4, 3.8);
  scene.add(accentLight);

  // Soft Circular Radial-Gradient Bokeh Dust Sprite (Item 16)
  function createDustBokehTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255, 244, 222, 1)');
    g.addColorStop(0.38, 'rgba(235, 210, 170, 0.45)');
    g.addColorStop(1, 'rgba(235, 210, 170, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  const dustCount = 95;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 11;
    dustPos[i * 3 + 1] = (Math.random() - 0.5) * 7;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 6 - 1.2;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    map: createDustBokehTexture(),
    color: 0xe8d0aa,
    size: 0.085,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  // Stage Rig centered at (0,0,0) so OrbitControls always orbits & zooms the headphones cleanly (Item 5)
  const modelRig = new THREE.Group();
  const spinGroup = new THREE.Group();
  modelRig.add(spinGroup);
  scene.add(modelRig);

  const headphone = window.AetherModel.createAetherHeadphone();
  spinGroup.add(headphone.root);

  const DEFAULT_ORBIT_TARGET = new THREE.Vector3(0, 0.12, 0);
  const ENGRAVE_ORBIT_TARGET = new THREE.Vector3(0.56, -0.68, 0.08);
  const desiredOrbitTarget = DEFAULT_ORBIT_TARGET.clone();

  const controls = new THREE.OrbitControls(camera, stageEl);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.minPolarAngle = Math.PI * 0.14;
  controls.maxPolarAngle = Math.PI * 0.86;
  controls.target.copy(DEFAULT_ORBIT_TARGET);

  controls.addEventListener('start', () => { state.userDragging3D = true; });
  controls.addEventListener('end', () => { state.userDragging3D = false; });

  stageEl.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? 0.08 : -0.08;
      state.zoomMultiplier = Math.max(0.62, Math.min(1.55, state.zoomMultiplier + delta));
    }
  }, { passive: false });

  /* ------------------------------------------------------------------------
     3. CONTINUOUS SCROLL INTERPOLATION & RESPONSIVE KEYFRAMES (Items 3, 5, 7, 8, 14)
     ------------------------------------------------------------------------ */
  const storyCards = document.querySelectorAll('.story-card');
  const cardObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) entry.target.classList.add('in-view');
    });
  }, { threshold: 0.18 });
  storyCards.forEach((c) => cardObserver.observe(c));

  const labSectionEl = document.getElementById('acoustic-lab');
  const labObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => { state.labVisible = entry.isIntersecting; });
  }, { rootMargin: '160px 0px' });
  if (labSectionEl) labObserver.observe(labSectionEl);

  const scrollBar = document.getElementById('scroll-progress');
  const stageHud = document.getElementById('stage-hud');
  const explodeSlider = document.getElementById('explode-slider');
  const explodePct = document.getElementById('explode-pct');
  const hudExplodeBtn = document.getElementById('hud-explode');

  const poseTarget = {
    offX: 0,
    offY: 0,
    dist: 5.7,
    rx: 0.08,
    ry: -0.54,
    rz: 0.02,
    explode: 0
  };
  const currentViewOffset = { x: 0, y: 0 };

  function smoothstep(a, b, x) {
    const t = Math.max(0, Math.min(1, (x - a) / Math.max(0.0001, b - a)));
    return t * t * (3 - 2 * t);
  }

  function lerp(a, b, t) { return a + (b - a) * t; }

  function getKeyframes(w, h) {
    const isMobile = w <= 860;
    return {
      hero: {
        offX: isMobile ? 0 : -Math.round(w * 0.22),
        offY: 0,
        dist: isMobile ? 6.35 : 6.65,
        rx: 0.08, ry: -0.54, rz: 0.02, explode: 0
      },
      chapter1: {
        offX: isMobile ? 0 : Math.round(w * 0.265),
        offY: 0,
        dist: isMobile ? 6.20 : 6.60,
        rx: 0.15, ry: -1.42, rz: -0.04, explode: 0
      },
      chapter2: {
        offX: isMobile ? Math.round((stageEl.clientWidth || w) * 0.125) : -Math.round(w * 0.085),
        offY: isMobile ? Math.round((stageEl.clientHeight || h) * 0.065) : Math.round(h * 0.038),
        dist: isMobile ? 8.95 : 9.20,
        rx: 0.20,
        ry: isMobile ? -0.68 : -0.66,
        rz: 0.03,
        explode: 1.0
      },
      chapter3: {
        offX: isMobile ? 0 : Math.round(w * 0.25),
        offY: isMobile ? 0 : Math.round(h * 0.02),
        dist: isMobile ? 6.25 : 6.50,
        rx: 0.40, ry: -0.34, rz: 0.0, explode: 0
      },
      config: {
        offX: isMobile ? 0 : -Math.round(w * 0.22),
        offY: 0,
        dist: isMobile ? 6.30 : 6.55,
        rx: 0.08, ry: -0.92, rz: 0.02, explode: 0
      }
    };
  }

  function clearManualExplodeAndHighlights() {
    state.manualExplode = null;
    state.manualExplodeChapter = null;
    state.highlightedPart = null;
    if (hudExplodeBtn) hudExplodeBtn.classList.remove('is-active');
    headphone.setHighlightPart(null);
    document.querySelectorAll('.part-pill.active, .callout-pin.active').forEach((el) => el.classList.remove('active'));
  }

  function syncActiveNav(sectionId) {
    if (state.activeSectionId === sectionId) return;
    state.activeSectionId = sectionId;
    document.querySelectorAll('[data-nav-link]').forEach((a) => {
      const target = a.getAttribute('data-nav-link');
      const match = target === sectionId || (sectionId === 'chapter-3' && target === 'chapter-2') || (sectionId === 'reserve-cta' && target === 'faq');
      a.classList.toggle('active', match);
    });
  }

  const SECTION_LIST = ['hero', 'chapter-1', 'chapter-2', 'chapter-3', 'finishes', 'acoustic-lab', 'specs', 'compare', 'faq', 'reserve-cta'];

  function computeScrollChoreography() {
    const scrollY = window.scrollY || window.pageYOffset;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const docH = Math.max(1, document.documentElement.scrollHeight - h);

    if (scrollBar) {
      scrollBar.style.transform = `scaleX(${Math.min(1, Math.max(0, scrollY / docH))})`;
    }

    camera.fov = w <= 860 ? 42 : 36;

    // Determine active section for Navbar & Auto-Orbit (Item 14)
    let currentSecId = 'hero';
    for (let i = 0; i < SECTION_LIST.length; i++) {
      const el = document.getElementById(SECTION_LIST[i]);
      if (el && el.getBoundingClientRect().top <= (w <= 860 ? h * 0.58 : h * 0.46)) {
        currentSecId = SECTION_LIST[i];
      }
    }
    syncActiveNav(currentSecId);

    const chapMap = {
      'hero': 'hero',
      'chapter-1': 'chapter1',
      'chapter-2': 'chapter2',
      'chapter-3': 'chapter3',
      'finishes': 'config',
      'acoustic-lab': 'lab',
      'specs': 'specs',
      'compare': 'compare',
      'faq': 'faq',
      'reserve-cta': 'cta'
    };
    const nextChapter = chapMap[currentSecId] || 'hero';

    // Reset stuck manual explode & part highlights when scrolling away from the chapter where it was set (Item 7)
    if (nextChapter !== state.activeChapter) {
      if (state.manualExplode !== null && state.manualExplodeChapter && nextChapter !== state.manualExplodeChapter) {
        clearManualExplodeAndHighlights();
      }
      if (state.engraveFocus && nextChapter !== 'config') {
        setEngraveFocus(false);
      }
      state.activeChapter = nextChapter;
    }

    const labEl = document.getElementById('acoustic-lab');
    const labTop = labEl ? labEl.getBoundingClientRect().top : 99999;
    const nextSolid = labTop < (w <= 860 ? h * 0.48 : h * 0.42);
    if (nextSolid !== state.inSolidZone) {
      state.inSolidZone = nextSolid;
      if (nextSolid) state.solidEnteredAt = performance.now();
      stageEl.classList.toggle('dimmed-stage', nextSolid);
      stageHud.classList.toggle('hud-hidden', nextSolid);
    }

    // Continuous smooth keyframe blending across the 5 3D showcase sections
    const kf = getKeyframes(w, h);
    const stageOrder = [
      { id: 'hero', key: 'hero' },
      { id: 'chapter-1', key: 'chapter1' },
      { id: 'chapter-2', key: 'chapter2' },
      { id: 'chapter-3', key: 'chapter3' },
      { id: 'finishes', key: 'config' }
    ];

    const anchorsY = stageOrder.map((s) => {
      const el = document.getElementById(s.id);
      return el ? el.offsetTop : 0;
    });

    let kA = kf.hero, kB = kf.hero, blend = 0;
    const probeY = scrollY + (w <= 860 ? h * 0.56 : h * 0.36);

    if (probeY <= anchorsY[0] + h * 0.25) {
      kA = kB = kf.hero; blend = 0;
    } else if (probeY >= anchorsY[anchorsY.length - 1]) {
      kA = kB = kf.config; blend = 0;
    } else {
      for (let i = 0; i < anchorsY.length - 1; i++) {
        const y0 = anchorsY[i];
        const y1 = anchorsY[i + 1];
        if (probeY >= y0 && probeY <= y1) {
          kA = kf[stageOrder[i].key];
          kB = kf[stageOrder[i + 1].key];
          blend = smoothstep(y0 + (y1 - y0) * 0.12, y1 - (y1 - y0) * 0.12, probeY);
          break;
        }
      }
    }

    poseTarget.offX = lerp(kA.offX, kB.offX, blend);
    poseTarget.offY = lerp(kA.offY, kB.offY, blend);
    poseTarget.dist = lerp(kA.dist, kB.dist, blend);
    poseTarget.rx   = lerp(kA.rx, kB.rx, blend);
    poseTarget.ry   = lerp(kA.ry, kB.ry, blend);
    poseTarget.rz   = lerp(kA.rz, kB.rz, blend);
    poseTarget.explode = lerp(kA.explode, kB.explode, blend);
  }

  window.addEventListener('scroll', computeScrollChoreography, { passive: true });

  /* ------------------------------------------------------------------------
     4. CLAMPED & REPULSED 3D CALLOUT PINS (Zero Overlap / Clipping, Item 8)
     ------------------------------------------------------------------------ */
  const pinEls = {};
  document.querySelectorAll('.callout-pin').forEach((el) => {
    const key = el.getAttribute('data-pin');
    pinEls[key] = el;
    el.addEventListener('mouseenter', () => {
      headphone.setHighlightPart(key);
      window.AetherAudio.playHover();
    });
    el.addEventListener('mouseleave', () => {
      const activePill = document.querySelector('.part-pill.active');
      headphone.setHighlightPart(activePill ? activePill.getAttribute('data-highlight') : null);
    });
    el.addEventListener('click', () => {
      const wasActive = el.classList.contains('active');
      document.querySelectorAll('.callout-pin').forEach((p) => p.classList.remove('active'));
      if (!wasActive) {
        el.classList.add('active');
        headphone.setHighlightPart(key);
      } else {
        headphone.setHighlightPart(null);
      }
    });
  });

  const projVec = new THREE.Vector3();
  function updateCalloutPins() {
    const ch = state.activeChapter;
    const exp = headphone.getExplode();
    const w = window.innerWidth;
    const h = window.innerHeight;
    const showSet = new Set();

    if (!state.inSolidZone && w >= 720) {
      if (ch === 'chapter1' && exp < 0.3) {
        showSet.add('sapphire');
        showSet.add('crown');
      } else if (ch === 'chapter2' || (state.manualExplode !== null && exp > 0.45 && ch !== 'chapter3')) {
        showSet.add('sapphire');
        showSet.add('pcb');
        showSet.add('stator');
        showSet.add('diaphragm');
        showSet.add('cushion');
        if (state.highlightedPart === 'shell' || state.highlightedPart === 'baffle') {
          showSet.add(state.highlightedPart);
        }
      } else if (ch === 'chapter3' && exp < 0.25) {
        showSet.add('canopy');
      }
    }

    const visibleItems = [];
    Object.keys(pinEls).forEach((key) => {
      const el = pinEls[key];
      const anchor = headphone.anchors[key];
      if (!anchor || !showSet.has(key)) {
        el.classList.remove('visible');
        return;
      }
      anchor.getWorldPosition(projVec);
      projVec.project(camera);
      if (projVec.z > 1) {
        el.classList.remove('visible');
        return;
      }
      let sx = (projVec.x * 0.5 + 0.5) * w;
      let sy = (-projVec.y * 0.5 + 0.5) * h - 14;
      sx = Math.max(20, Math.min(w - 20, sx));
      sy = Math.max(88, Math.min(h - 92, sy));
      visibleItems.push({ key, el, sx, sy });
    });

    // Sort top-to-bottom and apply vertical separation pass so pins NEVER collide
    visibleItems.sort((a, b) => a.sy - b.sy);
    const minGap = 36;
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 1; i < visibleItems.length; i++) {
        const diff = visibleItems[i].sy - visibleItems[i - 1].sy;
        if (diff < minGap) {
          const push = (minGap - diff) * 0.5;
          visibleItems[i - 1].sy = Math.max(86, visibleItems[i - 1].sy - push);
          visibleItems[i].sy = Math.min(h - 88, visibleItems[i].sy + push);
        }
      }
    }

    // Card-aware safe right boundary so pins never tuck beneath right-aligned story cards!
    let rightLimit = w - 20;
    if (ch === 'chapter1' || ch === 'chapter3') {
      const activeSec = document.getElementById(ch === 'chapter1' ? 'chapter-1' : 'chapter-3');
      const cardEl = activeSec ? activeSec.querySelector('.story-card') : null;
      if (cardEl) rightLimit = Math.min(rightLimit, cardEl.getBoundingClientRect().left - 18);
    }

    visibleItems.forEach((item) => {
      const tagW = item.el.offsetWidth || 195;
      const flipLeft = (item.sx + tagW) > rightLimit;
      item.el.classList.toggle('flip-left', flipLeft);
      const drawX = flipLeft ? Math.max(14, item.sx - tagW + 11) : item.sx;
      item.el.style.transform = `translate3d(${drawX.toFixed(1)}px, ${item.sy.toFixed(1)}px, 0)`;
      item.el.classList.add('visible');
    });
  }
  /* ------------------------------------------------------------------------
     5. UI CONTROLS: NAV, SOUND, HUD, CONFIGURATOR, LAB, FAQ & PRE-ORDER
     ------------------------------------------------------------------------ */
  // Mobile Hamburger Menu (Item 3a)
  const mobileMenuBtn = document.getElementById('mobile-menu-btn');
  const mobileNavDrawer = document.getElementById('mobile-nav-drawer');

  function setMobileMenuOpen(open) {
    if (!mobileMenuBtn || !mobileNavDrawer) return;
    if (!open && document.activeElement && mobileNavDrawer.contains(document.activeElement)) {
      mobileMenuBtn.focus({ preventScroll: true });
    }
    mobileNavDrawer.classList.toggle('open', open);
    mobileMenuBtn.setAttribute('aria-expanded', String(open));
    mobileNavDrawer.setAttribute('aria-hidden', String(!open));
    if (open) {
      mobileNavDrawer.inert = false;
      mobileNavDrawer.removeAttribute('inert');
    } else {
      mobileNavDrawer.inert = true;
    }
    mobileMenuBtn.textContent = open ? '✕' : '☰';
  }

  if (mobileMenuBtn) {
    mobileMenuBtn.addEventListener('click', () => {
      setMobileMenuOpen(!mobileNavDrawer.classList.contains('open'));
    });
  }
  document.querySelectorAll('#mobile-nav-drawer a').forEach((a) => {
    a.addEventListener('click', () => setMobileMenuOpen(false));
  });

  // Synchronized Sound & Demo Buttons (Item 10.1)
  const soundToggleBtn = document.getElementById('sound-toggle');
  const soundStateWord = document.getElementById('sound-state-word');
  const demoPlayBtn = document.getElementById('demo-play-btn');
  const demoPlayIcon = document.getElementById('demo-play-icon');
  const demoPlayText = document.getElementById('demo-play-text');

  function syncAllAudioUI() {
    const on = window.AetherAudio.isEnabled();
    soundToggleBtn.classList.toggle('sound-on', on);
    soundToggleBtn.setAttribute('aria-pressed', String(on));
    if (soundStateWord) soundStateWord.textContent = on ? 'On' : 'Off';

    const playing = window.AetherAudio.isDemoPlaying();
    if (demoPlayIcon) demoPlayIcon.textContent = playing ? '■' : '▶';
    if (demoPlayText) demoPlayText.textContent = playing ? 'Stop Spatial Sound Demo' : 'Launch Spatial Sound Demo';
  }

  window.AetherAudio.onStateChange(syncAllAudioUI);

  soundToggleBtn.addEventListener('click', () => {
    window.AetherAudio.toggleSound();
    syncAllAudioUI();
  });

  // Subtle hover & non-duplicate click sounds (Item 10.5)
  document.querySelectorAll('button, a, .faq-trigger').forEach((el) => {
    el.addEventListener('mouseenter', () => window.AetherAudio.playHover());
    if (!el.hasAttribute('data-custom-sound')) {
      el.addEventListener('click', () => window.AetherAudio.playClick());
    }
  });

  // Explode & Stage HUD Controls (Items 4 & 7)
  function setManualExplode(val) {
    const clamped = Math.max(0, Math.min(1, val));
    state.manualExplode = clamped;
    state.manualExplodeChapter = state.activeChapter;
    if (hudExplodeBtn) hudExplodeBtn.classList.toggle('is-active', clamped > 0.5);
    if (explodeSlider) explodeSlider.value = String(Math.round(clamped * 100));
    if (explodePct) explodePct.textContent = `${Math.round(clamped * 100)}%`;
  }

  document.getElementById('hud-zoom-in').addEventListener('click', () => {
    state.zoomMultiplier = Math.max(0.62, state.zoomMultiplier - 0.14);
  });
  document.getElementById('hud-zoom-out').addEventListener('click', () => {
    state.zoomMultiplier = Math.min(1.55, state.zoomMultiplier + 0.14);
  });
  document.getElementById('hud-reset').addEventListener('click', () => {
    state.zoomMultiplier = 1.0;
    setEngraveFocus(false);
    clearManualExplodeAndHighlights();
    controls.reset();
    controls.target.copy(DEFAULT_ORBIT_TARGET);
  });

  hudExplodeBtn.addEventListener('click', () => {
    const nextExp = headphone.getExplode() > 0.5 ? 0 : 1;
    setManualExplode(nextExp);
    window.AetherAudio.playExplode(nextExp === 1);
  });

  if (explodeSlider) {
    explodeSlider.addEventListener('input', (e) => {
      const val = Number(e.target.value) / 100;
      setManualExplode(val);
    });
  }

  document.querySelectorAll('.part-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      const part = pill.getAttribute('data-highlight');
      const already = pill.classList.contains('active');
      document.querySelectorAll('.part-pill').forEach((p) => p.classList.remove('active'));
      document.querySelectorAll('.callout-pin').forEach((cp) => cp.classList.remove('active'));
      if (already) {
        state.highlightedPart = null;
        headphone.setHighlightPart(null);
      } else {
        pill.classList.add('active');
        state.highlightedPart = part;
        headphone.setHighlightPart(part);
        if (pinEls[part]) pinEls[part].classList.add('active');
        if (headphone.getExplode() < 0.85) {
          setManualExplode(1.0);
          window.AetherAudio.playExplode(true);
        }
      }
    });
  });

  // Engraving Camera Focus & Configurator Sync (Items 6, 11, 12)
  const focusEngraveBtn = document.getElementById('focus-engrave-btn');
  const ticketEl = document.getElementById('reservation-ticket');

  function invalidateTicket() {
    if (ticketEl) ticketEl.classList.remove('visible');
  }

  function setEngraveFocus(active) {
    state.engraveFocus = Boolean(active);
    if (focusEngraveBtn) focusEngraveBtn.classList.toggle('active', state.engraveFocus);
    desiredOrbitTarget.copy(state.engraveFocus ? ENGRAVE_ORBIT_TARGET : DEFAULT_ORBIT_TARGET);
  }

  if (focusEngraveBtn) {
    focusEngraveBtn.addEventListener('click', () => {
      if (state.engraveBlurTimer) {
        clearTimeout(state.engraveBlurTimer);
        state.engraveBlurTimer = null;
      }
      setEngraveFocus(!state.engraveFocus);
    });
  }

  function syncPricingAndSummaryUI() {
    const fmt = `$${state.price.toLocaleString()}`;
    document.querySelectorAll('[data-price-text]').forEach((el) => { el.textContent = fmt; });
    document.getElementById('config-price-display').textContent = fmt;
    document.getElementById('summary-edition').textContent = state.editionLabel;
    document.getElementById('summary-finish').textContent = state.finishName;
    document.getElementById('summary-trim').textContent = state.trimName;
    document.getElementById('summary-engrave').textContent = state.engraving || 'AETHER Ø1';
    document.getElementById('summary-total').textContent = `${fmt} USD`;
  }

  document.querySelectorAll('.swatch-btn').forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-finish');
      const preset = headphone.setFinish(key);
      state.finish = key;
      state.finishName = preset.name;
      state.accentHex = preset.accentHex;

      document.querySelectorAll('.swatch-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
        b.setAttribute('aria-checked', String(b === btn));
      });
      document.getElementById('active-finish-name').textContent = preset.name;

      // Update all 5 coordinated CSS accent properties together (Item 11)
      const rootStyle = document.documentElement.style;
      rootStyle.setProperty('--accent', preset.accentHex);
      rootStyle.setProperty('--accent-hi', preset.accentHi);
      rootStyle.setProperty('--accent-lo', preset.accentLo);
      rootStyle.setProperty('--accent-glow', preset.accentGlow);
      rootStyle.setProperty('--accent-soft', preset.accentSoft);

      accentLight.color.setHex(preset.lightTint);
      window.AetherAudio.playSwatch(idx);
      invalidateTicket();
      syncPricingAndSummaryUI();
    });
  });

  document.querySelectorAll('.trim-btn').forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-trim');
      const trim = headphone.setTrim(key);
      state.trim = key;
      state.trimName = trim.name;
      document.querySelectorAll('.trim-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
        b.setAttribute('aria-checked', String(b === btn));
      });
      document.getElementById('active-trim-name').textContent = trim.name;
      window.AetherAudio.playSwatch(idx + 2);
      invalidateTicket();
      syncPricingAndSummaryUI();
    });
  });

  const engraveInput = document.getElementById('engrave-input');
  engraveInput.addEventListener('focus', () => {
    if (state.engraveBlurTimer) clearTimeout(state.engraveBlurTimer);
    setEngraveFocus(true);
  });
  engraveInput.addEventListener('blur', () => {
    state.engraveBlurTimer = setTimeout(() => setEngraveFocus(false), 2400);
  });
  engraveInput.addEventListener('input', (e) => {
    if (state.engraveBlurTimer) clearTimeout(state.engraveBlurTimer);
    setEngraveFocus(true);
    const txt = (e.target.value || '').toUpperCase().slice(0, 10);
    state.engraving = txt || 'AETHER Ø1';
    document.getElementById('engrave-preview-label').textContent = state.engraving;
    headphone.setEngraving(state.engraving);
    invalidateTicket();
    syncPricingAndSummaryUI();
  });

  // Bidirectional Edition Cards (Configurator + Drawer, Item 12e)
  document.querySelectorAll('.edition-card').forEach((card) => {
    card.addEventListener('click', () => {
      const ed = card.getAttribute('data-edition');
      state.edition = ed;
      state.price = Number(card.getAttribute('data-price'));
      state.editionLabel = ed === 'studio' ? 'AETHER Ø1 Studio' : 'AETHER Ø1 Flagship';
      document.querySelectorAll('.edition-card').forEach((c) => {
        const match = c.getAttribute('data-edition') === ed;
        c.classList.toggle('active', match);
        c.setAttribute('aria-checked', String(match));
      });
      invalidateTicket();
      syncPricingAndSummaryUI();
    });
  });

  /* ------------------------------------------------------------------------
     6. ACOUSTIC LAB: PLAYBACK, STANDALONE ANC, SPATIAL PAD & HIDPI SPECTRUM
     ------------------------------------------------------------------------ */
  demoPlayBtn.addEventListener('click', () => {
    window.AetherAudio.toggleDemo();
    syncAllAudioUI();
  });

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = btn.getAttribute('data-preset');
      window.AetherAudio.setPreset(p);
      document.querySelectorAll('[data-preset]').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  const ancStatusText = document.getElementById('anc-status-text');
  const ANC_DESCRIPTIONS = {
    transparency: 'NATURAL TRANSPARENCY · AMBIENT CABIN FLOOR AUDIBLE (0 dB)',
    anc: 'ADAPTIVE ANC ENGAGED · −48 dB PHASE-INVERTED SILENCE',
    studio: 'PURE STUDIO MASTERING · ZERO FLOOR + AIRY 5kHz SHELF (+5.5 dB)'
  };

  document.querySelectorAll('[data-anc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.getAttribute('data-anc');
      window.AetherAudio.setAncMode(m);
      document.querySelectorAll('[data-anc]').forEach((b) => b.classList.toggle('active', b === btn));
      ancStatusText.textContent = ANC_DESCRIPTIONS[m] || '';
      syncAllAudioUI();
    });
  });

  // 360° HRTF Spatial Soundstage Pad
  const spatialPad = document.getElementById('spatial-pad');
  const spatialSource = document.getElementById('spatial-source');
  const spatialCoords = document.getElementById('spatial-coords');
  const spatialOrbitBtn = document.getElementById('spatial-orbit-btn');
  let draggingSpatial = false;

  function renderSpatialDot() {
    const rPct = state.spatialDist * 42;
    const xPct = 50 + Math.sin(state.spatialAzimuth) * rPct;
    const yPct = 50 - Math.cos(state.spatialAzimuth) * rPct;
    spatialSource.style.left = `${xPct.toFixed(1)}%`;
    spatialSource.style.top = `${yPct.toFixed(1)}%`;
    const deg = ((Math.round((state.spatialAzimuth * 180) / Math.PI) % 360) + 360) % 360;
    spatialCoords.textContent = `AZIMUTH: ${String(deg).padStart(3, '0')}° · DIST: ${(state.spatialDist * 1.2).toFixed(2)}m`;
    window.AetherAudio.setSpatialPosition(state.spatialAzimuth, state.spatialDist);
  }

  function handleSpatialPointer(e) {
    const rect = spatialPad.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const dy = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    state.spatialAzimuth = Math.atan2(dx, -dy);
    state.spatialDist = Math.max(0.2, Math.min(0.95, Math.hypot(dx, dy)));
    state.spatialAutoOrbit = false;
    spatialOrbitBtn.classList.remove('active');
    spatialOrbitBtn.textContent = 'Auto-Orbit: Off';
    renderSpatialDot();
  }

  spatialPad.addEventListener('pointerdown', (e) => {
    draggingSpatial = true;
    spatialPad.setPointerCapture(e.pointerId);
    handleSpatialPointer(e);
  });
  spatialPad.addEventListener('pointermove', (e) => {
    if (draggingSpatial) handleSpatialPointer(e);
  });
  spatialPad.addEventListener('pointerup', () => { draggingSpatial = false; });

  spatialOrbitBtn.addEventListener('click', () => {
    state.spatialAutoOrbit = !state.spatialAutoOrbit;
    spatialOrbitBtn.classList.toggle('active', state.spatialAutoOrbit);
    spatialOrbitBtn.textContent = state.spatialAutoOrbit ? 'Auto-Orbit: On' : 'Auto-Orbit: Off';
  });

  // DPR-Aware Logarithmic Spectrum & Normalized Oscilloscope (Items 9 & 18b)
  const specCanvas = document.getElementById('spectrum-canvas');
  const specCtx = specCanvas.getContext('2d');

  function syncSpectrumCanvasSize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.max(260, Math.round(specCanvas.clientWidth * dpr));
    const ch = Math.max(120, Math.round(specCanvas.clientHeight * dpr));
    if (specCanvas.width !== cw || specCanvas.height !== ch) {
      specCanvas.width = cw;
      specCanvas.height = ch;
    }
  }

  if (window.ResizeObserver) {
    new ResizeObserver(syncSpectrumCanvasSize).observe(specCanvas);
  }
  syncSpectrumCanvasSize();

  function drawSpectrum(elapsed, metrics) {
    const w = specCanvas.width;
    const h = specCanvas.height;
    specCtx.clearRect(0, 0, w, h);

    // Subtle decibel grid lines
    specCtx.strokeStyle = 'rgba(255,255,255,0.055)';
    specCtx.lineWidth = 1;
    for (let gy = Math.round(h * 0.25); gy < h; gy += Math.round(h * 0.25)) {
      specCtx.beginPath(); specCtx.moveTo(0, gy); specCtx.lineTo(w, gy); specCtx.stroke();
    }

    const accent = state.accentHex || '#d4af7a';
    const bars = 56;
    const padX = Math.round(w * 0.03);
    const barW = (w - padX * 2) / bars;

    for (let i = 0; i < bars; i++) {
      let val = 0;
      if (metrics.active && metrics.bands) {
        val = metrics.bands[i];
      } else {
        val = reducedMotion ? 0.10 : (0.08 + Math.sin(elapsed * 2.1 + i * 0.20) * 0.045);
      }
      const bh = Math.max(4, val * (h - 28));
      const x = padX + i * barW;
      const y = h - 14 - bh;

      specCtx.fillStyle = accent;
      specCtx.globalAlpha = 0.26 + val * 0.74;
      specCtx.fillRect(x, y, Math.max(2, barW - 3), bh);
    }
    specCtx.globalAlpha = 1;

    // Smooth 32-bit Float32 analog oscilloscope trace with zero quantization stair-stepping (Polish #3)
    if (metrics.active && metrics.wave) {
      let peak = 0.015;
      const step = 2;
      for (let i = 0; i < metrics.wave.length; i += step) {
        const av = Math.abs(metrics.wave[i]);
        if (av > peak) peak = av;
      }
      const normGain = Math.min(14, 0.34 / peak);
      specCtx.save();
      specCtx.strokeStyle = '#6ee7f5';
      specCtx.lineJoin = 'round';
      specCtx.lineCap = 'round';
      specCtx.shadowColor = 'rgba(110, 231, 245, 0.55)';
      specCtx.shadowBlur = 8;
      specCtx.lineWidth = Math.max(1.8, w / 420);
      specCtx.beginPath();
      const totalPts = Math.floor(metrics.wave.length / step);
      const slice = w / (totalPts - 1);
      let prevX = 0, prevY = h * 0.44;
      for (let p = 0; p < totalPts; p++) {
        const raw = metrics.wave[p * step];
        const clamped = Math.max(-0.42, Math.min(0.42, raw * normGain));
        const px = p * slice;
        const py = h * 0.44 - clamped * h * 0.82;
        if (p === 0) {
          specCtx.moveTo(px, py);
        } else {
          const midX = (prevX + px) * 0.5;
          const midY = (prevY + py) * 0.5;
          specCtx.quadraticCurveTo(prevX, prevY, midX, midY);
        }
        prevX = px;
        prevY = py;
      }
      specCtx.lineTo(prevX, prevY);
      specCtx.stroke();
      specCtx.restore();
    }
  }

  // FAQ Accordions
  document.querySelectorAll('.faq-item').forEach((item) => {
    const trigger = item.querySelector('.faq-trigger');
    const panel = item.querySelector('.faq-panel');
    trigger.addEventListener('click', () => {
      const isOpen = item.classList.contains('open');
      document.querySelectorAll('.faq-item').forEach((other) => {
        other.classList.remove('open');
        other.querySelector('.faq-trigger').setAttribute('aria-expanded', 'false');
        other.querySelector('.faq-panel').style.maxHeight = '0px';
      });
      if (!isOpen) {
        item.classList.add('open');
        trigger.setAttribute('aria-expanded', 'true');
        panel.style.maxHeight = `${panel.scrollHeight + 24}px`;
      }
    });
  });

  // WAI-ARIA Focus-Safe Pre-Order Reservation Drawer (Item 12)
  const preorderModal = document.getElementById('preorder-modal');
  const drawerClose = document.getElementById('drawer-close');
  const preorderForm = document.getElementById('preorder-form');
  let lastOpenerEl = null;

  function openPreorder(opener) {
    lastOpenerEl = opener || document.activeElement;
    invalidateTicket();
    syncPricingAndSummaryUI();
    preorderModal.inert = false;
    preorderModal.removeAttribute('inert');
    preorderModal.setAttribute('aria-hidden', 'false');
    preorderModal.classList.add('open');
    document.body.style.overflow = 'hidden';
    setTimeout(() => drawerClose.focus(), 20);
  }

  function closePreorder() {
    // Move focus OUTSIDE modal BEFORE setting aria-hidden="true" so Chromium never warns!
    if (lastOpenerEl && typeof lastOpenerEl.focus === 'function') {
      lastOpenerEl.focus({ preventScroll: true });
    } else if (document.activeElement && preorderModal.contains(document.activeElement)) {
      document.activeElement.blur();
    }
    preorderModal.classList.remove('open');
    preorderModal.setAttribute('aria-hidden', 'true');
    preorderModal.inert = true;
    document.body.style.overflow = '';
  }

  document.querySelectorAll('[data-open-preorder]').forEach((btn) => {
    btn.addEventListener('click', () => openPreorder(btn));
  });
  drawerClose.addEventListener('click', closePreorder);
  preorderModal.addEventListener('click', (e) => {
    if (e.target === preorderModal) closePreorder();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (preorderModal.classList.contains('open')) closePreorder();
      if (mobileNavDrawer && mobileNavDrawer.classList.contains('open')) setMobileMenuOpen(false);
    } else if (e.key === 'Tab' && preorderModal.classList.contains('open')) {
      const focusables = Array.from(
        preorderModal.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length > 0) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
  });

  preorderForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('res-name').value.trim() || 'Collector';
    const serial = String(Math.floor(100 + Math.random() * 899)).padStart(4, '0');
    document.getElementById('ticket-code').textContent = `AE-Ø1-${serial}`;
    document.getElementById('ticket-details').textContent =
      `Reserved for ${name} · ${state.editionLabel} · ${state.finishName} / ${state.trimName} · Engraving "${state.engraving}" ($${state.price.toLocaleString()} Demo Pass — No Charge).`;
    ticketEl.classList.add('visible');
    window.AetherAudio.playSuccess();
    setTimeout(() => {
      ticketEl.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'nearest' });
    }, 40);
  });

  /* ------------------------------------------------------------------------
     7. RESIZE HANDLER & 60FPS RENDER LOOP WITH OFFSCREEN PAUSE
     ------------------------------------------------------------------------ */
  function handleResize() {
    const sw = stageEl.clientWidth || window.innerWidth;
    const sh = stageEl.clientHeight || window.innerHeight;
    camera.aspect = sw / Math.max(1, sh);
    renderer.setSize(sw, sh);
    computeScrollChoreography();
    camera.setViewOffset(sw, sh, currentViewOffset.x, currentViewOffset.y, sw, sh);
    camera.updateProjectionMatrix();
  }

  window.addEventListener('resize', handleResize);
  computeScrollChoreography();
  currentViewOffset.x = poseTarget.offX;
  currentViewOffset.y = poseTarget.offY;
  handleResize();
  runLoaderSequence();

  const camOffsetVec = new THREE.Vector3();
  let lastTime = performance.now();

  // 60 fps cap: on screens faster than ~66 Hz (120/144/165/180/240 Hz...) only the refresh tick
  // nearest each 1/60 s slot renders, so every device shows a steady 60 fps. Screens at 60 Hz
  // or below are not limited and render every frame, as before.
  const FRAME_MS = 1000 / 60;
  let lastFrame = 0;
  let lastTick = 0;
  let tickMs = FRAME_MS; // smoothed screen refresh interval

  function animate(now) {
    requestAnimationFrame(animate);

    const tick = now - lastTick;
    lastTick = now;
    if (tick > 0 && tick < 100) tickMs += (tick - tickMs) * 0.1;
    if (tickMs < FRAME_MS - 1.5) {
      const sinceFrame = now - lastFrame;
      if (sinceFrame < FRAME_MS - tickMs * 0.5) return; // a later tick is closer to the next 60 fps slot
      // accumulator: advance the 60 fps grid by whole slots so 144/165 Hz average exactly 60, not 45-48
      lastFrame = sinceFrame < FRAME_MS ? lastFrame + FRAME_MS : now - (sinceFrame % FRAME_MS);
    }

    const rawDt = (now - lastTime) / 1000;
    const dt = rawDt > 0.20 ? Math.min(0.45, rawDt) : Math.min(0.05, rawDt);
    lastTime = now;
    const elapsed = now * 0.001;

    // Spatial Audio Auto-Orbit runs whenever Demo is playing OR user is viewing Acoustic Lab (Item 14)
    if (state.spatialAutoOrbit && !reducedMotion && (window.AetherAudio.isDemoPlaying() || state.labVisible || state.activeChapter === 'lab')) {
      state.spatialAzimuth = (state.spatialAzimuth + dt * 0.90) % (Math.PI * 2);
      renderSpatialDot();
    }

    const metrics = window.AetherAudio.getSpectrumMetrics();
    if (state.labVisible || window.AetherAudio.isDemoPlaying()) {
      drawSpectrum(elapsed, metrics);
    }

    // Pause heavy WebGL rendering once stage has completely faded behind opaque solid sections (Item 18b)
    if (state.inSolidZone && (now - state.solidEnteredAt > 460)) {
      return;
    }

    const w = window.innerWidth;
    const h = window.innerHeight;
    const isMobile = w <= 860;
    const smooth = reducedMotion ? 1.0 : Math.min(1, dt * 6.0);

    // Smoothly interpolate camera frustum ViewOffset so model glides left/right/top while staying orbit-centered
    const sw = stageEl.clientWidth || w;
    const sh = stageEl.clientHeight || h;
    const targetOffX = state.engraveFocus && !isMobile ? -Math.round(w * 0.20) : poseTarget.offX;
    const targetOffY = state.engraveFocus && isMobile ? 0 : poseTarget.offY;
    currentViewOffset.x += (targetOffX - currentViewOffset.x) * smooth;
    currentViewOffset.y += (targetOffY - currentViewOffset.y) * smooth;
    camera.setViewOffset(sw, sh, currentViewOffset.x, currentViewOffset.y, sw, sh);

    // Smoothly interpolate OrbitControls target & camera distance along view ray (Item 5 & Item 6)
    const prevTargetX = controls.target.x;
    const prevTargetY = controls.target.y;
    const prevTargetZ = controls.target.z;
    controls.target.lerp(desiredOrbitTarget, smooth);
    camera.position.x += controls.target.x - prevTargetX;
    camera.position.y += controls.target.y - prevTargetY;
    camera.position.z += controls.target.z - prevTargetZ;

    const baseDist = state.engraveFocus ? (isMobile ? 3.65 : 3.68) : poseTarget.dist;
    const desiredDist = baseDist * state.zoomMultiplier;
    camOffsetVec.subVectors(camera.position, controls.target);
    const curDist = Math.max(0.5, camOffsetVec.length());
    if (Math.abs(curDist - desiredDist) > 0.004) {
      const nextDist = reducedMotion ? desiredDist : curDist + (desiredDist - curDist) * Math.min(1, dt * 6.5);
      camOffsetVec.setLength(nextDist);
      camera.position.copy(controls.target).add(camOffsetVec);
    }

    controls.update();

    // Stage Rig Pose + Gentle Float
    const bob = (reducedMotion || state.engraveFocus) ? 0 : Math.sin(elapsed * 1.4) * 0.038;
    modelRig.position.y += (bob - modelRig.position.y) * smooth;

    const targetRx = state.engraveFocus ? 0.04 : poseTarget.rx;
    const targetRy = state.engraveFocus ? -1.42 : poseTarget.ry;
    const targetRz = state.engraveFocus ? 0.0 : poseTarget.rz;

    modelRig.rotation.x += (targetRx - modelRig.rotation.x) * smooth;
    modelRig.rotation.y += (targetRy - modelRig.rotation.y) * smooth;
    modelRig.rotation.z += (targetRz - modelRig.rotation.z) * smooth;

    // Idle spin in Hero & Configurator (paused when dragging, reduced-motion, or focusing engraving)
    if (!reducedMotion && !state.userDragging3D && !state.engraveFocus && (state.activeChapter === 'hero' || state.activeChapter === 'config')) {
      spinGroup.rotation.y += dt * 0.22;
    } else {
      const wrapped = ((spinGroup.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
      spinGroup.rotation.y = wrapped * (1 - Math.min(1, dt * 5.0));
    }

    // Exploded view interpolation + slider sync (Item 7)
    const desiredExplode = state.engraveFocus ? 0 : (state.manualExplode !== null ? state.manualExplode : poseTarget.explode);
    const curExp = headphone.getExplode();
    const nextExp = reducedMotion ? desiredExplode : curExp + (desiredExplode - curExp) * Math.min(1, dt * 6.8);
    if (Math.abs(nextExp - curExp) > 0.0004) {
      headphone.setExplode(nextExp);
    }
    const pctNum = Math.round(headphone.getExplode() * 100);
    if (explodePct) explodePct.textContent = `${pctNum}%`;
    if (explodeSlider && state.manualExplode === null) {
      explodeSlider.value = String(pctNum);
    }

    if (!reducedMotion) {
      dustPoints.rotation.y = elapsed * 0.022;
    }

    headphone.update(dt, elapsed, metrics.energy, {
      reducedMotion,
      activeChapter: state.activeChapter
    });
    updateCalloutPins();

    renderer.render(scene, camera);
  }

  renderSpatialDot();
  drawSpectrum(0, { active: false, energy: 0, bands: null, wave: null });
  requestAnimationFrame(animate);
})();