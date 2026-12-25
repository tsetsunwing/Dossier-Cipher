import React from 'react';

interface CredibilityBarProps {
  value: number; // 0..10
  max?: number;
  compact?: boolean;
}

export const CredibilityBar: React.FC<CredibilityBarProps> = ({
  value,
  max = 10,
  compact = false,
}) => {
  const statusLabel =
    value === 0
      ? '調查中止'
      : value <= 3
        ? '危急'
        : value <= 6
          ? '謹慎'
          : '穩定';

  const activeColor =
    value === 0
      ? 'bg-[#B93838] border-[#B93838]'
      : value <= 3
        ? 'bg-[#C95C42] border-[#C95C42]'
        : value <= 6
          ? 'bg-[#C98A2E] border-[#C98A2E]'
          : 'bg-[#5E9A74] border-[#5E9A74]';

  const textColor =
    value === 0
      ? 'text-[#E07A7A]'
      : value <= 3
        ? 'text-[#E59277]'
        : value <= 6
          ? 'text-[#E5B466]'
          : 'text-[#8CC6A0]';

  return (
    <div className="flex items-center gap-2 font-mono-tabular whitespace-nowrap">
      <span className="text-[11px] text-[#9AA8BA]">公信力</span>
      <div
        className="flex items-center gap-0.5"
        role="meter"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-label="公信力"
      >
        {Array.from({ length: max }).map((_, idx) => (
          <span
            key={idx}
            className={`w-2 h-2.5 border transition-colors duration-150 ${
              idx < value ? activeColor : 'bg-[#121821] border-[#314054]'
            }`}
          />
        ))}
      </div>
      <span className={`text-[11.5px] ${textColor}`}>
        {value}/{max}
        {!compact && <span className="ml-1.5 text-[#9AA8BA]">· {statusLabel}</span>}
      </span>
    </div>
  );
};
