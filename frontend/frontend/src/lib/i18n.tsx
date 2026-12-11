import { useEffect, useState, type ReactNode } from 'react';
import { readStorageString, writeStorageString } from './storage';
import {
  dictionaries,
  en,
  formatMessage,
  I18nContext,
  type TranslationKey,
} from './i18nContext';
import type { Language } from './types';

const LANG_STORAGE_KEY = 'margin.language';

function getInitialLang(): Language {
  const saved = readStorageString(LANG_STORAGE_KEY);
  return saved === 'ar' || saved === 'en' ? saved : 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(getInitialLang);
  const dir: 'ltr' | 'rtl' = lang === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);

  const setLang = (next: Language) => {
    setLangState(next);
    writeStorageString(LANG_STORAGE_KEY, next);
  };

  const toggleLang = () => {
    setLang(lang === 'en' ? 'ar' : 'en');
  };

  const t = (key: TranslationKey, params?: Record<string, string | number>) => {
    const template = dictionaries[lang][key] ?? en[key];
    return formatMessage(template, params);
  };

  const pick = <T extends string | undefined>(enText: T, arText?: string): T => {
    if (lang === 'ar' && arText) return arText as T;
    return enText;
  };

  return (
    <I18nContext.Provider value={{ lang, dir, setLang, toggleLang, t, pick }}>
      {children}
    </I18nContext.Provider>
  );
}
