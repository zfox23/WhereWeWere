// @vitest-environment node
import { readFileSync } from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { withoutSearchConstellation } from '../../vite.toy-export.config';

const UI = path.resolve(__dirname, '../../../vendor/band-class/lib/esm/ui');

describe('the exported toys’ build', () => {
  it('has none of the Search Constellation in it, by the names its files really have', () => {
    const plugin = withoutSearchConstellation() as any;
    // The page is asked for like this, and only here.
    const toy = readFileSync(path.join(UI, 'BandToy.js'), 'utf8');
    const asked = /import\('([^']*SkyPage[^']*)'\)/.exec(toy)![1];
    const id = plugin.resolveId(asked, path.join(UI, 'BandToy.js'));
    expect(plugin.load(id)).toBe('export default () => null;');
    expect(plugin.resolveId('./StudentPage', path.join(UI, 'BandToy.js'))).toBeNull();
    // Nor is the button's name.
    const classroom = readFileSync(path.join(UI, 'ClassroomPage.js'), 'utf8');
    expect(classroom).toContain('Search Constellation');
    expect(plugin.transform(classroom, path.join(UI, 'ClassroomPage.js'))).not.toContain('Search Constellation');
  });
});
