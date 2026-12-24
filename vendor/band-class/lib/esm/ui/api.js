/**
 * Band Class — asking the server. Paths are the band router's (server/*Routes.ts).
 */
import { bandHost } from './host';
const ask = (path, method = 'GET', body) => bandHost().request(bandHost().url(path), method === 'GET' ? undefined : { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const e = encodeURIComponent;
export const bandApi = {
    get: () => ask(''),
    setTitle: (body) => ask('', 'PATCH', body),
    file: () => ask('/file'),
    openFile: (file, replace = false) => ask('/file', 'POST', { file, replace }),
    addJunior: (era) => ask('/cast', 'POST', { era }),
    setEra: (id, era) => ask(`/cast/${e(id)}`, 'PATCH', { era }),
    removeCast: (id) => ask(`/cast/${e(id)}`, 'DELETE'),
    setSegments: (segments) => ask('/segments', 'PUT', { segments }),
    resetSegments: () => ask('/segments/reset', 'POST'),
    patchCharacter: (id, patch) => ask(`/characters/${e(id)}`, 'PATCH', patch),
    saveAnswers: (id, interview, answers) => ask(`/characters/${e(id)}/interview`, 'PUT', { id: interview, answers }),
    closeInterview: (id, interview, answers, lines) => ask(`/characters/${e(id)}/interview/close`, 'POST', { id: interview, answers, lines }),
    reroll: (id, song_key) => ask(`/characters/${e(id)}/reroll`, 'POST', { song_key }),
    draft: (body) => ask('/draft', 'POST', body),
    pick: (from, to, q = '') => ask(`/pick?${new URLSearchParams({ from, to, ...(q ? { q } : {}) })}`),
    addGuest: (guest) => ask('/guests', 'POST', guest),
    patchGuest: (id, guest) => ask(`/guests/${e(id)}`, 'PATCH', guest),
    deleteGuest: (id) => ask(`/guests/${e(id)}`, 'DELETE'),
    setCatalog: (catalog) => ask('/catalog', 'PUT', { catalog }),
    job: (id) => bandHost().job(id),
    cancelJob: (id) => bandHost().cancelJob(id),
    // Other people's classes.
    visit: (personId) => ask(`/visit/${e(personId)}`),
    open: (token) => bandHost().request(bandHost().openUrl(`/${e(token)}`)),
    people: () => ask('/people'),
    setSharing: (on) => ask('/people/sharing', 'PUT', { on }),
    invite: (username) => ask('/people/invites', 'POST', { username }),
    answerInvite: (id, accept) => ask(`/people/invites/${e(id)}/answer`, 'POST', { accept }),
    endInvite: (id) => ask(`/people/invites/${e(id)}`, 'DELETE'),
    setLink: (link) => ask('/people/link', 'PUT', link),
    dropLink: () => ask('/people/link', 'DELETE'),
    notes: (personId) => ask(`/notes/${e(personId)}`),
    leaveNote: (personId, text, memberId) => ask(`/notes/${e(personId)}`, 'POST', { text, member_id: memberId }),
    removeNote: (personId, id) => ask(`/notes/${e(personId)}/${e(id)}`, 'DELETE'),
};
export const campApi = {
    list: () => ask('/camps'),
    create: (name) => ask('/camps', 'POST', { name }),
    get: (id) => ask(`/camps/${e(id)}`),
    rename: (id, name) => ask(`/camps/${e(id)}`, 'PATCH', { name }),
    close: (id) => ask(`/camps/${e(id)}`, 'DELETE'),
    invite: (id, username) => ask(`/camps/${e(id)}/people`, 'POST', { username }),
    leave: (id, personId) => ask(`/camps/${e(id)}/people/${e(personId)}`, 'DELETE'),
    answer: (id, accept) => ask(`/camps/${e(id)}/answer`, 'POST', { accept }),
    bring: (id, characters) => ask(`/camps/${e(id)}/characters`, 'PUT', { characters }),
    walk: (id, memberId, x, y) => ask(`/camps/${e(id)}/walk`, 'POST', { member_id: memberId, x, y }),
    release: (id) => ask(`/camps/${e(id)}/release`, 'POST'),
    common: (id, a, b) => ask(`/camps/${e(id)}/common?${new URLSearchParams({ a, b })}`),
    talks: (id) => ask(`/camps/${e(id)}/talks`),
    talk: (id, mine, other) => ask(`/camps/${e(id)}/talks`, 'POST', { mine, other }),
    removeTalk: (id, talk) => ask(`/camps/${e(id)}/talks/${e(talk)}`, 'DELETE'),
};
