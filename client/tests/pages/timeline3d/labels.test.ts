import { describe, expect, it } from 'vitest';
import { clearIdleLabels, disposeLabel, labelTextureCount, makeLabel } from '../../../src/pages/timeline3d/scene/labels';

describe('label textures', () => {
  it('are shared by labels with the same text and style, and kept until the last goes', () => {
    clearIdleLabels();
    const before = labelTextureCount();
    const a = makeLabel('6 PM', { height: 0.3 });
    const b = makeLabel('6 PM', { height: 0.3 });
    const c = makeLabel('6 PM', { height: 0.3, color: '#fff' });
    expect(a.material.map).toBe(b.material.map);
    expect(a.material).not.toBe(b.material);
    expect(c.material.map).not.toBe(a.material.map);
    expect(labelTextureCount()).toBe(before + 2);
    let freed = false;
    a.material.map!.addEventListener('dispose', () => (freed = true));
    disposeLabel(a);
    disposeLabel(a);
    expect(freed).toBe(false);
    disposeLabel(b);
    // Unused, but kept a while in case it comes straight back.
    expect(freed).toBe(false);
    const again = makeLabel('6 PM', { height: 0.3 });
    expect(again.material.map).toBe(b.material.map);
    disposeLabel(again);
    disposeLabel(c);
    clearIdleLabels();
    expect(freed).toBe(true);
    expect(labelTextureCount()).toBe(before);
  });
});
