import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Band Camp — a character's card, and the drawer: who's here, whom one brings, and the journal. */
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExternalLink, Trash2, X } from 'lucide-react';
import { INSTRUMENTS, MAX_BROUGHT, MAX_CAMP_NAME, SHARES, firstLine, spotById, whenLine, } from '../core';
import { bandApi, campApi } from './api';
import { displayName, firstName, longSpan, shortSpan } from './format';
import { bandHost, isExported } from './host';
import { InlineConfirm } from './InlineConfirm';
import { InviteForm } from './InviteForm';
import { Cover } from './Cover';
import { INPUT, MAIN_BUTTON, PILL } from './Plain';
import { STORY } from './theme';
import { SOMEONE_ELSES, UNRECORDED, track } from './track';
const SMALL_HEAD = 'text-[11px] uppercase tracking-[0.2em] text-stone-500';
export function CampCard({ camp, who, person, mine, actions, onClose }) {
    const [common, setCommon] = useState(null);
    const own = who.person_id === camp.me;
    const compare = !own && mine ? mine.key : null;
    useEffect(() => {
        setCommon(null);
        if (!compare)
            return;
        let alive = true;
        campApi.common(camp.id, compare, who.key).then((c) => alive && setCommon(c), () => { });
        return () => {
            alive = false;
        };
    }, [camp.id, compare, who.key]);
    useEffect(() => {
        const onKey = (e) => e.key === 'Escape' && onClose();
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [onClose]);
    const { base } = bandHost();
    const theirName = person ? firstName(person.name) : 'Someone';
    const names = { a: 'You', b: theirName };
    return (_jsxs("section", { role: "dialog", "aria-label": who.name || 'A student with no name yet', className: `${own ? '' : UNRECORDED} absolute inset-x-2 bottom-16 z-20 max-h-[60%] space-y-3 overflow-y-auto rounded-2xl border border-white/10 bg-[#15131b]/95 p-4 text-xs shadow-xl backdrop-blur-md sm:inset-x-auto sm:left-4 sm:top-16 sm:bottom-auto sm:max-h-[calc(100%-9rem)] sm:w-[330px]`, children: [_jsxs("div", { className: "flex items-start gap-2", children: [_jsxs("div", { className: "min-w-0 flex-1", children: [_jsx("h2", { className: "text-lg font-semibold leading-tight text-stone-50", children: who.name || 'No name yet' }), who.title && (_jsx("p", { className: "italic text-stone-400", style: { fontFamily: STORY }, children: who.title })), _jsxs("p", { className: "mt-1 text-stone-400", children: [own ? 'Yours' : `${person?.name ?? 'Someone'}’s`, " \u00B7 ", longSpan(who.from, who.to), " \u00B7 ", (INSTRUMENTS.find((i) => i.id === who.instrument)?.label ?? '').toLowerCase()] })] }), _jsx("button", { type: "button", onClick: onClose, "aria-label": "Close", className: "p-1 text-stone-400 hover:text-white", children: _jsx(X, { size: 16 }) })] }), _jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [actions, who.can_open && (_jsxs(Link, { to: own ? `${base}/${who.member_id}` : `${base}/visit/${encodeURIComponent(who.person_id)}/${who.member_id}`, onClick: () => track('Student opened', { student: own ? who.name || 'No name yet' : SOMEONE_ELSES, from: 'Band Camp' }), className: PILL, children: ["Their page ", _jsx(ExternalLink, { size: 12 })] }))] }), common && (_jsxs("div", { className: "space-y-1.5 rounded-lg border border-amber-300/20 bg-amber-300/5 p-3", children: [_jsxs("h3", { className: SMALL_HEAD, children: ["With ", mine?.name ? firstName(mine.name) : 'yours'] }), _jsxs("p", { className: "text-stone-200", children: [whenLine(common), "."] }), common.artists.length + common.songs.length === 0 ? (_jsx("p", { className: "text-stone-400", children: "No music in common. Yet." })) : (_jsxs("ul", { className: "space-y-1", children: [common.songs.slice(0, 4).map((s) => (_jsxs("li", { className: "text-stone-300", children: ["\u201C", s.name, "\u201D by ", s.artist, " ", _jsxs("span", { className: "text-stone-500", children: ["\u00B7 ", firstLine(s, names)] })] }, `s-${s.name}-${s.artist}`))), common.artists.slice(0, 5).map((a) => (_jsxs("li", { className: "text-stone-300", children: [a.name, " ", _jsxs("span", { className: "text-stone-500", children: ["\u00B7 ", firstLine(a, names)] })] }, `a-${a.name}`)))] }))] })), who.songs.length > 0 && (_jsxs("div", { className: "space-y-2", children: [_jsx("h3", { className: SMALL_HEAD, children: "Top songs" }), _jsx("ul", { className: "space-y-1.5", children: who.songs.slice(0, 5).map((s) => (_jsxs("li", { className: "flex items-center gap-2", children: [_jsx(Cover, { artId: s.art_id, album: s.album, song: `${s.artists[0] ?? ''} ${s.title}`, className: "h-7 w-7 rounded" }), _jsxs("span", { className: "min-w-0", children: [_jsx("span", { className: "block truncate text-stone-100", children: s.title }), _jsx("span", { className: "block truncate text-stone-500", children: s.artists.join(', ') })] })] }, s.song_key))) })] }))] }));
}
export function CampDrawer({ tab, camp, here, talks, onChanged, onDone }) {
    if (tab === 'people')
        return _jsx(PeopleTab, { camp: camp, here: here, onChanged: onChanged });
    if (tab === 'bring')
        return _jsx(BringTab, { camp: camp, onChanged: onChanged, onDone: onDone });
    return _jsx(JournalTab, { camp: camp, talks: talks });
}
function useAttempt() {
    const [error, setError] = useState(null);
    const attempt = async (work) => {
        setError(null);
        try {
            await work();
        }
        catch (e) {
            setError(e.message);
        }
    };
    return { error, attempt };
}
const Problem = ({ text }) => text ? (_jsx("p", { role: "alert", className: "text-xs text-red-300", children: text })) : null;
function PeopleTab({ camp, here, onChanged }) {
    const navigate = useNavigate();
    const { base } = bandHost();
    const { error, attempt } = useAttempt();
    const [asking, setAsking] = useState(null);
    const [name, setName] = useState(camp.name);
    const go = () => navigate(`${base}/camp`);
    return (_jsxs("div", { className: "space-y-5", children: [_jsx(Problem, { text: error }), _jsx("ul", { className: "space-y-2", children: camp.people.map((p) => {
                    const n = camp.characters.filter((c) => c.person_id === p.id).length;
                    return (_jsxs("li", { className: "flex flex-wrap items-center gap-2 text-sm", children: [_jsx("span", { "aria-hidden": true, className: `h-2 w-2 rounded-full ${here.includes(p.id) ? 'bg-emerald-400' : 'bg-white/15'}` }), _jsx("span", { className: "text-stone-100", children: p.name }), _jsx("span", { className: "flex-1 text-xs text-stone-500", children: p.status === 'invited' ? 'invited' : [p.host && 'host', here.includes(p.id) ? 'here now' : 'away', `${n} character${n === 1 ? '' : 's'}`].filter(Boolean).join(' · ') }), camp.mine && p.id !== camp.me && (_jsx("button", { type: "button", onClick: () => setAsking(p.id), "aria-label": `Send ${p.name} home`, className: "p-1 text-stone-500 hover:text-red-200", children: _jsx(X, { size: 14 }) })), asking === p.id && (_jsx(InlineConfirm, { message: p.status === 'invited' ? `Take back ${p.name}’s invite?` : `Send ${p.name} home? Their characters and conversations go too.`, confirmLabel: p.status === 'invited' ? 'Take back' : 'Send home', onConfirm: () => {
                                    setAsking(null);
                                    void attempt(async () => {
                                        await campApi.leave(camp.id, p.id);
                                        await onChanged();
                                    });
                                }, onCancel: () => setAsking(null) }))] }, p.id));
                }) }), camp.mine ? (_jsxs(_Fragment, { children: [_jsxs("div", { className: "space-y-2", children: [_jsx("h3", { className: SMALL_HEAD, children: "Invite someone" }), _jsx("p", { className: "text-xs text-stone-400", children: "Everyone here will see the cards of the characters they bring, and they\u2019ll see everyone\u2019s." }), _jsx(InviteForm, { onInvite: async (u) => {
                                    await campApi.invite(camp.id, u);
                                    await onChanged();
                                } })] }), _jsxs("label", { className: "block space-y-1 text-xs text-stone-400", children: ["The camp\u2019s name", _jsx("input", { className: INPUT, value: name, maxLength: MAX_CAMP_NAME, onChange: (e) => setName(e.target.value), onBlur: () => name.trim() && name.trim() !== camp.name && void attempt(async () => {
                                    await campApi.rename(camp.id, name);
                                    await onChanged();
                                }) })] }), asking === 'close' ? (_jsx(InlineConfirm, { message: "Close the camp for everyone? Its journal goes with it.", confirmLabel: "Close it", onConfirm: () => void attempt(async () => {
                            await campApi.close(camp.id);
                            go();
                        }), onCancel: () => setAsking(null) })) : (_jsx("button", { type: "button", className: PILL, onClick: () => setAsking('close'), children: "Close the camp" }))] })) : asking === 'leave' ? (_jsx(InlineConfirm, { message: "Leave? Your characters and their conversations go with you.", confirmLabel: "Leave", onConfirm: () => void attempt(async () => {
                    await campApi.leave(camp.id, camp.me);
                    go();
                }), onCancel: () => setAsking(null) })) : (_jsx("button", { type: "button", className: PILL, onClick: () => setAsking('leave'), children: "Leave the camp" }))] }));
}
function BringTab({ camp, onChanged, onDone }) {
    const [klass, setKlass] = useState(null);
    const [chosen, setChosen] = useState(() => new Map(camp.characters.filter((c) => c.person_id === camp.me).map((c) => [c.member_id, c.shares ?? []])));
    const [busy, setBusy] = useState(false);
    const { error, attempt } = useAttempt();
    useEffect(() => {
        void attempt(async () => setKlass(await bandApi.get()));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const host = camp.people.find((p) => p.host);
    const eras = klass?.members.filter((m) => m.kind === 'era') ?? [];
    const change = (id, shares) => {
        const next = new Map(chosen);
        if (shares === null)
            next.delete(id);
        else
            next.set(id, shares);
        setChosen(next);
    };
    /** What there is to share: someone never given a place in the universe has none. */
    const offered = (id) => {
        const lore = klass?.state.lore?.members[id];
        return SHARES.filter((s) => chosen.get(id)?.includes(s.id) || (s.id === 'universe' ? !!(lore?.setting || lore?.role || lore?.ties) : s.id === 'essence' ? !!lore?.essence : true));
    };
    return (_jsxs("div", { className: "space-y-4", children: [_jsxs("p", { className: "text-xs leading-relaxed text-stone-400", children: ["Bring up to ", MAX_BROUGHT, ". Everyone here sees their name, title, years and top songs. Their page opens only for people you\u2019ve let into your classroom."] }), _jsx(Problem, { text: error }), !klass && !error && _jsx("p", { className: "text-xs text-stone-500", children: "Taking the register\u2026" }), klass && klass.members.length === 0 && _jsx("p", { className: "text-sm text-stone-300", children: "You\u2019ve no students yet: they\u2019re made from your music. You can still look round and listen." }), _jsx("ul", { className: "space-y-1.5", children: klass?.members.map((m) => {
                    const on = chosen.has(m.id);
                    const name = displayName(m, Math.max(0, eras.indexOf(m)));
                    return (_jsxs("li", { className: `rounded border px-3 py-2 ${on ? 'border-amber-300/40 bg-amber-300/5' : 'border-white/10'}`, children: [_jsxs("label", { className: "flex items-center gap-2 text-sm text-stone-100", children: [_jsx("input", { type: "checkbox", className: "accent-amber-300", checked: on, disabled: !on && chosen.size >= MAX_BROUGHT, onChange: (e) => change(m.id, e.target.checked ? [] : null) }), _jsx("span", { className: "min-w-0 flex-1 truncate", children: name }), _jsx("span", { className: "text-[11px] text-stone-500", children: shortSpan(m.from, m.to) })] }), on && (_jsxs("div", { className: "mt-2 space-y-1.5 pl-6", role: "group", "aria-label": `What ${name} may talk about`, children: [offered(m.id).map((s) => {
                                        const ticked = chosen.get(m.id).includes(s.id);
                                        const lacking = s.id === 'travels' && !klass.llm_configured;
                                        return (_jsxs("div", { className: "text-xs", children: [_jsxs("label", { className: "flex items-start gap-2 text-stone-300", children: [_jsx("input", { type: "checkbox", className: "mt-0.5 accent-amber-300", checked: ticked, disabled: lacking && !ticked, onChange: (e) => change(m.id, e.target.checked ? [...chosen.get(m.id), s.id] : chosen.get(m.id).filter((x) => x !== s.id)) }), s.label] }), _jsx("p", { className: "pl-5 text-[11px] leading-snug text-stone-500", children: lacking ? 'Needs an LLM of your own, to disguise them.' : s.hint })] }, s.id));
                                    }), chosen.size > 1 && (_jsx("button", { type: "button", className: PILL, onClick: () => setChosen(new Map([...chosen.keys()].map((id) => [id, chosen.get(m.id)]))), children: "Same for everyone I\u2019m bringing" }))] }))] }, m.id));
                }) }), [...chosen.values()].some((s) => s.length > 0) && (_jsxs("p", { className: "text-xs leading-relaxed text-amber-200", children: ["What you\u2019ve ticked is read by ", camp.mine ? 'your' : `${host?.name ?? 'the host'}’s`, " LLM to write conversations, and everyone here can read what comes of it. Your margin notes are never sent."] })), klass && (_jsx("button", { type: "button", disabled: busy, className: MAIN_BUTTON, onClick: async () => {
                    setBusy(true);
                    await attempt(async () => {
                        await campApi.bring(camp.id, [...chosen].map(([member_id, shares]) => ({ member_id, shares })));
                        await onChanged();
                        onDone();
                    });
                    setBusy(false);
                }, children: chosen.size ? `Bring ${chosen.size === 1 ? 'them' : `these ${chosen.size}`}` : 'Bring nobody' }))] }));
}
const when = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
function JournalTab({ camp, talks }) {
    const { error, attempt } = useAttempt();
    const [asking, setAsking] = useState(null);
    return (_jsxs("div", { className: "space-y-5", children: [!camp.can_talk && !isExported() && _jsx("p", { className: "text-xs text-amber-200", children: camp.mine ? 'Set up an LLM and your camp’s characters can talk to each other.' : 'The host hasn’t set up an LLM, so nobody here can find the words yet.' }), _jsx(Problem, { text: error }), talks.length === 0 && (_jsx("p", { className: "text-sm text-stone-400", style: { fontFamily: STORY }, children: "Nothing written yet. Walk one of yours up to somebody and get them talking." })), talks.map((t) => (_jsxs("article", { className: "space-y-1.5 border-b border-white/5 pb-4 last:border-0", children: [_jsxs("header", { className: "flex items-start gap-2", children: [_jsxs("div", { className: "min-w-0 flex-1", children: [_jsxs("h3", { className: "text-sm text-stone-100", children: [firstName(t.a.name), " & ", firstName(t.b.name)] }), _jsx("p", { className: "text-[11px] text-stone-500", children: [spotById(t.spot ?? '') && `by ${spotById(t.spot).label}`, when(t.at), t.alone && 'by themselves'].filter(Boolean).join(' · ') })] }), t.removable && t.status !== 'writing' && (_jsx("button", { type: "button", onClick: () => setAsking(t.id), "aria-label": "Tear this page out", className: "p-1 text-stone-500 hover:text-red-200", children: _jsx(Trash2, { size: 13 }) }))] }), asking === t.id && (_jsx(InlineConfirm, { message: "Tear this page out, for everyone?", confirmLabel: "Tear it out", onConfirm: () => {
                            setAsking(null);
                            void attempt(() => campApi.removeTalk(camp.id, t.id));
                        }, onCancel: () => setAsking(null) })), t.status === 'writing' && _jsx("p", { className: "text-xs text-stone-500", children: "They\u2019re finding the words\u2026" }), t.status === 'failed' && _jsx("p", { className: "text-xs text-stone-500", children: t.error ?? 'The words didn’t come.' }), _jsx("div", { className: "space-y-1.5 text-[14px] leading-relaxed text-stone-200", style: { fontFamily: STORY }, children: t.lines.map((l, i) => (_jsxs("p", { children: [_jsxs("span", { className: "font-sans text-[11px] text-amber-200/80", children: [firstName(t[l.by].name), " "] }), l.text] }, i))) })] }, t.id)))] }));
}
