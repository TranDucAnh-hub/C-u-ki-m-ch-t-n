import * as THREE from 'three';
import type { EnemyArchetype } from './types';

export interface HeroModelRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  scarfLeft: THREE.Mesh;
  scarfRight: THREE.Mesh;
  swordGroup: THREE.Group;
  swordBladeMat: THREE.MeshStandardMaterial;
  auraRing: THREE.Mesh;
  auraRingMat: THREE.MeshBasicMaterial;
  baguaShield: THREE.Mesh;
  slashArc: THREE.Mesh;
  slashArcMat: THREE.MeshBasicMaterial;
  contactShadow: THREE.Mesh;
  flashMaterials: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

export interface EnemyModelRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  weaponPivot: THREE.Group;
  haloMesh: THREE.Mesh | null;
  telegraphRing: THREE.Mesh;
  telegraphRingMat: THREE.MeshBasicMaterial;
  contactShadow: THREE.Mesh;
  flashMaterials: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

function makeContactShadow(shadowTex: THREE.CanvasTexture, radius: number): THREE.Mesh {
  const geo = new THREE.CircleGeometry(radius, 16);
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  return mesh;
}

/**
 * Builds the 12-part articulated Thanh Vân Kiếm Tu (Azure Cloud Sword Cultivator) Hero.
 * Bottom-center pivoted at y = 0 so feet sit flush on groundHeightAt(x, z).
 */
