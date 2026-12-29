import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { AudioMotionPrefs } from '../utils/storage';
import { soundManager } from '../utils/soundManager';

interface SoundSettingsButtonProps {
  prefs: AudioMotionPrefs;
  onChangePrefs: (next: AudioMotionPrefs) => void;
  className?: string;
}

export const SoundSettingsButton: React.FC<SoundSettingsButtonProps> = ({
  prefs,
  onChangePrefs,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [unlocked, setUnlocked] = useState(() => soundManager.isUnlocked());
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return soundManager.onUnlockChange(setUnlocked);
  }, []);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const update = (patch: Partial<AudioMotionPrefs>) => {
    soundManager.unlock();
    onChangePrefs({ ...prefs, ...patch });
  };

  const sfxPct = Math.round(prefs.sfxVolume * 100);

  return (
    <div ref={rootRef} className={`relative shrink-0 ${className}`}>
      <button
        type="button"
        onClick={() => {
          soundManager.unlock();
          setOpen((v) => !v);
        }}
        aria-label="聲音與動態設定"
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`w-9 h-9 border flex items-center justify-center transition-colors duration-150 ${
          open
            ? 'bg-[#1D2835] border-[#C9A063] text-[#F4EFE6]'
            : prefs.muted
              ? 'bg-[#141B24] border-[#2B3646] text-[#7D8DA3] hover:text-[#EFE6D5] hover:border-[#4B5E78]'
              : 'bg-[#141B24] border-[#2B3646] text-[#C5D0DF] hover:text-[#F4EFE6] hover:border-[#C9A063]'
        }`}
      >
        {prefs.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="聲音與動態設定"
          className="absolute right-0 mt-2 w-[264px] max-w-[calc(100vw-1.5rem)] bg-[#131922] border border-[#2B3646] shadow-2xl p-4 space-y-3.5 z-50 text-[#E6E8EC]"
        >
          <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-[#253040]">
            <span className="font-serif-tc text-[14px] font-bold text-[#F4EFE6]">
              聲音與動態
            </span>
            <button
              type="button"
              onClick={() => {
                const nextMuted = !prefs.muted;
                update({ muted: nextMuted });
                if (!nextMuted) {
                  window.setTimeout(() => soundManager.playSfx('click'), 20);
                }
              }}
              className={`h-7 px-2.5 border text-[11.5px] font-medium transition-colors whitespace-nowrap ${
                prefs.muted
                  ? 'bg-[#2A1718] border-[#B93838] text-[#F5B4B0]'
                  : 'bg-[#1A2431] border-[#3B4C62] text-[#EFE6D5] hover:border-[#C9A063]'
              }`}
            >
              {prefs.muted ? '已靜音' : '聲音開啟'}
            </button>
          </div>

          <div className="space-y-3">
            <label className="block space-y-1">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-[#C5D0DF]">操作音效</span>
                <span className="font-mono-tabular text-[11px] text-[#C9A063]">
                  {prefs.muted ? '0%' : `${sfxPct}%`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={sfxPct}
                onChange={(e) => {
                  update({ sfxVolume: Number(e.target.value) / 100, muted: false });
                }}
                onMouseUp={() => soundManager.playSfx('click')}
                onTouchEnd={() => soundManager.playSfx('click')}
                className="w-full h-1.5 bg-[#253040] accent-[#C9A063] cursor-pointer"
              />
            </label>
          </div>

          <div className="pt-2.5 border-t border-[#253040] flex items-center justify-between gap-3">
            <div>
              <p className="text-[12.5px] text-[#DCE4EE]">關閉動畫</p>
              <p className="text-[10.5px] text-[#8C9BB0]">減少頁面晃動與轉場動態</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={prefs.reduceMotion}
              onClick={() => update({ reduceMotion: !prefs.reduceMotion })}
              className={`h-7 px-2.5 border text-[11.5px] font-medium shrink-0 transition-colors ${
                prefs.reduceMotion
                  ? 'bg-[#EFE6D5] border-[#EFE6D5] text-[#1F1B18]'
                  : 'bg-[#0F151D] border-[#344256] text-[#9AA8BA] hover:text-[#EFE6D5]'
              }`}
            >
              {prefs.reduceMotion ? '已關閉' : '開啟'}
            </button>
          </div>

          {!unlocked && !prefs.muted && (
            <p className="text-[10.5px] text-[#8C9BB0] pt-1 border-t border-[#1E2836]">
              輕觸畫面或按掣後便會啟用聲音。
            </p>
          )}
        </div>
      )}
    </div>
  );
};
