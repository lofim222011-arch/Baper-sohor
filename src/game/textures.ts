import * as THREE from 'three';

export interface ProceduralTextures {
  asphalt: THREE.CanvasTexture;
  asphaltPrimary: THREE.CanvasTexture;
  asphaltSecondary: THREE.CanvasTexture;
  asphaltCollector: THREE.CanvasTexture;
  asphaltAccess: THREE.CanvasTexture;
  asphaltJunction: THREE.CanvasTexture;
  concreteRoad: THREE.CanvasTexture;
  brickRoad: THREE.CanvasTexture;
  earthenRoad: THREE.CanvasTexture;
  roadCurb: THREE.CanvasTexture;
  zebraCrossing: THREE.CanvasTexture;
  drainChannel: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  brickFacade: THREE.CanvasTexture;
  terracottaFacade: THREE.CanvasTexture;
  commercialFacade: THREE.CanvasTexture;
  modernPlazaFacade: THREE.CanvasTexture;
  tinRoof: THREE.CanvasTexture;
  woodPlank: THREE.CanvasTexture;
  skinDetail: THREE.CanvasTexture;
  fabricWeave: THREE.CanvasTexture;
  hairStrand: THREE.CanvasTexture;
  eyeIrisMap: THREE.CanvasTexture;
  riverNormal: THREE.DataTexture;
  stillWaterNormal: THREE.DataTexture;
  asphaltNormal: THREE.DataTexture;
  brickNormal: THREE.DataTexture;
  tinNormal: THREE.DataTexture;
  plasterNormal: THREE.DataTexture;
  barkNormal: THREE.DataTexture;
  skinNormal: THREE.DataTexture;
  fabricNormal: THREE.DataTexture;
  woodNormal: THREE.DataTexture;
  grassNormal: THREE.DataTexture;
  brushedMetalNormal: THREE.DataTexture;
  rubberNormal: THREE.DataTexture;
  asphaltRoughness: THREE.CanvasTexture;
  concreteRoughness: THREE.CanvasTexture;
  brickRoughness: THREE.CanvasTexture;
  sidewalkRoughness: THREE.CanvasTexture;
  tinRoughness: THREE.CanvasTexture;
  tinMetalness: THREE.CanvasTexture;
  woodRoughness: THREE.CanvasTexture;
  grassRoughness: THREE.CanvasTexture;
  drainRoughness: THREE.CanvasTexture;
  drainMetalness: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureColorTex(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAniso: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function configureDataTex(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAniso: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function makeNormalDataTex(
  size: number,
  repeatX: number,
  repeatY: number,
  fn: (x: number, y: number, size: number) => [number, number],
  maxAniso = 4
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [nx, ny] = fn(x, y, size);
      const nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny));
      const idx = (y * size + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.floor((nx * 0.5 + 0.5) * 255)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.floor((ny * 0.5 + 0.5) * 255)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.floor((nz * 0.5 + 0.5) * 255)));
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function seededRand(seedInit: number): () => number {
  let s = seedInit;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function paintAsphaltBase(
  ctx: CanvasRenderingContext2D,
  baseHex: string,
  wearAlpha: number,
  seedVal = 88123
): void {
  const rand = seededRand(seedVal);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Fine mineral aggregate stone speckling
  for (let i = 0; i < 6200; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const v = 26 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, i % 5 === 0 ? 2 : 1.5, i % 4 === 0 ? 2 : 1.5);
  }

  // Subtle asphalt repair patches
  for (let p = 0; p < 3; p++) {
    const px = 28 + rand() * 170;
    const py = rand() * 220;
    const pw = 22 + rand() * 34;
    const ph = 18 + rand() * 44;
    ctx.fillStyle = p % 2 === 0 ? 'rgba(17,20,27,0.22)' : 'rgba(52,58,68,0.18)';
    ctx.fillRect(px, py, pw, ph);
  }

  // Tire wheel-track polish & edge dust transition
  ctx.fillStyle = `rgba(11,14,20,${wearAlpha})`;
  ctx.fillRect(46, 0, 42, 256);
  ctx.fillRect(168, 0, 42, 256);

  // Subtle hairline tar cracks
  ctx.strokeStyle = 'rgba(10,12,16,0.42)';
  ctx.lineWidth = 1.2;
  for (let c = 0; c < 4; c++) {
    let cx = 20 + rand() * 216;
    let cy = rand() * 256;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (rand() - 0.5) * 18;
      cy += 6 + rand() * 14;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  // Dusty grit near gutter edges
  const leftEdge = ctx.createLinearGradient(0, 0, 18, 0);
  leftEdge.addColorStop(0, 'rgba(110,98,82,0.34)');
  leftEdge.addColorStop(1, 'rgba(110,98,82,0)');
  ctx.fillStyle = leftEdge;
  ctx.fillRect(0, 0, 18, 256);

  const rightEdge = ctx.createLinearGradient(238, 0, 256, 0);
  rightEdge.addColorStop(0, 'rgba(110,98,82,0)');
  rightEdge.addColorStop(1, 'rgba(110,98,82,0.34)');
  ctx.fillStyle = rightEdge;
  ctx.fillRect(238, 0, 18, 256);
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1a. Primary Road Asphalt (Double yellow divider + crisp worn white edges)
  const [apC, apCtx] = makeCanvas(256, 256);
  paintAsphaltBase(apCtx, '#22262e', 0.3, 88123);
  apCtx.fillStyle = 'rgba(241,245,249,0.85)';
  apCtx.fillRect(10, 0, 5, 256);
  apCtx.fillRect(241, 0, 5, 256);
  apCtx.fillStyle = 'rgba(250,204,21,0.92)';
  apCtx.fillRect(120, 0, 5, 256);
  apCtx.fillRect(131, 0, 5, 256);
  const asphaltPrimary = configureColorTex(apC, 1, 1, aniso);

  // 1b. Secondary Road Asphalt (Dashed yellow divider + white edges)
  const [asC, asCtx] = makeCanvas(256, 256);
  paintAsphaltBase(asCtx, '#262b33', 0.26, 44219);
  asCtx.fillStyle = 'rgba(236,240,245,0.75)';
  asCtx.fillRect(11, 0, 5, 256);
  asCtx.fillRect(240, 0, 5, 256);
  asCtx.fillStyle = 'rgba(245,198,66,0.9)';
  for (let y = 12; y < 256; y += 52) {
    asCtx.fillRect(125, y, 6, 28);
  }
  const asphaltSecondary = configureColorTex(asC, 1, 1, aniso);

  // 1c. Collector Road Asphalt
  const [acC, acCtx] = makeCanvas(256, 256);
  paintAsphaltBase(acCtx, '#2e333c', 0.2, 51337);
  acCtx.fillStyle = 'rgba(226,232,240,0.45)';
  acCtx.fillRect(8, 0, 4, 256);
  acCtx.fillRect(244, 0, 4, 256);
  acCtx.fillStyle = 'rgba(241,245,249,0.62)';
  for (let y = 14; y < 256; y += 64) {
    acCtx.fillRect(126, y, 4, 24);
  }
  const asphaltCollector = configureColorTex(acC, 1, 1, aniso);

  // 1d. Access Lane (Brick herringbone / CC residential lane)
  const [axC, axCtx] = makeCanvas(256, 256);
  const axRand = seededRand(99211);
  axCtx.fillStyle = '#5c554c';
  axCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const rowShift = ((y / 16) % 2) * 16;
    for (let x = -16; x < 256; x += 32) {
      const tone = 82 + Math.floor(axRand() * 24);
      axCtx.fillStyle = `rgb(${tone + 14},${tone + 4},${tone - 6})`;
      axCtx.fillRect(x + rowShift + 1, y + 1, 30, 14);
    }
  }
  axCtx.fillStyle = 'rgba(30,41,59,0.22)';
  axCtx.fillRect(0, 0, 10, 256);
  axCtx.fillRect(246, 0, 10, 256);
  const asphaltAccess = configureColorTex(axC, 1, 1, aniso);

  // 1d2. Asphalt Junction Surface (No cut-off lane lines, realistic weathered intersection)
  const [ajC, ajCtx] = makeCanvas(256, 256);
  paintAsphaltBase(ajCtx, '#242931', 0.22, 33199);
  const asphaltJunction = configureColorTex(ajC, 1, 1, aniso);

  // 1d3. Concrete (CC) Road Surface (Expansion joints, aggregate & broom grain)
  const [crC, crCtx] = makeCanvas(256, 256);
  const crRand = seededRand(77401);
  crCtx.fillStyle = '#9aa1aa';
  crCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const v = 135 + Math.floor(crRand() * 34);
    crCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    crCtx.fillRect(crRand() * 256, crRand() * 256, 2, 1.5);
  }
  // Slab joints (expansion tar lines)
  crCtx.fillStyle = 'rgba(51,65,85,0.52)';
  crCtx.fillRect(0, 126, 256, 4);
  crCtx.fillRect(126, 0, 3, 256);
  // Subtle wheel track darkening
  crCtx.fillStyle = 'rgba(71,85,105,0.16)';
  crCtx.fillRect(42, 0, 38, 256);
  crCtx.fillRect(176, 0, 38, 256);
  const concreteRoad = configureColorTex(crC, 1, 1, aniso);

