# Screenshot provenance

The 1.5.0 galleries contain 50 screenshots from the public applications. The 44 desktop images show the Linux interfaces on X11 using Electron 45.7.0. The remaining six show the matching Reader and Analytics browser Previews and the Alternative Demo. All conversations, searches and reported metrics come from synthetic data.

## Native desktop captures

- **Reader** has 18 views at 1440 × 1000. The packaged Reader runtime and application files opened an isolated local archive containing a fictional harbour field notebook and duplicate conversation pairs. The X11 compositor captured the embedded HTML guest. The speech views use a real recording generated locally by the bundled Pocket TTS Alba voice, including a message recording saved and pinned in the audio cache.
- **Analytics** has 12 views at 1600 × 1000 and one compact view at 680 × 540. The packaged application opened an Analytics-owned capture of 43 bundled synthetic conversations. The production backend and analysis workers calculated the results shown in Overview, Explorer, Relationships and Evidence.
- **Alternative** has 13 views at 1600 × 1000. The native application opened its bundled fictional Demo and a synthetic reading-list notebook. The speech views show a locally generated Pocket TTS Alba sample and a separate pinned conversation recording. The two HTML views show the notebook inside the native preview surface.

All three capture drivers supplied the result of the single-instance lock because the capture environment restricted its Unix socket. The production renderer ran with its sandbox enabled. The records identify the precise application inputs and conditions for each set. Desktop screenshots use 100% application zoom.

## Browser Preview and Demo captures

The browser opened the self-contained 1.5.0 HTML files offline in isolated profiles at 1440 × 1000 and 100% zoom. Reader shows a compact conversation header and a saved chart. Alternative shows the field kit and a survey diagram. Analytics shows calculated overview statistics and the responses behind a selected result.

The [capture records](capture-1.5.0.json) give the file, caption, dimensions and SHA-256 checksum of every image. The published website’s `_manual-source/images.json` maps the original PNG names to their offline payloads. The [galleries](content/Screenshots/index.md) explain the controls and the data shown.

The README image filenames and the separate dark Reader Audio cache capture are documented in `extras/SCREENSHOTS.md`.
