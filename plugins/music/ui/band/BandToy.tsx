/**
 * Data Toys › Band Class: each era of your listening as a student in a band
 * class, drawn in pixels, written by your local LLM, and yours to edit.
 * Inspired by misslivirose's "band" (github.com/misslivirose/band).
 *
 *   /toys/band        the classroom
 *   /toys/band/:id    one student's (interlude's, guest's) page
 */

import { Route, Routes } from 'react-router-dom';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/600.css';
import '@fontsource/lora/400.css';
import '@fontsource/lora/400-italic.css';
import '@fontsource/caveat/400.css';
import { BandContext, useBandState } from './useBand';
import ClassroomPage from './ClassroomPage';
import StudentPage from './StudentPage';
import { BAND_BG, MONO } from './theme';
import { ToyShell } from '../../../../client/src/toyExport/ToyShell';


export default function BandToy() {
  const band = useBandState();
  return (
    <BandContext.Provider value={band}>
      <ToyShell
        className="text-stone-300"
        style={{ background: BAND_BG, fontFamily: MONO }}
        credit={
          <>
            inspired by misslivirose’s{' '}
            <a href="https://github.com/misslivirose/band" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              band
            </a>
          </>
        }
      >
        <Routes>
          <Route index element={<ClassroomPage />} />
          <Route path=":id" element={<StudentPage />} />
        </Routes>
      </ToyShell>
    </BandContext.Provider>
  );
}
