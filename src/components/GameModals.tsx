import type { EndRunSnapshot, GamePhase } from '../game/types';

interface GameModalsProps {
  phase: GamePhase;
  endSnapshot: EndRunSnapshot | null;
  onResume: () => void;
  onRestart: () => void;
  onReturnToTitle: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}p ${s < 10 ? '0' : ''}${s}s`;
}

export function GameModals({
  phase,
  endSnapshot,
  onResume,
  onRestart,
  onReturnToTitle,
}: GameModalsProps) {
  if (phase !== 'paused' && phase !== 'victory' && phase !== 'defeat') {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#070e12]/74"
      role="dialog"
      aria-modal="true"
    >
      {phase === 'paused' && (
        <div className="w-full max-w-sm bg-[#101c21] border-2 border-[#d6b26a]/70 p-6 shadow-[0_14px_40px_rgba(0,0,0,0.65)] text-center">
          <div className="text-[11px] uppercase tracking-[0.22em] text-[#5ce8ce] mb-1">
            Tĩnh Tâm Tạm Nghỉ
          </div>
          <h2 className="font-xianxia font-bold text-2xl text-[#f6ebd4] mb-5">TẠM DỪNG</h2>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="w-full py-3 bg-[#a6261b] hover:bg-[#be2d20] border border-[#e4be6c] text-[#faf2e3] font-xianxia font-bold tracking-wider transition-colors cursor-pointer"
            >
              TIẾP TỤC HÀNH TẨU
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="w-full py-2.5 bg-[#182a31] hover:bg-[#223b44] border border-[#d6b26a]/45 text-[#ece5d5] font-medium transition-colors cursor-pointer"
            >
              KHỞI ĐẦU LẠI
            </button>
            <button
              type="button"
              onClick={onReturnToTitle}
              className="w-full py-2.5 bg-transparent hover:bg-[#17262c] border border-[#435961] text-[#bfd0d2] text-sm transition-colors cursor-pointer"
            >
              VỀ MÀN HÌNH CHÍNH
            </button>
          </div>
        </div>
      )}

      {(phase === 'victory' || phase === 'defeat') && endSnapshot && (
        <div
          className={`w-full max-w-md bg-[#101c21] border-2 p-6 sm:p-7 shadow-[0_16px_46px_rgba(0,0,0,0.72)] text-center ${
            phase === 'victory' ? 'border-[#e8c36e]' : 'border-[#c93b47]'
          }`}
        >
          <div
            className={`text-[11px] uppercase tracking-[0.22em] mb-1 ${
              phase === 'victory' ? 'text-[#5ef2d6]' : 'text-[#f07580]'
            }`}
          >
            {phase === 'victory' ? 'Đắc Đạo Thành Tiên' : 'Nguyên Thần Trọng Thương'}
          </div>
          <h2 className="font-xianxia font-black text-2xl sm:text-3xl text-[#f8eedb] mb-2">
            {phase === 'victory' ? 'TRẢM MA THÀNH CÔNG' : 'ĐẠO TÂM BẤT DIỆT'}
          </h2>
          <p className="text-xs sm:text-sm text-[#c5d4d6] mb-5">
            {phase === 'victory'
              ? `Huyết Ma Tôn Giả đã bị tiêu diệt tại cảnh giới ${endSnapshot.realmName}.`
              : `Huyết Ma Tôn Giả còn ${endSnapshot.bossHpPercent}% khí huyết. Hãy tu luyện thêm và thanh tẩy Cổ Trận!`}
          </p>

          {/* 3 Tabular-Nums Mastery / Progress Stat Tiles */}
          <div className="grid grid-cols-3 gap-2.5 mb-6 tabular-nums">
            <div className="bg-[#15242b] border border-[#d6b26a]/30 px-2 py-2.5">
              <div className="text-[10px] uppercase tracking-wider text-[#9db1b4]">Điểm / Kỷ Lục</div>
              <div className="font-xianxia font-bold text-lg text-[#f0cf85] mt-0.5">
                {endSnapshot.score}
              </div>
              <div className="text-[10px] text-[#7edec9]">
                {endSnapshot.isNewBest ? 'Kỷ lục mới!' : `Cao nhất: ${endSnapshot.bestScore}`}
              </div>
            </div>

            <div className="bg-[#15242b] border border-[#d6b26a]/30 px-2 py-2.5">
              <div className="text-[10px] uppercase tracking-wider text-[#9db1b4]">
                {phase === 'victory' ? 'Thời Gian' : 'Cổ Trận'}
              </div>
              <div className="font-xianxia font-bold text-lg text-[#f5eee0] mt-0.5">
                {phase === 'victory'
                  ? formatDuration(endSnapshot.clearTimeSec)
                  : `${endSnapshot.sealsCleansed}/${endSnapshot.totalSeals}`}
              </div>
              <div className="text-[10px] text-[#b4c4c6]">{endSnapshot.realmName}</div>
            </div>

            <div className="bg-[#15242b] border border-[#d6b26a]/30 px-2 py-2.5">
              <div className="text-[10px] uppercase tracking-wider text-[#9db1b4]">
                {phase === 'victory' ? 'Sát Thương Nhận' : 'Yêu Ma Đã Diệt'}
              </div>
              <div className="font-xianxia font-bold text-lg text-[#f5eee0] mt-0.5">
                {phase === 'victory' ? endSnapshot.damageTaken : endSnapshot.enemiesDefeated}
              </div>
              <div className="text-[10px] text-[#b4c4c6]">
                {phase === 'victory'
                  ? `Diệt ${endSnapshot.enemiesDefeated} yêu ma`
                  : `Boss còn ${endSnapshot.bossHpPercent}%`}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="flex-1 py-3 bg-[#a6261b] hover:bg-[#be2d20] border border-[#e4be6c] text-[#faf2e3] font-xianxia font-bold tracking-wider transition-colors cursor-pointer"
            >
              {phase === 'victory' ? 'TU LUYỆN LẠI' : 'TÁI CHIẾN'}
            </button>
            <button
              type="button"
              onClick={onReturnToTitle}
              className="sm:w-40 py-3 bg-[#182a31] hover:bg-[#223b44] border border-[#d6b26a]/45 text-[#e4decb] text-sm font-medium transition-colors cursor-pointer"
            >
              MÀN HÌNH CHÍNH
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
