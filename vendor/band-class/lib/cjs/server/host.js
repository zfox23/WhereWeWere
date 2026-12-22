"use strict";
/**
 * What Band Class needs from the app it runs in. The app implements this
 * once (WhereWeWere: plugins/music/services/bandHost.ts) and mounts the
 * routers; nothing here knows how the app stores its music, people or life.
 *
 * Person ids are the app's own, and opaque: strings that Postgres can
 * compare with the app's id column.
 */
Object.defineProperty(exports, "__esModule", { value: true });
