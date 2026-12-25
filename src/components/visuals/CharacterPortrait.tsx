import React from 'react';
import { Expression, PortraitSpec } from '../../types/game';

interface CharacterPortraitProps {
  spec: PortraitSpec;
  expression?: Expression;
  name: string;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  className?: string;
}

const EXP_META: Record<Expression, { label: string; tone: string }> = {
  calm: { label: '平靜', tone: 'text-[#9AA8BA]' },
  guarded: { label: '戒備', tone: 'text-[#E5B466]' },
  nervous: { label: '動搖', tone: 'text-[#D69E6B]' },
  angry: { label: '憤怒', tone: 'text-[#E07A7A]' },
  broken: { label: '崩解', tone: 'text-[#8CC6A0]' },
};

export const CharacterPortrait: React.FC<CharacterPortraitProps> = ({
  spec,
  expression = 'calm',
  name,
  size = 'md',
  showLabel = false,
  className = '',
}) => {
  const uid = React.useId().replace(/:/g, '');
  const dims =
    size === 'sm'
      ? 'w-12 h-14'
      : size === 'lg'
        ? 'w-full max-w-[260px] aspect-[4/5]'
        : 'w-24 h-28';

  const jaw =
    spec.jawWidth === 'narrow'
      ? 'M72 90 C72 132 82 154 100 158 C118 154 128 132 128 90 Z'
      : spec.jawWidth === 'broad'
        ? 'M67 88 C67 134 79 156 100 158 C121 156 133 134 133 88 Z'
        : 'M69 89 C69 133 80 155 100 158 C120 155 131 133 131 89 Z';

  // Reactive eyebrow paths
  const browPaths = {
    calm: {
      l: 'M78 103 Q86 100 94 103',
      r: 'M106 103 Q114 100 122 103',
    },
    guarded: {
      l: 'M78 101 Q86 102 95 105',
      r: 'M105 105 Q114 102 122 101',
    },
    nervous: {
      l: 'M78 106 Q86 101 94 99',
      r: 'M106 99 Q114 101 122 106',
    },
    angry: {
      l: 'M78 99 L95 107',
      r: 'M105 107 L122 99',
    },
    broken: {
      l: 'M78 108 Q86 102 94 100',
      r: 'M106 100 Q114 102 122 108',
    },
  }[expression];

  // Reactive eye height & pupil shift
  const eyeScaleY =
    expression === 'guarded' ? 0.65 : expression === 'angry' ? 0.72 : expression === 'broken' ? 0.45 : 1;
  const pupilDx =
    expression === 'guarded' ? 2.2 : expression === 'nervous' ? -2.4 : 0;
  const pupilDy =
    expression === 'broken' ? 1.8 : expression === 'angry' ? -0.6 : 0;
  const pupilR = expression === 'nervous' ? 1.8 : expression === 'broken' ? 1.6 : 2.3;

  // Reactive mouth path
  const mouthPath = {
    calm: 'M90 137 Q100 139 110 137',
    guarded: 'M91 138 L109 136',
    nervous: 'M90 139 Q96 136 100 139 Q104 141 110 138',
    angry: 'M89 140 Q100 132 111 140',
    broken: 'M91 142 Q100 134 109 142',
  }[expression];

  // Slight dramatic head tilt / slump on broken or anger
  const headTransform =
    expression === 'broken'
      ? 'translate(0, 5) rotate(-3 100 120)'
      : expression === 'angry'
        ? 'translate(0, -2)'
        : expression === 'guarded'
          ? 'translate(1.5, 1)'
          : '';

  const bgAccent =
    expression === 'angry'
      ? '#4A1F21'
      : expression === 'broken'
        ? '#1A2D26'
        : expression === 'nervous'
          ? '#382B1E'
          : expression === 'guarded'
            ? '#2E2B24'
            : '#1C2634';

  const expMeta = EXP_META[expression];

  return (
    <div className={`relative flex flex-col items-center ${className}`}>
      <div
        className={`${dims} relative overflow-hidden border border-[#2F3D50] bg-[#141B24] transition-colors duration-200`}
        role="img"
        aria-label={`${name} 肖像（目前神態：${expMeta.label}）`}
      >
        <svg viewBox="0 0 200 240" className="w-full h-full block">
          <defs>
            <linearGradient id={`bg_${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={bgAccent} />
              <stop offset="100%" stopColor="#0E1319" />
            </linearGradient>
            <radialGradient id={`rim_${uid}`} cx="0.22" cy="0.25" r="0.8">
              <stop offset="0%" stopColor="#EFE6D5" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#0E1319" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`shade_${uid}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#000" stopOpacity="0" />
              <stop offset="68%" stopColor="#000" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#000" stopOpacity="0.32" />
            </linearGradient>
          </defs>

          {/* Background atmosphere */}
          <rect width="200" height="240" fill={`url(#bg_${uid})`} />
          <rect width="200" height="240" fill={`url(#rim_${uid})`} />

          {/* Subtle horizontal blinds noir texture */}
          <g opacity="0.12" stroke="#DCE4EE" strokeWidth="1">
            <line x1="0" y1="36" x2="200" y2="36" />
            <line x1="0" y1="62" x2="200" y2="62" />
            <line x1="0" y1="88" x2="200" y2="88" />
            <line x1="0" y1="114" x2="200" y2="114" />
          </g>

          {/* Back hair layer for long styles */}
          {spec.hairStyle === 'bob' && (
            <path
              d="M60 92 C60 56 140 56 140 92 L143 158 C132 162 124 156 122 146 L78 146 C76 156 68 162 57 158 Z"
              fill={spec.hair}
            />
          )}
          {spec.hairStyle === 'long' && (
            <path
              d="M58 92 C58 52 142 52 142 92 L148 212 C134 218 124 210 122 194 L78 194 C76 210 66 218 52 212 Z"
              fill={spec.hair}
            />
          )}
          {spec.hairStyle === 'bun' && (
            <circle cx="100" cy="52" r="20" fill={spec.hair} />
          )}

          {/* Shoulders & Attire */}
          <g>
            <path
              d="M28 240 C32 192 58 176 84 170 L116 170 C142 176 168 192 172 240 Z"
              fill={spec.attireColor}
            />
            {/* Neck */}
            <path d="M86 148 L114 148 L116 180 L84 180 Z" fill={spec.skin} />
            <path d="M86 148 L114 148 L114 162 Q100 170 86 162 Z" fill="#000" opacity="0.22" />

            {/* Collar / Lapel details */}
            {spec.attire === 'labcoat' && (
              <g>
                <path d="M84 170 L100 218 L116 170 Z" fill="#2A3A4A" />
                <path d="M74 170 L95 224 L82 240 L60 240 Z" fill="#E8EDF2" />
                <path d="M126 170 L105 224 L118 240 L140 240 Z" fill="#E8EDF2" />
                <rect x="122" y="205" width="16" height="4" fill={spec.accentColor} opacity="0.85" />
              </g>
            )}
            {spec.attire === 'uniform' && (
              <g>
                <path d="M85 170 L100 202 L115 170 Z" fill="#17212E" />
                <path d="M97 188 L103 188 L105 240 L95 240 Z" fill="#11161D" />
                <rect x="52" y="191" width="18" height="4" rx="1" fill={spec.accentColor} />
                <path d="M126 202 L140 202 L138 214 L128 214 Z" fill={spec.accentColor} opacity="0.9" />
              </g>
            )}
            {(spec.attire === 'suit' || spec.attire === 'blazer' || spec.attire === 'coat' || spec.attire === 'trench') && (
              spec.gender === 'female' ? (
                <g>
                  {/* Open V-neck blouse & tailored lapel for female portraits */}
                  <path d="M84 170 L100 218 L116 170 Z" fill="#EFE6D5" opacity="0.9" />
                  <path d="M88 170 L100 198 L112 170" fill="none" stroke={spec.accentColor} strokeWidth="2.5" opacity="0.7" />
                  <path d="M72 172 L96 226 L82 240" fill="none" stroke="#11161D" strokeOpacity="0.4" strokeWidth="2.6" />
                  <path d="M128 172 L104 226 L118 240" fill="none" stroke="#11161D" strokeOpacity="0.4" strokeWidth="2.6" />
                  <circle cx="100" cy="186" r="2.2" fill="#D5B883" opacity="0.9" />
                </g>
              ) : (
                <g>
                  <path d="M84 170 L100 212 L116 170 Z" fill="#EFE6D5" opacity="0.88" />
                  <path d="M97 184 L103 184 L106 240 L94 240 Z" fill={spec.accentColor} opacity="0.85" />
                  <path d="M70 172 L96 226 L80 240" fill="none" stroke="#11161D" strokeOpacity="0.45" strokeWidth="3" />
                  <path d="M130 172 L104 226 L120 240" fill="none" stroke="#11161D" strokeOpacity="0.45" strokeWidth="3" />
                </g>
              )
            )}
            {spec.attire === 'knit' && (
              <path d="M78 168 Q100 186 122 168 L120 184 Q100 200 80 184 Z" fill={spec.accentColor} opacity="0.6" />
            )}
          </g>

          {/* Animated Head & Expression Group */}
          <g
            style={{
              transform: headTransform,
              transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            {/* Ears */}
            <ellipse cx="69" cy="116" rx="5" ry="9" fill={spec.skin} />
            <ellipse cx="131" cy="116" rx="5" ry="9" fill={spec.skin} />
            {spec.earring && (
              <>
                <circle cx="68" cy="126" r="2.2" fill="#D5B883" />
                <circle cx="132" cy="126" r="2.2" fill="#D5B883" />
              </>
            )}

            {/* Face base */}
            <path d={jaw} fill={spec.skin} />
            <path d={jaw} fill={`url(#shade_${uid})`} />

            {/* Forehead & temple shadow intensity on broken / angry */}
            {(expression === 'broken' || expression === 'angry') && (
              <path
                d="M68 88 L132 88 L130 112 Q100 118 70 112 Z"
                fill="#0D1117"
                opacity={expression === 'broken' ? 0.42 : 0.22}
              />
            )}

            {/* Hair front */}
            {spec.hairStyle === 'short' && (
              <path
                d="M66 96 C66 60 134 58 134 96 L128 86 Q106 74 74 86 Z"
                fill={spec.hair}
              />
            )}
            {spec.hairStyle === 'swept' && (
              <path
                d="M65 96 C64 58 122 50 137 82 C137 90 134 96 134 96 L126 84 Q102 68 70 90 Z"
                fill={spec.hair}
              />
            )}
            {spec.hairStyle === 'buzz' && (
              <path
                d="M68 95 C68 62 132 62 132 95 L128 84 Q100 76 72 84 Z"
                fill={spec.hair}
              />
            )}
            {spec.hairStyle === 'parted' && (
              <path
                d="M65 98 C65 56 135 56 135 98 L128 88 Q112 72 96 86 Q82 76 71 92 Z"
                fill={spec.hair}
              />
            )}
            {spec.hairStyle === 'bob' && (
              <path
                d="M65 96 C66 62 134 62 135 96 L128 85 Q100 76 72 85 Z"
                fill={spec.hair}
              />
            )}
            {spec.hairStyle === 'long' && (
              <path
                d="M64 98 C64 56 136 56 136 98 L129 88 Q108 70 88 86 Q76 78 70 92 Z"
                fill={spec.hair}
              />
            )}
            {spec.hairStyle === 'bun' && (
              <path
                d="M66 98 C66 62 134 62 134 98 L127 86 Q102 78 73 86 Z"
                fill={spec.hair}
              />
            )}

            {/* Eyes */}
            <g>
              <g transform={`translate(86, 112) scale(1, ${eyeScaleY})`}>
                <ellipse cx="0" cy="0" rx="6.5" ry="4" fill="#F2ECE4" />
                <circle cx={pupilDx} cy={pupilDy} r={pupilR} fill="#14181E" />
                {spec.gender === 'female' && (
                  <path d="M-7 -1 Q0 -5.5 7 -1" fill="none" stroke="#1A1617" strokeWidth="1.6" strokeLinecap="round" />
                )}
              </g>
              <g transform={`translate(114, 112) scale(1, ${eyeScaleY})`}>
                <ellipse cx="0" cy="0" rx="6.5" ry="4" fill="#F2ECE4" />
                <circle cx={pupilDx} cy={pupilDy} r={pupilR} fill="#14181E" />
                {spec.gender === 'female' && (
                  <path d="M-7 -1 Q0 -5.5 7 -1" fill="none" stroke="#1A1617" strokeWidth="1.6" strokeLinecap="round" />
                )}
              </g>
            </g>

            {/* Eyebrows */}
            <path
              d={browPaths.l}
              fill="none"
              stroke={spec.hair}
              strokeWidth={spec.gender === 'female' ? 1.8 : 2.9}
              strokeLinecap="round"
            />
            <path
              d={browPaths.r}
              fill="none"
              stroke={spec.hair}
              strokeWidth={spec.gender === 'female' ? 1.8 : 2.9}
              strokeLinecap="round"
            />

            {/* Subtle nose bridge & mouth */}
            <path d="M100 112 L98 126 L103 128" fill="none" stroke="#8C674F" strokeWidth="1.4" opacity="0.7" />
            <path
              d={mouthPath}
              fill="none"
              stroke={spec.gender === 'female' ? '#9B4D4B' : '#6E443B'}
              strokeWidth={spec.gender === 'female' ? 2.5 : 2.1}
              strokeLinecap="round"
            />

            {/* Glasses */}
            {spec.glasses && (
              <g fill="none" stroke="#C5D0DF" strokeWidth="1.6" opacity="0.85">
                <rect x="75" y="105" width="21" height="14" rx="2" />
                <rect x="104" y="105" width="21" height="14" rx="2" />
                <line x1="96" y1="111" x2="104" y2="111" />
                <line x1="69" y1="110" x2="75" y2="110" />
                <line x1="125" y1="110" x2="131" y2="110" />
              </g>
            )}

            {/* Dynamic Sweat Drop on Nervous / Broken */}
            {(expression === 'nervous' || expression === 'broken') && (
              <path
                d="M124 98 C126 102 127 104 124 106 C121 104 122 102 124 98 Z"
                fill="#A8D1E6"
                opacity="0.9"
              />
            )}

            {/* Subtle anger tension mark */}
            {expression === 'angry' && (
              <g stroke="#D96B6B" strokeWidth="1.4" opacity="0.8">
                <line x1="96" y1="95" x2="98" y2="101" />
                <line x1="104" y1="95" x2="102" y2="101" />
              </g>
            )}
          </g>
        </svg>

        {showLabel && (
          <div className="absolute bottom-0 inset-x-0 bg-[#0F141B]/90 border-t border-[#2B3646] px-2.5 py-1 flex items-center justify-between text-[11px] font-mono-tabular">
            <span className="text-[#F4EFE6] truncate">{name}</span>
            <span className={expMeta.tone}>{expMeta.label}</span>
          </div>
        )}
      </div>
    </div>
  );
};
