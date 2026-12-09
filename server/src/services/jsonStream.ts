/**
 * Read the items of a huge JSON document one at a time, without holding the
 * whole document in memory: a Google location export's Records.json can be
 * gigabytes. Yields each object element of
 *
 *   - a top-level array (`[ {...}, {...} ]`), and
 *   - the arrays under the chosen keys of a top-level object
 *     (`{ "locations": [ {...}, ... ], ... }`).
 *
 * Only those elements are parsed (with JSON.parse, one at a time); everything
 * else is skipped by a small scanner that tracks nesting and strings. Elements
 * that aren't objects are skipped; objects that don't parse (or are too large)
 * are skipped and counted in `stats.invalid`.
 */

import { StringDecoder } from 'string_decoder';

/** One element larger than this is skipped (as invalid) rather than buffered. */
export const MAX_ITEM_CHARS = 32 * 1024 * 1024;

export interface JsonStreamItem {
  /** The key of the array it came from; null for a top-level array. */
  key: string | null;
  value: Record<string, unknown>;
}

export interface JsonStreamStats {
  /** Elements skipped because they didn't parse or were too large. */
  invalid: number;
}

/**
 * Items of `source` (a stream or any async iterable of Buffers/strings), in
 * document order. `stats` (when given) collects what was skipped.
 */
export async function* jsonArrayItems(
  source: AsyncIterable<Buffer | string>,
  keys: ReadonlySet<string>,
  stats: JsonStreamStats = { invalid: 0 },
): AsyncGenerator<JsonStreamItem> {
  const decoder = new StringDecoder('utf8');
  // Scanner state, carried across chunks.
  let depth = 0;
  let inString = false;
  let escape = false;
  let started = false;
  let topIsArray = false;
  /** Depth (after its '{') of the element being captured; 0 when none. */
  let captureDepth = 0;
  let captureKey: string | null = null;
  let pieces: string[] = [];
  let pieceChars = 0;
  let oversize = false;
  /** The array (by depth after its '[') whose object elements are wanted, and its key. */
  let arrayDepth = 0;
  let arrayKey: string | null = null;
  /** The last string read directly inside the top-level object (a key, once ':' follows). */
  let lastString = '';
  let collectingKey = false;
  let keyBuf = '';

  for await (const chunk of source) {
    let text = typeof chunk === 'string' ? chunk : decoder.write(chunk);
    if (!started) text = text.replace(/^﻿/, '');
    const out: JsonStreamItem[] = [];
    let captureStart = captureDepth > 0 ? 0 : -1;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      if (inString) {
        if (escape) escape = false;
        else if (c === 92 /* \ */) escape = true;
        else if (c === 34 /* " */) {
          inString = false;
          if (collectingKey) {
            lastString = keyBuf;
            collectingKey = false;
          }
        } else if (collectingKey && keyBuf.length < 200) keyBuf += text[i];
        continue;
      }
      if (c === 34) {
        inString = true;
        // A string directly inside the top-level object may be a key.
        if (!topIsArray && depth === 1 && captureDepth === 0) {
          collectingKey = true;
          keyBuf = '';
        }
        continue;
      }
      if (c === 123 /* { */ || c === 91 /* [ */) {
        if (!started) {
          started = true;
          topIsArray = c === 91;
          if (topIsArray) {
            arrayDepth = 1;
            arrayKey = null;
          }
        }
        depth++;
        if (c === 91 && !topIsArray && depth === 2 && captureDepth === 0) {
          // An array value of the top-level object: wanted when its key is.
          if (keys.has(lastString)) {
            arrayDepth = 2;
            arrayKey = lastString;
          }
        } else if (c === 123 && captureDepth === 0 && arrayDepth > 0 && depth === arrayDepth + 1) {
          captureDepth = depth;
          captureKey = arrayKey;
          captureStart = i;
          pieces = [];
          pieceChars = 0;
          oversize = false;
        }
        continue;
      }
      if (c === 125 /* } */ || c === 93 /* ] */) {
        if (captureDepth > 0 && c === 125 && depth === captureDepth) {
          const tail = text.slice(captureStart, i + 1);
          if (!oversize && pieceChars + tail.length <= MAX_ITEM_CHARS) {
            pieces.push(tail);
            try {
              const value = JSON.parse(pieces.length === 1 ? pieces[0] : pieces.join(''));
              if (value && typeof value === 'object' && !Array.isArray(value)) out.push({ key: captureKey, value });
              else stats.invalid++;
            } catch {
              stats.invalid++;
            }
          } else {
            stats.invalid++;
          }
          pieces = [];
          pieceChars = 0;
          captureDepth = 0;
          captureStart = -1;
        }
        if (c === 93 && depth === arrayDepth) {
          arrayDepth = 0;
          arrayKey = null;
        }
        depth--;
        continue;
      }
    }
    // Carry the unfinished element over to the next chunk.
    if (captureDepth > 0 && captureStart >= 0) {
      const piece = text.slice(captureStart);
      if (!oversize && pieceChars + piece.length <= MAX_ITEM_CHARS) {
        pieces.push(piece);
        pieceChars += piece.length;
      } else {
        oversize = true;
        pieces = [];
      }
    }
    for (const item of out) yield item;
  }
}
