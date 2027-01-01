/** The language of the admin. Everyone chooses their own. */
import { Languages } from 'lucide-react';
import { useId, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { I18nProvider } from 'react-aria-components';
import { Setup, useSetup, type SetupValue } from './setup.ts';
import { chooseLanguage, isLanguage, LANGUAGES, TEXTS, withRegion, type Language } from './texts.ts';

const KEY = 'lampion:language';
/** Some browsers refuse to remember anything. Then the choice only lasts until the tab closes. */
const remembered = (): string | null => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
const remember = (language: Language) => {
  try {
    localStorage.setItem(KEY, language);
  } catch {
    // Nothing is lost that matters.
  }
};

/** Until we know who it is. */
export const firstLanguage = (): Language => chooseLanguage(remembered(), navigator.languages);

/** Gives every screen its texts. Also for what comes from React Aria, for screen readers. */
export function InLanguage({ children, ...setup }: Omit<SetupValue, 't' | 'language' | 'setLanguage'> & { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(firstLanguage);
  const t = useMemo(() => withRegion(TEXTS[language], navigator.languages), [language]);
  useLayoutEffect(() => {
    document.documentElement.lang = t.locale;
    document.documentElement.dir = t.direction;
    // Firebase sends its emails in this language.
    setup.auth.languageCode = language;
    remember(language);
  }, [t, language, setup.auth]);
  return (
    <I18nProvider locale={t.locale}>
      <Setup value={{ ...setup, t, language, setLanguage }}>{children}</Setup>
    </I18nProvider>
  );
}

export function ChooseLanguage({ onChoose }: { onChoose?: (language: Language) => void }) {
  const { language, setLanguage, t } = useSetup();
  const id = useId();
  return (
    <div className="lang">
      <Languages className="ic" aria-hidden />
      <label htmlFor={id} className="hide">
        {t.language}
      </label>
      <select
        id={id}
        value={language}
        onChange={({ target: { value } }) => {
          if (!isLanguage(value)) return;
          setLanguage(value);
          onChoose?.(value);
        }}
      >
        {LANGUAGES.map((one) => (
          <option key={one} value={one} lang={one}>
            {TEXTS[one].name}
          </option>
        ))}
      </select>
    </div>
  );
}
