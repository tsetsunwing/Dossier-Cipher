import React from 'react';
import { Zap } from 'lucide-react';

interface ApBadgeProps {
  current?: number;
  max?: number;
  cost?: number;
  gain?: number;
  label?: string;
  size?: 'sm' | 'md';
  disabled?: boolean;
  className?: string;
}

/**
 * Capsule badge displaying either current AP balance (current/max)
 * or per-action AP delta (e.g. cost={1} => "AP -1", gain={1} => "AP +1").
 */
export const ApBadge: React.FC<ApBadgeProps> = ({
  current,
  max,
  cost,
  gain,
  label,
  size = 'sm',
  disabled = false,
  className = '',
}) => {
  const isBalance = typeof current === 'number';
  const low = isBalance && (current <= 4 || (typeof max === 'number' && max > 0 && current / max <= 0.15));

  let text = label ?? '';
  let toneClass = 'bg-[#1D2835] border-[#3F536C] text-[#E6E8EC]';

  if (isBalance) {
    text = typeof max === 'number' ? `AP ${current}/${max}` : `AP ${current}`;
    toneClass = low
      ? 'bg-[#311A1C] border-[#B93838] text-[#F5B4B0]'
      : 'bg-[#1F241D] border-[#9E7D45] text-[#F3D8A0]';
  } else if (typeof gain === 'number' && gain > 0) {
    text = `AP +${gain}`;
    toneClass = 'bg-[#182B21] border-[#4A8A65] text-[#9BE0B2]';
  } else if (typeof cost === 'number' && cost > 0) {
    text = `AP -${cost}`;
    toneClass = disabled
      ? 'bg-[#181F29] border-[#2C3646] text-[#6E7C90]'
      : 'bg-[#2A2319] border-[#A88246] text-[#F2D59B]';
  } else if (cost === 0) {
    text = label ?? '免費';
    toneClass = 'bg-[#16231C] border-[#3A634C] text-[#9AD1AE]';
  }

  const sizeClass =
    size === 'md'
      ? 'h-8 px-3 text-[12.5px] gap-1.5'
      : 'h-5 px-2 text-[10.5px] gap-1';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full border font-mono-tabular font-semibold whitespace-nowrap shrink-0 leading-none ${sizeClass} ${toneClass} ${className}`}
    >
      {isBalance && <Zap className={size === 'md' ? 'w-3.5 h-3.5 shrink-0' : 'w-3 h-3 shrink-0'} />}
      <span>{text}</span>
    </span>
  );
};
