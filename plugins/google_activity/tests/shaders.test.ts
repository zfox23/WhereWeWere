/**
 * The Flights globe's shaders can't be compiled here (no WebGL), but a word
 * GLSL reserves fails compilation in the browser and three.js then draws
 * nothing for that material, silently. Catch those words in the source.
 */

import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

// Reserved for future use in GLSL ES 1.00 and 3.00 (WebGL 1 and 2), and
// keywords of 3.00 that 1.00 shaders can't use as names.
const RESERVED = new Set(
  `asm class union enum typedef template this packed goto inline noinline volatile public static extern external
   interface long short double half fixed unsigned superp input output hvec2 hvec3 hvec4 dvec2 dvec3 dvec4 fvec2
   fvec3 fvec4 sampler3DRect filter image1D image2D image3D imageCube iimage1D iimage2D iimage3D iimageCube uimage1D
   uimage2D uimage3D uimageCube image1DArray image2DArray iimage1DArray iimage2DArray uimage1DArray uimage2DArray
   imageBuffer iimageBuffer uimageBuffer sampler1D sampler1DShadow sampler1DArray sampler1DArrayShadow isampler1D
   isampler1DArray usampler1D usampler1DArray sampler2DRect sampler2DRectShadow isampler2DRect usampler2DRect
   samplerBuffer isamplerBuffer usamplerBuffer sampler2DMS isampler2DMS usampler2DMS sampler2DMSArray
   isampler2DMSArray usampler2DMSArray sizeof cast namespace using resource noperspective patch sample subroutine
   common partition active coherent restrict readonly writeonly atomic_uint flat smooth centroid layout in out
   inout lowp mediump highp precision invariant switch case default`.split(/\s+/),
);
// Keywords used as keywords (not names) in these shaders.
const USED_AS_KEYWORDS = new Set(['in', 'out', 'inout', 'lowp', 'mediump', 'highp', 'precision', 'flat', 'smooth', 'invariant']);

function shaders(): { at: number; source: string }[] {
  const file = fs.readFileSync(path.join(__dirname, '../ui/flights/globe.ts'), 'utf8');
  const out: { at: number; source: string }[] = [];
  const re = /\/\* glsl \*\/ `([\s\S]*?)`/g;
  for (let m = re.exec(file); m; m = re.exec(file)) out.push({ at: file.slice(0, m.index).split('\n').length, source: m[1] });
  return out;
}

describe('Flights globe shaders', () => {
  it('has shaders to check', () => {
    expect(shaders().length).toBeGreaterThanOrEqual(8);
  });

  it('names nothing with a word GLSL reserves', () => {
    const problems: string[] = [];
    for (const { at, source } of shaders()) {
      const code = source.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
      // Declarations: "<type> name" and parameters.
      const decl = /\b(?:float|int|bool|vec[234]|ivec[234]|bvec[234]|mat[234]|sampler2D|samplerCube)\s+([A-Za-z_]\w*)/g;
      for (let m = decl.exec(code); m; m = decl.exec(code)) {
        if (RESERVED.has(m[1]) && !USED_AS_KEYWORDS.has(m[1])) problems.push(`globe.ts:${at}: ${m[1]}`);
      }
      // Any other use of a reserved word that isn't one of the keywords we use.
      for (const word of code.match(/\b[A-Za-z_]\w*\b/g) ?? []) {
        if (RESERVED.has(word) && !USED_AS_KEYWORDS.has(word)) problems.push(`globe.ts:${at}: ${word}`);
      }
    }
    expect([...new Set(problems)]).toEqual([]);
  });
});
