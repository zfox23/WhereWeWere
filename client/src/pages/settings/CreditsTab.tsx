import { Image as ImageIcon, Plane, School } from 'lucide-react';
import { SKY_MANIFEST } from '../timeline3d/sky/skyManifest';

const SECTION_CLASS =
  'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6 space-y-4';
const HEADING_CLASS = 'text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2';
const HINT_CLASS = 'text-sm text-gray-500 dark:text-gray-400';

/** Who made the pictures and other works the app uses (some licences ask to be credited). */
export function CreditsTab() {
  const credits = SKY_MANIFEST.credits;
  const stars = credits.filter((c) => c.by !== 'Poly Haven');
  const skies = credits.filter((c) => c.by === 'Poly Haven');
  return (
    <div className="space-y-6">
      <section className={SECTION_CLASS}>
        <h2 className={HEADING_CLASS}>
          <ImageIcon size={20} /> 3D timeline sky
        </h2>
        <ul className="space-y-1 text-sm text-gray-700 dark:text-gray-300">
          {stars.map((c) => (
            <li key={c.page}>
              {c.name}:{' '}
              <a href={c.page} target="_blank" rel="noreferrer" className="text-primary-600 dark:text-primary-400 hover:underline">
                {c.by}
              </a>{' '}
              ({c.license})
            </li>
          ))}
        </ul>
        <p className={HINT_CLASS}>
          Sky panoramas from{' '}
          <a href="https://polyhaven.com" target="_blank" rel="noreferrer" className="text-primary-600 dark:text-primary-400 hover:underline">
            Poly Haven
          </a>{' '}
          (CC0), cropped and colour-graded:{' '}
          {skies.map((c, i) => (
            <span key={c.page}>
              {i > 0 && ', '}
              <a href={c.page} target="_blank" rel="noreferrer" className="hover:underline">
                {c.name}
              </a>
            </span>
          ))}
          .
        </p>
      </section>
      <section className={SECTION_CLASS}>
        <h2 className={HEADING_CLASS}>
          <Plane size={20} /> Data Toys › Flights
        </h2>
        <ul className="space-y-1 text-sm text-gray-700 dark:text-gray-300">
          <li>
            Airports:{' '}
            <a href="https://ourairports.com/data/" target="_blank" rel="noreferrer" className="text-primary-600 dark:text-primary-400 hover:underline">
              OurAirports
            </a>{' '}
            (public domain)
          </li>
          <li>
            Land, lakes and borders of the globe:{' '}
            <a href="https://www.naturalearthdata.com" target="_blank" rel="noreferrer" className="text-primary-600 dark:text-primary-400 hover:underline">
              Natural Earth
            </a>{' '}
            (public domain)
          </li>
          <li>
            Inspired by misslivirose's{' '}
            <a href="https://github.com/misslivirose/flights" target="_blank" rel="noreferrer" className="text-primary-600 dark:text-primary-400 hover:underline">
              flights
            </a>
            ; its code and words aren't used here.
          </li>
        </ul>
      </section>
      <section className={SECTION_CLASS}>
        <h2 className={HEADING_CLASS}>
          <School size={20} /> Data Toys › Band Class
        </h2>
        <ul className="space-y-1 text-sm text-gray-700 dark:text-gray-300">
          <li>
            Inspired by Liv Erickson's{' '}
            <a href="https://liverickson.com/band-class/" target="_blank" rel="noreferrer" className="text-primary-600 dark:text-primary-400 hover:underline">
              Alter Ego Band Class
            </a>{' '}
            (
            <a href="https://github.com/misslivirose/band" target="_blank" rel="noreferrer" className="text-primary-600 dark:text-primary-400 hover:underline">
              band
            </a>
            ). Several outfits, instruments, accessories and rooms are redrawn from its characters, with permission. The pixel art is drawn in code.
          </li>
          <li>
            Song previews:{' '}
            <a href="https://performance-partners.apple.com/search-api" target="_blank" rel="noreferrer" className="text-primary-600 dark:text-primary-400 hover:underline">
              iTunes Search API
            </a>
          </li>
        </ul>
      </section>
    </div>
  );
}