export function createHeroModel(
  shadowTex: THREE.CanvasTexture,
  baguaTex: THREE.CanvasTexture,
  castShadow: boolean,
): HeroModelRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const disposables: Array<{ dispose: () => void }> = [];
  const flashMaterials: THREE.MeshStandardMaterial[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    if (m instanceof THREE.MeshStandardMaterial) flashMaterials.push(m);
    return m;
  };

  // Distinct PBR material contrasts (silk matte vs polished jade vs brushed gold vs steel)
  const matWhiteRobe = trackMat(new THREE.MeshStandardMaterial({ color: 0xedf2f4, roughness: 0.78, metalness: 0.04 }));
  const matAzureSilk = trackMat(new THREE.MeshStandardMaterial({ color: 0x1c6978, roughness: 0.52, metalness: 0.12 }));
  const matDeepNavy = trackMat(new THREE.MeshStandardMaterial({ color: 0x172b36, roughness: 0.72, metalness: 0.08 }));
  const matGoldTrim = trackMat(new THREE.MeshStandardMaterial({ color: 0xe0b048, roughness: 0.24, metalness: 0.88 }));
  const matSkin = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4cfb0, roughness: 0.65, metalness: 0.02 }));
  const matHair = trackMat(new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.48, metalness: 0.12 }));
  const matJade = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3ef0ce,
      emissive: 0x1aa890,
      emissiveIntensity: 0.65,
      roughness: 0.18,
      metalness: 0.2,
    }),
  );

  // Legs (articulated around hip y = 0.72)
  const legGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.09, 0.72, 8));
  const bootGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.16, 0.3));

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.16, 0.72, 0);
  const lLegMesh = new THREE.Mesh(legGeo, matDeepNavy);
  lLegMesh.position.y = -0.34;
  lLegMesh.castShadow = castShadow;
  const lBoot = new THREE.Mesh(bootGeo, matDeepNavy);
  lBoot.position.set(0, -0.64, 0.05);
  leftLeg.add(lLegMesh, lBoot);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.16, 0.72, 0);
  const rLegMesh = new THREE.Mesh(legGeo, matDeepNavy);
  rLegMesh.position.y = -0.34;
  rLegMesh.castShadow = castShadow;
  const rBoot = new THREE.Mesh(bootGeo, matDeepNavy);
  rBoot.position.set(0, -0.64, 0.05);
  rightLeg.add(rLegMesh, rBoot);
  bodyPivot.add(leftLeg, rightLeg);

  // Layered Daoist Flowing Lower Robe Skirt
  const robeSkirt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.48, 0.78, 10)), matWhiteRobe);
  robeSkirt.position.y = 0.56;
  robeSkirt.castShadow = castShadow;
  bodyPivot.add(robeSkirt);

  const robeFrontPanel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.76, 0.06)), matAzureSilk);
  robeFrontPanel.position.set(0, 0.54, 0.31);
  robeFrontPanel.rotation.x = -0.18;
  bodyPivot.add(robeFrontPanel);

  // Upper Tunic Torso + Crossed Collar + Gold Waist Sash
  const torso = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.29, 0.25, 0.66, 10)), matWhiteRobe);
  torso.position.y = 1.24;
  torso.castShadow = castShadow;
  bodyPivot.add(torso);

  const shoulderMantle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.3, 0.22, 10)), matAzureSilk);
  shoulderMantle.position.y = 1.48;
  bodyPivot.add(shoulderMantle);

  const waistSash = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.275, 0.285, 0.14, 10)), matGoldTrim);
  waistSash.position.y = 0.96;
  bodyPivot.add(waistSash);

  const jadePendant = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.08, 0)), matJade);
  jadePendant.position.set(0.24, 0.84, 0.16);
  bodyPivot.add(jadePendant);

  // Head + Daoist Hair Topknot + Jade Hairpin + Flowing Back Hair
  const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.22, 12, 10)), matSkin);
  head.position.y = 1.78;
  head.castShadow = castShadow;
  bodyPivot.add(head);

  const hairCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.235, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62)), matHair);
  hairCap.position.y = 1.81;
  bodyPivot.add(hairCap);

  const topknot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.1, 0.18, 8)), matHair);
  topknot.position.set(0, 2.08, -0.02);
  bodyPivot.add(topknot);

  const crownBand = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.095, 0.022, 6, 12)), matGoldTrim);
  crownBand.rotation.x = Math.PI / 2;
  crownBand.position.set(0, 2.04, -0.02);
  bodyPivot.add(crownBand);

  const hairpin = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.36, 6)), matJade);
  hairpin.rotation.z = Math.PI / 2;
  hairpin.position.set(0, 2.07, -0.02);
  bodyPivot.add(hairpin);

  // Articulated Wide-Sleeve Arms
  const sleeveGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.18, 0.62, 8));
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.36, 1.48, 0);
  const lSleeve = new THREE.Mesh(sleeveGeo, matWhiteRobe);
  lSleeve.position.y = -0.28;
  lSleeve.castShadow = castShadow;
  leftArm.add(lSleeve);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.36, 1.48, 0);
  const rSleeve = new THREE.Mesh(sleeveGeo, matWhiteRobe);
  rSleeve.position.y = -0.28;
  rSleeve.castShadow = castShadow;
  rightArm.add(rSleeve);
  bodyPivot.add(leftArm, rightArm);

  // Flowing Immortal Silk Shoulder Ribbons (Tiên Đái)
  const ribbonGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.85, 0.03));
  const scarfLeft = new THREE.Mesh(ribbonGeo, matAzureSilk);
  scarfLeft.position.set(-0.24, 1.12, -0.26);
  scarfLeft.rotation.x = 0.25;
  const scarfRight = new THREE.Mesh(ribbonGeo, matAzureSilk);
  scarfRight.position.set(0.24, 1.12, -0.26);
  scarfRight.rotation.x = 0.25;
  bodyPivot.add(scarfLeft, scarfRight);

  // Iconic Flying Spirit Sword (Thanh Vân Phi Kiếm)
  const swordGroup = new THREE.Group();
  const swordBladeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdffef8,
      emissive: 0x38f2d0,
      emissiveIntensity: 0.72,
      roughness: 0.14,
      metalness: 0.9,
    }),
  );
  const blade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 1.45, 0.03)), swordBladeMat);
  blade.position.y = 0.75;
  const tip = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.056, 0.24, 4)), swordBladeMat);
  tip.rotation.y = Math.PI / 4;
  tip.position.y = 1.59;
  const guard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.08, 0.09)), matGoldTrim);
  guard.position.y = 0.02;
  const hilt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.035, 0.34, 8)), matAzureSilk);
  hilt.position.y = -0.17;
  const pommel = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.06, 0)), matJade);
  pommel.position.y = -0.36;
  swordGroup.add(blade, tip, guard, hilt, pommel);
  swordGroup.position.set(0.55, 1.18, -0.38);
  swordGroup.rotation.z = -0.35;
  bodyPivot.add(swordGroup);

  // Cultivation Realm Halo Ring (hidden at Luyện Khí, glows & scales up on breakthroughs)
  const auraRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x48e5c2,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const auraRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.85, 1.02, 28)), auraRingMat);
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.12;
  root.add(auraRing);

  // Bagua Protective Shield Sphere + Floor Rune (Skill 3)
  const baguaShieldMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: baguaTex,
      color: 0xffdf80,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const baguaShield = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.55, 1.55, 2.2, 20, 1, true)), baguaShieldMat);
  baguaShield.position.y = 1.15;
  baguaShield.visible = false;
  root.add(baguaShield);

  // Crescent Sword-Qi Slash Arc VFX
  const slashArcMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x62ffe4,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const slashArc = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(1.35, 2.65, 20, 1, -Math.PI * 0.45, Math.PI * 0.9)),
    slashArcMat,
  );
  slashArc.rotation.x = -Math.PI / 2;
  slashArc.position.y = 1.15;
  slashArc.visible = false;
  root.add(slashArc);

  const contactShadow = makeContactShadow(shadowTex, 0.78);
  disposables.push(contactShadow.geometry, contactShadow.material as THREE.Material);
  root.add(contactShadow);

  return {
    root,
    bodyPivot,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    scarfLeft,
    scarfRight,
    swordGroup,
    swordBladeMat,
    auraRing,
    auraRingMat,
    baguaShield,
    slashArc,
    slashArcMat,
    contactShadow,
    flashMaterials,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Builds distinct multi-part 3D silhouettes for all 4 demon/spirit enemy archetypes.
 */
export function createEnemyModel(
  archetype: EnemyArchetype,
  shadowTex: THREE.CanvasTexture,
  castShadow: boolean,
): EnemyModelRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  const weaponPivot = new THREE.Group();
  root.add(bodyPivot);

  const disposables: Array<{ dispose: () => void }> = [];
  const flashMaterials: THREE.MeshStandardMaterial[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    if (m instanceof THREE.MeshStandardMaterial) flashMaterials.push(m);
    return m;
  };

  let haloMesh: THREE.Mesh | null = null;
  let shadowRadius = 0.85;
  let telegraphRadius = 2.6;

  if (archetype === 'iron_guard') {
    // TÀ BINH THIẾT GIÁP (Heavy Armored Demon Soldier with Crescent Halberd)
    const matArmor = trackMat(new THREE.MeshStandardMaterial({ color: 0x2f333a, roughness: 0.42, metalness: 0.72 }));
    const matCrimson = trackMat(new THREE.MeshStandardMaterial({ color: 0x9e2129, roughness: 0.68, metalness: 0.1 }));
    const matBronze = trackMat(new THREE.MeshStandardMaterial({ color: 0xc28f3d, roughness: 0.3, metalness: 0.82 }));
    const matEyes = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xff4c4c, emissive: 0xff2222, emissiveIntensity: 1.5 }),
    );

    const legs = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.4, 0.8, 8)), matCrimson);
    legs.position.y = 0.4;
    legs.castShadow = castShadow;
    bodyPivot.add(legs);

    const chest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.76, 0.84, 0.5)), matArmor);
    chest.position.y = 1.18;
    chest.castShadow = castShadow;
    bodyPivot.add(chest);

    for (const sx of [-0.48, 0.48]) {
      const pauldron = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.26, 0)), matBronze);
      pauldron.position.set(sx, 1.52, 0);
      bodyPivot.add(pauldron);
    }

    const helm = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 0.4, 8)), matArmor);
    helm.position.y = 1.82;
    bodyPivot.add(helm);

    const visor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.34, 0.1, 0.14)), matEyes);
    visor.position.set(0, 1.82, 0.2);
    bodyPivot.add(visor);

    const plume = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.12, 0.56, 6)), matCrimson);
    plume.position.set(0, 2.24, -0.05);
    plume.rotation.x = -0.35;
    bodyPivot.add(plume);

    // Halberd
    weaponPivot.position.set(0.55, 1.25, 0.18);
    const shaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 2.35, 6)), matBronze);
    shaft.position.y = 0.4;
    const halberdBlade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.72, 0.36)), matArmor);
    halberdBlade.position.set(0, 1.48, 0.14);
    weaponPivot.add(shaft, halberdBlade);
    bodyPivot.add(weaponPivot);

    shadowRadius = 0.92;
    telegraphRadius = 2.9;
  } else if (archetype === 'fox_spirit') {
    // HỒ LY YÊU LINH (Floating Ethereal Fox Spirit — Ranged Kiter)
    const matSilk = trackMat(new THREE.MeshStandardMaterial({ color: 0x7b296e, roughness: 0.55, metalness: 0.14 }));
    const matPale = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4dbe8, roughness: 0.65 }));
    const matTail = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff8ec4,
        emissive: 0xc22784,
        emissiveIntensity: 0.7,
        roughness: 0.35,
      }),
    );

    const dress = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.52, 1.38, 10)), matSilk);
    dress.position.y = 0.95;
    dress.castShadow = castShadow;
    bodyPivot.add(dress);

    const torso = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.28, 0.55, 8)), matPale);
    torso.position.y = 1.55;
    bodyPivot.add(torso);

    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 10, 10)), matPale);
    head.position.y = 2.0;
    bodyPivot.add(head);

    // Twin Fox Ears
    for (const sx of [-0.14, 0.14]) {
      const ear = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.08, 0.28, 5)), matTail);
      ear.position.set(sx, 2.26, 0.04);
      ear.rotation.z = sx < 0 ? 0.25 : -0.25;
      bodyPivot.add(ear);
    }

    // Twin Ethereal Fox Tails fanning behind
    for (const sx of [-0.34, 0.34]) {
      const tail = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.22, 1.25, 7)), matTail);
      tail.position.set(sx, 1.15, -0.45);
      tail.rotation.x = -0.8;
      tail.rotation.z = sx < 0 ? 0.4 : -0.4;
      bodyPivot.add(tail);
    }

    // Floating Yin-Fire Spirit Orb held in front
    weaponPivot.position.set(0, 1.48, 0.68);
    const orb = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.24, 1)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xff7ae0,
          emissive: 0xe6209e,
          emissiveIntensity: 1.5,
          roughness: 0.15,
        }),
      ),
    );
    weaponPivot.add(orb);
    bodyPivot.add(weaponPivot);

    shadowRadius = 0.76;
    telegraphRadius = 1.8;
  } else if (archetype === 'shadow_assassin') {
    // HẮC PHONG THÍCH KHÁCH (Conical Hat Wuxia Assassin — Line-of-Sight Charger)
    const matShadow = trackMat(new THREE.MeshStandardMaterial({ color: 0x191d26, roughness: 0.78, metalness: 0.15 }));
    const matScarf = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd92e3e,
        emissive: 0x6b0c16,
        emissiveIntensity: 0.45,
        roughness: 0.55,
      }),
    );
    const matHat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b3126, roughness: 0.85 }));
    const matBlade = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffd0d6,
        emissive: 0xc9223a,
        emissiveIntensity: 0.55,
        roughness: 0.2,
        metalness: 0.88,
      }),
    );

    const cloak = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.25, 0.46, 1.32, 8)), matShadow);
    cloak.position.y = 0.72;
    cloak.castShadow = castShadow;
    bodyPivot.add(cloak);

    const scarf = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.25, 0.08, 6, 12)), matScarf);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.42;
    bodyPivot.add(scarf);

    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.2, 10, 8)), matShadow);
    head.position.y = 1.6;
    bodyPivot.add(head);

    // Wide Bamboo Conical Hat (Đấu Lạp)
    const hat = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.66, 0.34, 12)), matHat);
    hat.position.y = 1.82;
    hat.castShadow = castShadow;
    bodyPivot.add(hat);

    // Twin Curved Crimson Daggers
    weaponPivot.position.set(0, 1.15, 0.25);
    for (const sx of [-0.46, 0.46]) {
      const dag = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.12, 0.86)), matBlade);
      dag.position.set(sx, 0, 0.34);
      weaponPivot.add(dag);
    }
    bodyPivot.add(weaponPivot);

    shadowRadius = 0.78;
    telegraphRadius = 2.2;
  } else {
    // HUYẾT MA TÔN GIẢ (BLOOD DEMON SOVEREIGN — COLOSSAL WORLD BOSS)
    const matObsidianArmor = trackMat(new THREE.MeshStandardMaterial({ color: 0x1a1820, roughness: 0.36, metalness: 0.76 }));
    const matBloodCore = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff3b4f,
        emissive: 0xd1142a,
        emissiveIntensity: 1.5,
        roughness: 0.2,
        metalness: 0.3,
      }),
    );
    const matDarkGold = trackMat(new THREE.MeshStandardMaterial({ color: 0xc9933a, roughness: 0.26, metalness: 0.86 }));
    const matMantle = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b121c, roughness: 0.72 }));

    // Armored lower greaves & battle skirt
    const skirt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.68, 1.08, 1.45, 10)), matMantle);
    skirt.position.y = 0.75;
    skirt.castShadow = castShadow;
    bodyPivot.add(skirt);

    // Massive chest cuirass with glowing blood-core gem
    const cuirass = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.86, 0.64, 1.38, 10)), matObsidianArmor);
    cuirass.position.y = 2.05;
    cuirass.castShadow = castShadow;
    bodyPivot.add(cuirass);

    const coreGem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.32, 0)), matBloodCore);
    coreGem.position.set(0, 2.15, 0.74);
    bodyPivot.add(coreGem);

    // Spiked Pauldrons
    for (const sx of [-0.98, 0.98]) {
      const pauldron = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.46, 0)), matDarkGold);
      pauldron.position.set(sx, 2.55, 0);
      bodyPivot.add(pauldron);
    }

    // Demon Sovereign Crowned Head + Twin Curved Horns
    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.36, 12, 10)), matObsidianArmor);
    head.position.y = 3.02;
    bodyPivot.add(head);

    const eyeBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.1, 0.18)), matBloodCore);
    eyeBar.position.set(0, 3.04, 0.28);
    bodyPivot.add(eyeBar);

    for (const sx of [-0.28, 0.28]) {
      const horn = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.11, 0.78, 6)), matDarkGold);
      horn.position.set(sx, 3.48, 0);
      horn.rotation.z = sx < 0 ? 0.45 : -0.45;
      bodyPivot.add(horn);
    }

    // Floating Spinning Crimson Demon Halo behind shoulders
    haloMesh = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.45, 0.08, 8, 24)),
      matBloodCore,
    );
    haloMesh.position.set(0, 2.65, -0.58);
    bodyPivot.add(haloMesh);

    // Colossal Blood Greatsword
    weaponPivot.position.set(1.08, 2.15, 0.35);
    const blade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 3.1, 0.08)), matBloodCore);
    blade.position.y = 1.25;
    const crossguard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.85, 0.18, 0.22)), matDarkGold);
    crossguard.position.y = -0.25;
    weaponPivot.add(blade, crossguard);
    bodyPivot.add(weaponPivot);

    shadowRadius = 1.65;
    telegraphRadius = 5.2;
  }

  // Ground Telegraph Ring (visible during enemy attack windups!)
  const telegraphRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff3b4f,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const telegraphRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(telegraphRadius * 0.72, telegraphRadius, 28)),
    telegraphRingMat,
  );
  telegraphRing.rotation.x = -Math.PI / 2;
  telegraphRing.position.y = 0.08;
  telegraphRing.visible = false;
  root.add(telegraphRing);

  const contactShadow = makeContactShadow(shadowTex, shadowRadius);
  disposables.push(contactShadow.geometry, contactShadow.material as THREE.Material);
  root.add(contactShadow);

  return {
    root,
    bodyPivot,
    weaponPivot,
    haloMesh,
    telegraphRing,
    telegraphRingMat,
    contactShadow,
    flashMaterials,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
