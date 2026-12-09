import { useCallback, useEffect, useRef, useState } from 'react';
import { GameModals } from './components/GameModals';
import { HudOverlay } from './components/HudOverlay';
import { TitleScreen } from './components/TitleScreen';
import { XianxiaEngine } from './game/engine';
import {
  DEFAULT_SAVED_RECORD,
  ENEMY_STATS,
  INITIAL_LOTUSES,
  INITIAL_SEALS,
  REALMS,
  SKILL_MAP,
  loadSavedRecord,
} from './game/rules';
import type { HudSnapshot, SkillKey } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  hp: REALMS[0].maxHp,
  maxHp: REALMS[0].maxHp,
  ghostHp: REALMS[0].maxHp,
  qi: REALMS[0].maxQi,
  maxQi: REALMS[0].maxQi,
  exp: 0,
  nextRealmExp: REALMS[1].minExp,
  realm: REALMS[0],
  score: 0,
  comboCount: 0,
  elapsedSec: 0,
  sealsCleansed: 0,
  totalSeals: INITIAL_SEALS.length,
  lotusesCollected: 0,
  totalLotuses: INITIAL_LOTUSES.length,
  enemiesDefeated: 0,
  bossName: ENEMY_STATS.blood_boss.name,
  bossHp: ENEMY_STATS.blood_boss.maxHp,
  bossMaxHp: ENEMY_STATS.blood_boss.maxHp,
  bossEngaged: false,
  bossWeakened: false,
  skillCooldowns: { sword: 0, myriad: 0, thunder: 0, bagua: 0, dash: 0 },
  skillMaxCooldowns: {
    sword: SKILL_MAP.sword.cooldown,
    myriad: SKILL_MAP.myriad.cooldown,
    thunder: SKILL_MAP.thunder.cooldown,
    bagua: SKILL_MAP.bagua.cooldown,
    dash: SKILL_MAP.dash.cooldown,
  },
  isGliding: false,
  shieldActive: false,
  interactPrompt: null,
  regionName: 'Linh Đài Sơ Khởi',
  bannerTitle: null,
  bannerSubtitle: null,
  playerX: 0,
  playerZ: 32,
  playerYaw: 0,
  minimapBlips: [],
  muted: false,
  endSnapshot: null,
  savedRecord: DEFAULT_SAVED_RECORD,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<XianxiaEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    ...INITIAL_HUD,
    savedRecord: loadSavedRecord(),
  }));

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    const engine = new XianxiaEngine(mountEl, (snapshot) => {
      setHud(snapshot);
    }, autostart);
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = useCallback(() => engineRef.current?.startGame(), []);
  const handleRestart = useCallback(() => engineRef.current?.restartGame(), []);
  const handleTogglePause = useCallback(() => engineRef.current?.togglePause(), []);
  const handleReturnToTitle = useCallback(() => engineRef.current?.returnToTitle(), []);
  const handleToggleMute = useCallback(() => engineRef.current?.toggleMute(), []);
  const handleCastSkill = useCallback((key: SkillKey) => engineRef.current?.triggerSkill(key), []);
  const handleInteract = useCallback(() => engineRef.current?.triggerInteract(), []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#10191d]">
      {/* Isolated WebGL Canvas Container — React HUD updates never tear down or reset Three.js */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full" />

      {hud.phase === 'title' && (
        <TitleScreen
          onStart={handleStart}
          muted={hud.muted}
          onToggleMute={handleToggleMute}
          savedRecord={hud.savedRecord}
        />
      )}

      {hud.phase === 'playing' && (
        <HudOverlay
          hud={hud}
          onCastSkill={handleCastSkill}
          onInteract={handleInteract}
          onTogglePause={handleTogglePause}
          onRestart={handleRestart}
          onToggleMute={handleToggleMute}
        />
      )}

      <GameModals
        phase={hud.phase}
        endSnapshot={hud.endSnapshot}
        onResume={handleTogglePause}
        onRestart={handleRestart}
        onReturnToTitle={handleReturnToTitle}
      />
    </main>
  );
}
