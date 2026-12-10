# Screenshot provenance

This edition of the 1.5.0 manual has 53 gallery images covering 41 subjects. Twelve subjects appear in both light and dark themes. The other 29 appear only in the theme in which they were captured. The 45 native screenshots show the Linux applications on X11 with Electron 45.7.0. Eight show the Reader and Analytics browser Previews and the Alternative Demo. All conversations, searches and reported metrics come from synthetic data.

The original v1.5.0 offline manual ZIP contains 50 gallery images. This edition adds three existing dark captures to those galleries. The published originals were the Reader Audio cache image in the README and the Overview and Evidence images in the Analytics component guide. The capture records identify their original paths and SHA-256 checksums.

## Native desktop captures

- **Reader** has 19 screenshots at 1440 × 1000. The packaged Reader runtime and application files opened an isolated local archive containing a fictional harbour field notebook and duplicate conversation pairs. The X11 compositor captured the embedded HTML guest. The speech views use a real recording generated locally by the bundled Pocket TTS Alba voice, including a message recording saved and pinned in the audio cache.
- **Analytics** has 12 views at 1600 × 1000 and one compact view at 680 × 540. The packaged application opened an Analytics-owned capture of 43 bundled synthetic conversations. The production backend and analysis workers calculated the results shown in Overview, Explorer, Relationships and Evidence.
- **Alternative** has 13 views at 1600 × 1000. The native application opened its bundled fictional Demo and a synthetic reading-list notebook. The speech views show a locally generated Pocket TTS Alba sample and a separate pinned conversation recording. The two HTML views show the notebook inside the native preview surface.

All three capture drivers supplied the result of the single-instance lock because the capture environment restricted its Unix socket. The production renderer ran with its sandbox enabled. The records identify the precise application inputs and conditions for each set. Desktop screenshots use 100% application zoom.

## Browser Preview and Demo captures

The browser opened the self-contained 1.5.0 HTML files offline in isolated profiles at 1440 × 1000 and 100% zoom. Two Reader images show a compact conversation header and a saved chart. Two Alternative images show the field kit and a survey diagram. Four Analytics images show the Overview statistics and the responses behind a selected result in both themes. The recorded Analytics Preview is a source-built documentation capture. The standalone HTML release downloads are the Reader Preview and the Alternative Demo.

The [capture records](capture-1.5.0.json) give the file, caption, dimensions and SHA-256 checksum of every image. The published website’s `_manual-source/images.json` maps the original PNG names to their offline payloads. The [galleries](content/Screenshots/index.md) explain the controls and the data shown.

The README image filenames are documented in `extras/SCREENSHOTS.md`. Its dark Reader Audio cache image also appears in the Reader gallery.
