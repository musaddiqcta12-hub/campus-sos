import { useI18n, type Lang } from '../lib/i18n';

const options: { value: Lang; label: string }[] = [
  { value: 'en', label: 'EN' },
  { value: 'hi', label: 'हिं' },
  { value: 'kn', label: 'ಕನ್ನಡ' },
];

export function LocaleSwitch() {
  const { lang, setLang } = useI18n();
  return (
    <div className="flex items-center rounded-lg border border-line bg-ink p-0.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => setLang(option.value)}
          className={`rounded-md px-2 py-1 text-[11px] font-bold transition ${
            lang === option.value
              ? 'bg-sos text-white'
              : 'text-muted hover:text-cream'
          }`}
          aria-pressed={lang === option.value}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
