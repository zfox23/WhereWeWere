/**
 * Band Class — hearing a song's beat from its 30-second preview (pure: no
 * browser APIs, so it runs in a worker and in tests).
 *
 * 1. Onset strength: spectral flux of a log-mel spectrogram (how much louder
 *    each band got since the last frame), which catches strums and hats as
 *    well as kicks.
 * 2. Tempo: the onsets' autocorrelation (strong at the beat period and its
 *    multiples; summed over the first four) times their Fourier tempogram
 *    (strong at the beat frequency and its multiples): only the true tempo is
 *    strong in both, which rules out the 2/3 and 4/3 mistakes either one makes
 *    alone. A lean toward ~120 BPM, falling away past ~185 (which people tap
 *    at half), settles half or double.
 * 3. Beats: dynamic programming (Ellis 2007) for the beat times that land on
 *    the most onsets while keeping close to that tempo, so a band that drifts
 *    is followed. Here low, middle and high frequencies count alike, so a
 *    house track's off-beat hats (many bands) don't outvote its kick (few).
 *    Beats that are regular to within a frame or so are made exactly regular.
 *
 * Tuned on 59 Apple previews of well-known songs and checked on 40 more:
 * 92 of 99 at the published tempo (librosa: 84), 97 at it or half/double;
 * beats land on the kick drum more often than librosa's. How closely it keeps
 * to the tempo (TIGHT) was then chosen on about 400 steady previews from a
 * real library, against a neural beat tracker's beats: 231 right (from 225 at
 * 100), and 28 that slip off the beat part way (from 43), though 35 are on the
 * off-beat throughout (from 25). The other known fault is songs heard at double
 * time (56). Moving the beats to wherever the kick is stronger didn't help.
 */
