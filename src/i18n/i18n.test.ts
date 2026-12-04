import { afterEach, describe, expect, it } from 'vitest';
import { getLang, setLang, t, toggleLang } from './index';

afterEach(() => setLang('en'));

describe('i18n en/ru layer', () => {
  it('defaults to English in tests and falls back verbatim for unknown keys', () => {
    expect(getLang()).toBe('en');
    expect(t('SLD')).toBe('SLD');
    expect(t('Untranslated custom string')).toBe('Untranslated custom string');
  });

  it('switches cleanly between English and Russian', () => {
    toggleLang();
    expect(getLang()).toBe('ru');
    expect(t('SLD')).toBe('Однолинейная схема');
    expect(t('Load schedule')).toBe('Расчёт нагрузок');
    expect(t('Suggest cable size')).toBe('Подобрать сечение кабеля');
    expect(t('Untranslated custom string')).toBe('Untranslated custom string');
    toggleLang();
    expect(getLang()).toBe('en');
    expect(t('SLD')).toBe('SLD');
  });
});
