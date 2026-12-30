import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, History } from 'lucide-react';
import { Difficulty, NameTheme } from '../types/game';
import { ASSETS } from '../engine/backgrounds';
import { AudioMotionPrefs } from '../utils/storage';
import { SoundSettingsButton } from './SoundSettingsButton';

interface TitleScreenProps {
  hasSavedSession: boolean;
  savedSeed?: string;
  historyCount: number;
  audioPrefs: AudioMotionPrefs;
  onChangeAudioPrefs: (next: AudioMotionPrefs) => void;
  onStartTutorial: () => void;
  onStartNew: (
    difficulty: Exclude<Difficulty, 'tutorial'>,
    customSeed?: string,
    nameTheme?: NameTheme
  ) => void;
  onResume: () => void;
  onOpenHistory: () => void;
}

const DIFF_OPTS: { id: Exclude<Difficulty, 'tutorial'>; label: string }[] = [
  { id: 'easy', label: '簡單' },
  { id: 'normal', label: '普通' },
  { id: 'hard', label: '困難' },
];

const NAME_THEME_OPTS: { id: NameTheme; label: string }[] = [
  { id: 'hk', label: '港式日常' },
  { id: 'short_drama', label: '短劇網文' },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasSavedSession,
  savedSeed,
  historyCount,
  audioPrefs,
  onChangeAudioPrefs,
  onStartTutorial,
  onStartNew,
  onResume,
  onOpenHistory,
}) => {
  const [difficulty, setDifficulty] = useState<Exclude<Difficulty, 'tutorial'>>('normal');
  const [nameTheme, setNameTheme] = useState<NameTheme>('hk');
  const [customSeed, setCustomSeed] = useState('');
  const [bgFailed, setBgFailed] = useState(false);

  useEffect(() => {
    document.getElementById('boot-cover')?.remove();
  }, []);

  return (
    <div className="relative min-h-screen w-full bg-[#0D1219] text-[#EDE6D9] flex items-center justify-center px-4 py-12 overflow-hidden">
      {!bgFailed && (
        <img
          src={ASSETS.rainyWindow}
          alt="雨夜窗景"
          onError={() => setBgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover opacity-75 pointer-events-none"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-[#0D1219]/48 via-[#0D1219]/42 to-[#0D1219]/88 pointer-events-none" />
      <div className="noir-rain-layer absolute inset-0 pointer-events-none opacity-80" aria-hidden="true" />
      <div className="absolute top-4 right-4 z-20">
        <SoundSettingsButton prefs={audioPrefs} onChangePrefs={onChangeAudioPrefs} />
      </div>

      <main className="relative z-10 w-full max-w-[660px] space-y-8 animate-fade-up">
        <header className="space-y-4">
          <p className="font-mono-tabular text-[12.5px] tracking-[0.06em] text-[#C9A063]">
            門禁、時鐘、口供——今晚至少有一個是假的。
          </p>
          <h1 className="font-serif-tc text-[clamp(2.5rem,6vw,4rem)] font-bold leading-[1.08] text-[#F7F1E5] text-balance">
            卷宗密語
          </h1>
          <div className="space-y-1 text-[15px] leading-relaxed text-[#C5D0DF] max-w-[46ch]">
            <p>每宗案件都留下紀錄。</p>
            <p>有些紀錄是真實的，有些只是被安排成看起來真實。</p>
            <p className="text-pretty">你的工作是核對各方紀錄，找出互相排斥的那一份。</p>
          </div>
        </header>

        <section className="bg-[#131922]/92 border border-[#2B3646] p-5 sm:p-6 space-y-5">
          {/* Featured 3-minute Tutorial CTA (Q24c) */}
          <div className="pb-4 border-b border-[#253040] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-serif-tc text-[15.5px] font-bold text-[#F4EFE6]">
                初次遊玩？推薦先體驗教學案
              </h2>
              <p className="text-[12.5px] text-[#9AA8BA] mt-0.5">
                固定劇本（約 3 分鐘）：完整走過電話接案、採證、化驗、盤問、組合矛盾與四要素結案。
              </p>
            </div>
            <button
              type="button"
              onClick={onStartTutorial}
              className="h-10 px-4 bg-[#EFE6D5] hover:bg-[#F7F1E5] text-[#1F1B18] text-[13px] font-medium flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <BookOpen className="w-4 h-4" />
              開始教學案
            </button>
          </div>

          {/* Difficulty Only — Background chosen randomly by generator (Q6a) */}
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[12.5px] text-[#DCE4EE]">選擇難度</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {DIFF_OPTS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDifficulty(opt.id)}
                  className={`px-3 py-2.5 border text-center transition-colors ${
                    difficulty === opt.id
                      ? 'bg-[#EFE6D5] border-[#EFE6D5] text-[#1F1B18]'
                      : 'bg-[#0F151D] border-[#2B3646] text-[#C5D0DF] hover:border-[#4B5E78]'
                  }`}
                >
                  <span className="block text-[13.5px] font-semibold">{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-[12.5px] text-[#DCE4EE]">姓名風格</span>
            <div className="grid grid-cols-2 gap-2">
              {NAME_THEME_OPTS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setNameTheme(opt.id)}
                  className={`px-3 py-2 border text-center transition-colors ${
                    nameTheme === opt.id
                      ? 'bg-[#EFE6D5] border-[#EFE6D5] text-[#1F1B18]'
                      : 'bg-[#0F151D] border-[#2B3646] text-[#C5D0DF] hover:border-[#4B5E78]'
                  }`}
                >
                  <span className="block text-[13px] font-semibold">{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="custom-seed" className="block text-[12px] text-[#9AA8BA]">
              案件編號（選填，可輸入編號重玩指定案件）
            </label>
            <input
              id="custom-seed"
              type="text"
              value={customSeed}
              onChange={(e) => setCustomSeed(e.target.value)}
              placeholder="留空即隨機生成新案"
              className="w-full h-10 px-3 bg-[#0E131A] border border-[#2B3646] text-[#F4EFE6] text-[13px] font-mono-tabular placeholder:text-[#5F6F85] focus:outline-none focus:border-[#B93838]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onStartNew(difficulty, customSeed.trim() || undefined, nameTheme)}
              className="h-11 px-6 bg-[#B93838] hover:bg-[#C94444] text-[#F9F4EC] text-[14px] font-medium flex items-center gap-2 transition-colors"
            >
              展開隨機新案
              <ArrowRight className="w-4 h-4" />
            </button>

            {hasSavedSession && (
              <button
                type="button"
                onClick={onResume}
                className="h-11 px-5 bg-[#1E2733] hover:bg-[#283445] border border-[#3B4C62] text-[#F4EFE6] text-[13.5px] font-medium transition-colors"
              >
                繼續查案{savedSeed ? `（${savedSeed}）` : ''}
              </button>
            )}

            {historyCount > 0 && (
              <button
                type="button"
                onClick={onOpenHistory}
                className="h-11 px-4 text-[13px] text-[#9AA8BA] hover:text-[#F4EFE6] flex items-center gap-1.5 ml-auto"
              >
                <History className="w-4 h-4" />
                結案紀錄（{historyCount}）
              </button>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