// --- the spectrum -----------------------------------------------------------------
/** In-place radix-2 FFT of (re, im); n a power of two. */
function fft(re, im, cos, sin, rev) {
    const n = re.length;
    for (let i = 0; i < n; i++) {
        const j = rev[i];
        if (j > i) {
            let t = re[i];
            re[i] = re[j];
            re[j] = t;
            t = im[i];
            im[i] = im[j];
            im[j] = t;
        }
    }
    for (let size = 2; size <= n; size <<= 1) {
        const half = size >> 1;
        const step = n / size;
        for (let start = 0; start < n; start += size) {
            for (let k = 0; k < half; k++) {
                const c = cos[k * step];
                const s = sin[k * step];
                const a = start + k;
                const b = a + half;
                const tr = re[b] * c + im[b] * s;
                const ti = im[b] * c - re[b] * s;
                re[b] = re[a] - tr;
                im[b] = im[a] - ti;
                re[a] += tr;
                im[a] += ti;
            }
        }
    }
}
const hzToMel = (f) => 2595 * Math.log10(1 + f / 700);
const melToHz = (m) => 700 * (10 ** (m / 2595) - 1);
/** Triangular mel filters over FFT bins: [first bin, weights] per band. */
function melBank(bands, nfft, sampleRate, fmin, fmax) {
    const lo = hzToMel(fmin);
    const hi = hzToMel(fmax);
    const edges = Array.from({ length: bands + 2 }, (_, i) => melToHz(lo + ((hi - lo) * i) / (bands + 1)));
    const binHz = sampleRate / nfft;
    const out = [];
    for (let b = 0; b < bands; b++) {
        const [l, c, r] = [edges[b], edges[b + 1], edges[b + 2]];
        const first = Math.max(1, Math.floor(l / binHz));
        const last = Math.min(nfft / 2, Math.ceil(r / binHz));
        const w = new Float64Array(Math.max(1, last - first + 1));
        for (let k = first; k <= last; k++) {
            const f = k * binHz;
            w[k - first] = Math.max(0, Math.min((f - l) / (c - l), (r - f) / (r - c)));
        }
        out.push([first, w]);
    }
    return out;
}
/** Onset strength: mean rise of the log-mel bands, one frame per `hop` samples (frame t is centred on sample t·hop). */
export function onsetStrength(samples, sampleRate) {
    let nfft = 1;
    while (nfft < sampleRate * 0.046)
        nfft <<= 1;
    const hop = nfft / 4;
    const frames = Math.floor(samples.length / hop) + 1;
    const bits = Math.log2(nfft);
    const rev = new Uint32Array(nfft);
    for (let i = 0; i < nfft; i++) {
        let r = 0;
        for (let b = 0; b < bits; b++)
            r |= ((i >> b) & 1) << (bits - 1 - b);
        rev[i] = r;
    }
    const cos = new Float64Array(nfft / 2);
    const sin = new Float64Array(nfft / 2);
    for (let k = 0; k < nfft / 2; k++) {
        cos[k] = Math.cos((2 * Math.PI * k) / nfft);
        sin[k] = Math.sin((2 * Math.PI * k) / nfft);
    }
    const win = new Float64Array(nfft);
    for (let i = 0; i < nfft; i++)
        win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / nfft);
    const BANDS = 64;
    const bank = melBank(BANDS, nfft, sampleRate, 30, Math.min(11000, sampleRate / 2));
    const mel = new Float64Array(frames * BANDS);
    const re = new Float64Array(nfft);
    const im = new Float64Array(nfft);
    let top = -Infinity;
    for (let t = 0; t < frames; t++) {
        const start = t * hop - nfft / 2;
        for (let i = 0; i < nfft; i++) {
            const j = start + i;
            re[i] = j >= 0 && j < samples.length ? samples[j] * win[i] : 0;
            im[i] = 0;
        }
        fft(re, im, cos, sin, rev);
        for (let b = 0; b < BANDS; b++) {
            const [first, w] = bank[b];
            let e = 0;
            for (let k = 0; k < w.length; k++) {
                const bin = first + k;
                e += w[k] * (re[bin] * re[bin] + im[bin] * im[bin]);
            }
            const db = 10 * Math.log10(Math.max(e, 1e-10));
            mel[t * BANDS + b] = db;
            if (db > top)
                top = db;
        }
    }
    // Quieter than 80 dB under the loudest counts as silence.
    for (let i = 0; i < mel.length; i++)
        mel[i] = Math.max(mel[i], top - 80);
    // Which region each band's centre falls in: 0 low (< 200 Hz: kicks, bass),
    // 1 middle (snares, voices, chords), 2 high (> 2.5 kHz: hats, cymbals).
    const lo = hzToMel(30);
    const hi = hzToMel(Math.min(11000, sampleRate / 2));
    const region = Array.from({ length: BANDS }, (_, b) => {
        const f = melToHz(lo + ((hi - lo) * (b + 1)) / (BANDS + 1));
        return f < 200 ? 0 : f < 2500 ? 1 : 2;
    });
    const count = [0, 0, 0];
    for (const r of region)
        count[r]++;
    const regions = count.filter((c) => c > 0).length;
    const env = new Float64Array(frames);
    const beatEnv = new Float64Array(frames);
    const part = [0, 0, 0];
    for (let t = 1; t < frames; t++) {
        let s = 0;
        part[0] = part[1] = part[2] = 0;
        for (let b = 0; b < BANDS; b++) {
            const rise = Math.max(0, mel[t * BANDS + b] - mel[(t - 1) * BANDS + b]);
            s += rise;
            part[region[b]] += rise;
        }
        env[t] = s / BANDS;
        let w = 0;
        for (let r = 0; r < 3; r++)
            if (count[r])
                w += part[r] / count[r];
        beatEnv[t] = w / regions;
    }
    return { env, beatEnv, fps: sampleRate / hop };
}
// --- the tempo --------------------------------------------------------------------
const MIN_BPM = 50;
const MAX_BPM = 220;
/** How much the autocorrelation counts against the Fourier tempogram. */
const ACF_WEIGHT = 0.8;
/** Linear interpolation into `a` at fractional index `x` (0 past the end). */
function at(a, x) {
    const i = Math.floor(x);
    if (i < 0 || i + 1 >= a.length)
        return 0;
    const f = x - i;
    return a[i] * (1 - f) + a[i + 1] * f;
}
/** How likely each tempo is from the onsets alone (bpm → score), on a grid of `step` BPM. */
export function tempoScores({ env, fps }, step = 0.5) {
    const n = env.length;
    let mean = 0;
    for (let t = 0; t < n; t++)
        mean += env[t];
    mean /= n;
    const x = new Float64Array(n);
    for (let t = 0; t < n; t++)
        x[t] = env[t] - mean;
    // Autocorrelation, normalised (and unbiased: long lags have fewer pairs).
    const maxLag = Math.ceil((60 * fps * 4) / MIN_BPM) + 2;
    const ac = new Float64Array(Math.min(maxLag, n - 1));
    for (let lag = 0; lag < ac.length; lag++) {
        let s = 0;
        for (let t = lag; t < n; t++)
            s += x[t] * x[t - lag];
        ac[lag] = s / (n - lag);
    }
    const ac0 = ac[0] || 1;
    for (let lag = 0; lag < ac.length; lag++)
        ac[lag] = Math.max(0, ac[lag] / ac0);
    // Hann-windowed onsets for the Fourier tempogram.
    const xw = new Float64Array(n);
    for (let t = 0; t < n; t++)
        xw[t] = x[t] * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / (n - 1)));
    const out = [];
    let ftMax = 0;
    const ft = [];
    for (let bpm = MIN_BPM; bpm <= MAX_BPM; bpm += step) {
        const w = (2 * Math.PI * bpm) / 60 / fps;
        let a = 0;
        let b = 0;
        // A rotating phasor (re-anchored now and then against drift).
        let c = 1;
        let s = 0;
        const cw = Math.cos(w);
        const sw = Math.sin(w);
        for (let t = 0; t < n; t++) {
            if ((t & 255) === 0) {
                c = Math.cos(w * t);
                s = Math.sin(w * t);
            }
            a += xw[t] * c;
            b -= xw[t] * s;
            const c2 = c * cw - s * sw;
            s = s * cw + c * sw;
            c = c2;
        }
        const mag = Math.hypot(a, b);
        ft.push(mag);
        if (mag > ftMax)
            ftMax = mag;
    }
    let i = 0;
    for (let bpm = MIN_BPM; bpm <= MAX_BPM; bpm += step, i++) {
        const lag = (60 * fps) / bpm;
        // A true beat period repeats at two, three and four beats too.
        const acf = (at(ac, lag) + at(ac, 2 * lag) + at(ac, 3 * lag) + at(ac, 4 * lag)) / 4;
        const four = ft[i] / (ftMax || 1);
        out.push({ bpm, score: acf ** ACF_WEIGHT * four ** (1 - ACF_WEIGHT) });
    }
    return out;
}
/** A lean toward the tempos people tap: log-normal around 120 BPM, falling away past ~185 (tapped at half). */
const prior = (bpm) => Math.exp(-0.5 * Math.log2(bpm / 120) ** 2) / (1 + Math.exp((bpm - 185) / 4));
/** The likeliest tempo, and how strongly the onsets repeat at it (its score before the lean, 0..1). */
export function estimateTempo(onsets) {
    let best = null;
    for (const s of tempoScores(onsets)) {
        const v = s.score * prior(s.bpm);
        if (!best || v > best.v)
            best = { bpm: s.bpm, strength: s.score, v };
    }
    return best && best.v > 0 ? { bpm: best.bpm, strength: best.strength } : null;
}
// --- the beats --------------------------------------------------------------------
/** How closely beats keep to the tempo: looser and they slip onto the off-beat in a breakdown, tighter and they miss a band that drifts. */
const TIGHT = 400;
/** Beat frames: the path through the onsets that lands on the most of them at about `period` frames apart. */
export function trackBeats(env, period, tightness = TIGHT) {
    const n = env.length;
    // Normalise, and smooth with a Gaussian a fraction of a beat wide.
    let sd = 0;
    let mean = 0;
    for (let t = 0; t < n; t++)
        mean += env[t];
    mean /= n;
    for (let t = 0; t < n; t++)
        sd += (env[t] - mean) ** 2;
    sd = Math.sqrt(sd / n) || 1;
    const half = Math.round(period);
    const kernel = new Float64Array(2 * half + 1);
    for (let k = -half; k <= half; k++)
        kernel[k + half] = Math.exp(-0.5 * ((k * 32) / period) ** 2);
    const local = new Float64Array(n);
    for (let t = 0; t < n; t++) {
        let s = 0;
        for (let k = -half; k <= half; k++) {
            const j = t + k;
            if (j >= 0 && j < n)
                s += (env[j] / sd) * kernel[k + half];
        }
        local[t] = s;
    }
    const score = new Float64Array(n);
    const back = new Int32Array(n).fill(-1);
    const lo = Math.round(period / 2);
    const hi = Math.round(period * 2);
    let firstBeat = true;
    let seen = 0;
    for (let t = 0; t < n; t++) {
        seen = Math.max(seen, local[t]);
        let best = -Infinity;
        let arg = -1;
        for (let d = lo; d <= hi; d++) {
            const j = t - d;
            if (j < 0)
                break;
            const v = score[j] - tightness * Math.log(d / period) ** 2;
            if (v > best) {
                best = v;
                arg = j;
            }
        }
        score[t] = local[t] + (arg >= 0 ? best : 0);
        // Until the first real onset, don't chain from nothing.
        if (firstBeat && local[t] < 0.01 * seen) {
            back[t] = -1;
            score[t] = local[t];
        }
        else {
            firstBeat = false;
            back[t] = arg;
        }
    }
    // End on the last strong-enough peak of the cumulative score.
    const peaks = [];
    for (let t = 1; t < n - 1; t++)
        if (score[t] > score[t - 1] && score[t] >= score[t + 1])
            peaks.push(t);
    if (peaks.length === 0)
        return [];
    const sorted = peaks.map((t) => score[t]).sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    let end = peaks[peaks.length - 1];
    for (let i = peaks.length - 1; i >= 0; i--) {
        if (score[peaks[i]] >= 0.5 * median) {
            end = peaks[i];
            break;
        }
    }
    const beats = [];
    for (let t = end; t >= 0; t = back[t])
        beats.push(t);
    beats.reverse();
    // Drop weak beats at either end (fade-ins and fade-outs).
    let rms = 0;
    for (const b of beats)
        rms += local[b] ** 2;
    rms = Math.sqrt(rms / Math.max(1, beats.length));
    let a = 0;
    let z = beats.length;
    while (a < z && local[beats[a]] < 0.5 * rms)
        a++;
    while (z > a && local[beats[z - 1]] < 0.5 * rms)
        z--;
    return beats.slice(a, z);
}
/**
 * Log-spectral flux rises as an onset enters the edge of the analysis window,
 * ahead of when it's heard: half a window plus the frame difference (as
 * librosa compensates), and half a frame more, measured against librosa's
 * beats and the kick drum on real songs.
 */
