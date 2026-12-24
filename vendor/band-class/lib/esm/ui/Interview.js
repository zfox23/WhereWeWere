import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — being interviewed by a student: they hold up things from the
 * era, one at a time, with three wrong ideas about each; you tap one, or set
 * them straight in your own words, or both. At the end you look over what you
 * wrote, and it's taped in the margin. It fills the page's panel, so the
 * student is there in their room, and jumps when an idea is tapped.
 *
 * Answers are kept as you go: leave, and carry on later.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Pause, Play, X } from 'lucide-react';
import { bandApi } from './api';
import { Handwriting, Taped } from './Margin';
import { AMBER, STORY } from './theme';
const MAIN = 'rounded-full px-5 py-2.5 text-sm font-semibold text-stone-900 disabled:opacity-50';
const QUIET = 'rounded-full px-3 py-2 text-xs text-stone-400 hover:text-stone-100 disabled:opacity-50';
/** What they say. */
function Says({ children, small = false }) {
    return (_jsx("div", { className: `rounded-2xl rounded-tl-sm bg-stone-100 text-stone-900 shadow-lg ${small ? 'px-3.5 py-2.5 text-[15px]' : 'px-4 py-3.5 text-lg'} leading-snug`, style: { fontFamily: STORY }, children: children }));
}
export function Interview({ memberId, name, interview, shared, canRedraft, written, playing, canHear, onSong, onHear, onTap, onTop, onCharacter, onOther, onRedraft, onLeave, }) {
    const { questions } = interview;
    const [answers, setAnswers] = useState(interview.answers);
    const answered = (a) => a.pick !== null || !!a.text.trim();
    // Come back to where one left off; -1 is hello, and past the last is looking it over.
    const [at, setAt] = useState(() => {
        const n = interview.answers.reduce((last, a, i) => (answered(a) ? i + 1 : last), 0);
        return n || -1;
    });
    const [out, setOut] = useState(new Set());
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(false);
    const [error, setError] = useState(null);
    // One save after another, so that an older one can't land last.
    const saves = useRef(Promise.resolve());
    const latest = useRef(answers);
    latest.current = answers;
    const saved = useRef(JSON.stringify(interview.answers));
    const closed = useRef(false);
    const keep = useCallback(() => {
        saves.current = saves.current.then(async () => {
            const now = JSON.stringify(latest.current);
            if (closed.current || now === saved.current)
                return;
            try {
                const c = await bandApi.saveAnswers(memberId, interview.id, latest.current);
                saved.current = now;
                setError(null);
                onCharacter(c);
            }
            catch (e) {
                setError(`Not saved yet: ${e.message}`);
            }
        });
        return saves.current;
    }, [memberId, interview.id, onCharacter]);
    const keepRef = useRef(keep);
    keepRef.current = keep;
    // Gone without a goodbye (to another page, say): still kept.
    useEffect(() => () => void keepRef.current(), []);
    const heading = useRef(null);
    const first = useRef(true);
    const q = questions[at];
    const song = q?.exhibit?.song_key;
    useEffect(() => {
        onTop();
        if (!first.current)
            heading.current?.focus({ preventScroll: true });
        first.current = false;
        if (song)
            onSong(song);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [at, done]);
    const go = (to) => {
        void keep();
        setAt(to);
    };
    const change = (i, a) => setAnswers((all) => all.map((x, k) => (k === i ? { ...x, ...a } : x)));
    const lines = answers.flatMap((a, i) => (a.text.trim() && !out.has(i) ? [{ q: i, text: a.text }] : []));
    const close = async () => {
        setBusy(true);
        setError(null);
        await saves.current;
        try {
            const c = await bandApi.closeInterview(memberId, interview.id, answers, lines);
            closed.current = true;
            onCharacter(c);
            setDone(true);
        }
        catch (e) {
            setError(e.message);
        }
        setBusy(false);
    };
    const title = (text) => (_jsx("h2", { ref: heading, tabIndex: -1, className: "text-[11px] uppercase tracking-[0.2em] text-stone-400 focus:outline-none", children: text }));
    const problem = error && (_jsx("p", { role: "alert", className: "text-xs text-red-300", children: error }));
    let page;
    if (done)
        page = (_jsxs(_Fragment, { children: [title('Taped in'), _jsx(Says, { children: canRedraft ? 'Oh. So that’s who you were. Do you want to see who I am now?' : 'Oh. So that’s who you were. Thank you.' }), canRedraft && written && _jsx("p", { className: "text-xs text-stone-400", children: "A redraft replaces their story, look and rooms, and your own edits. The margin stays." }), _jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [canRedraft && (_jsx("button", { type: "button", onClick: onRedraft, className: MAIN, style: { background: AMBER }, children: written ? 'Redraft me' : 'Write me' })), _jsx("button", { type: "button", onClick: onLeave, className: canRedraft ? QUIET : MAIN, style: canRedraft ? undefined : { background: AMBER }, children: canRedraft ? 'Not yet' : 'Back to their page' })] })] }));
    else if (at < 0)
        page = (_jsxs(_Fragment, { children: [title(`An interview with ${name}`), _jsx(Says, { children: interview.hello }), _jsxs("p", { className: "text-xs leading-relaxed text-stone-400", children: [questions.length, " questions. Tap a theory, set them straight, or both: what you type goes in your margin note, in your words, and makes their next draft yours. Skip whatever you like."] }), _jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [_jsx("button", { type: "button", onClick: () => go(0), className: MAIN, style: { background: AMBER }, children: "Open the box" }), canRedraft && (_jsx("button", { type: "button", onClick: onOther, className: QUIET, children: "Ask me something else" }))] })] }));
    else if (!q)
        page = (_jsxs(_Fragment, { children: [title('The box is empty'), _jsx(Says, { children: interview.bye }), lines.length > 0 ? (_jsxs("div", { className: "rounded bg-[#f3e7b9] px-4 py-3 text-[#3b3226] shadow-lg", children: [_jsx("div", { className: "text-[10px] uppercase tracking-[0.2em] text-[#8a7a55]", children: "For your margin \u00B7 change anything" }), _jsx("ul", { className: "mt-3 space-y-4", children: lines.map(({ q: i, text }) => {
                                const e = questions[i].exhibit;
                                const about = e?.title ?? 'the rest';
                                return (_jsxs("li", { children: [_jsxs("div", { className: "flex items-start justify-between gap-2", children: [e ? _jsx(Taped, { exhibit: e }) : _jsx("span", {}), _jsx("button", { type: "button", onClick: () => setOut(new Set([...out, i])), "aria-label": `Leave out ${about}`, title: "Leave this out", className: "rounded p-1 text-[#8a7a55] hover:bg-black/5 hover:text-[#3b3226]", children: _jsx(X, { size: 14 }) })] }), _jsx(Handwriting, { value: text, onChange: (v) => change(i, { text: v }), label: `What you wrote about ${about}` })] }, i));
                            }) })] })) : (_jsx("p", { className: "text-sm text-stone-400", children: answers.some((a) => a.pick !== null) ? 'You didn’t write anything down, so your margin note stays as it is. The theories you tapped will still colour their next draft a little.' : 'Nothing for the margin this time.' })), out.size > 0 && (_jsx("button", { type: "button", onClick: () => setOut(new Set()), className: "text-xs text-stone-400 underline decoration-stone-600 hover:text-stone-200", children: "Put back what I left out" })), lines.length > 0 && (_jsx("p", { className: "text-xs leading-relaxed text-stone-400", children: shared ? 'Visitors to your class can read your margin notes, the things taped in them included, and so can whoever has a saved copy of it.' : 'Only you can read your margin notes, and whoever you give a saved copy of the class, with the things taped in them.' })), problem, _jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [_jsx("button", { type: "button", disabled: busy, onClick: close, className: MAIN, style: { background: AMBER }, children: lines.length ? 'Tape it in the margin' : 'Close the box' }), _jsx("button", { type: "button", disabled: busy, onClick: () => go(questions.length - 1), className: QUIET, children: "Back to the questions" })] })] }));
    else {
        const a = answers[at];
        const reply = a.pick !== null ? q.theories[a.pick]?.reply : '';
        page = (_jsxs(_Fragment, { children: [title(q.exhibit ? `Question ${at + 1} of ${questions.length}` : 'One last thing'), q.exhibit && (_jsxs("div", { className: "flex items-center justify-center gap-3 px-2 pt-1", children: [_jsx(Taped, { exhibit: q.exhibit, big: true }), song && canHear(song) && (_jsx("button", { type: "button", onClick: () => onHear(song), "aria-label": playing === song ? `Pause ${q.exhibit.title}` : `Play ${q.exhibit.title}`, className: "flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/20 bg-black/40 text-stone-100 hover:border-amber-300", children: playing === song ? _jsx(Pause, { size: 16 }) : _jsx(Play, { size: 16 }) }))] })), _jsx(Says, { children: q.ask }), q.theories.length > 0 && (_jsx("div", { role: "group", "aria-label": `${name}’s theories`, className: "space-y-2", children: q.theories.map((t, i) => (_jsx("button", { type: "button", "aria-pressed": a.pick === i, onClick: () => {
                            change(at, { pick: a.pick === i ? null : i });
                            if (a.pick !== i)
                                onTap();
                        }, className: `block w-full rounded-xl border px-4 py-3 text-left text-[15px] leading-snug transition-colors ${a.pick === i ? 'border-amber-300 bg-amber-300/15 text-amber-50' : 'border-white/15 bg-black/30 text-stone-200 hover:border-white/40'}`, children: t.text }, i))) })), _jsx("div", { "aria-live": "polite", children: reply && _jsx(Says, { small: true, children: reply }) }), _jsx("div", { className: "rounded bg-[#f3e7b9] px-4 py-2.5 text-[#3b3226] shadow-lg", children: _jsx(Handwriting, { value: a.text, onChange: (text) => change(at, { text }), onBlur: () => void keep(), rows: 2, label: q.theories.length ? 'Set them straight, in your own words' : 'In your own words', placeholder: q.theories.length ? 'Set them straight…' : 'If you like…' }) }), problem, _jsxs("div", { className: "flex items-center justify-between gap-2", children: [_jsx("button", { type: "button", onClick: () => go(at - 1), "aria-label": "Back", className: QUIET, children: _jsx(ArrowLeft, { size: 16 }) }), _jsx("span", { "aria-hidden": true, className: "flex gap-1.5", children: questions.map((_, i) => (_jsx("span", { className: "h-1.5 w-1.5 rounded-full", style: { background: i === at ? AMBER : answered(answers[i]) ? '#a8946a' : '#4a4552' } }, i))) }), _jsx("button", { type: "button", onClick: () => go(at + 1), className: answered(a) ? MAIN : 'rounded-full border border-white/20 px-5 py-2.5 text-sm text-stone-200 hover:border-white/40', style: answered(a) ? { background: AMBER } : undefined, children: answered(a) ? 'Next' : 'Skip' })] })] }));
    }
    return (_jsxs("section", { "aria-label": `An interview with ${name}`, className: "space-y-5 px-5 py-5 sm:px-6", children: [page, !done && (_jsx("p", { className: "pt-2 text-center", children: _jsx("button", { type: "button", onClick: () => {
                        void keep();
                        onLeave();
                    }, className: "text-xs text-stone-500 underline decoration-stone-700 hover:text-stone-300", children: at < 0 ? 'Maybe later' : 'Finish later' }) }))] }));
}
