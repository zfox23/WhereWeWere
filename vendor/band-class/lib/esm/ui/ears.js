/**
 * Band Camp — where a sound is, for two ears. It gets to the further ear a
 * little later, and duller for the head being in the way, and is softer from
 * further off: through headphones it's out there, not in one's head.
 *
 * (Browsers have this built in, as an HRTF panner; but that swaps one recorded
 * pair of ears for another as things move, and crackles when they go by close.
 * Here everything glides.)
 */
/** Half the way round a head, as sound goes (s for each radian). */
const HEAD_S = 0.0875 / 343;
/** Every sound waits this long, so that the nearer ear can be early (s). */
const WAIT = 0.001;
/** From about here up, a head throws a shadow (Hz). */
const SHADOW_HZ = 1_500;
/** How it reaches each ear, left and right. */
export function atEars([x, , z]) {
    const round = Math.atan2(x, Math.max(0.01, -z));
    const early = (HEAD_S * (round + Math.sin(round))) / 2;
    const ear = (side) => {
        const s = Math.sin(round) * side;
        return { delay: WAIT - early * side, shade: s > 0 ? 3 * s : 13 * s, gain: 10 ** ((2 * s) / 20) };
    };
    return [ear(-1), ear(1)];
}
/** How loud it is from here: all there is up to `near` m, and falling away after that, `falls` fast. */
export const fromFar = ([x, y, z], near, falls) => near / (near + falls * (Math.max(near, Math.hypot(x, y, z)) - near));
/** A sound with a place: connect it to `input`. */
export class Placed {
    ctx;
    near;
    falls;
    input;
    out;
    sides;
    put = false;
    /** `near`, `falls`: see `fromFar`. */
    constructor(ctx, to, near, falls = 1) {
        this.ctx = ctx;
        this.near = near;
        this.falls = falls;
        this.input = new GainNode(ctx, { gain: 0, channelCount: 1, channelCountMode: 'explicit' });
        this.out = new ChannelMergerNode(ctx, { numberOfInputs: 2 });
        this.sides = [0, 1].map((i) => {
            const side = { delay: new DelayNode(ctx, { maxDelayTime: 0.01, delayTime: WAIT }), shade: new BiquadFilterNode(ctx, { type: 'highshelf', frequency: SHADOW_HZ, gain: 0 }), gain: new GainNode(ctx, { gain: 1 }) };
            this.input.connect(side.delay).connect(side.shade).connect(side.gain).connect(this.out, 0, i);
            return side;
        });
        this.out.connect(to);
    }
    /** It's here now: at once the first time, then gliding there (`glide`: s). */
    at(p, glide = 0.12) {
        const t = this.ctx.currentTime;
        const go = (a, v) => void (this.put ? a.setTargetAtTime(v, t, glide) : a.setValueAtTime(v, t));
        go(this.input.gain, fromFar(p, this.near, this.falls));
        atEars(p).forEach((e, i) => {
            go(this.sides[i].delay.delayTime, e.delay);
            go(this.sides[i].shade.gain, e.shade);
            go(this.sides[i].gain.gain, e.gain);
        });
        this.put = true;
    }
    end() {
        this.out.disconnect();
    }
}