const LATE_FRAMES = 3.5;
/** Below these there's no steady beat to dance to (ambient, rubato piano): every song with a beat scored well above. */
const MIN_STRENGTH = 0.1;
const MIN_CLARITY = 2.2;
/** Beats this near to perfectly regular (s, RMS) are, but for the size of a frame: most music's made with a click. */
const REGULAR = 0.014;
/** Beat times without the jitter of whole frames, when they're as good as regular; otherwise as they were. */
export function evened(beats) {
    const n = beats.length;
    const mx = (n - 1) / 2;
    const my = beats.reduce((a, b) => a + b, 0) / n;
    let xy = 0;
    let xx = 0;
    beats.forEach((y, x) => {
        xy += (x - mx) * (y - my);
        xx += (x - mx) ** 2;
    });
    const line = beats.map((_, x) => my + (xy / (xx || 1)) * (x - mx));
    const off = Math.sqrt(beats.reduce((a, y, x) => a + (y - line[x]) ** 2, 0) / n);
    return off < REGULAR ? line : beats;
}
/** Tempo and beat times of mono `samples` at `sampleRate` (null: too short, or no steady beat). */
export function analyseBeats(samples, sampleRate) {
    if (samples.length < sampleRate * 4)
        return null;
    const onsets = onsetStrength(samples, sampleRate);
    let energy = 0;
    for (const v of onsets.env)
        energy += v;
    if (energy / onsets.env.length < 1e-3)
        return null;
    const tempo = estimateTempo(onsets);
    if (!tempo || tempo.strength < MIN_STRENGTH)
        return null;
    const frames = trackBeats(onsets.beatEnv, (60 * onsets.fps) / tempo.bpm);
    if (frames.length < 4)
        return null;
    // Clarity: how much stronger the onsets are on the beats than on average.
    const be = onsets.beatEnv;
    let all = 0;
    for (const v of be)
        all += v;
    all /= be.length;
    let on = 0;
    for (const f of frames)
        on += Math.max(be[f - 1] ?? 0, be[f], be[f + 1] ?? 0);
    on /= frames.length;
    if (on < MIN_CLARITY * all)
        return null;
    return { bpm: tempo.bpm, beats: evened(frames.map((f) => (f + LATE_FRAMES) / onsets.fps)).map((s) => Math.round(s * 1000) / 1000) };
}
/** Where `seconds` into the preview falls in the beat: whole beats since the first, and the fraction through the next. */
export function beatPhase(grid, seconds) {
    const b = grid.beats;
    const period = 60 / grid.bpm;
    const last = b.length - 1;
    if (last < 1)
        return (seconds - (b[0] ?? 0)) / period;
    if (seconds <= b[0])
        return (seconds - b[0]) / period;
    if (seconds >= b[last])
        return last + (seconds - b[last]) / period;
    let lo = 0;
    let hi = last;
    while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (b[mid] <= seconds)
            lo = mid;
        else
            hi = mid;
    }
    return lo + (seconds - b[lo]) / (b[lo + 1] - b[lo]);
}
