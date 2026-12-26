import { jsx as _jsx } from "react/jsx-runtime";
/**
 * Band Class wallpapers — where one starts, in Wallpaper Engine (or any
 * browser: it's only quiet there). The app that saves them builds this into a
 * single script (BandUiHost.wallpaper), since it's opened off a disk, where
 * pages can't load modules, fetch files, or start a worker from one: `worker`
 * makes one from inside the script.
 *
 * https://docs.wallpaperengine.io/en/web/overview.html
 */
import { createRoot } from 'react-dom/client';
import { TIMES } from '../art/stage';
import { graphics } from '../graphics';
import { workersFrom } from '../painter';
import { DesktopEar } from './ear';
import { SCENE } from './scene';
import { Wallpaper } from './Wallpaper';
/** What's been set in Wallpaper Engine (export.ts says what there is); only what has changed is told. */
export function heed(p, ear, wishes) {
    const number = (k) => {
        const v = Number(p[k]?.value ?? NaN);
        return Number.isFinite(v) ? v : null;
    };
    const strength = number('strength');
    if (strength !== null)
        ear.strength = strength / 100;
    const lead = number('lead');
    if (lead !== null)
        ear.lead = lead / 1000;
    const detail = p.detail?.value;
    if (detail === 'high' || detail === 'medium' || detail === 'low')
        graphics.choose(detail);
    else if (detail === 'auto' && graphics.get().chosen)
        graphics.letGo();
    const cycles = number('cycles');
    if (cycles !== null)
        wishes = { ...wishes, cycles: Math.max(0, cycles) };
    const time = p.timeofday?.value;
    if (time === 'arranged' || time === 'clock')
        return { ...wishes, time };
    const i = TIMES.indexOf(time);
    return i < 0 ? wishes : { ...wishes, time: i };
}
export function startWallpaper(worker, host = document.getElementById('root')) {
    workersFrom(worker);
    const page = window;
    const scene = page[SCENE];
    if (!scene)
        throw new Error('This wallpaper has no scene.js beside it.');
    const ear = new DesktopEar();
    const root = createRoot(host);
    let wishes = { time: 'arranged', cycles: scene.cycles };
    const show = () => root.render(_jsx(Wallpaper, { scene: scene, ear: ear, wishes: wishes }));
    // (Both straight away: what's told before there's a listener is lost.)
    page.wallpaperRegisterAudioListener?.((heard) => ear.hear(heard, performance.now() / 1000));
    page.wallpaperPropertyListener = {
        applyUserProperties: (p) => {
            wishes = heed(p, ear, wishes);
            show();
        },
        applyGeneralProperties: ({ fps }) => {
            if (fps && fps > 0)
                graphics.most = fps;
        },
    };
    show();
}
