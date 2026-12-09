# Sharing

People with accounts on the same WhereWeWere can share their timelines with each other: check-ins, Immich photos, and (from those) when they were together.

## Sharing your data

In **Settings → Sharing → Share with someone**, type the other person's username (usernames aren't listed anywhere, so ask them) and choose what to share:

- **All data**: every kind of check-in, including kinds added later, and your Immich photos.
- **Check-ins**: or just the kinds you tick (Mood, Music, Location, …).
- **Immich photos**: your whole Immich library. The server fetches the photos with your key; the other person never sees your key and can't change anything in Immich.

Sharing is one way: to see theirs, they share with you. They see what you share in full and read-only (notes on those check-ins included), from all of your history, until you **Stop sharing**. You can **Change** what you share at any time. If either account is disabled, the share pauses.

## Data shared with you

When someone shares with you, they appear under **Settings → Sharing → Shared with you**, switched off. Turn on **Show their check-ins** and/or **Show their photos** (the same switches are in the timeline filters under **Shared with me**). **Remove** deletes a share someone gave you; they would have to share again.

Their check-ins and photos carry a small dot with their initial, in a colour of their own.

### Home timeline

- Their check-ins merge into your feed and follow the same type filters and search. Tapping anything on their card opens a read-only page for the check-in, with the photos they took around it.
- Their photos appear under their check-ins, and also on your own check-ins when they took photos around the same time.

### 3D timeline

- Each person you show gets their own track beside yours, with lanes for the types they share (and their heart rate, sleep stages and album covers when they share Health, Sleep or Music) and their photos floating around it.
- Their track's distance from yours follows how near you really were to each other (on a log scale). When you were far apart, or there's nothing to go on, it sinks deep below yours and fades into the fog. Around the times you were together it runs level and right alongside, joined by a glowing bridge, staying there for six hours either side (and all the way between together times up to a day apart), then easing down gently over a day (and up the same way before).
- Your photos stay up around your own track; theirs sink with theirs. Photos are framed white when they're yours and in the person's colour when they're theirs.
- **Whose timeline** (top bar) puts anyone's track in the middle, the one the camera follows, with yours beside it.

### Together

"Together" means within about 250 m of each other at about the same time (within about 30 minutes). It's worked out from:

- location check-ins (the venue's position), yours and theirs if they share Location, and
- photo locations (GPS in the photo's EXIF), yours and theirs if they share Immich photos.

A sighting counts for a while, not just its moment: after a check-in you're taken to still be there until you're seen more than 250 m away, for up to 8 hours; a photo counts for 45 minutes. So if you checked in at home and they took a photo there two hours later, you were together then.

Only what someone shares with you is used, and the server only ever hands out distances, times and the names of venues either of you checked in at, never coordinates. Photo locations come from Immich's metadata search, which the `asset.read` API key permission already covers.

Time together shows up in three places:

- the 3D timeline, as described above;
- **Profile → Together**: time together, days, longest stretch, hours per month, top places and recent times with each person;
- the **Here with** box on check-ins: people who were with you at that time are offered as one-tap companions.
