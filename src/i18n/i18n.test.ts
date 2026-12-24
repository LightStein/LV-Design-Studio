import { afterEach, describe, expect, it } from 'vitest';
import { getLang, setLang, t, toggleLang } from './index';
import { buildFormWorkbook } from '../docs/formWorkbook';
import { sampleProject } from '../data/sampleProject';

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

  it('exports Russian Excel load-schedule & TCL workbooks when Russian is active', () => {
    setLang('ru');
    const wb = buildFormWorkbook(sampleProject);
    const names = wb.worksheets.map((ws) => ws.name);
    expect(names).toContain('СВОДКА ТП');
    const dbSheet = wb.worksheets.find((ws) => ws.name.includes('ТАБЛИЦА'));
    expect(dbSheet).toBeDefined();
    expect(String(dbSheet!.getCell(1, 1).value)).toContain('ПРОЕКТ:');
    const row2 = (dbSheet!.getRow(2).values as unknown[]).map(String).join(' ');
    expect(row2).toContain('РАСЧЁТНАЯ ТАБЛИЦА НАГРУЗОК ЩИТА');
  });
});
