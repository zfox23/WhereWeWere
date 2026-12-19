import { describe, it, expect } from 'vitest';
import { containsPhrase, jaccard, normalizeText, textMatches, textTokens } from '../../src/services/textMatch';

describe('textMatch', () => {
  it('normalizes case, accents and punctuation', () => {
    expect(normalizeText("Café  de l'Opéra!")).toBe('cafe de lopera');
    expect(textTokens('The Gym at Main St.')).toEqual(['gym', 'main', 'st']);
  });

  it('scores shared words', () => {
    expect(jaccard('Planet Fitness Gym', 'gym planet fitness')).toBe(1);
    expect(jaccard('Gym', 'Library')).toBe(0);
    expect(jaccard('', 'x')).toBe(0);
  });

  it('finds whole phrases only', () => {
    expect(containsPhrase("Dinner at Luigi's Trattoria", "Luigi's")).toBe(true);
    expect(containsPhrase('Gymnastics class', 'Gym')).toBe(false);
    expect(containsPhrase('Anything', 'ab')).toBe(false);
  });

  it('matches names written differently', () => {
    expect(textMatches("Luigi's Trattoria", "Dinner at Luigi's")).toBe(true);
    expect(textMatches('Planet Fitness Gym', 'Gym')).toBe(true);
    expect(textMatches('Whole Foods Market', 'Trader Joes')).toBe(false);
    expect(textMatches(null, 'x')).toBe(false);
  });
});
