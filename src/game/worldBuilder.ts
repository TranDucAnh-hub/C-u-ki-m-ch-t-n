import * as THREE from 'three';
import {
  ELDER_POS,
  INITIAL_LOTUSES,
  INITIAL_SEALS,
  WORLD_PLAYABLE_RADIUS,
  WORLD_TERRAIN_RADIUS,
  groundHeightAt,
} from './rules';
import type { ProceduralTextureSet } from './textures';

export interface WorldCollider {
  x: number;
  z: number;
  radius: number;
}

export interface SealVisual {
  id: string;
  group: THREE.Group;
  ringOuter: THREE.Mesh;
  ringInner: THREE.Mesh;
  beam: THREE.Mesh;
  core: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  beamMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshStandardMaterial;
}

export interface LotusVisual {
  id: string;
  group: THREE.Group;
  baseY: number;
}

export interface FloatingIslandVisual {
  group: THREE.Group;
  baseY: number;
  phase: number;
}

export interface BuiltWorld {
  root: THREE.Group;
  colliders: WorldCollider[];
  cameraOccluders: THREE.Object3D[];
  seals: SealVisual[];
  lotuses: LotusVisual[];
  floatingIslands: FloatingIslandVisual[];
  elderGroup: THREE.Group;
  waterMesh: THREE.Mesh;
  cloudRing: THREE.Group;
  ambientParticles: THREE.Points;
  update: (elapsed: number, dt: number) => void;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildXianxiaWorld(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): BuiltWorld {
  const root = new THREE.Group();
  const colliders: WorldCollider[] = [];
  const cameraOccluders: THREE.Object3D[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Shared PBR Materials with deliberate roughness/metalness contrast
  const matMarble = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.stoneTileMap,
      bumpMap: textures.stoneTileBump,
      bumpScale: 0.08,
      roughness: 0.72,
      metalness: 0.05,
    }),
  );

  const matDarkStone = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b4449,
      bumpMap: textures.stoneTileBump,
      bumpScale: 0.1,
      roughness: 0.85,
      metalness: 0.08,
    }),
  );

  const matObsidian = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22252b,
      roughness: 0.35,
      metalness: 0.38,
    }),
  );

  const matVermilion = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa6261b,
      bumpMap: textures.woodLacquerBump,
      bumpScale: 0.03,
      roughness: 0.34,
      metalness: 0.06,
    }),
  );

  const matTimber = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c3622,
      bumpMap: textures.woodLacquerBump,
      bumpScale: 0.05,
      roughness: 0.78,
      metalness: 0.04,
    }),
  );

  const matRoofJade = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.roofTileMap,
      bumpMap: textures.roofTileBump,
      bumpScale: 0.09,
      roughness: 0.28,
      metalness: 0.14,
    }),
  );

  const matGold = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdca842,
      roughness: 0.24,
      metalness: 0.88,
    }),
  );

  const matJadeGlow = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38f2d0,
      emissive: 0x19bfa0,
      emissiveIntensity: 1.1,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );

  const matLanternGlow = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffe4a0,
      emissive: 0xffa63d,
      emissiveIntensity: 1.5,
      roughness: 0.35,
      metalness: 0.05,
    }),
  );

  const matKarstRock = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4d5b5b,
      roughness: 0.9,
      metalness: 0.04,
      flatShading: true,
    }),
  );

  // =========================================================================
  // 1. SCULPTED OPEN-WORLD TERRAIN WITH ROAD & BIOME VERTEX COLORS
  // =========================================================================
  const terrainSize = WORLD_TERRAIN_RADIUS * 2;
  const segs = isSoftwareGl ? 76 : 112;
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs));
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cGrass = new THREE.Color(0x6e8b67);
  const cRoad = new THREE.Color(0xc5b89a);
  const cPeachGrass = new THREE.Color(0x7c8f68);
  const cAltarRock = new THREE.Color(0x525d66);
  const cCliff = new THREE.Color(0x4b5759);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = groundHeightAt(x, z);
    posAttr.setY(i, y);

    const r = Math.hypot(x, z);
    tmpColor.copy(cGrass);

    // Subtle biome tinting
    if (x < -16 && z > -20 && z < 26) {
      tmpColor.lerp(cPeachGrass, 0.55);
    }
    if (z < -30) {
      tmpColor.lerp(cAltarRock, Math.min(1, (-z - 30) / 22));
    }

    // Winding stone roads: North-South main axis + West Peach path + East Bamboo path
    const onMainRoad = z > -46 && z < 34 && Math.abs(x) < 3.4;
    const westPathZ = 14 - (Math.abs(x) / 36) * 8;
    const onWestRoad = x < 0 && x > -36 && Math.abs(z - westPathZ) < 2.8;
    const eastPathZ = 14 - (Math.abs(x) / 36) * 10;
    const onEastRoad = x > 0 && x < 36 && Math.abs(z - eastPathZ) < 2.8;

    if (onMainRoad || onWestRoad || onEastRoad) {
      tmpColor.lerp(cRoad, 0.72);
    }

    // Outer cliff rock color
    if (r > WORLD_PLAYABLE_RADIUS - 10) {
      const t = Math.min(1, (r - (WORLD_PLAYABLE_RADIUS - 10)) / 24);
      tmpColor.lerp(cCliff, t);
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.groundMap,
      bumpMap: textures.groundBump,
      bumpScale: 0.14,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = !isSoftwareGl;
  root.add(terrainMesh);

  // =========================================================================
  // 2. SPAWN TERRACE (LINH ĐÀI SƠ KHỞI) + BAGUA SEAL + PAIFANG ARCHWAY
  // =========================================================================
  const spawnY = groundHeightAt(0, 32);
  const spawnPlinth = new THREE.Group();
  spawnPlinth.position.set(0, spawnY, 32);

  // Stepped circular white-jade terrace
  const step1 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(10.6, 11.4, 0.36, 32)), matMarble);
  step1.position.y = 0.18;
  step1.receiveShadow = !isSoftwareGl;
  spawnPlinth.add(step1);

  const step2 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(9.4, 9.8, 0.28, 32)), matMarble);
  step2.position.y = 0.44;
  step2.receiveShadow = !isSoftwareGl;
  spawnPlinth.add(step2);

  // Bagua Taiji floor decal (offset +0.025 to prevent Z-fighting)
  const baguaMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.baguaSealMap,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const baguaDisc = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(6.8, 32)), baguaMat);
  baguaDisc.rotation.x = -Math.PI / 2;
  baguaDisc.position.y = 0.605;
  spawnPlinth.add(baguaDisc);

  // 8 Carved stone perimeter balusters with golden lotus finials
  const postGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.3, 1.35, 8));
  const finialGeo = trackGeo(new THREE.OctahedronGeometry(0.26, 0));
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
    // Leave wide opening facing North toward the Pagoda
    if (Math.sin(angle) < -0.55) continue;
    const px = Math.cos(angle) * 9.2;
    const pz = Math.sin(angle) * 9.2;
    const post = new THREE.Mesh(postGeo, matMarble);
    post.position.set(px, 1.1, pz);
    post.castShadow = !isSoftwareGl;
    spawnPlinth.add(post);

    const fin = new THREE.Mesh(finialGeo, matGold);
    fin.position.set(px, 1.92, pz);
    spawnPlinth.add(fin);
  }
  root.add(spawnPlinth);

  // Grand Vermilion Paifang Archway (Sơn Môn Bài Lâu) at (0, y, 18) framing the Pagoda
  const matPlaqueFace = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.paifangPlaqueMap,
      roughness: 0.32,
      metalness: 0.35,
    }),
  );

  const buildPaifang = (x: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, groundHeightAt(x, z), z);

    const pillarGeo = trackGeo(new THREE.CylinderGeometry(0.36, 0.44, 7.6, 12));
    const baseGeo = trackGeo(new THREE.CylinderGeometry(0.75, 0.88, 0.72, 8));
    const pillarXs = [-6.2, -3.5, 3.5, 6.2];

    for (const px of pillarXs) {
      const hScale = Math.abs(px) < 4.5 ? 1.1 : 0.85;
      const base = new THREE.Mesh(baseGeo, matMarble);
      base.position.set(px, 0.36, 0);
      g.add(base);

      const pil = new THREE.Mesh(pillarGeo, matVermilion);
      pil.scale.y = hScale;
      pil.position.set(px, 0.6 + (7.6 * hScale) / 2, 0);
      pil.castShadow = !isSoftwareGl;
      g.add(pil);

      colliders.push({ x: x + px, z, radius: 0.72 });
    }

    // Horizontal lintel beams + engraved Imperial Calligraphy Plaque
    const mainBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(13.8, 0.62, 0.7)), matVermilion);
    mainBeam.position.set(0, 6.4, 0);
    g.add(mainBeam);

    const upperBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.8, 0.52, 0.65)), matTimber);
    upperBeam.position.set(0, 8.6, 0);
    g.add(upperBeam);

    const plaqueFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 1.35, 0.24)), matGold);
    plaqueFrame.position.set(0, 7.55, 0.28);
    g.add(plaqueFrame);

    const plaqueFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.55, 1.18)), matPlaqueFace);
    plaqueFace.position.set(0, 7.55, 0.415);
    g.add(plaqueFace);

    // Curved upturned celadon roofs (center + 2 wings)
    const centerRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(5.1, 1.65, 4)), matRoofJade);
    centerRoof.rotation.y = Math.PI / 4;
    centerRoof.scale.set(1.3, 1, 0.48);
    centerRoof.position.set(0, 9.65, 0);
    centerRoof.castShadow = !isSoftwareGl;
    g.add(centerRoof);

    const ridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.4, 0.24, 0.26)), matGold);
    ridge.position.set(0, 10.48, 0);
    g.add(ridge);

    for (const sx of [-4.9, 4.9]) {
      const sideRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.5, 1.15, 4)), matRoofJade);
      sideRoof.rotation.y = Math.PI / 4;
      sideRoof.scale.set(1.15, 1, 0.56);
      sideRoof.position.set(sx, 7.45, 0);
      g.add(sideRoof);

      // Hanging glowing vermilion lanterns
      const lantern = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.32, 10, 8)), matLanternGlow);
      lantern.scale.y = 1.25;
      lantern.position.set(sx, 5.55, 0.45);
      g.add(lantern);
    }

    root.add(g);
    cameraOccluders.push(g);
  };
  buildPaifang(0, 18);

  // =========================================================================
  // 3. CỬU TIÊU TIÊN THÁP (3-TIER GRAND IMMORTAL PAGODA) AT (0, y, -4)
  // =========================================================================
  const buildGrandPagoda = (x: number, z: number) => {
    const g = new THREE.Group();
    const baseY = groundHeightAt(x, z);
    g.position.set(x, baseY, z);

    // Octagonal marble foundation podium (2 stepped tiers)
    const pod1 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(8.8, 9.6, 0.85, 8)), matMarble);
    pod1.position.y = 0.425;
    pod1.receiveShadow = !isSoftwareGl;
    g.add(pod1);

    const pod2 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(7.2, 7.6, 0.65, 8)), matMarble);
    pod2.position.y = 1.15;
    pod2.receiveShadow = !isSoftwareGl;
    g.add(pod2);

    // 3 Ascending Grand Pagoda Tiers rising majestically above the Paifang vista
    const tiers = [
      { y: 1.48, radius: 5.8, wallH: 5.4, roofR: 9.2, roofH: 2.5 },
      { y: 8.6, radius: 4.5, wallH: 4.6, roofR: 7.4, roofH: 2.3 },
      { y: 14.8, radius: 3.3, wallH: 3.9, roofR: 5.7, roofH: 2.4 },
    ];

    for (let t = 0; t < tiers.length; t++) {
      const tier = tiers[t];
      // Core octagonal sanctuary wall
      const core = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(tier.radius * 0.82, tier.radius * 0.85, tier.wallH, 8)),
        matDarkStone,
      );
      core.position.y = tier.y + tier.wallH / 2;
      core.castShadow = !isSoftwareGl;
      core.receiveShadow = !isSoftwareGl;
      g.add(core);

      // 8 Exterior Vermilion Columns
      const colGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.28, tier.wallH, 8));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const col = new THREE.Mesh(colGeo, matVermilion);
        col.position.set(
          Math.cos(a) * tier.radius,
          tier.y + tier.wallH / 2,
          Math.sin(a) * tier.radius,
        );
        col.castShadow = !isSoftwareGl;
        g.add(col);
      }

      // Upturned flared eaves skirt + main octagonal celadon roof
      const eaveTrim = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(tier.roofR * 0.72, tier.roofR * 1.04, 0.65, 8)),
        matGold,
      );
      eaveTrim.position.y = tier.y + tier.wallH + 0.15;
      g.add(eaveTrim);

      const roof = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(tier.roofR, tier.roofH, 8)),
        matRoofJade,
      );
      roof.position.y = tier.y + tier.wallH + tier.roofH / 2 + 0.2;
      roof.castShadow = !isSoftwareGl;
      g.add(roof);

      // Corner glowing jade-amber lanterns on tier 1 & 2
      if (t < 2) {
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
          const lan = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.32, 0)), matLanternGlow);
          lan.position.set(
            Math.cos(a) * (tier.roofR * 0.86),
            tier.y + tier.wallH - 0.35,
            Math.sin(a) * (tier.roofR * 0.86),
          );
          g.add(lan);
        }
      }
    }

    // Golden Celestial Spire Finial (Bảo Đỉnh) + Spirit Beacon Orb
    const spireBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.95, 1.8, 8)), matGold);
    spireBase.position.y = 21.3;
    g.add(spireBase);

    const spireNeedle = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.26, 4.2, 8)), matGold);
    spireNeedle.position.y = 24.0;
    g.add(spireNeedle);

    const beaconOrb = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.85, 1)), matJadeGlow);
    beaconOrb.position.y = 26.4;
    g.add(beaconOrb);

    colliders.push({ x, z, radius: 6.2 });
    root.add(g);
    cameraOccluders.push(g);
  };
  buildGrandPagoda(0, -4);

  // =========================================================================
  // 4. ĐÀO HOA ĐÌNH (PEACH BLOSSOM PAVILION) + JADE POND AT (-36, y, 6)
  // =========================================================================
  const buildPavilion = (x: number, z: number, accentColor: number) => {
    const g = new THREE.Group();
    g.position.set(x, groundHeightAt(x, z), z);

    const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(5.2, 5.7, 0.7, 6)), matMarble);
    base.position.y = 0.35;
    base.receiveShadow = !isSoftwareGl;
    g.add(base);

    const colGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.25, 4.4, 8));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const col = new THREE.Mesh(colGeo, matVermilion);
      col.position.set(Math.cos(a) * 4.2, 2.9, Math.sin(a) * 4.2);
      col.castShadow = !isSoftwareGl;
      g.add(col);
      colliders.push({ x: x + Math.cos(a) * 4.2, z: z + Math.sin(a) * 4.2, radius: 0.55 });
    }

    // Ring beam
    const beam = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(4.2, 0.24, 6, 6)), matTimber);
    beam.rotation.x = Math.PI / 2;
    beam.position.y = 5.1;
    g.add(beam);

    // Double-eave hexagonal roof
    const lowerRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(6.6, 1.8, 6)), matRoofJade);
    lowerRoof.position.y = 6.1;
    lowerRoof.castShadow = !isSoftwareGl;
    g.add(lowerRoof);

    const upperRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(4.2, 1.9, 6)), matRoofJade);
    upperRoof.position.y = 7.75;
    g.add(upperRoof);

    const topFinial = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.45, 10, 8)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: accentColor,
          emissive: accentColor,
          emissiveIntensity: 0.45,
          roughness: 0.25,
          metalness: 0.7,
        }),
      ),
    );
    topFinial.position.y = 8.95;
    g.add(topFinial);

    // Stone table in center of pavilion
    const table = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.15, 0.6, 0.95, 8)), matMarble);
    table.position.y = 1.15;
    g.add(table);

    root.add(g);
    cameraOccluders.push(g);
  };

  buildPavilion(-36, 6, 0xf6a8b8); // Peach Blossom Pavilion
  buildPavilion(36, 4, 0x38f2d0);  // Bamboo Temple Pavilion

  // Shimmering Jade Spirit Pond in Peach Blossom Valley (-44, y, 14)
  const waterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2ca99c,
      emissive: 0x0f4d48,
      emissiveIntensity: 0.35,
      roughness: 0.14,
      metalness: 0.25,
      transparent: true,
      opacity: 0.88,
    }),
  );
  const waterMesh = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(10.8, 28)), waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(-44, groundHeightAt(-36, 6) - 0.18, 14);
  root.add(waterMesh);

  // =========================================================================
  // 5. HUYỀN BĂNG TẾ ĐÀN (NORTHERN ABYSSAL BOSS ALTAR) AT (0, y, -48)
  // =========================================================================
  const bossAltarY = groundHeightAt(0, -48);
  const altarGroup = new THREE.Group();
  altarGroup.position.set(0, bossAltarY, -48);

  const altarBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(13.8, 14.8, 0.7, 16)), matObsidian);
  altarBase.position.y = 0.35;
  altarBase.receiveShadow = !isSoftwareGl;
  altarGroup.add(altarBase);

  const altarInner = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(11.4, 11.8, 0.28, 16)), matDarkStone);
  altarInner.position.y = 0.78;
  altarInner.receiveShadow = !isSoftwareGl;
  altarGroup.add(altarInner);

  // Glowing crimson demon ritual ring on floor
  const demonRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xd93848,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const demonRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(8.2, 9.0, 32)), demonRingMat);
  demonRing.rotation.x = -Math.PI / 2;
  demonRing.position.y = 0.94;
  altarGroup.add(demonRing);

  // 6 Towering Obsidian Dragon-Motif Ritual Pillars
  const altarColGeo = trackGeo(new THREE.CylinderGeometry(0.55, 0.72, 9.2, 8));
  const altarCapGeo = trackGeo(new THREE.OctahedronGeometry(0.85, 0));
  const matCrimsonGlow = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff4c5b,
      emissive: 0xc91e30,
      emissiveIntensity: 1.25,
      roughness: 0.25,
      metalness: 0.2,
    }),
  );

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const px = Math.cos(a) * 12.2;
    const pz = Math.sin(a) * 12.2;

    const col = new THREE.Mesh(altarColGeo, matObsidian);
    col.position.set(px, 4.9, pz);
    col.castShadow = !isSoftwareGl;
    altarGroup.add(col);

    const band = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.68, 0.12, 6, 12)), matGold);
    band.rotation.x = Math.PI / 2;
    band.position.set(px, 7.6, pz);
    altarGroup.add(band);

    const flame = new THREE.Mesh(altarCapGeo, matCrimsonGlow);
    flame.position.set(px, 10.3, pz);
    altarGroup.add(flame);

    colliders.push({ x: px, z: -48 + pz, radius: 0.9 });
  }
  root.add(altarGroup);
  cameraOccluders.push(altarGroup);

  // =========================================================================
  // 6. OUTER MISTY KARST MOUNTAIN PEAKS & FLOATING SPIRIT ISLANDS
  // =========================================================================
  const rand = seededRand(882026);

  // Outer towering karst peaks (InstancedMesh with per-instance scale & jade-slate tint variation)
  const peakCount = 42;
  const peakGeo = trackGeo(new THREE.ConeGeometry(12, 46, 7));
  const peakMesh = new THREE.InstancedMesh(peakGeo, matKarstRock, peakCount);
  const dummy = new THREE.Object3D();
  const cPeak = new THREE.Color();

  for (let i = 0; i < peakCount; i++) {
    const angle = (i / peakCount) * Math.PI * 2 + (rand() - 0.5) * 0.14;
    const dist = WORLD_PLAYABLE_RADIUS + 14 + rand() * 34;
    const px = Math.cos(angle) * dist;
    const pz = Math.sin(angle) * dist;
    const py = groundHeightAt(px, pz) - 6;

    const scaleXZ = 0.72 + rand() * 0.85;
    const scaleY = 0.85 + rand() * 1.15;
    dummy.position.set(px, py + (46 * scaleY) / 2 - 4, pz);
    dummy.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
    dummy.scale.set(scaleXZ, scaleY, scaleXZ);
    dummy.updateMatrix();
    peakMesh.setMatrixAt(i, dummy.matrix);

    cPeak.setHSL(0.49 + (rand() - 0.5) * 0.04, 0.16, 0.32 + rand() * 0.12);
    peakMesh.setColorAt(i, cPeak);
  }
  peakMesh.instanceMatrix.needsUpdate = true;
  if (peakMesh.instanceColor) peakMesh.instanceColor.needsUpdate = true;
  peakMesh.computeBoundingSphere();
  root.add(peakMesh);

  // 3 Floating Spirit Islands (Phù Không Tiên Đảo) with tapered karst undersides & Qi waterfalls
  const floatingIslands: FloatingIslandVisual[] = [];
  const islandSpecs = [
    { x: -52, y: 26, z: -36, scale: 1.15 },
    { x: 54, y: 29, z: -28, scale: 1.0 },
    { x: 0, y: 38, z: -78, scale: 1.45 },
  ];

  const matWaterfall = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xaef6ee,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  for (let i = 0; i < islandSpecs.length; i++) {
    const spec = islandSpecs[i];
    const ig = new THREE.Group();
    ig.position.set(spec.x, spec.y, spec.z);
    ig.scale.setScalar(spec.scale);

    // Tapered inverted karst mountain spire underside
    const underside = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(8.2, 14.5, 7)), matKarstRock);
    underside.rotation.x = Math.PI;
    underside.position.y = -7.2;
    ig.add(underside);

    // Verdant top cap
    const topCap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(7.6, 8.2, 1.4, 7)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x4b7455, roughness: 0.88 })),
    );
    topCap.position.y = 0.6;
    ig.add(topCap);

    // Miniature spirit shrine on floating island
    const miniRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(3.2, 1.8, 6)), matRoofJade);
    miniRoof.position.y = 4.1;
    ig.add(miniRoof);

    const miniBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.7, 1.9, 2.2, 6)), matVermilion);
    miniBody.position.y = 2.3;
    ig.add(miniBody);

    // Cascading glowing Spirit Qi waterfall ribbon
    const fall = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.6, 26)), matWaterfall);
    fall.position.set(5.4, -12, 2.2);
    fall.rotation.y = Math.PI / 5;
    ig.add(fall);

    root.add(ig);
    floatingIslands.push({ group: ig, baseY: spec.y, phase: i * 2.1 });
  }

  // Drifting Celestial Cloud Ring framing the distant horizon
  const cloudRing = new THREE.Group();
  const cloudMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4efe6,
      roughness: 0.95,
      metalness: 0,
      transparent: true,
      opacity: 0.52,
    }),
  );
  const cloudGeo = trackGeo(new THREE.SphereGeometry(7.5, 10, 8));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const dist = 84 + rand() * 32;
    const cMesh = new THREE.Mesh(cloudGeo, cloudMat);
    cMesh.position.set(Math.cos(a) * dist, 15 + rand() * 16, Math.sin(a) * dist);
    cMesh.scale.set(1.6 + rand() * 1.4, 0.36 + rand() * 0.2, 1.1 + rand() * 0.9);
    cloudRing.add(cMesh);
  }
  root.add(cloudRing);

  // =========================================================================
  // 7. INSTANCED FOLIAGE: PEACH BLOSSOM TREES, EMERALD BAMBOO, PINES & ROCKS
  // =========================================================================
  const isClearOfLandmark = (x: number, z: number): boolean => {
    const r = Math.hypot(x, z);
    if (r > WORLD_PLAYABLE_RADIUS - 11) return false;
    // Keep roads clear
    if (z > -48 && z < 34 && Math.abs(x) < 5.2) return false;
    const landmarks = [
      { x: 0, z: 32, r: 12.5 },
      { x: 0, z: 18, r: 7.5 },
      { x: 0, z: -4, r: 12 },
      { x: -36, z: 6, r: 8 },
      { x: -44, z: 14, r: 11.5 }, // Pond
      { x: 36, z: 4, r: 8 },
      { x: 0, z: -48, r: 16 },
    ];
    for (const lm of landmarks) {
      if (Math.hypot(x - lm.x, z - lm.z) < lm.r) return false;
    }
    return true;
  };

  // 7A. Peach Blossom Trees (Western Valley + Courtyard accents) — composite trunks + multi-puff canopies
  const peachPositions: Array<{ x: number; z: number; s: number; rot: number }> = [];
  for (let i = 0; i < 65 && peachPositions.length < 30; i++) {
    const x = -64 + rand() * 56;
    const z = -22 + rand() * 62;
    if (!isClearOfLandmark(x, z)) continue;
    if (x > -10 && z < 16) continue;
    peachPositions.push({ x, z, s: 0.85 + rand() * 0.32, rot: rand() * Math.PI * 2 });
  }

  const peachTrunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b3224, roughness: 0.9 }));
  const peachLeafMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 }));

  const peachTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.44, 4.2, 7));
  const peachCanopyGeo = trackGeo(new THREE.DodecahedronGeometry(2.1, 1));

  const peachTrunks = new THREE.InstancedMesh(peachTrunkGeo, peachTrunkMat, peachPositions.length);
  const peachCanopies = new THREE.InstancedMesh(
    peachCanopyGeo,
    peachLeafMat,
    peachPositions.length * 2,
  );
  const cBlossom = new THREE.Color();

  peachPositions.forEach((p, idx) => {
    const y = groundHeightAt(p.x, p.z);
    dummy.position.set(p.x, y + 2.0 * p.s, p.z);
    dummy.rotation.set(0.08, p.rot, 0.06);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    peachTrunks.setMatrixAt(idx, dummy.matrix);
    colliders.push({ x: p.x, z: p.z, radius: 0.55 * p.s });

    // Lower blossom puff
    dummy.position.set(p.x + Math.cos(p.rot) * 0.6 * p.s, y + 4.2 * p.s, p.z + Math.sin(p.rot) * 0.6 * p.s);
    dummy.scale.set(1.25 * p.s, 0.82 * p.s, 1.15 * p.s);
    dummy.updateMatrix();
    peachCanopies.setMatrixAt(idx * 2, dummy.matrix);
    cBlossom.setHSL(0.96 + (rand() - 0.5) * 0.025, 0.72, 0.62 + (rand() - 0.5) * 0.08);
    peachCanopies.setColorAt(idx * 2, cBlossom);

    // Upper blossom crown
    dummy.position.set(p.x - Math.cos(p.rot) * 0.5 * p.s, y + 5.1 * p.s, p.z - Math.sin(p.rot) * 0.5 * p.s);
    dummy.scale.set(0.95 * p.s, 0.74 * p.s, 0.95 * p.s);
    dummy.updateMatrix();
    peachCanopies.setMatrixAt(idx * 2 + 1, dummy.matrix);
    cBlossom.setHSL(0.97, 0.78, 0.71 + (rand() - 0.5) * 0.05);
    peachCanopies.setColorAt(idx * 2 + 1, cBlossom);
  });
  peachTrunks.instanceMatrix.needsUpdate = true;
  peachCanopies.instanceMatrix.needsUpdate = true;
  if (peachCanopies.instanceColor) peachCanopies.instanceColor.needsUpdate = true;
  peachTrunks.computeBoundingSphere();
  peachCanopies.computeBoundingSphere();
  root.add(peachTrunks, peachCanopies);

  // 7B. Emerald Bamboo Groves (Eastern Valley — Trúc Lâm Cổ Tự)
  const bambooPositions: Array<{ x: number; z: number; h: number; leanX: number; leanZ: number }> = [];
  for (let i = 0; i < 240 && bambooPositions.length < 135; i++) {
    const x = 14 + rand() * 54;
    const z = -28 + rand() * 68;
    if (!isClearOfLandmark(x, z)) continue;
    bambooPositions.push({
      x,
      z,
      h: 7 + rand() * 5.5,
      leanX: (rand() - 0.5) * 0.12,
      leanZ: (rand() - 0.5) * 0.12,
    });
  }

  const bambooStalkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 }));
  const bambooLeafMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 }));
  const bambooStalkGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.15, 1, 6));
  const bambooLeafGeo = trackGeo(new THREE.DodecahedronGeometry(1.15, 0));

  const bambooStalks = new THREE.InstancedMesh(bambooStalkGeo, bambooStalkMat, bambooPositions.length);
  const bambooLeaves = new THREE.InstancedMesh(bambooLeafGeo, bambooLeafMat, bambooPositions.length);
  const cBamboo = new THREE.Color();

  bambooPositions.forEach((b, idx) => {
    const y = groundHeightAt(b.x, b.z);
    dummy.position.set(b.x, y + b.h / 2, b.z);
    dummy.rotation.set(b.leanX, rand() * Math.PI, b.leanZ);
    dummy.scale.set(1, b.h, 1);
    dummy.updateMatrix();
    bambooStalks.setMatrixAt(idx, dummy.matrix);
    cBamboo.setHSL(0.32 + (rand() - 0.5) * 0.04, 0.48, 0.25 + rand() * 0.09);
    bambooStalks.setColorAt(idx, cBamboo);

    dummy.position.set(b.x + b.leanZ * b.h * 0.35, y + b.h * 0.94, b.z + b.leanX * b.h * 0.35);
    dummy.scale.set(1.25 + rand() * 0.35, 0.45 + rand() * 0.2, 1.25 + rand() * 0.35);
    dummy.updateMatrix();
    bambooLeaves.setMatrixAt(idx, dummy.matrix);
    cBamboo.setHSL(0.35 + (rand() - 0.5) * 0.04, 0.54, 0.19 + rand() * 0.1);
    bambooLeaves.setColorAt(idx, cBamboo);
  });
  bambooStalks.instanceMatrix.needsUpdate = true;
  bambooLeaves.instanceMatrix.needsUpdate = true;
  if (bambooStalks.instanceColor) bambooStalks.instanceColor.needsUpdate = true;
  if (bambooLeaves.instanceColor) bambooLeaves.instanceColor.needsUpdate = true;
  bambooStalks.computeBoundingSphere();
  bambooLeaves.computeBoundingSphere();
  root.add(bambooStalks, bambooLeaves);

  // 7C. Ancient Mountain Pines & Mossy Boulders across the Northern & Rim Slopes
  const pinePositions: Array<{ x: number; z: number; s: number }> = [];
  for (let i = 0; i < 85 && pinePositions.length < 34; i++) {
    const a = rand() * Math.PI * 2;
    const dist = 26 + rand() * 44;
    const x = Math.cos(a) * dist;
    const z = Math.sin(a) * dist;
    if (!isClearOfLandmark(x, z)) continue;
    pinePositions.push({ x, z, s: 0.85 + rand() * 0.45 });
  }

  const pineTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.2, 0.38, 4.6, 6));
  const pineFoliageGeo = trackGeo(new THREE.ConeGeometry(2.5, 3.2, 7));
  const pineLeafMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 }));
  const pineTrunks = new THREE.InstancedMesh(pineTrunkGeo, peachTrunkMat, pinePositions.length);
  const pineCrowns = new THREE.InstancedMesh(pineFoliageGeo, pineLeafMat, pinePositions.length * 2);

  pinePositions.forEach((p, idx) => {
    const y = groundHeightAt(p.x, p.z);
    dummy.position.set(p.x, y + 2.2 * p.s, p.z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    pineTrunks.setMatrixAt(idx, dummy.matrix);
    colliders.push({ x: p.x, z: p.z, radius: 0.55 * p.s });

    dummy.position.set(p.x, y + 4.4 * p.s, p.z);
    dummy.scale.set(1.15 * p.s, 0.9 * p.s, 1.15 * p.s);
    dummy.updateMatrix();
    pineCrowns.setMatrixAt(idx * 2, dummy.matrix);
    cBamboo.setHSL(0.41 + (rand() - 0.5) * 0.04, 0.34, 0.22 + rand() * 0.08);
    pineCrowns.setColorAt(idx * 2, cBamboo);

    dummy.position.set(p.x, y + 6.1 * p.s, p.z);
    dummy.scale.set(0.82 * p.s, 0.85 * p.s, 0.82 * p.s);
    dummy.updateMatrix();
    pineCrowns.setMatrixAt(idx * 2 + 1, dummy.matrix);
    cBamboo.setHSL(0.42, 0.36, 0.27 + rand() * 0.08);
    pineCrowns.setColorAt(idx * 2 + 1, cBamboo);
  });
  pineTrunks.instanceMatrix.needsUpdate = true;
  pineCrowns.instanceMatrix.needsUpdate = true;
  if (pineCrowns.instanceColor) pineCrowns.instanceColor.needsUpdate = true;
  pineTrunks.computeBoundingSphere();
  pineCrowns.computeBoundingSphere();
  root.add(pineTrunks, pineCrowns);

  // Mossy Karst Boulders along trails & landmarks
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(1.4, 0));
  const rockCount = 36;
  const rockMesh = new THREE.InstancedMesh(rockGeo, matKarstRock, rockCount);
  let rPlaced = 0;
  for (let i = 0; i < 120 && rPlaced < rockCount; i++) {
    const a = rand() * Math.PI * 2;
    const d = 16 + rand() * 58;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    if (!isClearOfLandmark(x, z)) continue;
    const s = 0.65 + rand() * 1.15;
    const y = groundHeightAt(x, z);
    dummy.position.set(x, y + s * 0.55, z);
    dummy.rotation.set(rand() * 2, rand() * 3, rand() * 2);
    dummy.scale.set(s * (0.9 + rand() * 0.4), s * (0.65 + rand() * 0.5), s * (0.9 + rand() * 0.4));
    dummy.updateMatrix();
    rockMesh.setMatrixAt(rPlaced, dummy.matrix);
    cPeak.setHSL(0.47, 0.12, 0.34 + rand() * 0.14);
    rockMesh.setColorAt(rPlaced, cPeak);
    if (s > 1.1) {
      colliders.push({ x, z, radius: s * 1.15 });
    }
    rPlaced++;
  }
  rockMesh.count = rPlaced;
  rockMesh.instanceMatrix.needsUpdate = true;
  if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
  rockMesh.computeBoundingSphere();
  root.add(rockMesh);

  // Carved Stone Road Lanterns guiding player along main path
  const lanternCoords = [
    [-4.8, 25],
    [4.8, 25],
    [-4.8, 10],
    [4.8, 10],
    [-4.8, -22],
    [4.8, -22],
    [-4.8, -34],
    [4.8, -34],
    [-22, 11],
    [22, 10],
  ];
  const lPostGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.26, 2.2, 6));
  const lHeadGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.58, 0.56));
  const lCapGeo = trackGeo(new THREE.ConeGeometry(0.65, 0.42, 4));
  for (const [lx, lz] of lanternCoords) {
    const lg = new THREE.Group();
    lg.position.set(lx, groundHeightAt(lx, lz), lz);
    const post = new THREE.Mesh(lPostGeo, matMarble);
    post.position.y = 1.1;
    lg.add(post);
    const bulb = new THREE.Mesh(lHeadGeo, matLanternGlow);
    bulb.position.y = 2.45;
    lg.add(bulb);
    const cap = new THREE.Mesh(lCapGeo, matRoofJade);
    cap.rotation.y = Math.PI / 4;
    cap.position.y = 2.95;
    lg.add(cap);
    root.add(lg);
  }

  // =========================================================================
  // 8. INTERACTIVE ANCIENT SPIRIT SEALS (3 CỔ TRẬN LINH ẤN)
  // =========================================================================
  const seals: SealVisual[] = INITIAL_SEALS.map((s) => {
    const group = new THREE.Group();
    group.position.set(s.x, groundHeightAt(s.x, s.z), s.z);

    const plinth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.1, 2.5, 0.45, 8)), matMarble);
    plinth.position.y = 0.22;
    group.add(plinth);

    const ringMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe6525e,
        emissive: 0xa81f2c,
        emissiveIntensity: 0.9,
        roughness: 0.3,
        metalness: 0.5,
      }),
    );

    const ringOuter = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.75, 0.1, 8, 24)), ringMat);
    ringOuter.rotation.x = Math.PI / 2;
    ringOuter.position.y = 0.85;
    group.add(ringOuter);

    const ringInner = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.15, 0.08, 8, 20)), ringMat);
    ringInner.position.y = 2.1;
    group.add(ringInner);

    const coreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff6b78,
        emissive: 0xd92638,
        emissiveIntensity: 1.4,
        roughness: 0.18,
        metalness: 0.3,
      }),
    );
    const core = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.62, 0)), coreMat);
    core.position.y = 2.1;
    group.add(core);

    const beamMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xff5a6a,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const beam = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.55, 1.3, 18, 12, 1, true)), beamMat);
    beam.position.y = 9.2;
    group.add(beam);

    root.add(group);
    return { id: s.id, group, ringOuter, ringInner, beam, core, coreMat, beamMat, ringMat };
  });

  // =========================================================================
  // 9. INTERACTIVE IMMORTAL LOTUSES (8 TIÊN THẢO)
  // =========================================================================
  const lotusPetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7dfce0,
      emissive: 0x22c8a8,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.1,
    }),
  );
  const lotusCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffe484,
      emissive: 0xf5b832,
      emissiveIntensity: 1.3,
      roughness: 0.2,
    }),
  );
  const lotusPadMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2d6b4c, roughness: 0.75 }));
  const petalGeo = trackGeo(new THREE.ConeGeometry(0.24, 0.72, 5));

  const lotuses: LotusVisual[] = INITIAL_LOTUSES.map((l) => {
    const g = new THREE.Group();
    const baseY = groundHeightAt(l.x, l.z);
    g.position.set(l.x, baseY, l.z);

    const pad = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.85, 0.9, 0.08, 10)), lotusPadMat);
    pad.position.y = 0.06;
    g.add(pad);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const p = new THREE.Mesh(petalGeo, lotusPetalMat);
      p.position.set(Math.cos(a) * 0.32, 0.45, Math.sin(a) * 0.32);
      p.rotation.z = -Math.cos(a) * 0.55;
      p.rotation.x = Math.sin(a) * 0.55;
      g.add(p);
    }

    const core = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.26, 0)), lotusCoreMat);
    core.position.y = 0.65;
    g.add(core);

    root.add(g);
    return { id: l.id, group: g, baseY };
  });

  // =========================================================================
  // 10. IMMORTAL ELDER NPC (TIÊN LÃO) AT SPAWN TERRACE
  // =========================================================================
  const elderGroup = new THREE.Group();
  elderGroup.position.set(ELDER_POS.x, groundHeightAt(ELDER_POS.x, ELDER_POS.z) + 0.58, ELDER_POS.z);
  elderGroup.rotation.y = Math.PI * 0.3;

  const matElderRobe = trackMat(new THREE.MeshStandardMaterial({ color: 0xece5d4, roughness: 0.72 }));
  const matElderTrim = trackMat(new THREE.MeshStandardMaterial({ color: 0x2a7a72, roughness: 0.55 }));
  const matSkin = trackMat(new THREE.MeshStandardMaterial({ color: 0xf0c9a8, roughness: 0.65 }));

  const elderRobe = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.58, 1.38, 10)), matElderRobe);
  elderRobe.position.y = 0.69;
  elderGroup.add(elderRobe);

  const elderMantle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.46, 0.52, 10)), matElderTrim);
  elderMantle.position.y = 1.25;
  elderGroup.add(elderMantle);

  const elderHead = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.25, 10, 10)), matSkin);
  elderHead.position.y = 1.72;
  elderGroup.add(elderHead);

  const elderBeard = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.14, 0.48, 6)), matElderRobe);
  elderBeard.rotation.x = Math.PI;
  elderBeard.position.set(0, 1.48, 0.16);
  elderGroup.add(elderBeard);

  const elderCrown = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 0.24, 8)), matGold);
  elderCrown.position.y = 2.02;
  elderGroup.add(elderCrown);

  const elderStaff = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.05, 2.25, 6)), matTimber);
  elderStaff.position.set(0.5, 1.12, 0.15);
  elderGroup.add(elderStaff);

  const staffOrb = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.16, 0)), matJadeGlow);
  staffOrb.position.set(0.5, 2.34, 0.15);
  elderGroup.add(staffOrb);

  // Subtle jade aura ring around Elder's feet
  const elderRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(0.95, 1.12, 24)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38f2d0,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    ),
  );
  elderRing.rotation.x = -Math.PI / 2;
  elderRing.position.y = 0.04;
  elderGroup.add(elderRing);
  root.add(elderGroup);

  // =========================================================================
  // 11. AMBIENT FLOATING QI MOTES & PEACH PETALS
  // =========================================================================
  const pCount = isSoftwareGl ? 140 : 260;
  const pPos = new Float32Array(pCount * 3);
  const pCol = new Float32Array(pCount * 3);
  const cMote = new THREE.Color();
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3] = (rand() - 0.5) * 145;
    pPos[i * 3 + 1] = 1.5 + rand() * 24;
    pPos[i * 3 + 2] = (rand() - 0.5) * 145;

    if (pPos[i * 3] < -10) {
      cMote.setHex(0xf9b8c8); // Peach blossom petals
    } else if (i % 3 === 0) {
      cMote.setHex(0x64ffe0); // Spirit Qi jade motes
    } else {
      cMote.setHex(0xffe7a8); // Golden dawn dust
    }
    pCol[i * 3] = cMote.r;
    pCol[i * 3 + 1] = cMote.g;
    pCol[i * 3 + 2] = cMote.b;
  }
  const pGeo = trackGeo(new THREE.BufferGeometry());
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const pMat = trackMat(
    new THREE.PointsMaterial({
      size: 0.34,
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );
  const ambientParticles = new THREE.Points(pGeo, pMat);
  root.add(ambientParticles);

  const update = (elapsed: number, dt: number) => {
    // Gently bob floating sky islands
    for (const isl of floatingIslands) {
      isl.group.position.y = isl.baseY + Math.sin(elapsed * 0.45 + isl.phase) * 0.9;
    }

    // Rotate distant cloud ring slowly
    cloudRing.rotation.y += dt * 0.012;

    // Spin Ancient Spirit Seal rings & hover cores
    for (let i = 0; i < seals.length; i++) {
      const sv = seals[i];
      sv.ringOuter.rotation.z = elapsed * 0.7 + i;
      sv.ringInner.rotation.y = -elapsed * 1.15;
      sv.ringInner.rotation.x = Math.sin(elapsed + i) * 0.45;
      sv.core.rotation.y = elapsed * 1.4;
      sv.core.position.y = 2.1 + Math.sin(elapsed * 2.2 + i) * 0.22;
    }

    // Gentle hover & turn on uncollected Immortal Lotuses
    for (let i = 0; i < lotuses.length; i++) {
      const lv = lotuses[i];
      if (!lv.group.visible) continue;
      lv.group.rotation.y = elapsed * 0.7 + i;
      lv.group.position.y = lv.baseY + Math.sin(elapsed * 2.4 + i) * 0.1;
    }

    // Subtle pond shimmer
    waterMat.emissiveIntensity = 0.28 + Math.sin(elapsed * 1.8) * 0.08;

    // Elder staff orb gentle pulse
    staffOrb.rotation.y = elapsed * 1.6;
    elderRing.rotation.z = elapsed * 0.35;

    // Drift ambient Qi & petals
    const arr = pGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pCount; i++) {
      let y = arr.getY(i) + dt * (i % 2 === 0 ? 0.45 : -0.35);
      let x = arr.getX(i) + Math.sin(elapsed * 0.5 + i) * dt * 0.45;
      if (y > 26) y = 1.5;
      if (y < 1.2) y = 24;
      if (x > 75) x = -75;
      if (x < -75) x = 75;
      arr.setX(i, x);
      arr.setY(i, y);
    }
    arr.needsUpdate = true;
  };

  return {
    root,
    colliders,
    cameraOccluders,
    seals,
    lotuses,
    floatingIslands,
    elderGroup,
    waterMesh,
    cloudRing,
    ambientParticles,
    update,
    dispose: () => {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
