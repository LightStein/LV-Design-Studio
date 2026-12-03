// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sampleProject } from '../../data/sampleProject';
import type { Project } from '../../types';
import PlansFromFolder from './PlansFromFolder';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root, host: HTMLDivElement;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ''; });

const lv = (id: string, name: string, kind: 'ground' | 'roof') => ({ id, name, kind, heightM: 4 });
const project: Project = {
  ...sampleProject,
  building: { buildings: [{ id: 'V', name: 'Villa', levels: [lv('G', 'Ground', 'ground'), lv('R', 'Roof', 'roof')] }], rooms: [] },
  cadPlans: [{ building: 'V', level: 'R', file: 'RF R01.dwg' }]
};
const files = ['GF R03.dwg', 'RF R02.dwg', 'Site plan.dwg'].map((file) => ({ file, path: `/arch/${file}` }));
const rowsText = () => [...document.querySelectorAll('tbody tr')].map((r) => [...r.querySelectorAll('td')].slice(1).map((c) => (c.querySelector('select') as HTMLSelectElement | null)?.selectedOptions[0].textContent ?? c.textContent));
const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.startsWith(name)) as HTMLButtonElement;

describe('Plans from a folder', () => {
  it('shows each file with its level and what applying does, and applies the ticked rows', () => {
    const onApply = vi.fn();
    act(() => root.render(<PlansFromFolder project={project} folder="/arch" files={files} onApply={onApply} onClose={() => {}} />));
    expect(rowsText()).toEqual([['GF R03.dwg', 'Ground', 'New plan'], ['RF R02.dwg', 'Roof', 'Replaces RF R01.dwg — drawn work moves'], ['Site plan.dwg', '—', 'Not used']]);
    expect(button('Apply').textContent).toBe('Apply (2)');
    act(() => (document.querySelector('[aria-label="Use RF R02.dwg"]') as HTMLInputElement).click());
    act(() => button('Apply').click());
    expect(onApply).toHaveBeenCalledWith([expect.objectContaining({ file: 'GF R03.dwg', path: '/arch/GF R03.dwg', floor: expect.objectContaining({ tag: 'G' }) })]);
  });

  it('lets a file be given another level, and cannot apply when nothing is ticked', () => {
    act(() => root.render(<PlansFromFolder project={project} folder="/arch" files={files} onApply={() => {}} onClose={() => {}} />));
    const pick = document.querySelector('[aria-label="Level of Site plan.dwg"]') as HTMLSelectElement;
    act(() => { pick.value = 'V/G/0'; pick.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(rowsText()[2]).toEqual(['Site plan.dwg', 'Ground', 'New plan']);
    for (const f of ['GF R03.dwg', 'RF R02.dwg', 'Site plan.dwg']) { const c = document.querySelector(`[aria-label="Use ${f}"]`) as HTMLInputElement; if (c.checked) act(() => c.click()); }
    expect(button('Apply').disabled).toBe(true);
  });
});
