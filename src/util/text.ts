/** Text and locale helpers shared by CAD/PDF exports and numeric inputs. */

const CYRILLIC_MAP: Record<string, string> = {
  А: 'A', Б: 'B', В: 'V', Г: 'G', Д: 'D', Е: 'E', Ё: 'Yo', Ж: 'Zh', З: 'Z', И: 'I', Й: 'Y',
  К: 'K', Л: 'L', М: 'M', Н: 'N', О: 'O', П: 'P', Р: 'R', С: 'S', Т: 'T', У: 'U', Ф: 'F',
  Х: 'Kh', Ц: 'Ts', Ч: 'Ch', Ш: 'Sh', Щ: 'Shch', Ъ: '', Ы: 'Y', Ь: '', Э: 'E', Ю: 'Yu', Я: 'Ya',
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
  х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
  '№': 'No.'
};

/** Transliterates Russian Cyrillic letters to ASCII Latin for WinAnsi PDF stamps and ASCII-only DXF block names. */
export function transliterateCyrillic(s: string): string {
  return s.replace(/[А-Яа-яЁё№]/g, (ch) => CYRILLIC_MAP[ch] ?? ch);
}

/** Parses numbers written with either English grouping ("2,500", "12,50,000") or
 * European/Russian decimal commas ("0,85", "0,193", "1,5", "1 500,5"). */
export function parseLocaleNumber(v: unknown): number | undefined {
  if (v === '' || v === null || v === undefined) return undefined;
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  const t = String(v).trim().replace(/[−–]/g, '-').replace(/[\s\u00A0\u202F]+/g, '');
  if (t === '') return undefined;
  const commas = (t.match(/,/g) ?? []).length;
  // Multiple commas ("12,50,000") or a non-zero leading group followed by 3 digits ("2,500") are thousands separators.
  // Leading "0," ("0,85", "0,193") or non-3-digit tails ("1,5", "7,41") are decimal commas.
  const s = commas > 1 || /^-?[1-9]\d*,\d{3}(\.|$)/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}
