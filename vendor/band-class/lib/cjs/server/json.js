"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractJson = extractJson;
/** The first JSON object in a model's reply, whatever it wrapped it in. */
function extractJson(text) {
    const cleaned = text
        .replace(/<think>[\s\S]*?<\/think>/gi, '')
        .replace(/^[\s\S]*?<\/think>/i, '')
        .replace(/```(?:json)?/gi, '');
    for (let start = cleaned.indexOf('{'); start !== -1; start = cleaned.indexOf('{', start + 1)) {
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
                    try {
                        const parsed = JSON.parse(cleaned.slice(start, i + 1));
                        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
                            return parsed;
                    }
                    catch {
                        /* try the next opening brace */
                    }
                    break;
                }
            }
        }
    }
    return null;
}