  // 1d4. Bangladeshi Herringbone Bond Red Brick Road (HBB)
  const [brC, brCtx] = makeCanvas(256, 256);
  const brRand = seededRand(61822);
  brCtx.fillStyle = '#9e8b76'; // sandy mortar joints
  brCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const shift = ((y / 16) % 2) * 16;
    for (let x = -16; x < 256; x += 32) {
      const r = 134 + Math.floor(brRand() * 32);
      const g = 62 + Math.floor(brRand() * 20);
      const b = 46 + Math.floor(brRand() * 14);
      brCtx.fillStyle = `rgb(${r},${g},${b})`;
      brCtx.fillRect(x + shift + 1.5, y + 1.5, 29, 13);
    }
  }
  // Dust & wheel-track wear along middle
  brCtx.fillStyle = 'rgba(130,115,92,0.22)';
  brCtx.fillRect(0, 0, 18, 256);
  brCtx.fillRect(238, 0, 18, 256);
  const brickRoad = configureColorTex(brC, 1, 1, aniso);

  // 1d5. Compacted Earthen Road (Katcha Path / Rural Lane)
  const [erC, erCtx] = makeCanvas(256, 256);
  const erRand = seededRand(52490);
  erCtx.fillStyle = '#756045';
  erCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    const r = 98 + Math.floor(erRand() * 34);
    const g = 78 + Math.floor(erRand() * 28);
    const b = 52 + Math.floor(erRand() * 22);
    erCtx.fillStyle = `rgb(${r},${g},${b})`;
    erCtx.fillRect(erRand() * 256, erRand() * 256, 2.5, 2.5);
  }
  // Twin wheel ruts
  erCtx.fillStyle = 'rgba(62,48,32,0.28)';
  erCtx.fillRect(48, 0, 34, 256);
  erCtx.fillRect(174, 0, 34, 256);
  // Grass verge tufts
  erCtx.fillStyle = 'rgba(65,104,46,0.42)';
  erCtx.fillRect(0, 0, 14, 256);
  erCtx.fillRect(242, 0, 14, 256);
  const earthenRoad = configureColorTex(erC, 1, 1, aniso);

  // 1d6. Curb Border Texture (Alternating Concrete & Urban Marker Paint)
  const [cbC, cbCtx] = makeCanvas(128, 256);
  cbCtx.fillStyle = '#cbd5e1';
  cbCtx.fillRect(0, 0, 128, 256);
  for (let y = 0; y < 256; y += 64) {
    cbCtx.fillStyle = (y / 64) % 2 === 0 ? '#e2e8f0' : '#475569';
    cbCtx.fillRect(0, y, 128, 64);
    cbCtx.fillStyle = 'rgba(15,23,42,0.18)';
    cbCtx.fillRect(0, y, 128, 3);
  }
  const roadCurb = configureColorTex(cbC, 1, 1, aniso);

  // 1e. Zebra Crosswalk Stripes
  const [zcC, zcCtx] = makeCanvas(256, 128);
  zcCtx.clearRect(0, 0, 256, 128);
  zcCtx.fillStyle = 'rgba(248,250,252,0.88)';
  for (let x = 14; x < 244; x += 34) {
    zcCtx.fillRect(x, 12, 18, 104);
  }
  const zebraCrossing = configureColorTex(zcC, 1, 1, aniso);

  // 1f. Concrete Roadside Drain Channel, Grates & Slab Inspection Covers
  const [drC, drCtx] = makeCanvas(128, 256);
  drCtx.fillStyle = '#64748b';
  drCtx.fillRect(0, 0, 128, 256);
  drCtx.fillStyle = '#1e293b';
  drCtx.fillRect(16, 0, 96, 256);
  // Concrete slab covers alternating with grated drainage openings
  drCtx.fillStyle = '#94a3b8';
  drCtx.fillRect(12, 0, 104, 118);
  drCtx.fillStyle = '#475569';
  drCtx.fillRect(12, 58, 104, 3);
  drCtx.fillStyle = '#0f172a';
  drCtx.fillRect(20, 128, 88, 118);
  drCtx.fillStyle = '#334155';
  for (let sy = 136; sy < 242; sy += 12) {
    drCtx.fillRect(24, sy, 80, 5);
  }
  const drainChannel = configureColorTex(drC, 1, 1, aniso);

  // 2. Sidewalk Concrete Paving Blocks with Curb Border
  const [sc, sctx] = makeCanvas(256, 256);
  sctx.fillStyle = '#9aa1a8';
  sctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      const shade = 144 + ((x * 7 + y * 13) % 24);
      sctx.fillStyle = `rgb(${shade},${shade - 2},${shade - 6})`;
      sctx.fillRect(x + 1, y + 1, 30, 30);
    }
  }
  sctx.fillStyle = '#cbd5e1';
  sctx.fillRect(0, 0, 12, 256);
  sctx.fillRect(244, 0, 12, 256);
  const sidewalk = configureColorTex(sc, 1, 1, aniso);

  // 3. Rich Tropical Bangladeshi Grass & Soil Terrain (512x512 multi-layered blades & loam)
  const [gc, gctx] = makeCanvas(512, 512);
  const gRand = seededRand(50911);
  gctx.fillStyle = '#3b5c32';
  gctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 420; i++) {
    const px = gRand() * 512;
    const py = gRand() * 512;
    const rad = 6 + gRand() * 18;
    gctx.fillStyle = gRand() < 0.35 ? 'rgba(92,82,56,0.16)' : 'rgba(72,118,52,0.18)';
    gctx.beginPath();
    gctx.arc(px, py, rad, 0, Math.PI * 2);
    gctx.fill();
  }
  for (let i = 0; i < 14000; i++) {
    const x = gRand() * 512;
    const y = gRand() * 512;
    const r = 42 + Math.floor(gRand() * 34);
    const g = 74 + Math.floor(gRand() * 44);
    const b = 34 + Math.floor(gRand() * 24);
    gctx.fillStyle = `rgb(${r},${g},${b})`;
    gctx.fillRect(x, y, 2 + (i % 2), 3);
  }
  const grass = configureColorTex(gc, 64, 64, aniso);

  // 4. Bangladeshi Plastered Residential Facade with Weathered Monsoon Patina & Grille Windows
  const [bc, bctx] = makeCanvas(256, 256);
  const bRand = seededRand(11402);
  bctx.fillStyle = '#dfd5c6';
  bctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    bctx.fillStyle = bRand() < 0.5 ? 'rgba(120,108,92,0.08)' : 'rgba(255,255,255,0.08)';
    bctx.fillRect(bRand() * 256, bRand() * 256, 4 + bRand() * 14, 3 + bRand() * 10);
  }
  for (let row = 0; row < 2; row++) {
    const baseLine = row * 128;
    bctx.fillStyle = 'rgba(65,58,50,0.16)';
    bctx.fillRect(0, baseLine, 256, 12);
    for (let sx = 8; sx < 256; sx += 26) {
      bctx.fillStyle = 'rgba(78,70,58,0.10)';
      bctx.fillRect(sx, baseLine + 12, 8, 12 + (sx % 14));
    }
    const wy = baseLine + 30;
    for (let col = 0; col < 3; col++) {
      const wx = col * 82 + 18;
      bctx.fillStyle = 'rgba(15,23,42,0.34)';
      bctx.fillRect(wx - 4, wy - 7, 58, 7);
      bctx.fillStyle = '#172336';
      bctx.fillRect(wx, wy, 50, 62);
      bctx.fillStyle = '#29405b';
      bctx.fillRect(wx + 4, wy + 4, 20, 54);
      bctx.fillRect(wx + 26, wy + 4, 20, 54);
      bctx.strokeStyle = '#e2e8f0';
      bctx.lineWidth = 2;
      bctx.strokeRect(wx, wy, 50, 62);
      bctx.fillStyle = '#94a3b8';
      for (let gx = wx + 10; gx < wx + 48; gx += 10) {
        bctx.fillRect(gx, wy + 2, 1.5, 58);
      }
      bctx.fillRect(wx + 2, wy + 24, 46, 1.5);
      bctx.fillRect(wx + 2, wy + 44, 46, 1.5);
    }
  }
  const brickFacade = configureColorTex(bc, 1, 1, aniso);

  // 4b. Exposed Bangladeshi Terracotta Red Brick Facade
  const [tbc, tbctx] = makeCanvas(256, 256);
  const tbRand = seededRand(29914);
  tbctx.fillStyle = '#b9a896';
  tbctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 32; row++) {
    const by = row * 8;
    const off = (row % 2) * 14;
    for (let col = -1; col < 10; col++) {
      const bx = col * 28 + off;
      const r = 148 + Math.floor(tbRand() * 34);
      const g = 62 + Math.floor(tbRand() * 22);
      const b = 42 + Math.floor(tbRand() * 18);
      tbctx.fillStyle = `rgb(${r},${g},${b})`;
      tbctx.fillRect(bx + 1, by + 1, 26, 6);
    }
  }
  for (let row = 0; row < 2; row++) {
    const wy = row * 128 + 30;
    tbctx.fillStyle = '#cbd5e1';
    tbctx.fillRect(0, row * 128, 256, 8);
    for (let col = 0; col < 3; col++) {
      const wx = col * 82 + 18;
      tbctx.fillStyle = '#d6d3cd';
      tbctx.fillRect(wx - 4, wy - 7, 58, 7);
      tbctx.fillStyle = '#1e293b';
      tbctx.fillRect(wx, wy, 50, 62);
      tbctx.fillStyle = '#334155';
      tbctx.fillRect(wx + 4, wy + 4, 20, 54);
      tbctx.fillRect(wx + 26, wy + 4, 20, 54);
      tbctx.fillStyle = '#94a3b8';
      for (let gx = wx + 10; gx < wx + 48; gx += 10) {
        tbctx.fillRect(gx, wy + 2, 1.5, 58);
      }
    }
  }
  const terracottaFacade = configureColorTex(tbc, 1, 1, aniso);

  // 5. Commercial Shop & Ground-Floor Corrugated Shutter Facade
  const [cc, cctx] = makeCanvas(256, 256);
  cctx.fillStyle = '#d8dce2';
  cctx.fillRect(0, 0, 256, 256);
  for (let col = 0; col < 3; col++) {
    const wx = col * 82 + 18;
    cctx.fillStyle = '#172554';
    cctx.fillRect(wx, 20, 52, 60);
    cctx.fillStyle = '#60a5fa';
    cctx.globalAlpha = 0.28;
    cctx.fillRect(wx + 4, 24, 44, 52);
    cctx.globalAlpha = 1;
    cctx.strokeStyle = '#94a3b8';
    cctx.lineWidth = 2;
    cctx.strokeRect(wx, 20, 52, 60);
  }
  cctx.fillStyle = '#0f766e';
  cctx.fillRect(6, 102, 244, 30);
  cctx.fillStyle = '#fef08a';
  cctx.fillRect(16, 113, 94, 8);
  cctx.fillStyle = '#ffffff';
  cctx.fillRect(122, 113, 110, 8);
  for (let col = 0; col < 2; col++) {
    const sx = col * 124 + 10;
    cctx.fillStyle = col === 0 ? '#475569' : '#1e3a5f';
    cctx.fillRect(sx, 140, 112, 110);
    cctx.fillStyle = 'rgba(255,255,255,0.14)';
    for (let sy = 146; sy < 248; sy += 7) {
      cctx.fillRect(sx + 2, sy, 108, 2);
    }
  }
  const commercialFacade = configureColorTex(cc, 1, 1, aniso);

  // 5b. Modern Glass Curtain Shopping Plaza Facade
  const [mpc, mpctx] = makeCanvas(256, 256);
  mpctx.fillStyle = '#cbd5e1';
  mpctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 2; row++) {
    const gy = row * 128 + 14;
    const gh = row === 1 ? 102 : 94;
    mpctx.fillStyle = '#0f2942';
    mpctx.fillRect(8, gy, 240, gh);
    const grad = mpctx.createLinearGradient(8, gy, 248, gy + gh);
    grad.addColorStop(0, 'rgba(56,189,248,0.34)');
    grad.addColorStop(0.5, 'rgba(14,116,144,0.18)');
    grad.addColorStop(1, 'rgba(186,230,253,0.32)');
    mpctx.fillStyle = grad;
    mpctx.fillRect(8, gy, 240, gh);
    mpctx.fillStyle = '#94a3b8';
    for (let mx = 8; mx <= 248; mx += 48) {
      mpctx.fillRect(mx - 2, gy, 4, gh);
    }
    mpctx.fillRect(8, gy + gh * 0.5, 240, 3);
  }
  const modernPlazaFacade = configureColorTex(mpc, 1, 1, aniso);

  // 6. Corrugated Tin Roof
  const [tc, tctx] = makeCanvas(256, 256);
  tctx.fillStyle = '#7e8894';
  tctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 8) {
    tctx.fillStyle = '#a4adb8';
    tctx.fillRect(x, 0, 4, 256);
    tctx.fillStyle = '#535c66';
    tctx.fillRect(x + 4, 0, 4, 256);
  }
  tctx.fillStyle = 'rgba(30,41,59,0.28)';
  tctx.fillRect(0, 126, 256, 4);
  tctx.fillStyle = 'rgba(146,75,38,0.22)';
  tctx.fillRect(24, 34, 48, 32);
  tctx.fillRect(142, 152, 62, 38);
  const tinRoof = configureColorTex(tc, 4, 3, aniso);

  // 7. Weathered Wood Plank Texture
  const [wc, wctx] = makeCanvas(256, 256);
  wctx.fillStyle = '#6f4a2b';
  wctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    const shade = ((y * 7) % 18) - 9;
    wctx.fillStyle = `rgb(${112 + shade},${74 + Math.floor(shade * 0.6)},${43 + Math.floor(shade * 0.4)})`;
    wctx.fillRect(0, y + 1, 256, 30);
    wctx.fillStyle = 'rgba(38,22,12,0.45)';
    wctx.fillRect(0, y, 256, 2);
  }
  const woodPlank = configureColorTex(wc, 2, 2, aniso);

  // 7b. Human Character PBR Maps (Neutral-white tint-friendly textures)
  const [skC, skCtx] = makeCanvas(128, 128);
  const skRand = seededRand(41881);
  skCtx.fillStyle = '#f5f2ef';
  skCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1800; i++) {
    const v = 232 + Math.floor(skRand() * 23);
    skCtx.fillStyle = `rgb(${v},${v - 3},${v - 6})`;
    skCtx.fillRect(skRand() * 128, skRand() * 128, 2, 2);
  }
  const skinDetail = configureColorTex(skC, 2, 2, aniso);

  const [fbC, fbCtx] = makeCanvas(128, 128);
  fbCtx.fillStyle = '#f2f2f2';
  fbCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    fbCtx.fillStyle = y % 8 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
    fbCtx.fillRect(0, y, 128, 2);
  }
  for (let x = 0; x < 128; x += 4) {
    fbCtx.fillStyle = x % 8 === 0 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.04)';
    fbCtx.fillRect(x, 0, 2, 128);
  }
  const fabricWeave = configureColorTex(fbC, 4, 4, aniso);

  const [hrC, hrCtx] = makeCanvas(128, 128);
  const hrRand = seededRand(90211);
  hrCtx.fillStyle = '#e5e7eb';
  hrCtx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 2) {
    const v = 175 + Math.floor(hrRand() * 75);
    hrCtx.fillStyle = `rgb(${v},${v},${v})`;
    hrCtx.fillRect(x, 0, 1.5, 128);
  }
  const hairStrand = configureColorTex(hrC, 3, 2, aniso);

  const [eyeC, eyeCtx] = makeCanvas(128, 128);
  eyeCtx.fillStyle = '#f8fafc';
  eyeCtx.fillRect(0, 0, 128, 128);
  // Subtle iris centered for UV-mapped eyeball
  const irisGrad = eyeCtx.createRadialGradient(64, 64, 8, 64, 64, 44);
  irisGrad.addColorStop(0, '#0b0a09');
  irisGrad.addColorStop(0.32, '#0b0a09');
  irisGrad.addColorStop(0.35, '#4b2d1b');
  irisGrad.addColorStop(0.75, '#2b180e');
  irisGrad.addColorStop(0.95, '#120b07');
  irisGrad.addColorStop(1, '#e2e8f0');
  eyeCtx.fillStyle = irisGrad;
  eyeCtx.beginPath();
  eyeCtx.arc(64, 64, 44, 0, Math.PI * 2);
  eyeCtx.fill();
  eyeCtx.fillStyle = 'rgba(255,255,255,0.85)';
  eyeCtx.beginPath();
  eyeCtx.arc(52, 50, 7, 0, Math.PI * 2);
  eyeCtx.fill();
  const eyeIrisMap = new THREE.CanvasTexture(eyeC);
  eyeIrisMap.colorSpace = THREE.SRGBColorSpace;
  eyeIrisMap.needsUpdate = true;

  // 8. Procedural Normal Maps (Linear NoColorSpace + Anisotropy)
  const riverNormal = makeNormalDataTex(128, 16, 4, (x, y, sz) => {
    const u = (x / sz) * Math.PI * 2;
    const v = (y / sz) * Math.PI * 2;
    return [
      Math.cos(u * 3 + Math.sin(v * 2)) * 0.25,
      Math.sin(v * 4 + Math.cos(u * 2)) * 0.25,
    ];
  }, aniso);

  const stillWaterNormal = makeNormalDataTex(128, 10, 10, (x, y, sz) => {
    const u = (x / sz) * Math.PI * 2;
    const v = (y / sz) * Math.PI * 2;
    return [
      Math.cos(u * 2 + Math.sin(v * 3)) * 0.09,
      Math.sin(v * 2 + Math.cos(u * 3)) * 0.09,
    ];
  }, aniso);

  const asphaltRand = seededRand(6119);
  const asphaltNormal = makeNormalDataTex(128, 14, 14, () => [
    (asphaltRand() - 0.5) * 0.36,
    (asphaltRand() - 0.5) * 0.36,
  ], aniso);

  const brickNormal = makeNormalDataTex(128, 1, 1, (x, y) => {
    const row = Math.floor(y / 8);
    const rx = (x + (row % 2) * 14) % 28;
    const ry = y % 8;
    const edgeX = rx === 0 ? -0.48 : rx === 27 ? 0.48 : 0;
    const edgeY = ry === 0 ? -0.48 : ry === 7 ? 0.48 : 0;
    return [edgeX, edgeY];
  }, aniso);

  const tinNormal = makeNormalDataTex(128, 4, 3, (x, _y, sz) => {
    const phase = (x / sz) * Math.PI * 2 * 16;
    return [Math.cos(phase) * 0.62, 0];
  }, aniso);

  const plasterRand = seededRand(7224);
  const plasterNormal = makeNormalDataTex(128, 4, 4, () => [
    (plasterRand() - 0.5) * 0.24,
    (plasterRand() - 0.5) * 0.24,
  ], aniso);

  const barkNormal = makeNormalDataTex(128, 3, 2, (x, y, sz) => {
    const u = (x / sz) * Math.PI * 2;
    const v = (y / sz) * Math.PI * 2;
    return [Math.sin(u * 12 + Math.sin(v * 2) * 0.6) * 0.5, Math.cos(v * 3) * 0.12];
  }, aniso);

  const skinRand = seededRand(8129);
  const skinNormal = makeNormalDataTex(128, 3, 3, () => [
    (skinRand() - 0.5) * 0.12,
    (skinRand() - 0.5) * 0.12,
  ], aniso);

  const fabricNormal = makeNormalDataTex(128, 8, 8, (x, y) => [
    x % 4 < 2 ? 0.16 : -0.16,
    y % 4 < 2 ? 0.16 : -0.16,
  ], aniso);

  const woodRand = seededRand(33471);
  const woodNormal = makeNormalDataTex(128, 2, 2, (_x, y) => {
    const py = y % 16;
    const seam = py === 0 ? -0.55 : py === 15 ? 0.55 : 0;
    const grain = (woodRand() - 0.5) * 0.14;
    return [grain * 0.4, seam + grain];
  }, aniso);

  const grassRand = seededRand(58211);
  const grassNormal = makeNormalDataTex(128, 64, 64, () => [
    (grassRand() - 0.5) * 0.34,
    (grassRand() - 0.5) * 0.34,
  ], aniso);

  const brushedRand = seededRand(91407);
  const brushedMetalNormal = makeNormalDataTex(128, 2, 2, (_x, y) => [
    (brushedRand() - 0.5) * 0.06,
    Math.sin(y * 1.15) * 0.16 + (brushedRand() - 0.5) * 0.08,
  ], aniso);

  const rubberNormal = makeNormalDataTex(128, 6, 6, (x, y) => [
    ((x + y) % 8 < 4 ? 0.18 : -0.18),
    (y % 8 < 4 ? 0.22 : -0.22),
  ], aniso);

  // 8b. Procedural Linear Roughness & Metalness PBR Maps (NoColorSpace + Anisotropy)
  // Asphalt: polished wheel tracks (~0.62), aggregate body (~0.88), dusty edges (~0.96)
  const [arC, arCtx] = makeCanvas(256, 256);
  const arRand = seededRand(88123);
  arCtx.fillStyle = 'rgb(220,220,220)';
  arCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4800; i++) {
    const v = 192 + Math.floor(arRand() * 52);
    arCtx.fillStyle = `rgb(${v},${v},${v})`;
    arCtx.fillRect(arRand() * 256, arRand() * 256, 2, 2);
  }
  arCtx.fillStyle = 'rgb(154,154,154)'; // smoother tire tracks
  arCtx.fillRect(46, 0, 42, 256);
  arCtx.fillRect(168, 0, 42, 256);
  arCtx.fillStyle = 'rgb(245,245,245)'; // dusty gutter shoulders
  arCtx.fillRect(0, 0, 18, 256);
  arCtx.fillRect(238, 0, 18, 256);
  const asphaltRoughness = configureDataTex(arC, 1, 1, aniso);

  // Concrete road & slabs: broom-finished body (~0.84), rougher joints (~0.97)
  const [crRC, crRCtx] = makeCanvas(256, 256);
  const crRRand = seededRand(77401);
  crRCtx.fillStyle = 'rgb(214,214,214)';
  crRCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const v = 192 + Math.floor(crRRand() * 48);
    crRCtx.fillStyle = `rgb(${v},${v},${v})`;
    crRCtx.fillRect(crRRand() * 256, crRRand() * 256, 2, 1.5);
  }
  crRCtx.fillStyle = 'rgb(248,248,248)';
  crRCtx.fillRect(0, 126, 256, 4);
  crRCtx.fillRect(126, 0, 3, 256);
  crRCtx.fillStyle = 'rgb(184,184,184)';
  crRCtx.fillRect(42, 0, 38, 256);
  crRCtx.fillRect(176, 0, 38, 256);
  const concreteRoughness = configureDataTex(crRC, 1, 1, aniso);

  // Brick road & terracotta: matte sandy mortar (~0.97), kiln brick face (~0.76-0.84)
  const [brRC, brRCtx] = makeCanvas(256, 256);
  const brRRand = seededRand(61822);
  brRCtx.fillStyle = 'rgb(248,248,248)';
  brRCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const shift = ((y / 16) % 2) * 16;
    for (let x = -16; x < 256; x += 32) {
      const v = 190 + Math.floor(brRRand() * 28);
      brRCtx.fillStyle = `rgb(${v},${v},${v})`;
      brRCtx.fillRect(x + shift + 1.5, y + 1.5, 29, 13);
    }
  }
  const brickRoughness = configureDataTex(brRC, 1, 1, aniso);

  // Sidewalk paving blocks: worn paver tops (~0.82), matte seams (~0.96)
  const [swRC, swRCtx] = makeCanvas(256, 256);
  swRCtx.fillStyle = 'rgb(246,246,246)';
  swRCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      const v = 196 + ((x * 5 + y * 9) % 28);
      swRCtx.fillStyle = `rgb(${v},${v},${v})`;
      swRCtx.fillRect(x + 1, y + 1, 30, 30);
    }
  }
  const sidewalkRoughness = configureDataTex(swRC, 1, 1, aniso);

  // Corrugated tin roof: bright zinc ridges (rough 0.28 / metal 0.88) vs rust patches (rough 0.90 / metal 0.16)
  const [trC, trCtx] = makeCanvas(256, 256);
  const [tmC, tmCtx] = makeCanvas(256, 256);
  trCtx.fillStyle = 'rgb(88,88,88)';
  trCtx.fillRect(0, 0, 256, 256);
  tmCtx.fillStyle = 'rgb(220,220,220)';
  tmCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 8) {
    trCtx.fillStyle = 'rgb(72,72,72)';
    trCtx.fillRect(x, 0, 4, 256);
    trCtx.fillStyle = 'rgb(112,112,112)';
    trCtx.fillRect(x + 4, 0, 4, 256);
  }
  // Match exact rust patches painted on tinRoof albedo
  trCtx.fillStyle = 'rgb(230,230,230)';
  trCtx.fillRect(24, 34, 48, 32);
  trCtx.fillRect(142, 152, 62, 38);
  tmCtx.fillStyle = 'rgb(42,42,42)';
  tmCtx.fillRect(24, 34, 48, 32);
  tmCtx.fillRect(142, 152, 62, 38);
  // Overlap seam grime
  trCtx.fillStyle = 'rgb(190,190,190)';
  trCtx.fillRect(0, 126, 256, 4);
  tmCtx.fillStyle = 'rgb(96,96,96)';
  tmCtx.fillRect(0, 126, 256, 4);
  const tinRoughness = configureDataTex(trC, 4, 3, aniso);
  const tinMetalness = configureDataTex(tmC, 4, 3, aniso);

  // Wood plank roughness: subtle satin grain vs deep matte seams
  const [wdRC, wdRCtx] = makeCanvas(256, 256);
  wdRCtx.fillStyle = 'rgb(206,206,206)';
  wdRCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    const v = 188 + ((y * 7) % 34);
    wdRCtx.fillStyle = `rgb(${v},${v},${v})`;
    wdRCtx.fillRect(0, y + 1, 256, 30);
    wdRCtx.fillStyle = 'rgb(245,245,245)';
    wdRCtx.fillRect(0, y, 256, 2);
  }
  const woodRoughness = configureDataTex(wdRC, 2, 2, aniso);

  // Grass roughness: subtle moisture/soil variation (0.86–0.98)
  const [grRC, grRCtx] = makeCanvas(256, 256);
  const grRRand = seededRand(50911);
  grRCtx.fillStyle = 'rgb(238,238,238)';
  grRCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 360; i++) {
    const v = 212 + Math.floor(grRRand() * 38);
    grRCtx.fillStyle = `rgb(${v},${v},${v})`;
    grRCtx.beginPath();
    grRCtx.arc(grRRand() * 256, grRRand() * 256, 5 + grRRand() * 14, 0, Math.PI * 2);
    grRCtx.fill();
  }
  const grassRoughness = configureDataTex(grRC, 64, 64, aniso);

  // Roadside drain channel: bare iron grate bars vs matte concrete cover slabs
  const [drRC, drRCtx] = makeCanvas(128, 256);
  const [drMC, drMCtx] = makeCanvas(128, 256);
  drRCtx.fillStyle = 'rgb(228,228,228)';
  drRCtx.fillRect(0, 0, 128, 256);
  drMCtx.fillStyle = 'rgb(10,10,10)';
  drMCtx.fillRect(0, 0, 128, 256);
  // Dark trench interior
  drRCtx.fillStyle = 'rgb(120,120,120)';
  drRCtx.fillRect(20, 128, 88, 118);
  // Iron grate bars
  drRCtx.fillStyle = 'rgb(96,96,96)';
  drMCtx.fillStyle = 'rgb(218,218,218)';
  for (let sy = 136; sy < 242; sy += 12) {
    drRCtx.fillRect(24, sy, 80, 5);
    drMCtx.fillRect(24, sy, 80, 5);
  }
  const drainRoughness = configureDataTex(drRC, 1, 1, aniso);
  const drainMetalness = configureDataTex(drMC, 1, 1, aniso);

  // 9. Soft Radial Contact Shadow Texture
  const [sc2, sctx2] = makeCanvas(128, 128);
  const grad = sctx2.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.58)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.24)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sctx2.fillStyle = grad;
  sctx2.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(sc2);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  return {
    asphalt: asphaltSecondary,
    asphaltPrimary,
    asphaltSecondary,
    asphaltCollector,
    asphaltAccess,
    asphaltJunction,
    concreteRoad,
    brickRoad,
    earthenRoad,
    roadCurb,
    zebraCrossing,
    drainChannel,
    sidewalk,
    grass,
    brickFacade,
    terracottaFacade,
    commercialFacade,
    modernPlazaFacade,
    tinRoof,
    woodPlank,
    skinDetail,
    fabricWeave,
    hairStrand,
    eyeIrisMap,
    riverNormal,
    stillWaterNormal,
    asphaltNormal,
    brickNormal,
    tinNormal,
    plasterNormal,
    barkNormal,
    skinNormal,
    fabricNormal,
    woodNormal,
    grassNormal,
    brushedMetalNormal,
    rubberNormal,
    asphaltRoughness,
    concreteRoughness,
    brickRoughness,
    sidewalkRoughness,
    tinRoughness,
    tinMetalness,
    woodRoughness,
    grassRoughness,
    drainRoughness,
    drainMetalness,
    contactShadow,
  };
}

export function disposeProceduralTextures(tex: ProceduralTextures): void {
  Object.values(tex).forEach((t) => t.dispose());
}
