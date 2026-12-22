/**
 * The JSON object in a model's reply, whatever it wrapped it in. Null when it
 * is broken or cut off: an object from inside a broken one isn't the reply.
 */
export declare function extractJson(text: string): unknown | null;
