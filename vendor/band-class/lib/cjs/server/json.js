"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractJson = extractJson;
/**
 * The JSON object in a model's reply, whatever it wrapped it in. Null when it
 * is broken or cut off: an object from inside a broken one isn't the reply.
 */
function extractJson(text) {
    const cleaned = text
        .replace(/<think>[\s\S]*?<\/think>/gi, '')
        .replace(/^[\s\S]*?<\/think>/i, '')
        .replace(/```(?:json)?/gi, '');
    for (let start = cleaned.indexOf('{'); start !== -1;) {
        let end = -1;
        let depth = 0;
        let inString = false;
        let escaped = false;
        for (let i = start; i < cleaned.length; i++) {
            const c = cleaned[i];
            if (inString) {
                if (escaped)
                    escaped = false;
                else if (c === '\\')
                    escaped = true;
                else if (c === '"')
                    inString = false;
                continue;
            }
            if (c === '"')
                inString = true;
            else if (c === '{')
                depth++;
            else if (c === '}') {
                depth--;
                if (depth === 0) {
                    end = i;
                    try {
                        const parsed = JSON.parse(cleaned.slice(start, i + 1));
                        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
                            return parsed;
                    }
                    catch {
                        /* maybe there's one after it */
                    }
                    break;
                }
            }
        }
        if (end === -1)
            return null; // never closed
        start = cleaned.indexOf('{', end + 1);
    }
    return null;
}
