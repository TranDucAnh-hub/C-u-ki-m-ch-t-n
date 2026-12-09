import * as THREE from 'three';

export interface ProceduralTextureSet {
  groundMap: THREE.CanvasTexture;
  groundBump: THREE.CanvasTexture;
  stoneTileMap: THREE.CanvasTexture;
  stoneTileBump: THREE.CanvasTexture;
  roofTileMap: THREE.CanvasTexture;
  roofTileBump: THREE.CanvasTexture;
  woodLacquerBump: THREE.CanvasTexture;
  baguaSealMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  paifangPlaqueMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Deterministic hash noise for organic procedural textures (zero external image files).
 */
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Valley Mossy Grass & Stone Earth Albedo + Bump
  const [gColC, gCol] = makeCanvas(512);
  const [gBmpC, gBmp] = makeCanvas(512);
  gCol.fillStyle = '#4f6d52';
  gCol.fillRect(0, 0, 512, 512);
  gBmp.fillStyle = '#808080';
  gBmp.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 4200; i++) {
    const x = hash2(i, 1) * 512;
    const y = hash2(i, 2) * 512;
    const r = 2 + hash2(i, 3) * 14;
    const shade = hash2(i, 4);
    if (shade < 0.45) {
      gCol.fillStyle = `rgba(62, 92, 66, ${0.14 + shade * 0.25})`;
    } else if (shade < 0.78) {
      gCol.fillStyle = `rgba(98, 126, 84, ${0.12 + (shade - 0.45) * 0.28})`;
    } else {
      gCol.fillStyle = `rgba(122, 114, 92, ${0.14 + (shade - 0.78) * 0.3})`;
    }
    gCol.beginPath();
    gCol.arc(x, y, r, 0, Math.PI * 2);
    gCol.fill();

    const bv = Math.floor(105 + shade * 60);
    gBmp.fillStyle = `rgba(${bv},${bv},${bv},0.28)`;
    gBmp.beginPath();
    gBmp.arc(x, y, r * 0.85, 0, Math.PI * 2);
    gBmp.fill();
  }

  // Subtle grass blade strokes
  for (let i = 0; i < 1600; i++) {
    const x = hash2(i + 5000, 1) * 512;
    const y = hash2(i + 5000, 2) * 512;
    const len = 4 + hash2(i + 5000, 3) * 7;
    gCol.strokeStyle = hash2(i, 9) > 0.5 ? 'rgba(130, 158, 102, 0.24)' : 'rgba(42, 66, 48, 0.24)';
    gCol.lineWidth = 1.2;
    gCol.beginPath();
    gCol.moveTo(x, y);
    gCol.lineTo(x + (hash2(i, 7) - 0.5) * 4, y - len);
    gCol.stroke();
  }

  const groundMap = configureTexture(gColC, true, 18, 18, maxAnisotropy);
  const groundBump = configureTexture(gBmpC, false, 18, 18, maxAnisotropy);

  // 2. Carved Warm-Jade Marble Courtyard Flagstones Albedo + Bump
  const [sColC, sCol] = makeCanvas(512);
  const [sBmpC, sBmp] = makeCanvas(512);
  sCol.fillStyle = '#9e998a';
  sCol.fillRect(0, 0, 512, 512);
  sBmp.fillStyle = '#a0a0a0';
  sBmp.fillRect(0, 0, 512, 512);

  const grid = 4;
  const cell = 512 / grid;
  for (let row = 0; row < grid; row++) {
    const offsetX = row % 2 === 1 ? cell * 0.5 : 0;
    for (let col = -1; col <= grid; col++) {
      const bx = col * cell + offsetX;
      const by = row * cell;
      const tone = Math.floor(156 + hash2(col + 10, row + 20) * 26);
      const tintG = Math.floor(tone + 2);
      const tintB = Math.floor(tone - 10);
      sCol.fillStyle = `rgb(${tone}, ${tintG}, ${tintB})`;
      sCol.fillRect(bx + 3, by + 3, cell - 6, cell - 6);

      // Subtle inner carved border motif
      sCol.strokeStyle = 'rgba(110, 108, 96, 0.25)';
      sCol.lineWidth = 2;
      sCol.strokeRect(bx + 10, by + 10, cell - 20, cell - 20);

      // Stone speckle
      for (let k = 0; k < 28; k++) {
        const px = bx + 6 + hash2(row * 100 + col * 10 + k, 1) * (cell - 12);
        const py = by + 6 + hash2(row * 100 + col * 10 + k, 2) * (cell - 12);
        sCol.fillStyle = k % 2 === 0 ? 'rgba(92, 96, 86, 0.14)' : 'rgba(244, 240, 228, 0.18)';
        sCol.fillRect(px, py, 3, 3);
      }

      // Bump: raised slabs, dark mortar seams
      sBmp.fillStyle = '#d4d4d4';
      sBmp.fillRect(bx + 4, by + 4, cell - 8, cell - 8);
      sBmp.strokeStyle = '#383838';
      sBmp.lineWidth = 5;
      sBmp.strokeRect(bx + 1, by + 1, cell - 2, cell - 2);
    }
  }

  const stoneTileMap = configureTexture(sColC, true, 4, 4, maxAnisotropy);
  const stoneTileBump = configureTexture(sBmpC, false, 4, 4, maxAnisotropy);

  // 3. Celadon Jade Glazed Chinese Pagoda Roof Tiles (Lưu Ly Ngói)
  const [rColC, rCol] = makeCanvas(256);
  const [rBmpC, rBmp] = makeCanvas(256);
  rCol.fillStyle = '#245852';
  rCol.fillRect(0, 0, 256, 256);
  rBmp.fillStyle = '#707070';
  rBmp.fillRect(0, 0, 256, 256);

  const cols = 8;
  const rows = 8;
  const cw = 256 / cols;
  const rh = 256 / rows;
  for (let c = 0; c < cols; c++) {
    const grad = rCol.createLinearGradient(c * cw, 0, (c + 1) * cw, 0);
    grad.addColorStop(0, '#193d39');
    grad.addColorStop(0.45, '#337d72');
    grad.addColorStop(0.7, '#43968a');
    grad.addColorStop(1, '#183a36');
    rCol.fillStyle = grad;
    rCol.fillRect(c * cw, 0, cw, 256);

    const bGrad = rBmp.createLinearGradient(c * cw, 0, (c + 1) * cw, 0);
    bGrad.addColorStop(0, '#303030');
    bGrad.addColorStop(0.5, '#e8e8e8');
    bGrad.addColorStop(1, '#303030');
    rBmp.fillStyle = bGrad;
    rBmp.fillRect(c * cw, 0, cw, 256);
  }
  for (let r = 0; r < rows; r++) {
    rCol.fillStyle = 'rgba(12, 28, 26, 0.45)';
    rCol.fillRect(0, r * rh, 256, 3);
    rCol.fillStyle = 'rgba(130, 212, 198, 0.22)';
    rCol.fillRect(0, r * rh + 3, 256, 2);

    rBmp.fillStyle = '#242424';
    rBmp.fillRect(0, r * rh, 256, 4);
  }

  const roofTileMap = configureTexture(rColC, true, 4, 2, maxAnisotropy);
  const roofTileBump = configureTexture(rBmpC, false, 4, 2, maxAnisotropy);

  // 4. Vermilion Lacquered Wood Grain Bump
  const [wBmpC, wBmp] = makeCanvas(256);
  wBmp.fillStyle = '#808080';
  wBmp.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    const x = (i / 160) * 256;
    const v = Math.floor(110 + hash2(i, 3) * 45);
    wBmp.strokeStyle = `rgb(${v},${v},${v})`;
    wBmp.lineWidth = 1.5;
    wBmp.beginPath();
    wBmp.moveTo(x, 0);
    wBmp.bezierCurveTo(x + 4, 85, x - 4, 170, x, 256);
    wBmp.stroke();
  }
  const woodLacquerBump = configureTexture(wBmpC, false, 2, 2, maxAnisotropy);

  // 5. Daoist Bagua & Taiji Plaza Floor Seal Decal (transparent background)
  const [bC, bCtx] = makeCanvas(512);
  bCtx.clearRect(0, 0, 512, 512);
  const cx = 256;
  const cy = 256;

  // Outer gilded jade rings
  bCtx.strokeStyle = 'rgba(218, 178, 92, 0.85)';
  bCtx.lineWidth = 8;
  bCtx.beginPath();
  bCtx.arc(cx, cy, 232, 0, Math.PI * 2);
  bCtx.stroke();

  bCtx.strokeStyle = 'rgba(72, 229, 194, 0.65)';
  bCtx.lineWidth = 4;
  bCtx.beginPath();
  bCtx.arc(cx, cy, 206, 0, Math.PI * 2);
  bCtx.stroke();

  bCtx.strokeStyle = 'rgba(218, 178, 92, 0.75)';
  bCtx.lineWidth = 5;
  bCtx.beginPath();
  bCtx.arc(cx, cy, 134, 0, Math.PI * 2);
  bCtx.stroke();

  // 8 Bagua trigrams around outer ring
  const trigrams = [
    [1, 1, 1],
    [0, 1, 1],
    [1, 0, 1],
    [0, 0, 1],
    [1, 1, 0],
    [0, 1, 0],
    [1, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < 8; i++) {
    bCtx.save();
    bCtx.translate(cx, cy);
    bCtx.rotate((i * Math.PI) / 4);
    const lines = trigrams[i];
    for (let l = 0; l < 3; l++) {
      const y = -152 - l * 16;
      bCtx.fillStyle = 'rgba(222, 186, 102, 0.88)';
      if (lines[l] === 1) {
        bCtx.fillRect(-34, y, 68, 8);
      } else {
        bCtx.fillRect(-34, y, 28, 8);
        bCtx.fillRect(6, y, 28, 8);
      }
    }
    bCtx.restore();
  }

  // Central Taiji Yin-Yang symbol
  const tr = 98;
  bCtx.save();
  bCtx.beginPath();
  bCtx.arc(cx, cy, tr, 0, Math.PI * 2);
  bCtx.clip();
  bCtx.fillStyle = 'rgba(240, 232, 212, 0.78)';
  bCtx.fillRect(cx - tr, cy - tr, tr, tr * 2);
  bCtx.fillStyle = 'rgba(24, 46, 52, 0.82)';
  bCtx.fillRect(cx, cy - tr, tr, tr * 2);

  bCtx.fillStyle = 'rgba(240, 232, 212, 0.78)';
  bCtx.beginPath();
  bCtx.arc(cx, cy - tr / 2, tr / 2, 0, Math.PI * 2);
  bCtx.fill();

  bCtx.fillStyle = 'rgba(24, 46, 52, 0.82)';
  bCtx.beginPath();
  bCtx.arc(cx, cy + tr / 2, tr / 2, 0, Math.PI * 2);
  bCtx.fill();

  bCtx.fillStyle = 'rgba(24, 46, 52, 0.85)';
  bCtx.beginPath();
  bCtx.arc(cx, cy - tr / 2, 16, 0, Math.PI * 2);
  bCtx.fill();

  bCtx.fillStyle = 'rgba(240, 232, 212, 0.85)';
  bCtx.beginPath();
  bCtx.arc(cx, cy + tr / 2, 16, 0, Math.PI * 2);
  bCtx.fill();
  bCtx.restore();

  const baguaSealMap = new THREE.CanvasTexture(bC);
  baguaSealMap.colorSpace = THREE.SRGBColorSpace;
  baguaSealMap.anisotropy = Math.max(1, maxAnisotropy);
  baguaSealMap.needsUpdate = true;

  // 6. Soft Radial Contact Shadow Disc
  const [csC, csCtx] = makeCanvas(128);
  const csGrad = csCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  csGrad.addColorStop(0, 'rgba(8, 14, 16, 0.72)');
  csGrad.addColorStop(0.55, 'rgba(8, 14, 16, 0.34)');
  csGrad.addColorStop(1, 'rgba(8, 14, 16, 0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 128, 128);

  const contactShadowMap = new THREE.CanvasTexture(csC);
  contactShadowMap.needsUpdate = true;

  // 7. Traditional Chinese Imperial Paifang Plaque ("九霄仙境" — Nine Heavens Immortal Realm)
  const [plC, plCtx] = makeCanvas(512);
  plCtx.fillStyle = '#122026';
  plCtx.fillRect(0, 0, 512, 512);
  plCtx.strokeStyle = '#dca842';
  plCtx.lineWidth = 18;
  plCtx.strokeRect(18, 128, 476, 256);
  plCtx.strokeStyle = '#8a6220';
  plCtx.lineWidth = 5;
  plCtx.strokeRect(36, 146, 440, 220);

  plCtx.fillStyle = '#f2cc72';
  plCtx.font = 'bold 92px Georgia, serif';
  plCtx.textAlign = 'center';
  plCtx.textBaseline = 'middle';
  plCtx.fillText('九霄仙境', 256, 258);

  const paifangPlaqueMap = new THREE.CanvasTexture(plC);
  paifangPlaqueMap.colorSpace = THREE.SRGBColorSpace;
  paifangPlaqueMap.anisotropy = Math.max(1, maxAnisotropy);
  paifangPlaqueMap.needsUpdate = true;

  return {
    groundMap,
    groundBump,
    stoneTileMap,
    stoneTileBump,
    roofTileMap,
    roofTileBump,
    woodLacquerBump,
    baguaSealMap,
    contactShadowMap,
    paifangPlaqueMap,
    dispose: () => {
      groundMap.dispose();
      groundBump.dispose();
      stoneTileMap.dispose();
      stoneTileBump.dispose();
      roofTileMap.dispose();
      roofTileBump.dispose();
      woodLacquerBump.dispose();
      baguaSealMap.dispose();
      contactShadowMap.dispose();
      paifangPlaqueMap.dispose();
    },
  };
}
