import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Language, translate, TranslationKey } from '../i18n/translations';

const LANG_STORAGE_KEY = '@cgseva_provider_lang';

interface I18nContextValue {
  lang: Language;
  setLanguage: (lang: Language) => Promise<void>;
  toggleLanguage: () => Promise<void>;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<Language>('en');

  useEffect(() => {
    AsyncStorage.getItem(LANG_STORAGE_KEY)
      .then((stored) => {
        if (stored === 'en' || stored === 'hi') {
          setLang(stored);
        }
      })
      .catch(() => {
        // Fallback to 'en'
      });
  }, []);

  const setLanguage = useCallback(async (nextLang: Language) => {
    setLang(nextLang);
    try {
      await AsyncStorage.setItem(LANG_STORAGE_KEY, nextLang);
    } catch {
      // Ignore persistence error
    }
  }, []);

  const toggleLanguage = useCallback(async () => {
    const nextLang: Language = lang === 'en' ? 'hi' : 'en';
    await setLanguage(nextLang);
  }, [lang, setLanguage]);

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) =>
      translate(lang, key, params),
    [lang]
  );

  return (
    <I18nContext.Provider value={{ lang, setLanguage, toggleLanguage, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return ctx;
}
