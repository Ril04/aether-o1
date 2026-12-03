/* ==========================================================================
   AETHER Ø1 — Procedural 3D CAD Geometry & PBR Material Engine (v2 Reviewed)
   Watertight kinematics, non-clipping wishbone yokes, satin CNC titanium,
   per-layer emissive highlighting, curved contrast-adaptive laser engraving.
   ========================================================================== */
(function () {
  'use strict';

  const FINISH_PRESETS = {
    obsidian: {
      name: 'Obsidian Titanium',
      shell: 0x1c2029, shellRough: 0.37, shellMetal: 0.89,
      leather: 0x13161d, glass: 0x090c12, canopy: 0x1b1f28,
      engraveInk: '#f5dfc0', engraveBorder: 'rgba(245,223,192,0.42)',
      accentHex: '#d4af7a', accentHi: '#f0d5a8', accentLo: '#b88b52',
      accentGlow: 'rgba(212, 175, 122, 0.26)', accentSoft: 'rgba(212, 175, 122, 0.13)',
      lightTint: 0xd4af7a
    },
    lunar: {
      name: 'Lunar Silver',
      shell: 0xd5dbe6, shellRough: 0.34, shellMetal: 0.90,
      leather: 0xcbd2de, glass: 0x222938, canopy: 0xbec6d4,
      engraveInk: '#171c26', engraveBorder: 'rgba(23,28,38,0.45)',
      accentHex: '#c4d4ec', accentHi: '#eef4ff', accentLo: '#8ea6c8',
      accentGlow: 'rgba(196, 212, 236, 0.25)', accentSoft: 'rgba(196, 212, 236, 0.13)',
      lightTint: 0xa8c4f8
    },
    bronze: {
      name: 'Atelier Bronze',
      shell: 0x6e4735, shellRough: 0.36, shellMetal: 0.89,
      leather: 0x251813, glass: 0x140d0a, canopy: 0x312019,
      engraveInk: '#f8dfc2', engraveBorder: 'rgba(248,223,194,0.42)',
      accentHex: '#df9d72', accentHi: '#f5c6a5', accentLo: '#b56e45',
      accentGlow: 'rgba(223, 157, 114, 0.26)', accentSoft: 'rgba(223, 157, 114, 0.13)',
      lightTint: 0xe29563
    },
    emerald: {
      name: 'Nordic Emerald',
      shell: 0x1d4038, shellRough: 0.36, shellMetal: 0.88,
      leather: 0x1a2220, glass: 0x0a1714, canopy: 0x1f322d,
      engraveInk: '#e8f5ef', engraveBorder: 'rgba(232,245,239,0.40)',
      accentHex: '#6ecab0', accentHi: '#a9ebd7', accentLo: '#439c83',
      accentGlow: 'rgba(110, 202, 176, 0.25)', accentSoft: 'rgba(110, 202, 176, 0.13)',
      lightTint: 0x5ad4b0
    },
    cobalt: {
      name: 'Cobalt Carbon',
      shell: 0x203764, shellRough: 0.36, shellMetal: 0.89,
      leather: 0x151b29, glass: 0x0a1224, canopy: 0x1c2842,
      engraveInk: '#e6f0ff', engraveBorder: 'rgba(230,240,255,0.42)',
      accentHex: '#78acff', accentHi: '#b3d1ff', accentLo: '#4a7cd4',
      accentGlow: 'rgba(120, 172, 255, 0.26)', accentSoft: 'rgba(120, 172, 255, 0.13)',
      lightTint: 0x6ba2ff
    }
  };

  const TRIM_PRESETS = {
    champagne: { name: '24K Champagne', color: 0xe2bd86, metalness: 0.96, roughness: 0.20 },
    titanium:  { name: 'Raw Titanium',  color: 0xcfd6e2, metalness: 0.95, roughness: 0.23 },
    stealth:   { name: 'Stealth Carbon', color: 0x303643, metalness: 0.86, roughness: 0.34 }
  };

  /* ------------------------------------------------------------------------
     PROCEDURAL HIGH-RES PBR CANVAS TEXTURES
     ------------------------------------------------------------------------ */
  function createRadialBrushedTexture() {
    const size = 512;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#969696';
    ctx.fillRect(0, 0, size, size);
    const cx = size / 2, cy = size / 2;
    // Fine anisotropic linear + concentric CNC bead-blasted titanium grain
    for (let y = 0; y < size; y += 2) {
      const lv = 138 + Math.sin(y * 0.6) * 14 + (Math.random() - 0.5) * 32;
      ctx.fillStyle = `rgba(${lv|0},${lv|0},${lv|0},0.35)`;
      ctx.fillRect(0, y, size, 1.5);
    }
    for (let r = 6; r < size * 0.72; r += 1.1) {
      const v = 136 + Math.sin(r * 1.1) * 18 + (Math.random() - 0.5) * 34;
      ctx.strokeStyle = `rgba(${v|0},${v|0},${v|0},0.65)`;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 8;
    return tex;
  }

  function createLeatherGrainTexture() {
    const size = 512;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const px = (i / 4) % size;
      const py = ((i / 4) / size) | 0;
      const cell = Math.sin(px * 0.37) * Math.cos(py * 0.37) * 18;
      const n = 132 + cell + (Math.random() - 0.5) * 34;
      d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, n));
      d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    return tex;
  }

  function createCanopyWeaveTexture() {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#50545e';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 8) {
      for (let x = 0; x < size; x += 8) {
        const shift = ((y / 8) % 2) * 4;
        ctx.fillStyle = '#9aa0ad';
        ctx.fillRect((x + shift) % size, y, 5, 3);
        ctx.fillStyle = '#252830';
        ctx.fillRect((x + shift + 2) % size, y + 4, 3, 3);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 4);
    return tex;
  }

  function createDiaphragmTextures() {
    const size = 512;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    const cx = size / 2, cy = size / 2;

    const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, size * 0.48);
    grad.addColorStop(0, '#201b16');
    grad.addColorStop(0.75, '#141210');
    grad.addColorStop(1, '#2b241c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = '#e5b976';
    ctx.lineWidth = 3.2;
    for (let r = 36; r <= 216; r += 14) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0.08, Math.PI - 0.08);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI + 0.08, Math.PI * 2 - 0.08);
      ctx.stroke();
    }
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(cx, cy, 228, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 24, 0, Math.PI * 2); ctx.stroke();

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  }

  function createPCBTexture() {
    const size = 512;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    const cx = size / 2, cy = size / 2;

    ctx.fillStyle = '#0a1916';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = '#d4a862';
    ctx.lineWidth = 2;
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 64, cy + Math.sin(a) * 64);
      ctx.lineTo(cx + Math.cos(a + 0.12) * 160, cy + Math.sin(a + 0.12) * 160);
      ctx.lineTo(cx + Math.cos(a + 0.12) * 225, cy + Math.sin(a + 0.12) * 225);
      ctx.stroke();

      ctx.fillStyle = '#ecc886';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a + 0.12) * 225, cy + Math.sin(a + 0.12) * 225, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(212,168,98,0.45)';
    [95, 138, 190, 236].forEach((r) => {
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    });

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  function createBafflePerfTexture() {
    const size = 512;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    const cx = size / 2, cy = size / 2;

    ctx.fillStyle = '#14171f';
    ctx.fillRect(0, 0, size, size);

    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 10; i < 420; i++) {
      const r = Math.sqrt(i) * 10.6;
      const theta = i * golden;
      ctx.fillStyle = '#040507';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(theta) * r, cy + Math.sin(theta) * r, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createUprightLetterTexture(letter) {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.font = '600 132px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, size / 2, size / 2 + 4);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createEngravingCanvas() {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 256;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;

    let currentText = 'AETHER Ø1';
    let currentInk = FINISH_PRESETS.obsidian.engraveInk;
    let currentBorder = FINISH_PRESETS.obsidian.engraveBorder;

    function redraw() {
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, c.width, c.height);

      // Subtle laser-milled recessed pill plate backdrop
      ctx.fillStyle = 'rgba(8, 10, 15, 0.36)';
      ctx.beginPath();
      ctx.roundRect(24, 34, c.width - 48, c.height - 68, 36);
      ctx.fill();

      ctx.strokeStyle = currentBorder;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(24, 34, c.width - 48, c.height - 68, 36);
      ctx.stroke();

      const clean = (currentText || 'AETHER Ø1').trim().toUpperCase().slice(0, 12) || 'AETHER Ø1';
      ctx.fillStyle = currentInk;
      ctx.font = '600 84px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(clean, c.width / 2, c.height / 2 + 4);
      tex.needsUpdate = true;
    }

    redraw();
    return {
      tex,
      setText(str) { currentText = str; redraw(); },
      setPalette(ink, border) { currentInk = ink; currentBorder = border; redraw(); }
    };
  }

  function createContactShadowTexture() {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size * 0.45);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.68)');
    g.addColorStop(0.52, 'rgba(0, 0, 0, 0.24)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(c);
  }

  /* ------------------------------------------------------------------------
     TWIST-FREE PLANAR ARCH SWEEP GEOMETRY BUILDER
     ------------------------------------------------------------------------ */
  function createSweptArchGeometry(curve, tubularSegments, profile2D, scaleFn) {
    const radialSegments = profile2D.length;
    const positions = [];
    const uvs = [];
    const indices = [];

    const B = new THREE.Vector3(0, 0, 1);
    const N = new THREE.Vector3();

    for (let i = 0; i <= tubularSegments; i++) {
      const u = i / tubularSegments;
      const P = curve.getPointAt(u);
      const T = curve.getTangentAt(u).normalize();
      N.crossVectors(B, T).normalize();
      const sc = scaleFn ? scaleFn(u) : { n: 1, b: 1 };

      for (let j = 0; j < radialSegments; j++) {
        const [pn, pb] = profile2D[j];
        positions.push(
          P.x + N.x * (pn * sc.n) + B.x * (pb * sc.b),
          P.y + N.y * (pn * sc.n) + B.y * (pb * sc.b),
          P.z + N.z * (pn * sc.n) + B.z * (pb * sc.b)
        );
        uvs.push(u, j / radialSegments);
      }
    }

    for (let i = 0; i < tubularSegments; i++) {
      for (let j = 0; j < radialSegments; j++) {
        const jNext = (j + 1) % radialSegments;
        const a = i * radialSegments + j;
        const b = (i + 1) * radialSegments + j;
        const c = (i + 1) * radialSegments + jNext;
        const d = i * radialSegments + jNext;
        indices.push(a, b, d, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function makeStadiumProfile(halfThicknessN, halfWidthB, steps) {
    const pts = [];
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const pn = Math.sign(ca) * Math.pow(Math.abs(ca), 0.72) * halfThicknessN;
      const pb = Math.sign(sa) * Math.pow(Math.abs(sa), 0.72) * halfWidthB;
      pts.push([pn, pb]);
    }
    return pts;
  }
  /* ------------------------------------------------------------------------
     MAIN HEADPHONE ASSEMBLY FACTORY (v2)
     ------------------------------------------------------------------------ */
  function createAetherHeadphone() {
    const root = new THREE.Group();

    const brushedTex = createRadialBrushedTexture();
    const leatherTex = createLeatherGrainTexture();
    const canopyTex = createCanopyWeaveTexture();
    const diaphragmTex = createDiaphragmTextures();
    const pcbTex = createPCBTexture();
    const bafflePerfTex = createBafflePerfTexture();
    const letterTexL = createUprightLetterTexture('L');
    const letterTexR = createUprightLetterTexture('R');
    const engraver = createEngravingCanvas();
    const shadowTex = createContactShadowTexture();

    // Base Shared Materials (Left Cup & Headband)
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: FINISH_PRESETS.obsidian.shell,
      metalness: FINISH_PRESETS.obsidian.shellMetal,
      roughness: FINISH_PRESETS.obsidian.shellRough,
      roughnessMap: brushedTex,
      bumpMap: brushedTex,
      bumpScale: 0.0045,
      clearcoat: 0.08,
      clearcoatRoughness: 0.36,
      envMapIntensity: 1.25
    });

    const trimMat = new THREE.MeshPhysicalMaterial({
      color: TRIM_PRESETS.champagne.color,
      metalness: TRIM_PRESETS.champagne.metalness,
      roughness: TRIM_PRESETS.champagne.roughness,
      roughnessMap: brushedTex,
      bumpMap: brushedTex,
      bumpScale: 0.0025,
      clearcoat: 0.25,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.55
    });

    const leatherMat = new THREE.MeshPhysicalMaterial({
      color: FINISH_PRESETS.obsidian.leather,
      metalness: 0.03,
      roughness: 0.70,
      bumpMap: leatherTex,
      bumpScale: 0.009,
      sheen: 0.35,
      sheenColor: new THREE.Color(0x3a3f4d),
      sheenRoughness: 0.68,
      envMapIntensity: 0.62
    });

    const canopyMat = new THREE.MeshStandardMaterial({
      color: FINISH_PRESETS.obsidian.canopy,
      roughness: 0.78,
      metalness: 0.10,
      bumpMap: canopyTex,
      bumpScale: 0.015,
      envMapIntensity: 0.7,
      side: THREE.DoubleSide
    });

    const sapphireMat = new THREE.MeshPhysicalMaterial({
      color: FINISH_PRESETS.obsidian.glass,
      metalness: 0.22,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 1.0,
      ior: 1.77,
      envMapIntensity: 1.65
    });

    const diaphragmMat = new THREE.MeshPhysicalMaterial({
      map: diaphragmTex,
      emissive: new THREE.Color(0xd49b4b),
      emissiveMap: diaphragmTex,
      emissiveIntensity: 0.14,
      metalness: 0.78,
      roughness: 0.24,
      transparent: true,
      opacity: 0.95,
      envMapIntensity: 1.3,
      side: THREE.DoubleSide
    });

    const pcbMat = new THREE.MeshStandardMaterial({
      map: pcbTex,
      metalness: 0.62,
      roughness: 0.32,
      envMapIntensity: 1.2
    });

    const statorMetalMat = new THREE.MeshStandardMaterial({
      color: 0x232730,
      metalness: 0.88,
      roughness: 0.30,
      envMapIntensity: 1.25
    });

    const magnetBarMat = new THREE.MeshStandardMaterial({
      color: 0xbac2cf,
      metalness: 0.94,
      roughness: 0.20,
      envMapIntensity: 1.4
    });

    const baffleBaseMat = new THREE.MeshStandardMaterial({
      map: bafflePerfTex,
      roughness: 0.60,
      metalness: 0.32,
      envMapIntensity: 0.9
    });

    const haloLedMat = new THREE.MeshBasicMaterial({
      color: 0xe6c187,
      transparent: true,
      opacity: 0.72
    });

    const guideLineMat = new THREE.LineBasicMaterial({
      color: 0xd4af7a,
      transparent: true,
      opacity: 0.0
    });

    // Ground Contact Shadow Disc (Item 16)
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false
    });
    const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 2.2), contactShadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, -1.24, 0);
    root.add(contactShadow);

    // Per-Layer Cloned Materials for Showcase Right Cup Highlighting (Item 4)
    const rightMats = {
      sapphire: sapphireMat.clone(),
      shell: shellMat.clone(),
      crown: trimMat.clone(),
      pcb: pcbMat.clone(),
      stator: statorMetalMat.clone(),
      statorBars: magnetBarMat.clone(),
      diaphragm: diaphragmMat.clone(),
      baffle: baffleBaseMat.clone(),
      cushion: leatherMat.clone(),
      canopy: canopyMat
    };

    Object.keys(rightMats).forEach((k) => {
      const m = rightMats[k];
      if (m && typeof m.envMapIntensity === 'number') {
        m.userData = Object.assign({}, m.userData, { baseEnv: m.envMapIntensity });
      }
    });

    const partMaterials = {
      sapphire:  [rightMats.sapphire],
      shell:     [rightMats.shell, rightMats.crown],
      crown:     [rightMats.crown],
      pcb:       [rightMats.pcb],
      stator:    [rightMats.stator, rightMats.statorBars],
      diaphragm: [rightMats.diaphragm],
      baffle:    [rightMats.baffle],
      cushion:   [rightMats.cushion],
      canopy:    [canopyMat]
    };
    const uniquePartMats = Array.from(new Set(Object.values(partMaterials).reduce((acc, arr) => acc.concat(arr), [])));

    const targets = {
      shell: new THREE.Color(FINISH_PRESETS.obsidian.shell),
      leather: new THREE.Color(FINISH_PRESETS.obsidian.leather),
      glass: new THREE.Color(FINISH_PRESETS.obsidian.glass),
      canopy: new THREE.Color(FINISH_PRESETS.obsidian.canopy),
      trim: new THREE.Color(TRIM_PRESETS.champagne.color),
      shellRough: FINISH_PRESETS.obsidian.shellRough,
      shellMetal: FINISH_PRESETS.obsidian.shellMetal,
      trimRough: TRIM_PRESETS.champagne.roughness,
      trimMetal: TRIM_PRESETS.champagne.metalness
    };

    const anchors = {};

    /* ----------------------------------------------------------------------
       1. HEADBAND ARCH, TWIN RAILS & NON-CLIPPING SUSPENDED CANOPY (Item 2)
       ---------------------------------------------------------------------- */
    const headbandGroup = new THREE.Group();
    root.add(headbandGroup);

    const outerArchCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.35, 0.52, 0),
      new THREE.Vector3(-1.33, 0.98, 0),
      new THREE.Vector3(-1.08, 1.48, 0),
      new THREE.Vector3(-0.58, 1.82, 0),
      new THREE.Vector3( 0.00, 1.94, 0),
      new THREE.Vector3( 0.58, 1.82, 0),
      new THREE.Vector3( 1.08, 1.48, 0),
      new THREE.Vector3( 1.33, 0.98, 0),
      new THREE.Vector3( 1.35, 0.52, 0)
    ]);

    const outerBandGeo = createSweptArchGeometry(
      outerArchCurve,
      88,
      makeStadiumProfile(0.062, 0.20, 28),
      (u) => {
        const crownFactor = Math.sin(u * Math.PI);
        return { n: 0.84 + 0.24 * crownFactor, b: 0.54 + 0.48 * crownFactor };
      }
    );
    const outerBandMesh = new THREE.Mesh(outerBandGeo, leatherMat);
    outerBandMesh.castShadow = true;
    headbandGroup.add(outerBandMesh);

    // Twin Spring-Titanium Structural Edge Rails
    [-1, 1].forEach((zSign) => {
      const railPts = [];
      for (let i = 0; i <= 44; i++) {
        const u = i / 44;
        const p = outerArchCurve.getPointAt(u);
        const w = (0.54 + 0.48 * Math.sin(u * Math.PI)) * 0.206;
        railPts.push(new THREE.Vector3(p.x, p.y - 0.008, zSign * w));
      }
      const railCurve = new THREE.CatmullRomCurve3(railPts);
      const railGeo = new THREE.TubeGeometry(railCurve, 76, 0.020, 14, false);
      headbandGroup.add(new THREE.Mesh(railGeo, trimMat));
    });

    // Inner Canopy Strictly Offset Along Inward Normal -N (Zero Headband Piercing)
    const canopyPts = [];
    const B_VEC = new THREE.Vector3(0, 0, 1);
    const N_TEMP = new THREE.Vector3();
    const uStart = 0.20, uEnd = 0.80, canopySamples = 28;
    for (let i = 0; i <= canopySamples; i++) {
      const frac = i / canopySamples;
      const u = uStart + (uEnd - uStart) * frac;
      const P = outerArchCurve.getPointAt(u);
      const T = outerArchCurve.getTangentAt(u).normalize();
      N_TEMP.crossVectors(B_VEC, T).normalize(); // points strictly outward
      const sag = 0.068 + 0.135 * Math.sin(frac * Math.PI);
      canopyPts.push(new THREE.Vector3(P.x - N_TEMP.x * sag, P.y - N_TEMP.y * sag, 0));
    }
    const innerCanopyCurve = new THREE.CatmullRomCurve3(canopyPts);
    const canopyGeo = createSweptArchGeometry(
      innerCanopyCurve,
      56,
      makeStadiumProfile(0.014, 0.145, 20),
      (u) => ({ n: 1.0, b: 0.62 + 0.38 * Math.sin(u * Math.PI) })
    );
    const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
    headbandGroup.add(canopyMesh);

    const canopyAnchor = new THREE.Object3D();
    canopyAnchor.position.set(0.08, 1.74, 0.14);
    headbandGroup.add(canopyAnchor);
    anchors.canopy = canopyAnchor;

    // End Collets & Curved Outer Yoke Engraving Plaque
    const engraveMat = new THREE.MeshBasicMaterial({
      map: engraver.tex,
      transparent: true,
      depthWrite: false
    });

    [-1, 1].forEach((side) => {
      const colletGroup = new THREE.Group();
      colletGroup.position.set(side * 1.35, 0.49, 0);
      colletGroup.rotation.z = -side * 0.05;
      headbandGroup.add(colletGroup);

      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.086, 0.22, 36), shellMat);
      sleeve.scale.set(0.80, 1, 1.24);
      colletGroup.add(sleeve);

      const ringTop = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.020, 36), trimMat);
      ringTop.scale.set(0.81, 1, 1.25);
      ringTop.position.y = 0.105;
      colletGroup.add(ringTop);

      const ringBot = ringTop.clone();
      ringBot.position.y = -0.105;
      colletGroup.add(ringBot);

      if (side === 1) {
        // Curved cylindrical arc badge flush with oval collet (zero hanging corners)
        const curvedGeo = new THREE.CylinderGeometry(0.092, 0.092, 0.068, 40, 1, true, -0.82, 1.64);
        const curvedBadge = new THREE.Mesh(curvedGeo, engraveMat);
        curvedBadge.scale.set(0.82, 1, 1.26);
        curvedBadge.rotation.y = Math.PI / 2;
        colletGroup.add(curvedBadge);
      }
    });

    /* ----------------------------------------------------------------------
       2. EARCUP ASSEMBLIES: INWARD TILT, WATERTIGHT STEMS & CLEAR YOKES
       ---------------------------------------------------------------------- */
    const cupLayers = [];
    let rightCrownDial = null;

    const cushionPts = [
      new THREE.Vector2(0.30, -0.09),
      new THREE.Vector2(0.29, -0.22),
      new THREE.Vector2(0.32, -0.31),
      new THREE.Vector2(0.40, -0.35),
      new THREE.Vector2(0.51, -0.345),
      new THREE.Vector2(0.595, -0.285),
      new THREE.Vector2(0.635, -0.185),
      new THREE.Vector2(0.630, -0.10),
      new THREE.Vector2(0.575, -0.085),
      new THREE.Vector2(0.30, -0.09)
    ];
    const cushionGeo = new THREE.LatheGeometry(cushionPts, 72);

    const shellPts = [
      new THREE.Vector2(0.575, -0.09),
      new THREE.Vector2(0.638, -0.075),
      new THREE.Vector2(0.645,  0.04),
      new THREE.Vector2(0.635,  0.155),
      new THREE.Vector2(0.598,  0.232),
      new THREE.Vector2(0.562,  0.262),
      new THREE.Vector2(0.540,  0.262),
      new THREE.Vector2(0.540,  0.22),
      new THREE.Vector2(0.580,  0.17),
      new THREE.Vector2(0.588, -0.06),
      new THREE.Vector2(0.575, -0.09)
    ];
    const shellGeo = new THREE.LatheGeometry(shellPts, 96);

    const chamferPts = [
      new THREE.Vector2(0.539, 0.256),
      new THREE.Vector2(0.566, 0.265),
      new THREE.Vector2(0.602, 0.234),
      new THREE.Vector2(0.592, 0.226),
      new THREE.Vector2(0.539, 0.256)
    ];
    const chamferGeo = new THREE.LatheGeometry(chamferPts, 96);

    [-1, 1].forEach((side) => {
      const isRight = side === 1;

      // Ergonomically Tilted Earcup Assembly: -side * 0.142 tilts bottom INWARD toward jaw (Item 1)
      const earAssembly = new THREE.Group();
      earAssembly.position.set(side * 1.24, -0.35, 0);
      earAssembly.rotation.z = -side * 0.142;
      earAssembly.rotation.y = -side * 0.06;
      root.add(earAssembly);

      // Pivot Barrel positioned at y = 0.79 (well above oval shell vertical half-height 0.71) (Item 2)
      const pivotLocalPos = new THREE.Vector3(0, 0.79, 0);
      const pivotBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.11, 28), shellMat);
      pivotBarrel.position.copy(pivotLocalPos);
      earAssembly.add(pivotBarrel);

      const pivotCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.022, 28), trimMat);
      pivotCollar.position.set(0, 0.84, 0);
      earAssembly.add(pivotCollar);

      // Watertight Point-to-Point Telescoping Titanium Stem from Collet to Pivot Barrel (Item 1)
      earAssembly.updateMatrixWorld(true);
      const pCollet = new THREE.Vector3(side * 1.35, 0.46, 0);
      const pPivot = pivotLocalPos.clone().applyMatrix4(earAssembly.matrix);
      const stemVec = pPivot.clone().sub(pCollet);
      const stemLen = stemVec.length() + 0.09;
      const stemMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, stemLen, 24), trimMat);
      stemMesh.position.lerpVectors(pCollet, pPivot, 0.5);
      stemMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), stemVec.clone().normalize());
      root.add(stemMesh);

      // Non-Clipping CNC Wishbone Yoke Arms routed strictly outside oval shell envelope (Item 2)
      [-1, 1].forEach((zDir) => {
        const yokeCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.77, zDir * 0.035),
          new THREE.Vector3(side * 0.055, 0.67, zDir * 0.44),
          new THREE.Vector3(side * 0.045, 0.36, zDir * 0.655),
          new THREE.Vector3(0, 0.00, zDir * 0.665)
        ]);
        const yokeGeo = new THREE.TubeGeometry(yokeCurve, 48, 0.033, 16, false);
        const yokeMesh = new THREE.Mesh(yokeGeo, trimMat);
        yokeMesh.castShadow = true;
        earAssembly.add(yokeMesh);

        // Machined Trunnion Socket locking Yoke into Baffle Perimeter
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.085, 24), trimMat);
        pin.rotation.x = Math.PI / 2;
        pin.position.set(0, 0, zDir * 0.648);
        earAssembly.add(pin);
      });

      // Axial Stack Group (+Y points OUTWARD; oval scale applied to outer housing parts)
      const axial = new THREE.Group();
      axial.rotation.z = -side * (Math.PI / 2);
      earAssembly.add(axial);

      const ovalX = 1.10; // maps to vertical height in earAssembly
      const ovalZ = 0.96; // maps to front-back width in earAssembly

      if (isRight) {
        [0, 1, 2, 3].forEach((q) => {
          const ang = (q / 4) * Math.PI * 2 + Math.PI / 4;
          const gx = Math.cos(ang) * 0.47;
          const gz = Math.sin(ang) * 0.47;
          const lineGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(gx, -0.32, gz),
            new THREE.Vector3(gx,  1.82, gz)
          ]);
          const gl = new THREE.Line(lineGeo, guideLineMat); gl.userData.isGuide = true; axial.add(gl);
        });
      }

      // LAYER 7: Lambskin Memory-Foam Cushion
      const gCushion = new THREE.Group();
      const cushionMesh = new THREE.Mesh(cushionGeo, isRight ? rightMats.cushion : leatherMat);
      cushionMesh.scale.set(ovalX, 1, ovalZ);
      cushionMesh.castShadow = true;
      gCushion.add(cushionMesh);
      const magRing = new THREE.Mesh(new THREE.TorusGeometry(0.585, 0.011, 12, 64), trimMat);
      magRing.rotation.x = Math.PI / 2;
      magRing.scale.set(ovalX, ovalZ, 1);
      magRing.position.y = -0.086;
      gCushion.add(magRing);
      axial.add(gCushion);

      // LAYER 6: Machined Acoustic Waveguide Baffle + Upright L/R Typography (Item 13a)
      const gBaffle = new THREE.Group();
      const chassisRing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.635, 0.635, 0.046, 72, 1, true),
        isRight ? rightMats.shell : shellMat
      );
      chassisRing.scale.set(ovalX, 1, ovalZ);
      chassisRing.position.y = -0.065;
      gBaffle.add(chassisRing);

      const baffleDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.575, 0.575, 0.02, 64),
        isRight ? rightMats.baffle : baffleBaseMat
      );
      baffleDisc.scale.set(ovalX, 1, ovalZ);
      baffleDisc.position.y = -0.07;
      gBaffle.add(baffleDisc);

      // Upright mount cancels axial.rotation.z so L and R read 100% upright
      const baffleUpright = new THREE.Group();
      baffleUpright.rotation.z = side * (Math.PI / 2);
      gBaffle.add(baffleUpright);
      const letterMat = new THREE.MeshBasicMaterial({
        map: isRight ? letterTexR : letterTexL,
        transparent: true,
        depthWrite: false
      });
      const letterPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.36), letterMat);
      letterPlane.position.set(-side * 0.082, 0, 0);
      letterPlane.rotation.y = -side * (Math.PI / 2);
      baffleUpright.add(letterPlane);
      axial.add(gBaffle);

      // LAYER 5: 1.8µm Nanoscale Graphene-Beryllium Planar Diaphragm
      const gDiaphragm = new THREE.Group();
      const diaFrame = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.017, 16, 72), trimMat);
      diaFrame.rotation.x = Math.PI / 2;
      gDiaphragm.add(diaFrame);
      const diaFilm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.48, 0.48, 0.005, 64),
        isRight ? rightMats.diaphragm : diaphragmMat
      );
      gDiaphragm.add(diaFilm);
      axial.add(gDiaphragm);

      // LAYER 4: Dual N52 Neodymium Magnet Stator Array
      const gStator = new THREE.Group();
      const statorFrame = new THREE.Mesh(
        new THREE.TorusGeometry(0.505, 0.025, 16, 72),
        isRight ? rightMats.stator : statorMetalMat
      );
      statorFrame.rotation.x = Math.PI / 2;
      gStator.add(statorFrame);
      for (let m = -4; m <= 4; m++) {
        const zOff = m * 0.090;
        const halfLen = Math.sqrt(Math.max(0.02, 0.47 * 0.47 - zOff * zOff)) * 1.86;
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(halfLen, 0.025, 0.042),
          isRight ? rightMats.statorBars : magnetBarMat
        );
        bar.position.set(0, 0, zOff);
        gStator.add(bar);
      }
      axial.add(gStator);

      // LAYER 3: Dual N1 Neural DSP & Gold DAC PCB
      const gPcb = new THREE.Group();
      const pcbDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.49, 0.49, 0.022, 64),
        isRight ? rightMats.pcb : pcbMat
      );
      gPcb.add(pcbDisc);
      const n1Die = new THREE.Mesh(
        new THREE.BoxGeometry(0.165, 0.028, 0.165),
        new THREE.MeshPhysicalMaterial({ color: 0x11141b, metalness: 0.9, roughness: 0.14, clearcoat: 0.8 })
      );
      n1Die.position.y = 0.02;
      gPcb.add(n1Die);
      const n1GoldRim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.016, 0.18), trimMat);
      n1GoldRim.position.y = 0.015;
      gPcb.add(n1GoldRim);
      for (let c = 0; c < 12; c++) {
        const ca = (c / 12) * Math.PI * 2;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.022, 0.020), trimMat);
        cap.position.set(Math.cos(ca) * 0.31, 0.02, Math.sin(ca) * 0.31);
        cap.rotation.y = -ca;
        gPcb.add(cap);
      }
      axial.add(gPcb);

      // LAYER 2: CNC Satin Grade-5 Titanium Unibody Shell & True-Axle Crown (Item 13b)
      const gShell = new THREE.Group();
      const shellMesh = new THREE.Mesh(shellGeo, isRight ? rightMats.shell : shellMat);
      shellMesh.scale.set(ovalX, 1, ovalZ);
      shellMesh.castShadow = true;
      shellMesh.receiveShadow = true;
      gShell.add(shellMesh);

      const chamferMesh = new THREE.Mesh(chamferGeo, isRight ? rightMats.crown : trimMat);
      chamferMesh.scale.set(ovalX, 1, ovalZ);
      gShell.add(chamferMesh);

      let crownMount = null;
      if (isRight) {
        const shellUpright = new THREE.Group();
        shellUpright.rotation.z = side * (Math.PI / 2);
        gShell.add(shellUpright);

        // Oriented Crown Mount on upper-rear perimeter; inner crownDial spins purely on local Y!
        crownMount = new THREE.Group();
        crownMount.position.set(0.11, 0.42, -0.49);
        crownMount.rotation.x = -0.92;
        shellUpright.add(crownMount);

        rightCrownDial = new THREE.Group();
        crownMount.add(rightCrownDial);

        const crownBody = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.084, 0.072, 40), rightMats.crown);
        rightCrownDial.add(crownBody);
        for (let k = 0; k < 24; k++) {
          const ka = (k / 24) * Math.PI * 2;
          const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.068, 0.013), rightMats.crown);
          ridge.position.set(Math.cos(ka) * 0.085, 0, Math.sin(ka) * 0.085);
          ridge.rotation.y = -ka;
          rightCrownDial.add(ridge);
        }

        const ancBtn = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.105, 0.038), rightMats.crown);
        ancBtn.position.set(0.10, -0.24, -0.56);
        ancBtn.rotation.x = 0.36;
        shellUpright.add(ancBtn);
      }
      axial.add(gShell);

      // LAYER 1 (Outermost): Optical Tinted Sapphire Touch Plate + Front Laser Engraving
      const gSapphire = new THREE.Group();
      const glassDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.538, 0.538, 0.024, 80),
        isRight ? rightMats.sapphire : sapphireMat
      );
      glassDisc.scale.set(ovalX, 1, ovalZ);
      gSapphire.add(glassDisc);

      const centerGlyphRing = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.006, 12, 48), trimMat);
      centerGlyphRing.rotation.x = Math.PI / 2;
      centerGlyphRing.position.y = 0.013;
      gSapphire.add(centerGlyphRing);

      const glyphSlash = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.006, 0.010), trimMat);
      glyphSlash.position.y = 0.013;
      glyphSlash.rotation.y = -Math.PI / 4;
      gSapphire.add(glyphSlash);

      const ledHalo = new THREE.Mesh(new THREE.TorusGeometry(0.485, 0.005, 10, 80), haloLedMat);
      ledHalo.rotation.x = Math.PI / 2;
      ledHalo.scale.set(ovalX, ovalZ, 1);
      ledHalo.position.y = 0.013;
      gSapphire.add(ledHalo);

      if (isRight) {
        // Upright Laser-Engraved Atelier Nameplate clearly visible on lower Sapphire Bezel (Item 6)
        const sapphUpright = new THREE.Group();
        sapphUpright.rotation.z = side * (Math.PI / 2);
        gSapphire.add(sapphUpright);

        const frontPlaque = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.12), engraveMat);
        frontPlaque.position.set(0.014, -0.29, 0);
        frontPlaque.rotation.y = Math.PI / 2;
        sapphUpright.add(frontPlaque);

        const engraveAnchor = new THREE.Object3D();
        engraveAnchor.position.set(0.03, -0.29, 0);
        sapphUpright.add(engraveAnchor);
        anchors.engraving = engraveAnchor;
      }
      axial.add(gSapphire);

      // Register All 7 Layer Anchors on Showcase Right Cup (Consistent 01-07)
      if (isRight) {
        const mkAnchor = (parent, x, y, z) => {
          const a = new THREE.Object3D();
          a.position.set(x, y, z);
          parent.add(a);
          return a;
        };
        anchors.sapphire  = mkAnchor(gSapphire, -0.34, 0.03, 0.16);
        anchors.crown     = mkAnchor(crownMount, 0, 0.05, 0);
        anchors.shell     = mkAnchor(gShell, -0.44, 0.14, -0.18);
        anchors.pcb       = mkAnchor(gPcb, 0.32, 0.02, 0.14);
        anchors.stator    = mkAnchor(gStator, -0.30, 0, 0.16);
        anchors.diaphragm = mkAnchor(gDiaphragm, 0.34, 0, -0.14);
        anchors.baffle    = mkAnchor(gBaffle, -0.32, -0.07, -0.16);
        anchors.cushion   = mkAnchor(gCushion, 0.32, -0.24, 0.18);
      }

      cupLayers.push({
        side,
        diaFilm,
        // Right showcase cup explodes 100%; Left background cup peeks 18% so it never hides behind left card (Item 8)
        explodeScale: isRight ? 1.0 : 0.18,
        items: [
          { group: gCushion,   baseY: 0.00,  expY: -0.32 },
          { group: gBaffle,    baseY: 0.00,  expY:  0.00 },
          { group: gDiaphragm, baseY: 0.035, expY:  0.34 },
          { group: gStator,    baseY: 0.085, expY:  0.68 },
          { group: gPcb,       baseY: 0.145, expY:  1.02 },
          { group: gShell,     baseY: 0.00,  expY:  1.38 },
          { group: gSapphire,  baseY: 0.260, expY:  1.76 }
        ]
      });
    });

    // Center headphone cleanly around (0, 0, 0) so OrbitControls orbits true center (Item 5)
    root.position.set(0, -0.32, 0);

    let currentExplode = 0;
    let activeHighlight = null;
    const highlightGlowColor = new THREE.Color(0xeac384);
    const blackColor = new THREE.Color(0x000000);
    const diaBaseEmissive = new THREE.Color(0xd49b4b);

    function setExplode(factor) {
      currentExplode = Math.max(0, Math.min(1, factor));
      guideLineMat.opacity = currentExplode > 0.02 ? currentExplode * 0.38 : 0; guideLineMat.visible = currentExplode > 0.02;
      contactShadowMat.opacity = (1 - currentExplode * 0.72) * 0.55;

      cupLayers.forEach((cup) => {
        const eff = currentExplode * cup.explodeScale;
        cup.items.forEach((item) => {
          item.group.position.y = item.baseY + (item.expY - item.baseY) * eff;
        });
      });
    }

    function setFinish(key) {
      const p = FINISH_PRESETS[key] || FINISH_PRESETS.obsidian;
      targets.shell.setHex(p.shell);
      targets.leather.setHex(p.leather);
      targets.glass.setHex(p.glass);
      targets.canopy.setHex(p.canopy);
      targets.shellRough = p.shellRough;
      targets.shellMetal = p.shellMetal;
      engraver.setPalette(p.engraveInk, p.engraveBorder);
      return p;
    }

    function setTrim(key) {
      const t = TRIM_PRESETS[key] || TRIM_PRESETS.champagne;
      targets.trim.setHex(t.color);
      targets.trimRough = t.roughness;
      targets.trimMetal = t.metalness;
      return t;
    }

    function setEngraving(str) {
      engraver.setText(str);
    }

    function setHighlightPart(key) {
      activeHighlight = key || null;
    }

    function update(dt, elapsed, audioEnergy, opts) {
      const k = Math.min(1, dt * 7.5);
      const reduced = opts && opts.reducedMotion;
      const inCh1 = opts && opts.activeChapter === 'chapter1';

      // Sync shared + cloned right-cup base colors
      [shellMat, rightMats.shell].forEach((m) => {
        m.color.lerp(targets.shell, k);
        m.roughness += (targets.shellRough - m.roughness) * k;
        m.metalness += (targets.shellMetal - m.metalness) * k;
      });
      [leatherMat, rightMats.cushion].forEach((m) => m.color.lerp(targets.leather, k));
      [sapphireMat, rightMats.sapphire].forEach((m) => m.color.lerp(targets.glass, k));
      canopyMat.color.lerp(targets.canopy, k);
      [trimMat, rightMats.crown].forEach((m) => {
        m.color.lerp(targets.trim, k);
        m.roughness += (targets.trimRough - m.roughness) * k;
        m.metalness += (targets.trimMetal - m.metalness) * k;
      });

      // Deduplicated Per-Material Emissive Highlighting & Exact baseEnv Restore (Polish #2)
      const pulse = reduced ? 0.55 : (0.52 + 0.18 * Math.sin(elapsed * 5.5));
      const selectedMats = activeHighlight ? (partMaterials[activeHighlight] || []) : [];
      uniquePartMats.forEach((mat) => {
        const isSelected = selectedMats.indexOf(mat) !== -1;
        const dimOthers = activeHighlight !== null && !isSelected;
        if (mat === rightMats.diaphragm) {
          mat.emissive.copy(isSelected ? highlightGlowColor : diaBaseEmissive);
          const targetEm = isSelected ? (0.68 + pulse * 0.25) : (0.14 + (audioEnergy || 0) * 1.15);
          mat.emissiveIntensity += (targetEm - mat.emissiveIntensity) * k;
        } else if (mat.emissive) {
          mat.emissive.lerp(isSelected ? highlightGlowColor : blackColor, k);
          const targetEm = isSelected ? pulse : 0.0;
          mat.emissiveIntensity += (targetEm - (mat.emissiveIntensity || 0)) * k;
        }
        const baseEnv = (mat.userData && typeof mat.userData.baseEnv === 'number') ? mat.userData.baseEnv : 1.25;
        const targetEnv = isSelected ? Math.max(1.85, baseEnv * 1.35) : (dimOthers ? baseEnv * 0.42 : baseEnv);
        if (typeof mat.envMapIntensity === 'number') {
          mat.envMapIntensity += (targetEnv - mat.envMapIntensity) * k;
        }
      });

      // Audio-reactive diaphragm & halo LED
      const energy = audioEnergy || 0;
      diaphragmMat.emissiveIntensity = 0.14 + energy * 1.15;
      haloLedMat.opacity = 0.45 + energy * 0.55;

      cupLayers.forEach((cup) => {
        cup.diaFilm.position.y = (!reduced && energy > 0.01) ? Math.sin(elapsed * 48) * 0.008 * energy : 0;
      });

      // Spin crown purely around its true mechanical axle only in Chapter 1 / highlight & never in reduced motion (Item 13b)
      if (rightCrownDial && !reduced && (inCh1 || activeHighlight === 'crown' || activeHighlight === 'shell')) {
        rightCrownDial.rotation.y += dt * 0.55;
      }
    }

    setExplode(0);

    return {
      root,
      anchors,
      FINISH_PRESETS,
      TRIM_PRESETS,
      setExplode,
      getExplode: () => currentExplode,
      setFinish,
      setTrim,
      setEngraving,
      setHighlightPart,
      update
    };
  }

  window.AetherModel = {
    createAetherHeadphone,
    FINISH_PRESETS,
    TRIM_PRESETS
  };
})();