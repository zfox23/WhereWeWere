import { describe, it, expect } from 'vitest';
import { stampOf } from '../../src/services/lifeData';

describe('lifeData stampOf', () => {
  it('stamps in the row zone', () => {
    expect(stampOf('2026-12-02T19:30:00Z', 'America/New_York')).toBe('Wed 2026-12-02 14:30');
    expect(stampOf('2026-12-02T19:30:00Z', null)).toBe('Wed 2026-12-02 19:30');
    expect(stampOf('2026-12-02T19:30:00Z', 'Bad/Zone')).toBe('Wed 2026-12-02 19:30');
  });
});
