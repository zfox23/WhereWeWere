/**
 * Band Class: each era of your listening as a student in a band class, drawn
 * in pixels, written by your LLM, and yours to edit; and what you do with
 * other people there. Inspired by misslivirose's "band"
 * (github.com/misslivirose/band).
 *
 *   <base>                       the classroom
 *   <base>/:id                   one student's (interlude's, guest's) page
 *   <base>/people                who may visit, whom one may, and the open link
 *   <base>/visit/:person[/:id]   somebody else's class
 *   <base>/sky                   the Search Constellation: one's own, or (in any class one's looking at, and an exported copy) a made-up one
 *   <base>/setup                 how one's own class is put together
 *   <base>/debug[/:kit]          every room, and one by itself to try out; never in an exported copy
 *   <base>/camp                  the camps one is at
 *   <base>/camp/:campId          Band Camp
 *
 * OpenClass is the page a link opens, for anyone: it stands on its own.
 */
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/600.css';
import '@fontsource/lora/400.css';
import '@fontsource/lora/400-italic.css';
import '@fontsource/caveat/400.css';
export declare function BandClass(): import("react").JSX.Element;
/** For a route ending in `:token/*`, outside whatever asks people to sign in. */
export declare function OpenClass(): import("react").JSX.Element;
