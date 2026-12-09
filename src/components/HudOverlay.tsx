import type { HudSnapshot, SkillKey } from '../game/types';
import { SKILLS, WORLD_PLAYABLE_RADIUS } from '../game/rules';

interface HudOverlayProps {
  hud: HudSnapshot;
  onCastSkill: (key: SkillKey) => void;
  onInteract: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
}

function SkillSvgIcon({ skillKey }: { skillKey: SkillKey }) {
  switch (skillKey) {
    case 'sword':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9">
          <path d="M4 20L18 6l2-2-2 2" stroke="#0c1519" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M5 19L19 5" stroke="#62ffe4" strokeLinecap="round" />
          <path d="M14 5h5v5" stroke="#62ffe4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M7 13l4 4" stroke="#e4be6c" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'myriad':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M12 3v14M7 6l-1 11M17 6l1 11" stroke="#62ffe4" strokeLinecap="round" />
          <path d="M10 15h4M5 14h3M16 14h3" stroke="#e4be6c" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'thunder':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
          <path
            d="M13 2L5 13h6l-1 9 9-12h-6l0-8z"
            fill="#ffe072"
            stroke="#0e161a"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'bagua':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
          <polygon
            points="12,2 19,5 22,12 19,19 12,22 5,19 2,12 5,5"
            fill="#17383a"
            stroke="#e4be6c"
            strokeWidth="1.7"
          />
          <circle cx="12" cy="12" r="4.2" fill="#52ffe0" fillOpacity="0.28" stroke="#52ffe0" strokeWidth="1.5" />
          <circle cx="12" cy="10.2" r="1.2" fill="#f7efe0" />
          <circle cx="12" cy="13.8" r="1.2" fill="#0d1c21" />
        </svg>
      );
    case 'dash':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" strokeLinecap="round">
          <path d="M4 9h9M2 13h13M6 17h8" stroke="#76f7e4" strokeWidth="2" />
          <path d="M15 7l5 5-5 5" stroke="#e4be6c" strokeWidth="2.2" strokeLinejoin="round" />
        </svg>
      );
  }
}

