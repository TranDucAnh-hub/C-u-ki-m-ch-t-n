import type { SavedRecord } from '../game/types';
import { REALMS } from '../game/rules';

interface TitleScreenProps {
  onStart: () => void;
  muted: boolean;
  onToggleMute: () => void;
  savedRecord: SavedRecord;
}

export function TitleScreen({ onStart, muted, onToggleMute, savedRecord }: TitleScreenProps) {
  const highestRealm = REALMS[savedRecord.highestRealmIndex] ?? REALMS[0];

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 sm:p-10 md:p-14">
      {/* Subtle dark ink scrim on left third for crisp calligraphy contrast over the live 3D Pagoda flyover */}
      <div
        className="fixed inset-y-0 left-0 w-full sm:w-[56%] md:w-[46%] pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(11, 19, 23, 0.84) 0%, rgba(11, 19, 23, 0.56) 62%, rgba(11, 19, 23, 0) 100%)',
        }}
      />

      {/* Top utility mute button */}
      <div className="relative z-10 flex items-center justify-end">
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          className="pointer-events-auto h-10 w-10 flex items-center justify-center border border-[#d6b26a]/45 bg-[#111c21]/85 text-[#f2e8d4] hover:border-[#f0cf85] hover:bg-[#1a2b32] transition-colors cursor-pointer"
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor" fillOpacity="0.18" />
            {muted ? (
              <>
                <path d="M16 9l5 6" />
                <path d="M21 9l-5 6" />
              </>
            ) : (
              <>
                <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                <path d="M18.5 5.5a9 9 0 0 1 0 13" />
              </>
            )}
          </svg>
        </button>
      </div>

      {/* Main Left-Third Bespoke Inline SVG Title Lockup & Primary CTA */}
      <div className="relative z-10 max-w-md my-auto">
        <div className="mb-6">
          <svg
            viewBox="0 0 420 180"
            className="w-full max-w-[390px] h-auto overflow-visible"
            role="img"
            aria-label="Cửu Tiêu Kiếm Lục"
          >
            {/* Traditional Crimson Vermilion Chop Seal (Ấn Triện) */}
            <rect
              x="4"
              y="14"
              width="38"
              height="38"
              rx="3"
              fill="#a8241d"
              stroke="#e8c47a"
              strokeWidth="1.5"
            />
            <rect
              x="8"
              y="18"
              width="30"
              height="30"
              rx="1.5"
              fill="none"
              stroke="#f5dec0"
              strokeWidth="0.9"
              strokeOpacity="0.7"
            />
            <text
              x="23"
              y="39"
              textAnchor="middle"
              fill="#f8ecd8"
              fontSize="16"
              fontWeight="700"
              className="font-xianxia"
            >
              九霄
            </text>

            {/* Classical Horizontal Jade-Gold Ornament Line */}
            <line x1="54" y1="33" x2="225" y2="33" stroke="#d8b468" strokeWidth="1.2" strokeOpacity="0.8" />
            <polygon points="232,29 238,33 232,37 226,33" fill="#46e8c8" />

            {/* Display Title Line 1: CỬU TIÊU */}
            <text
              x="4"
              y="102"
              fill="#f7efe0"
              stroke="#0c1519"
              strokeWidth="5"
              paintOrder="stroke fill"
              fontSize="54"
              fontWeight="900"
              letterSpacing="4"
              className="font-xianxia"
            >
              CỬU TIÊU
            </text>

            {/* Display Title Line 2: KIẾM LỤC */}
            <text
              x="6"
              y="156"
              fill="#e4be6c"
              stroke="#0c1519"
              strokeWidth="5"
              paintOrder="stroke fill"
              fontSize="44"
              fontWeight="700"
              letterSpacing="7"
              className="font-xianxia"
            >
              KIẾM LỤC
            </text>

            {/* Flying Spirit Sword Silhouette Underline */}
            <path
              d="M 4 170 L 290 170 L 328 166 L 290 174 Z"
              fill="#46e8c8"
              fillOpacity="0.9"
            />
            <rect x="26" y="164" width="6" height="12" fill="#e4be6c" />
          </svg>
        </div>

        {/* Primary Start Action */}
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="pointer-events-auto group relative inline-flex items-center gap-3 px-8 py-3.5 bg-[#a6261b] hover:bg-[#be2d20] active:translate-y-px border-2 border-[#e4be6c] text-[#faf2e3] font-xianxia font-bold text-lg tracking-wider shadow-[0_6px_22px_rgba(0,0,0,0.5)] transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5 text-[#f4d68c]" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M5 19L19 5" />
              <path d="M13 5h6v6" />
              <path d="M7 13l4 4" />
            </svg>
            <span>NHẬP THẾ TU TIÊN</span>
          </button>

          {savedRecord.bestScore > 0 && (
            <div className="px-3.5 py-2 bg-[#101c21]/85 border border-[#d6b26a]/35 text-xs text-[#d6cbb6] tabular-nums">
              <span className="text-[#94a8ac] uppercase tracking-wider mr-2">Kỷ lục</span>
              <span className="text-[#f0cf85] font-semibold">{savedRecord.bestScore}</span>
              <span className="mx-1.5 text-[#5b6f75]">·</span>
              <span className="text-[#5ee8cc]">{highestRealm.hanViet}</span>
            </div>
          )}
        </div>
      </div>

      {/* Single Flat Borderless Control Hint Line in Bottom Safe Margin */}
      <div className="relative z-10 text-[12px] sm:text-[13px] text-[#dde6e6]/90 hud-text-shadow tracking-wide">
        WASD Di chuyển · Kéo chuột / Q E Xoay góc nhìn · Space Khinh công &amp; Ngự kiếm · Nhấp chuột / J Kiếm pháp · 1-3 Tiên thuật · Shift Thuấn bộ · F Tương tác · Esc Tạm dừng
      </div>
    </div>
  );
}
