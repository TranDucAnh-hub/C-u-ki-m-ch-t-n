import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REALMS,
  PLAYER_SPAWN,
  INITIAL_SEALS,
  LANDMARKS,
  WORLD_PLAYABLE_RADIUS,
  applyExpGain,
  buildEndRunSnapshot,
  calculateSkillDamage,
  canCastSkill,
  clampToPlayableArea,
  createTokenPool,
  DEFAULT_SAVED_RECORD,
  getNextRealmExp,
  getRealmForExp,
  getRegionNameAt,
  groundHeightAt,
  releaseAttackToken,
  requestAttackToken,
} from './rules';

test('cultivation realm progression and breakthroughs trigger accurately', () => {
  assert.equal(getRealmForExp(0).id, 'luyen_khi');
  assert.equal(getRealmForExp(179).id, 'luyen_khi');
  assert.equal(getRealmForExp(180).id, 'truc_co');
  assert.equal(getRealmForExp(440).id, 'kim_dan');
  assert.equal(getRealmForExp(780).id, 'nguyen_anh');
  assert.equal(getNextRealmExp(0), 180);
  assert.equal(getNextRealmExp(3), null);

  const noBreak = applyExpGain(50, 40);
  assert.equal(noBreak.didBreakthrough, false);
  assert.equal(noBreak.newExp, 90);

  const breakthrough = applyExpGain(150, 50);
  assert.equal(breakthrough.didBreakthrough, true);
  assert.equal(breakthrough.newRealm.id, 'truc_co');
});

test('combat damage scales with combo step, cultivation realm, and cleansed seals vs boss', () => {
  const r0 = REALMS[0];
  const r2 = REALMS[2];

  const hit1 = calculateSkillDamage('sword', 0, r0, 0, false);
  const hit3 = calculateSkillDamage('sword', 2, r0, 0, false);
  assert.ok(hit3 > hit1, '3rd combo finisher must deal more damage than 1st hit');

  const highRealmHit = calculateSkillDamage('sword', 0, r2, 0, false);
  assert.ok(highRealmHit > hit1, 'Higher cultivation realm must increase attack damage');

  const bossZeroSeals = calculateSkillDamage('thunder', 0, r0, 0, true);
  const bossThreeSeals = calculateSkillDamage('thunder', 0, r0, 3, true);
  assert.ok(
    bossThreeSeals > bossZeroSeals * 1.8,
    'Cleansing all 3 Ancient Seals must substantially weaken Blood Demon Sovereign barrier',
  );
});

test('skill casting gates strictly on cooldown and Qi cost', () => {
  assert.equal(canCastSkill('sword', 0, 0), true);
  assert.equal(canCastSkill('sword', 0, 0.2), false);
  assert.equal(canCastSkill('myriad', 25, 0), false);
  assert.equal(canCastSkill('myriad', 26, 0), true);
  assert.equal(canCastSkill('thunder', 50, 0.5), false);
});

test('terrain height function keeps landmarks flat and rises into outer karst rim', () => {
  const spawnCenter = groundHeightAt(PLAYER_SPAWN.x, PLAYER_SPAWN.z);
  const spawnOffset = groundHeightAt(PLAYER_SPAWN.x + 3, PLAYER_SPAWN.z - 2);
  assert.ok(
    Math.abs(spawnCenter - spawnOffset) < 0.08,
    'Spawn plaza plateau must stay flat so structures and player sit flush',
  );

  const bossCenter = groundHeightAt(0, -48);
  const bossOffset = groundHeightAt(4, -46);
  assert.ok(Math.abs(bossCenter - bossOffset) < 0.08, 'Boss altar plateau must stay flat');

  const outerRim = groundHeightAt(WORLD_PLAYABLE_RADIUS + 25, 0);
  assert.ok(outerRim > spawnCenter + 8, 'Outer perimeter must rise into natural karst mountains');

  // Verify every seal sits comfortably inside the playable boundary
  for (const seal of INITIAL_SEALS) {
    assert.ok(Math.hypot(seal.x, seal.z) < WORLD_PLAYABLE_RADIUS - 10);
  }
});

test('attack token pool caps concurrent enemy attacks fairly', () => {
  const pool = createTokenPool(2);
  assert.equal(requestAttackToken(pool, 'e1'), true);
  assert.equal(requestAttackToken(pool, 'e2'), true);
  assert.equal(requestAttackToken(pool, 'e3'), false);
  assert.equal(requestAttackToken(pool, 'e1'), true); // idempotent for current holder

  releaseAttackToken(pool, 'e1');
  assert.equal(requestAttackToken(pool, 'e3'), true);
});

test('world region lookup, clamping, and immutable end-of-run snapshot behave accurately', () => {
  assert.equal(getRegionNameAt(0, 32), LANDMARKS[0].name);
  assert.equal(getRegionNameAt(0, -48), 'Huyền Băng Tế Đàn');

  const clamped = clampToPlayableArea(200, 0);
  assert.ok(Math.hypot(clamped.x, clamped.z) <= WORLD_PLAYABLE_RADIUS);

  const winRun = buildEndRunSnapshot({
    outcome: 'victory',
    score: 1400,
    clearTimeSec: 120,
    realm: REALMS[2],
    sealsCleansed: 3,
    totalSeals: 3,
    enemiesDefeated: 14,
    bossHp: 0,
    bossMaxHp: 680,
    damageTaken: 65,
    savedRecord: DEFAULT_SAVED_RECORD,
  });

  assert.equal(winRun.snapshot.outcome, 'victory');
  assert.equal(winRun.snapshot.bossHpPercent, 0);
  assert.equal(winRun.snapshot.isNewBest, true);
  assert.ok(winRun.snapshot.score > 1400, 'Victory awards speed mastery bonus');
  assert.equal(winRun.updatedRecord.victories, 1);

  const defeatRun = buildEndRunSnapshot({
    outcome: 'defeat',
    score: 420,
    clearTimeSec: 85,
    realm: REALMS[1],
    sealsCleansed: 1,
    totalSeals: 3,
    enemiesDefeated: 5,
    bossHp: 340,
    bossMaxHp: 680,
    damageTaken: 165,
    savedRecord: winRun.updatedRecord,
  });

  assert.equal(defeatRun.snapshot.outcome, 'defeat');
  assert.equal(defeatRun.snapshot.bossHpPercent, 50);
  assert.equal(defeatRun.snapshot.isNewBest, false);
});
