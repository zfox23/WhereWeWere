"use strict";
/** Which way a character's mood words lean: how they hold themselves. */
Object.defineProperty(exports, "__esModule", { value: true });
exports.poseOf = poseOf;
const BRIGHT = /happ|joy|excit|euphor|giddy|play|energ|bold|confid|free|wild|hope|carefree|ecsta|upbeat|alive|elat|thrill|proud|fierce|loud|party|restless|buzz/;
const LOW = /sad|melanch|wistful|lonel|heartbr|blue|tired|griev|anxi|lost|numb|homesick|nostalg|weary|bitter|angst|ache|gloom|moody|broken|heavy|drift/;
/** Which way the moods lean, weighted by strength. */
function poseOf(moods) {
    let bright = 0;
    let low = 0;
    let calm = 0;
    for (const [word, n] of moods) {
        if (BRIGHT.test(word))
            bright += n;
        else if (LOW.test(word))
            low += n;
        else
            calm += n * 0.8;
    }
    if (bright > low && bright > calm)
        return 'bright';
    if (low > bright && low >= calm)
        return 'low';
    return 'calm';
}