export function HudOverlay({
  hud,
  onCastSkill,
  onInteract,
  onTogglePause,
  onRestart,
  onToggleMute,
}: HudOverlayProps) {
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (hud.ghostHp / Math.max(1, hud.maxHp)) * 100));
  const qiPct = Math.max(0, Math.min(100, (hud.qi / Math.max(1, hud.maxQi)) * 100));
  const expPct =
    hud.nextRealmExp === null
      ? 100
      : Math.max(
          0,
          Math.min(
            100,
            ((hud.exp - hud.realm.minExp) / Math.max(1, hud.nextRealmExp - hud.realm.minExp)) * 100,
          ),
        );
  const bossPct = Math.max(0, Math.min(100, (hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100));
  const lowHp = hpPct > 0 && hpPct < 28;

  // Minimap coordinate transform (world radius -> SVG 88x88)
  const mapSize = 96;
  const mapHalf = mapSize / 2;
  const mapScale = (mapHalf - 8) / WORLD_PLAYABLE_RADIUS;
  const toMapX = (wx: number) => mapHalf + wx * mapScale;
  const toMapY = (wz: number) => mapHalf + wz * mapScale;

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* Subtle Peripheral Low-HP Crimson Warning Vignette */}
      {lowHp && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 90px rgba(190, 28, 42, 0.55)',
          }}
        />
      )}

      {/* TOP-LEFT CLUSTER: Realm Crest + Vitality (HP) + Spiritual Qi + Tu Vi */}
      <div className="fixed top-3 left-3 sm:top-4 sm:left-4 w-[206px] sm:w-[272px] bg-[#0f1a1f]/88 border border-[#d6b26a]/45 px-2.5 sm:px-3 py-2 sm:py-2.5 shadow-[0_6px_18px_rgba(0,0,0,0.45)]">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center border border-[#e4be6c]/70 bg-[#15282e] font-xianxia text-[11px] font-bold"
              style={{ color: hud.realm.auraHex }}
            >
              {hud.realm.index + 1}
            </span>
            <span className="font-xianxia font-bold text-sm text-[#f4ead4] truncate">
              {hud.realm.name}
            </span>
          </div>
          <div className="text-right tabular-nums shrink-0">
            <span className="text-[10px] uppercase tracking-wider text-[#9db1b4] mr-1">ĐIỂM</span>
            <span className="font-xianxia font-bold text-base text-[#f0cf85]">{hud.score}</span>
          </div>
        </div>

        {/* Khí Huyết (HP) Bar with Delayed Trailing Damage Ghost Bar */}
        <div className="mb-1.5">
          <div className="flex justify-between text-[10px] uppercase tracking-wider text-[#d9cfc0] mb-0.5 tabular-nums">
            <span>Khí Huyết</span>
            <span>
              {hud.hp} / {hud.maxHp}
            </span>
          </div>
          <div className="relative h-2.5 w-full bg-[#1b272c] border border-[#3d4d52] overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-[#f0c76e]/80 transition-all duration-150"
              style={{ width: `${ghostPct}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 bg-[#c9353c]"
              style={{ width: `${hpPct}%` }}
            />
          </div>
        </div>

        {/* Linh Khí (Qi) Bar */}
        <div className="mb-1.5">
          <div className="flex justify-between text-[10px] uppercase tracking-wider text-[#b6dfd8] mb-0.5 tabular-nums">
            <span>Linh Khí</span>
            <span>
              {hud.qi} / {hud.maxQi}
            </span>
          </div>
          <div className="relative h-2 w-full bg-[#17262b] border border-[#2d4e52] overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-[#32d9ba]"
              style={{ width: `${qiPct}%` }}
            />
          </div>
        </div>

        {/* Tu Vi (Cultivation EXP) Strip */}
        <div className="flex items-center gap-2">
          <span className="text-[9px] uppercase tracking-wider text-[#d4bc84] shrink-0">Tu Vi</span>
          <div className="relative h-1.5 flex-1 bg-[#1b2528] overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-[#e6be60]"
              style={{ width: `${expPct}%` }}
            />
          </div>
          <span className="text-[10px] text-[#cbb88b] tabular-nums shrink-0">
            {hud.nextRealmExp === null ? 'ĐỈNH' : `${hud.exp}/${hud.nextRealmExp}`}
          </span>
        </div>

        {/* Live Combo Readout (appears only during active combat chains) */}
        {hud.comboCount >= 2 && (
          <div className="mt-1.5 pt-1 border-t border-[#d6b26a]/25 flex items-center justify-between text-xs tabular-nums">
            <span className="text-[#88e8d6] font-medium">Liên Kích</span>
            <span className="font-xianxia font-black text-base text-[#ffdf7a]">{hud.comboCount}×</span>
          </div>
        )}
      </div>

      {/* TOP-CENTER COMPACT OBJECTIVE STRIP & BOSS BAR */}
      <div className="fixed top-[122px] sm:top-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 max-w-[92vw]">
        <div className="hidden md:flex items-center gap-3 bg-[#0f1a1f]/86 border border-[#d6b26a]/40 px-4 py-1.5 text-xs shadow-[0_4px_14px_rgba(0,0,0,0.4)]">
          <span className="font-xianxia font-semibold text-[#f3e7ce]">{hud.regionName}</span>
          <span className="text-[#50646a]">|</span>
          <span className="tabular-nums text-[#8de8d8]">
            Cổ Trận: <strong className="text-[#f4d68c]">{hud.sealsCleansed}/{hud.totalSeals}</strong>
          </span>
          <span className="text-[#50646a]">|</span>
          <span className="tabular-nums text-[#cfd8d8]">
            {hud.sealsCleansed < hud.totalSeals
              ? 'Thanh tẩy Cổ Trận phá kết giới'
              : 'Tiêu diệt Huyết Ma Tôn Giả'}
          </span>
          <span className="text-[#50646a]">|</span>
          <span className="tabular-nums text-[#b8c6c8]">{formatTime(hud.elapsedSec)}</span>
        </div>

        {/* Boss Health Bar (only when engaged near Northern Abyssal Altar) */}
        {hud.bossEngaged && hud.bossHp > 0 && (
          <div className="w-[300px] sm:w-[400px] bg-[#160f14]/90 border border-[#d94452]/70 px-3.5 py-2 shadow-[0_6px_18px_rgba(0,0,0,0.55)]">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-xianxia font-bold text-[#ffcfd4] tracking-wide">
                {hud.bossName}
              </span>
              <span className="tabular-nums text-[11px] text-[#f0b4b9]">
                {hud.bossWeakened ? 'Kết giới đã phá' : `Hộ thể (${hud.sealsCleansed}/3 Ấn)`} · {hud.bossHp}/{hud.bossMaxHp}
              </span>
            </div>
            <div className="h-2.5 w-full bg-[#2b151a] border border-[#6e242c] overflow-hidden">
              <div
                className="h-full bg-[#d62c3f]"
                style={{ width: `${bossPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Transient Breakthrough / Quest Banner */}
        {hud.bannerTitle && (
          <div className="mt-1 px-4 sm:px-5 py-2 bg-[#101c21]/92 border-y-2 border-[#e4be6c] text-center shadow-[0_6px_22px_rgba(0,0,0,0.55)]">
            <div className="font-xianxia font-bold text-xs sm:text-base text-[#f6d98c] tracking-wider">
              {hud.bannerTitle}
            </div>
            {hud.bannerSubtitle && (
              <div className="text-[11px] sm:text-xs text-[#e3eceb] mt-0.5">{hud.bannerSubtitle}</div>
            )}
          </div>
        )}
      </div>

      {/* TOP-RIGHT CLUSTER: Utility Controls + Ink-Scroll Minimap */}
      <div className="fixed top-3 right-3 sm:top-4 sm:right-4 flex flex-col items-end gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={hud.muted ? 'Bật âm thanh [M]' : 'Tắt âm thanh [M]'}
            title="Âm thanh [M]"
            className="pointer-events-auto h-9 w-9 flex items-center justify-center bg-[#0f1a1f]/88 border border-[#d6b26a]/45 text-[#efe5d0] hover:border-[#f0cf85] hover:bg-[#192b32] transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.9">
              <path d="M11 5L6 9H3v6h3l5 4V5z" />
              {hud.muted ? (
                <path d="M16 9l5 6M21 9l-5 6" />
              ) : (
                <path d="M15.5 8.5a5 5 0 0 1 0 7" />
              )}
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            aria-label="Chơi lại [R]"
            title="Chơi lại [R]"
            className="pointer-events-auto h-9 w-9 flex items-center justify-center bg-[#0f1a1f]/88 border border-[#d6b26a]/45 text-[#efe5d0] hover:border-[#f0cf85] hover:bg-[#192b32] transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.9">
              <path d="M4 12a8 8 0 1 1 2.3 5.7" />
              <path d="M4 7v5h5" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            aria-label="Tạm dừng [P]"
            title="Tạm dừng [P]"
            className="pointer-events-auto h-9 w-9 flex items-center justify-center bg-[#0f1a1f]/88 border border-[#d6b26a]/45 text-[#efe5d0] hover:border-[#f0cf85] hover:bg-[#192b32] transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
              <rect x="6" y="5" width="4" height="14" />
              <rect x="14" y="5" width="4" height="14" />
            </svg>
          </button>
        </div>

        {/* Daoist Ink-Scroll Circular Minimap */}
        <div
          className="hidden sm:block relative bg-[#0e191d]/88 border border-[#d6b26a]/55 rounded-full p-1 shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
          style={{ width: mapSize + 10, height: mapSize + 10 }}
        >
          <svg viewBox={`0 0 ${mapSize} ${mapSize}`} className="w-full h-full">
            <circle cx={mapHalf} cy={mapHalf} r={mapHalf - 2} fill="#142329" stroke="#d6b26a" strokeOpacity="0.35" />
            {/* North-South & East-West roads */}
            <line x1={mapHalf} y1={14} x2={mapHalf} y2={mapSize - 16} stroke="#8f8974" strokeWidth="2" strokeOpacity="0.4" />
            <line x1={20} y1={mapHalf + 4} x2={mapSize - 20} y2={mapHalf + 4} stroke="#8f8974" strokeWidth="1.6" strokeOpacity="0.35" />
            {/* Pagoda center octagon */}
            <circle cx={toMapX(0)} cy={toMapY(-4)} r="4" fill="#2d7a72" stroke="#e4be6c" strokeWidth="0.9" />

            {/* Live World Blips */}
            {hud.minimapBlips.map((b, idx) => {
              const bx = toMapX(b.x);
              const by = toMapY(b.z);
              if (b.kind === 'boss') {
                return <polygon key={idx} points={`${bx},${by - 4.5} ${bx + 4},${by} ${bx},${by + 4.5} ${bx - 4},${by}`} fill="#ff3b4f" stroke="#fff" strokeWidth="0.6" />;
              }
              if (b.kind === 'seal') {
                return <circle key={idx} cx={bx} cy={by} r="3.2" fill="#f05a65" stroke="#ffe194" strokeWidth="0.8" />;
              }
              if (b.kind === 'seal_done') {
                return <circle key={idx} cx={bx} cy={by} r="3.0" fill="#46f0d0" stroke="#ffffff" strokeWidth="0.6" />;
              }
              if (b.kind === 'lotus') {
                return <circle key={idx} cx={bx} cy={by} r="1.8" fill="#7dffea" />;
              }
              if (b.kind === 'elder') {
                return <circle key={idx} cx={bx} cy={by} r="2.6" fill="#ffd97a" />;
              }
              return <circle key={idx} cx={bx} cy={by} r="2.1" fill="#e06652" />;
            })}

            {/* Player Arrow */}
            <g
              transform={`translate(${toMapX(hud.playerX)}, ${toMapY(hud.playerZ)}) rotate(${(-hud.playerYaw * 180) / Math.PI})`}
            >
              <polygon points="0,-5 3.6,3.6 0,1.6 -3.6,3.6" fill="#ffffff" stroke="#0c1519" strokeWidth="0.8" />
            </g>

            {/* Cardinal N indicator */}
            <text x={mapHalf} y={10} textAnchor="middle" fill="#e4be6c" fontSize="7" fontWeight="700">
              B
            </text>
          </svg>
        </div>
      </div>

      {/* CONTEXTUAL INTERACT PROMPT (above skill dock when near Seal, Lotus, or Elder) */}
      {hud.interactPrompt && (
        <div className="fixed bottom-[94px] sm:bottom-[104px] left-1/2 -translate-x-1/2">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onInteract();
            }}
            className="pointer-events-auto px-4 py-1.5 bg-[#12262b]/92 border border-[#52ffe0] text-[#e8fffb] text-xs sm:text-sm font-medium shadow-[0_4px_16px_rgba(0,0,0,0.5)] hover:bg-[#1a3940] transition-colors cursor-pointer"
          >
            {hud.interactPrompt}
          </button>
        </div>
      )}

      {/* BOTTOM-CENTER COMPACT SKILL MEDALLION DOCK */}
      <div className="fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 flex items-end gap-1.5 sm:gap-2 px-2 py-1.5 bg-[#0f1a1f]/88 border border-[#d6b26a]/45 shadow-[0_8px_24px_rgba(0,0,0,0.5)] max-w-[96vw]">
        {SKILLS.map((sk) => {
          const cd = hud.skillCooldowns[sk.key];
          const maxCd = hud.skillMaxCooldowns[sk.key];
          const cdPct = maxCd > 0 ? Math.min(100, (cd / maxCd) * 100) : 0;
          const lackingQi = hud.qi < sk.qiCost;
          const unavailable = cd > 0.05 || lackingQi;

          return (
            <button
              key={sk.key}
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onCastSkill(sk.key);
              }}
              aria-label={`${sk.name} [${sk.hotkey}] — ${sk.role}`}
              className={`pointer-events-auto relative flex flex-col items-center justify-between w-[62px] sm:w-[88px] h-[64px] sm:h-[68px] px-1 py-1.5 border transition-colors cursor-pointer ${
                unavailable
                  ? 'border-[#3c4d52] bg-[#141f24] opacity-70'
                  : 'border-[#d8b468]/65 bg-[#16272e] hover:border-[#62ffe4] hover:bg-[#1d353e]'
              }`}
            >
              {/* Cooldown vertical curtain */}
              {cd > 0.05 && (
                <div
                  className="absolute inset-x-0 bottom-0 bg-[#080f12]/78 pointer-events-none"
                  style={{ height: `${cdPct}%` }}
                />
              )}

              {/* Hotkey + Qi Cost top row */}
              <div className="relative z-10 w-full flex items-center justify-between px-0.5 text-[9px] tabular-nums">
                <span className="px-1 bg-[#0b1418] text-[#f0cf85] font-semibold border border-[#d6b26a]/40">
                  {sk.hotkey}
                </span>
                {sk.qiCost > 0 ? (
                  <span className={lackingQi ? 'text-[#e86b73]' : 'text-[#5ef2d6]'}>{sk.qiCost}</span>
                ) : (
                  <span className="text-[#8ba1a6]">Võ</span>
                )}
              </div>

              {/* Custom Inline SVG Icon or Cooldown Number */}
              <div className="relative z-10 flex items-center justify-center my-0.5">
                {cd > 0.05 ? (
                  <span className="font-xianxia font-bold text-sm text-[#f7e7c4] tabular-nums">
                    {cd.toFixed(1)}
                  </span>
                ) : (
                  <SkillSvgIcon skillKey={sk.key} />
                )}
              </div>

              {/* Concise Name */}
              <span className="relative z-10 text-[9px] sm:text-[10px] text-[#e7e2d4] truncate w-full text-center leading-tight">
                {sk.key === 'sword'
                  ? 'Kiếm Pháp'
                  : sk.key === 'myriad'
                    ? 'Vạn Kiếm'
                    : sk.key === 'thunder'
                      ? 'Lôi Kiếp'
                      : sk.key === 'bagua'
                        ? 'Bát Quái'
                        : 'Thuấn Bộ'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
