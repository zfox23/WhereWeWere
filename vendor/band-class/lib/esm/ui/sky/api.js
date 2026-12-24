import { bandHost } from '../host';
const e = encodeURIComponent;
const ask = (path, method, body) => bandHost().request(bandHost().url(`/sky${path}`), method ? { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) } : undefined);
export const skyApi = {
    get: () => ask(''),
    draw: (fresh) => ask('/draw', 'POST', { fresh }),
    group: (id, patch) => ask(`/groups/${e(id)}`, 'PATCH', patch),
    star: (id) => ask(`/stars/${e(id)}`),
    deleteStar: (id, pages) => ask(`/stars/${e(id)}${pages ? '?pages=1' : ''}`, 'DELETE'),
};
