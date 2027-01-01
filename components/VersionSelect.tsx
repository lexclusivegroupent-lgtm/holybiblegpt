import React, { useId } from 'react';
import { Translation } from '../types';
import { READER_TRANSLATIONS, TRANSLATION_INFO } from '../services/bibleVersions.mjs';

interface VersionSelectProps {
  id?: string;
  value: Translation;
  onChange: (translation: Translation) => void;
  compact?: boolean;
}

const OFFERED = READER_TRANSLATIONS as Translation[];

const VersionSelect: React.FC<VersionSelectProps> = ({ id, value, onChange, compact = false }) => {
  const autoId = useId();
  const selectId = id ?? autoId;
  const selected = OFFERED.includes(value) ? value : Translation.KJV;

  return (
    <div className={compact ? 'flex items-center gap-1.5' : 'space-y-2'}>
      <label
        htmlFor={selectId}
        className={compact
          ? 'sr-only'
          : 'text-[10px] font-bold text-stone-600 uppercase tracking-widest block'}
      >
        Bible version
      </label>
      <select
        id={selectId}
        value={selected}
        onChange={(event) => onChange(event.target.value as Translation)}
        aria-label="Bible version"
        className={compact
          ? 'text-[10px] font-bold bg-stone-900 border border-white/10 rounded-lg px-2 py-1.5 focus:outline-none text-[#D4AF37] min-h-[36px]'
          : 'w-full bg-stone-950 border border-white/10 rounded-xl px-4 py-3 text-xs font-bold text-[#D4AF37] appearance-none focus:outline-none'}
      >
        {OFFERED.map((code) => (
          <option key={code} value={code}>
            {compact ? code : `${code} · ${TRANSLATION_INFO[code].name}`}
          </option>
        ))}
      </select>
    </div>
  );
};

export default VersionSelect;
