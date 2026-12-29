import React from 'react';
import { LocationId } from '../types/game';
import { AudioMotionPrefs } from '../utils/storage';
import { ApBadge } from './visuals/ApBadge';
import { SoundSettingsButton } from './SoundSettingsButton';

interface HeaderBarProps {
  location: LocationId;
  callAccepted: boolean;
  ap: number;
  maxAp: number;
  hasUnreadEvidence?: boolean;
  canAccuse?: boolean;
  audioPrefs: AudioMotionPrefs;
  onChangeAudioPrefs: (next: AudioMotionPrefs) => void;
  onChangeLocation: (loc: LocationId) => void;
  onOpenAccuse: () => void;
  onGoTitle: () => void;
}

const LOCS: { id: LocationId; label: string }[] = [
  { id: 'office', label: '偵探事務所' },
  { id: 'scene', label: '案發現場' },
  { id: 'police', label: '警署' },
  { id: 'lab', label: '政府化驗所' },
];

export const HeaderBar: React.FC<HeaderBarProps> = ({
  location,
  callAccepted,
  ap,
  maxAp,
  hasUnreadEvidence = false,
  canAccuse = false,
  audioPrefs,
  onChangeAudioPrefs,
  onChangeLocation,
  onOpenAccuse,
  onGoTitle,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-[#0F141B]/95 backdrop-blur-sm border-b border-[#253040] px-3 sm:px-6">
      <div className="max-w-[1380px] mx-auto">
        <div className="h-14 flex items-center justify-between gap-3 sm:gap-8">
          {/* Zone 1: Brand wordmark only */}
          <button
            type="button"
            onClick={onGoTitle}
            className="font-serif-tc text-[17px] sm:text-[18px] font-bold tracking-tight text-[#F4EFE6] whitespace-nowrap shrink-0 hover:text-[#EFE6D5] transition-colors"
          >
            卷宗密語
          </button>

          {/* Zone 2: 4 location links, visible on desktop without horizontal scrolling */}
          <nav className="hidden sm:flex items-center gap-4 sm:gap-7" aria-label="地點切換">
            {LOCS.map((l) => {
              const locked = !callAccepted && l.id !== 'office';
              const active = location === l.id;
              return (
                <button
                  key={l.id}
                  type="button"
                  disabled={locked}
                  onClick={() => onChangeLocation(l.id)}
                  className={`relative text-[13px] sm:text-[13.5px] font-medium whitespace-nowrap shrink-0 pb-0.5 border-b transition-colors duration-150 ${
                    active
                      ? 'text-[#F4EFE6] border-[#B93838]'
                      : locked
                        ? 'text-[#556478] border-transparent cursor-not-allowed'
                        : 'text-[#9AA8BA] border-transparent hover:text-[#EFE6D5]'
                  }`}
                >
                  {l.label}
                  {l.id === 'office' && hasUnreadEvidence && callAccepted && (
                    <span
                      aria-label="尚有未讀證物"
                      className="absolute -top-0.5 -right-2 w-2 h-2 rounded-full bg-[#D64B4B] ring-2 ring-[#0F141B]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Sound settings + AP badge + 1 primary CTA */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <SoundSettingsButton prefs={audioPrefs} onChangePrefs={onChangeAudioPrefs} />
            {callAccepted && <ApBadge current={ap} max={maxAp} size="md" />}
            <button
              type="button"
              disabled={!canAccuse}
              onClick={onOpenAccuse}
              className="h-9 px-3 sm:px-4 bg-[#B93838] hover:bg-[#C94444] disabled:bg-[#2C3542] disabled:text-[#7D8DA3] text-[#F9F4EC] text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors duration-150"
            >
              結案指認
            </button>
          </div>
        </div>

        <nav
          className="sm:hidden grid grid-cols-2 gap-1.5 pb-2.5"
          aria-label="地點切換"
        >
          {LOCS.map((l) => {
            const locked = !callAccepted && l.id !== 'office';
            const active = location === l.id;
            return (
              <button
                key={l.id}
                type="button"
                disabled={locked}
                onClick={() => onChangeLocation(l.id)}
                className={`relative h-9 px-2 text-[12.5px] font-medium border transition-colors ${
                  active
                    ? 'bg-[#1D2835] border-[#B93838] text-[#F4EFE6]'
                    : locked
                      ? 'bg-[#121820] border-[#253040] text-[#556478] cursor-not-allowed'
                      : 'bg-[#141C26] border-[#2B3646] text-[#C5D0DF]'
                }`}
              >
                {l.label}
                {l.id === 'office' && hasUnreadEvidence && callAccepted && (
                  <span
                    aria-label="尚有未讀證物"
                    className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#D64B4B]"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};
