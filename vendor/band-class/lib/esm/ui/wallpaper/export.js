/**
 * Band Class wallpapers — a room, as a project for Wallpaper Engine: one
 * folder with a page in it (a "web wallpaper"), which works with nothing else
 * and never asks for anything online. There's nothing in it of whoever's in
 * the room but what they look like.
 */
import { TIMES, musicOf } from '../art/stage';
import { MOST_CYCLES, WALL_H, presentIn, wallOf, wallOutlook } from '../arrange';
import { Crowd } from '../crowd';
import { costume } from '../drawn';
import { viewOf } from '../look';
import { sizeIn } from '../../core/catalog';
import { Stills } from '../painter';
import { heardOf } from '../shot';
import { SCENE, settingOf } from './scene';
export function wallpaperScene(o) {
    return {
        v: 1, title: o.title, kit: o.kit, hour: o.hour, cycles: o.cycles ?? 0, frame: o.frame,
        flipped: Object.fromEntries(Object.entries(o.flipped).filter(([, on]) => on)),
        things: o.things.map(({ id, x, y, finish }) => ({ id, x: Math.round(x), y: Math.round(y), ...(finish ? { finish: { skin: finish.skin, colours: finish.colours } } : {}) })),
        cast: o.cast.map(({ character, pal, at }, i) => ({ key: `p${i}`, character: costume(character), pal, at: at && [Math.round(at[0]), Math.round(at[1])] })),
    };
}
const NAMES = { dawn: 'Dawn', day: 'Day', dusk: 'Dusk', night: 'Night' };
/** What Wallpaper Engine reads. Its settings are heeded in index.tsx. */
export function projectOf(s) {
    const list = [
        ['timeofday', { type: 'combo', text: 'Time of day', value: 'arranged', options: [{ label: 'As it was exported', value: 'arranged' }, { label: 'The time it is here', value: 'clock' }, ...TIMES.map((t) => ({ label: NAMES[t], value: t }))] }],
        ['cycles', { type: 'slider', text: 'Day cycles an hour (0: off)', value: s.cycles, min: 0, max: MOST_CYCLES, step: 1, fraction: false }],
        ['strength', { type: 'slider', text: 'Reaction to music (%)', value: 100, min: 0, max: 200, step: 5, fraction: false }],
        ['lead', { type: 'slider', text: 'Dance earlier or later (ms)', value: 0, min: -300, max: 300, step: 10, fraction: false }],
        ['detail', { type: 'combo', text: 'Detail', value: 'auto', options: [{ label: 'Automatic', value: 'auto' }, { label: 'High', value: 'high' }, { label: 'Medium', value: 'medium' }, { label: 'Low', value: 'low' }] }],
    ];
    return {
        contentrating: 'Everyone',
        description: '',
        file: 'index.html',
        general: {
            properties: {
                schemecolor: { order: 0, text: 'ui_browse_properties_scheme_color', type: 'color', value: '0 0 0' },
                ...Object.fromEntries(list.map(([key, p], i) => [key, { index: i, order: 100 + i, ...p }])),
            },
            supportsaudioprocessing: true,
        },
        preview: 'preview.jpg',
        tags: ['Pixel art'],
        title: s.title,
        type: 'web',
        visibility: 'private',
    };
}
export const folderOf = (s) => `band-class-${s.kit}`;
const howTo = (s, pictures) => `${s.title}, a wallpaper for Wallpaper Engine

1. In Steam, right-click Wallpaper Engine > Manage > Browse local files.
2. Open the folder "projects", then "myprojects" (make it if it isn't there).
3. Unzip into it, so that there's
     projects\\myprojects\\${folderOf(s)}\\project.json
   with no other folder in between.
4. Start Wallpaper Engine again. The wallpaper is under Installed.

It moves to whatever your computer's playing. If it doesn't, see that audio
recording is on in Wallpaper Engine's settings. It moves as often as the
frame rate there allows: for the smoothest, set that to 60.

In the wallpaper's own settings: the time of day, how many times an hour a
whole day goes by (0: it stays as it is), how strongly it answers the music, and whether to dance earlier or later (with wireless headphones,
try later).
${pictures ? `
The other folder, ${pictures}, has pictures of it to show people.
Wallpaper Engine has no use for it: keep it wherever you like.
` : ''}`;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
/** `pictures`: the folder of them beside it, if there is one (film.ts). */
export function wallpaperFiles(s, code, preview, pictures) {
    const text = (t) => new TextEncoder().encode(t);
    const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${esc(s.title)}</title>
<style>html,body,#root{margin:0;height:100%;overflow:hidden;background:#000;user-select:none}</style>
</head>
<body>
<div id="root"></div>
<script src="scene.js"></script>
<script src="wallpaper.js"></script>
</body>
</html>
`;
    return [
        { path: 'project.json', bytes: text(`${JSON.stringify(projectOf(s), null, 2)}\n`) },
        { path: 'index.html', bytes: text(page) },
        { path: 'scene.js', bytes: text(`window.${SCENE} = ${JSON.stringify(s)};\n`) },
        { path: 'wallpaper.js', bytes: code },
        { path: 'preview.jpg', bytes: preview },
        { path: 'How to add this.txt', bytes: text(howTo(s, pictures).replace(/\n/g, '\r\n')) },
    ].map((f) => ({ ...f, path: `${folderOf(s)}/${f.path}` }));
}
/** The room in full swing, as the wallpaper will be. */
export function previewShot(s) {
    const wall = wallOf(s.kit);
    const out = wallOutlook(wall.w, wall.h, s.frame);
    const crowd = new Crowd();
    crowd.be(s.kit, s.cast.filter((p) => !p.at).map((p) => p.key), null, sizeIn(s.kit));
    crowd.step(out, 0, 0, true);
    const music = heardOf(musicOf({ phase: 16.05, bpm: 120, amount: 1, bass: 0.75, mids: 0.7, highs: 0.7, energy: 0.8 }, 40));
    return { setting: settingOf(s, out), shot: { kind: 'room', hour: s.hour, music, poked: {}, who: presentIn(crowd.here, s.cast.flatMap((p) => (p.at ? [[p.key, p.at]] : [])), null), view: viewOf(out, 0) } };
}
/** A picture for Wallpaper Engine's list, which shows them square: the middle of it, at twice its size. */
export async function wallpaperPreview(s) {
    const stills = new Stills();
    try {
        const { setting, shot } = previewShot(s);
        const px = await stills.paint(setting, shot);
        if (!px)
            throw new Error('The picture of it couldn’t be painted');
        const all = document.createElement('canvas');
        [all.width, all.height] = [px.w, px.h];
        all.getContext('2d').putImageData(new ImageData(px.data, px.w, px.h), 0, 0);
        const square = document.createElement('canvas');
        square.width = square.height = WALL_H * 2;
        const g = square.getContext('2d');
        g.imageSmoothingEnabled = false;
        g.imageSmoothingEnabled = px.h > WALL_H * 2;
        g.drawImage(all, (px.w - px.h) / 2, 0, px.h, px.h, 0, 0, WALL_H * 2, WALL_H * 2);
        const blob = await new Promise((r) => square.toBlob(r, 'image/jpeg', 0.92));
        if (!blob)
            throw new Error('The picture of it couldn’t be saved');
        return new Uint8Array(await blob.arrayBuffer());
    }
    finally {
        stills.end();
    }
}
