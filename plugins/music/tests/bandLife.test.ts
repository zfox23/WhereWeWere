import { describe, expect, it } from 'vitest';
import { fitFacts, pickFacts, type Fact } from '../services/bandLife';
import { anchorsFromReply } from '../services/bandDraft';

const facts: Fact[] = [
  ...Array.from({ length: 20 }, (_, i) => ({ kind: 'note', text: `note ${i} ${'x'.repeat(80)}` })),
  { kind: 'trip', text: 'Lisbon' },
  { kind: 'music', text: 'Folk Duo' },
];

describe('the facts behind a student', () => {
  it('picks a variety, not just the most common kind', () => {
    expect(pickFacts(facts, 4).map((f) => f.kind)).toEqual(['note', 'trip', 'music', 'note']);
    expect(pickFacts(facts, 100)).toHaveLength(facts.length);
    expect(pickFacts([], 5)).toEqual([]);
  });

  it('trims to a short context window without losing any kind, in order', () => {
    const fit = fitFacts(facts, 500);
    expect(fit.map((f) => f.kind)).toEqual([...Array(fit.length - 2).fill('note'), 'trip', 'music']);
    expect(fit.length).toBeLessThan(8);
    expect(fitFacts(facts, 1e6)).toEqual(facts);
  });

  it('takes only facts that exist from the model, and chooses itself when it must', () => {
    expect(anchorsFromReply({ picks: [21, 21, '22', 1, 99, 0, 'x'] }, facts).map((f) => f.text)).toEqual(['Lisbon', 'Folk Duo', facts[0].text]);
    expect(anchorsFromReply({ picks: [400] }, facts)).toHaveLength(12);
    expect(anchorsFromReply(null, facts)).toHaveLength(12);
  });
});
