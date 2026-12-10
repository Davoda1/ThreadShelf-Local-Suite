# ThreadShelf Local Reader

**Public edition 1.5.0 · Windows x64 and GNU/Linux amd64**

An independent desktop archive and reader for exported AI conversations, with optional read access to a ThreadShelf server. Original exported messages remain available while the reading interface adds Markdown, code highlighting, mathematics, diagrams, supported rich content, saved reading and local search.

Part of [ThreadShelf Local Suite](https://github.com/Davoda1/ThreadShelf-Local-Suite). The original [ThreadShelf project](https://github.com/ChrystianSchutz/ThreadShelf) provides the optional server. See the suite's illustrated Gopher manual for the full user guide.

Reader 1.5.0 recognizes earlier copies of the same server conversation when a provider alias or ZIP member name changes. It preserves local-only conversations, provenance, bookmarks and reading positions. Analytics 1.5.0 can capture the committed Reader archive read-only. The built-in multilingual search keeps its model and index identity when opening a verified 1.4.7 cache.

Saved conversations can display stacked bars, nested layouts, checklists and image or product carousels using data from the original message. Reader includes 2,280 export-viewer icon shapes. To add the other 177 from a matching viewer on your computer, open **Settings → Appearance → Import export viewer icons**. Reader and Alternative share the resulting local catalogue.

Version 1.4.7 improved archived ChatGPT rendering, added visual hiding of intermediate JSON-only responses, and introduced a collapsible conversation header.

Version 1.4.5 corrected provider-aware merging and duplicate cleanup, added bounded parallel import processing and visible cleanup progress, fixed HTML preview placement and scrolling, and added optional code wrapping and line numbers.

Reader includes per-message Text-to-Speech with bundled Pocket TTS and Kokoro CPU voices, optional remote providers, streaming playback, encrypted saved keys, and independent audio-cache controls. Speech starts disabled. Open **Settings → Text-to-Speech**, choose a provider under **Providers & voices**, optionally use **Audio test**, and press **Save**. Use a message’s speaker button to play, pause, seek, replay or stop. Read [Text-to-Speech](tts/README.md) for storage, credential and provider details.

**Prefer API recordings** is on by default. For the same conversation and unchanged full message, playback chooses a valid pinned recording first, then available API audio, then an exact match for the spoken text and selected generation settings. Disabling this option keeps pinned recordings first and otherwise uses only exact matches. API audio includes self-hosted speech endpoints, ElevenLabs, OpenAI and OpenRouter; this preference never makes a new provider request by itself. A reused recording preserves its original voice and code/citation selection, even if those settings have changed. To hear a different reading, unpin the recording and turn this preference off. New recordings use the unchanged full message for cross-settings reuse; an exact spoken-text and generation-settings match remains reusable after excluded-content edits. Older recordings are reused only when their stored spoken-text or synthesis identity proves a match. Pinned files are never overwritten; a replacement for a missing or corrupt pinned recording can be saved separately when caching and space permit. Persistent files are considered only while the disk cache is enabled; eligible session recordings can be reused with disk caching off.

The reader uses bundled MathJax 4.1.3 with compatibility settings that preserve the established equation appearance. Exported ChatGPT/Codex file references display as readable file cards with consistent document icons; original message copy and export remain unchanged.

## Install

- **Windows:** Extract `ThreadShelf-Local-Reader-1.5.0-Windows-x64-Portable.zip` and run `ThreadShelf Local Reader.exe` at the extraction root. Keep all accompanying files together.
- **Linux portable:** Extract `ThreadShelf-Local-Reader-1.5.0-Linux-amd64.tar.gz` and run the root `threadshelf-local-reader` native executable. Preserve its adjacent runtime files and executable permissions.
- **Debian/Ubuntu:** Install `threadshelf-local-reader_1.5.0_amd64.deb` using your package manager or `sudo apt install ./threadshelf-local-reader_1.5.0_amd64.deb`. Launch it from the application menu.

The distributions include their Electron runtime. Users do not need Node.js, npm, Python or a GPU for the bundled voices. Windows executables are unsigned. Linux requires the desktop libraries listed by the DEB; use the DEB where distribution sandbox policies prevent the portable application from starting. Do not disable the sandbox for ordinary use.

## First session

1. Start in **Local** mode and import an export file or folder through the file picker. Choose a destination collection.
2. Browse the conversation list and open a conversation. Filters, sorting, paging or continuous list scrolling help navigate larger archives.
3. Use text search for literal content. Local semantic search requires an explicitly installed embedding model and a prepared index; an optional Ollama connection provides another supported search route.
4. Open **Settings** to select the interface language, appearance, reading controls, source settings and other preferences.
5. Use **Saved reading** for bookmarks, recent conversations and saved reading positions.

Supported import adapters include ChatGPT, Claude/Anthropic, Gemini/Google AI Studio, Grok, OpenRouter, LM Studio, Meta, Venice and supported normalized exports. Provider export formats vary; an unavailable or unrecognized export is reported rather than silently fabricated.

## Duplicate cleanup

**Settings → Database Manager → Deduplication** shows the automatic rules and opens **Review conversation cleanup**. Comparisons stay within each collection. For providers with reliable conversation IDs, provider plus ID establishes identity; different IDs remain separate even when titles and prompts match. VeniceAI uses conservative content matching because its IDs are unreliable. Grok/xAI additionally removes qualifying unanswered export artifacts and superseded variants. Imports and server copies merge while processing, using bounded workers and disk-space checks.

Review shows progress, survivor/removal reasons, expanded database size and checked free disk space. Closing and reopening it preserves the running scan, results and selection. Single unanswered prompts from providers other than Grok use a separate, default-off setting with confirmation. Superseded copies are deleted, including old hidden copies stored inside retained records. Saved reading follows the survivor, and stale review results require a rescan. See [Duplicate cleanup](docs/Deduplication.md).

## Local archive and optional server

Local and Server are independent sources. Reading from a server does not automatically import that server's archive. Explicit server import copies selected data into the local archive. Enter your own server URL in Settings; the default is `http://localhost:3000/`.

Complete cursor-paged server search needs the suite's [ThreadShelf server patch](https://github.com/Davoda1/ThreadShelf-Local-Suite/tree/master/server-patch). The bundled `server-support/README.md` points to the patch instructions. The original server is obtained separately from the upstream repository.

The standalone Local Analytics application can capture supported Reader archive data through Analytics' read-only adapter. Reader's integrated **Activity** and server **Insights** views are separate features.

## Reading and appearance

The collapse button beside the conversation Close control rolls the header into a 40 px title/provider/date strip. It follows the selected theme and existing motion preference. The last expanded or collapsed position is saved automatically across conversations, Local/Server switches and application restarts.

Reading settings can hide eligible intermediate JSON-only assistant responses visually. Search results pointing to those hidden bubbles are omitted from the displayed page; the search query, indexing, totals, ordering, pagination, archive and analytics stay unchanged. Toggling reuses the loaded page without scanning the library.

**Settings → Reading → Wrap long code lines** and **Show code line numbers** start disabled. Wrapping changes only the display; line numbers appear only with visible Code and are excluded from selected/copied/exported source. HTML, SVG, Mermaid and chart renderings have no line-number gutter.

Ordinary message text supports a bounded set of safe HTML formatting and inline CSS, including `<mark>` and text/background colours. Scripts, event attributes, resource-bearing CSS and global styling remain inert. VeniceAI `^1^` numeric references use small, theme-aware citation badges; missing source metadata is never invented. Code and math stay literal, and original copying/export is unchanged.

Complete HTML5 code blocks tagged `html`, `htm`, `html5`, `unknown` or left untagged gain a **Render / Code** control. They start in Code view. Render runs embedded HTML/CSS/JavaScript in a separate temporary sandbox with no application API, archive access or Node.js. **Settings → Reading → Allow external resources in HTML previews** starts enabled and permits guarded public HTTPS resources only; switching it off closes active previews. Private/local destinations, HTTP, popups, device permissions and arbitrary navigation remain blocked. This is separate from conversation image settings. The preview uses the full code-block interior at 16:9 with a transparent loading state. It stays clipped to its reading-pane location before and during scrolling. Returning to Code or leaving the conversation destroys the preview. The offline demo cannot execute these native previews. See [HTML previews](docs/HTML-Previews.md).


Grok XML cards render as citations, media placeholders, supported charts, or labelled archive panels with SVG icons and original-source inspection. ChatGPT source/file references, entities, source lists and archived widgets use metadata already present in the export. Missing references stay unresolved; unsupported interactive content remains inert. Inline and fenced code preserve literal markers, and whole-message Copy/export retains the exact original source.

The Reader supports code copying, an in-conversation find control, message outlines, collapsed prompts and exported reasoning, tables, mathematical formulas and Mermaid diagrams. A deterministic repair may be offered for imperfect Mermaid syntax; the original archived text is preserved. Unsupported rich content stays readable where possible, with theme-aware image placeholders when needed.

Code blocks with no language tag or an `svg` or `xml` tag gain an **SVG / Code** toggle when they contain one complete, valid SVG document. Whitespace and XML comments outside the root are allowed. Raw SVG, strict Base64 and `data:image/svg+xml;base64,` input are supported; HTML containing embedded SVG, extra content, malformed input and other language tags stay as code. Blocks start in Code view. Copy returns the same original source in either view, including Base64 when supplied. The preview is an inert image: scripts and external resources are disabled.

Online images can load **automatically** (the default) or **on click** through Settings → Appearance. Images load inside the conversation, keep their aspect ratio, and stay within the reading pane. Failed loads use a theme-aware placeholder. Structurally empty ChatGPT status records are hidden from the view; substantive text, source indexes and stored records remain intact.

Standalone assistant and reasoning JSON is displayed as indented, highlighted code. Whole-message Copy and conversation export retain the original source, including duplicate keys and exact number spelling. Empty internal status responses remain hidden; ordinary Markdown and existing code blocks keep their established behavior.

An optional **Resources Cache** is available in Settings → Database manager. Caching starts disabled. When enabled, loaded supported images can be reused offline, with per-conversation and clear-all controls. It is separate from the conversation archive and backups. See [Images and Resources Cache](docs/Images-and-Cache.md).

Color mode follows **System**, **Light** or **Dark** independently of the interface palette and code palette. Nineteen interface palettes include Platinum Plus and Professional. Platinum Plus has an opaque, unblurred thread header and Settings window. Ten code palettes include VS Code, Xcode Classic and Ayu.

Wave video backgrounds are optional and bundled for offline playback. Optional welcome-page fireworks require both wave and welcome video preferences, and an offline holiday decision made at startup. Conversations keep the normal light/dark wave loop. See [Themes](docs/Themes.md) and [Holidays](docs/Holidays.md).

## Data and backups

Default application data directories:

- Windows: `%APPDATA%\ThreadShelf Local Reader`
- Linux: `${XDG_CONFIG_HOME:-~/.config}/ThreadShelf Local Reader`

These contain the local archive, search data, preferences, saved reading and a separately managed optional image cache. Upgrading from public 1.0.0 or 1.1.0 keeps the same profile and archive format; no reimport is required. The application directory is not the data directory. Use **Database manager** to inspect, organize, back up or restore the local archive. Review destructive-operation previews before confirming. Store backups outside the application profile. See [Storage](docs/Storage.md) and [Database manager](docs/DATABASE-MANAGER.md).

Import and export actions use explicit file selection. Remote model setup and server connections are user-selected operations. Public demonstrations and test fixtures contain synthetic content.

## Build from source

Pinned release tools: **Node.js 26.15.0 LTS**, **Electron 45.7.0**, and an isolated managed copy of **npm 12.2.3** with its bundled Undici replaced by the complete official **6.29.2** package. The helper verifies pinned archive integrity and the resulting files before use. This is a documented local modification of npm, not an official patched npm release, and does not change global npm. See [Toolchain](docs/Toolchain.md).

Reader pins `onnxruntime-web`, `onnxruntime-node` and `onnxruntime-common` to stable **1.31.1**. The reproducible Transformers 4.3.2 integration loads its privacy-checked source entry with those external dependencies. See [ONNX source and build details](licenses/ONNX-SOURCE-ACCESS.md).

Run these commands from the Reader application directory in a source checkout or source archive. The build helper is included in source distributions; packaged desktop applications do not include it or require npm.

```sh
node scripts/npm-toolchain.mjs -- ci --include=optional
node scripts/npm-toolchain.mjs -- run build
node scripts/npm-toolchain.mjs -- test
node scripts/package.mjs --linux
node scripts/package.mjs --win32
```

The Linux target creates the TAR.GZ and DEB. Windows target packaging creates the portable ZIP. DEB creation requires Linux and `dpkg-deb`. Required build/runtime downloads need network access or verified caches. `scripts/run.sh`, `scripts/run.ps1` and `scripts/run.cmd` are development conveniences, excluded from GUI entry points.

To create the optional offline HTML preview, run `node scripts/preview.mjs` after installing dependencies. It embeds synthetic examples and media; native-only operations are labelled unavailable.

## Technical reference

- [Images and Resources Cache](docs/Images-and-Cache.md)
- [Search](docs/Search.md)
- [Activity](docs/Activity.md)
- [Code highlighting](docs/Code-Highlighting.md)
- [Rich rendering](docs/Rich-Rendering.md)
- [Architecture](ARCHITECTURE.md)
- [Native packaging policy](docs/Packaging-Policy.md)

## License and attribution

Copyright (c) 2026 davoda1. Original application code is MIT licensed. Third-party code, fonts, data, codecs and media retain their applicable terms; see [LICENSE](LICENSE), [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) and `licenses/`. Holiday data is separately licensed CC BY-SA 3.0. This project is independently maintained and is not an official upstream ThreadShelf release.
