# Alternative 1.5.0 verification

The candidate passed all 254 Node tests with Node.js 26.15.0. Headless Chromium exercised the 13-conversation offline demo, ten Reader parity checks, rich cards, reserved widget names, exact CodeBlock copying, image loading and sizing, source citations, highlighting, startup and saved JSON rendering. The guide and compatibility runs recorded zero external requests and zero page errors. Image network behavior was verified separately with controlled successful and unavailable fixtures.

The public icon verifier compared every shipped SVG tree and its attributes with pinned upstream sources. It matched 745 Apps SDK UI shapes and 1,535 Lucide shapes. The on-device importer returned the 177 remaining original shape records byte-for-byte from a recognized local viewer. Reader loaded the resulting catalogue and a rejected viewer preserved it. The standalone demo includes the public shape catalogue and notices. Release CI separately records the operating-system and archive-specific results.

## Historical Alternative 1.4.0 verification

The 1.4.0 candidate adds optional speech and separate scrolling TTS settings panes while preserving public image-request privacy, corrupted-preference recovery, server APIs and existing renderers.

- 129 Node tests passed, with no failures or skips, including the existing app regressions and speech service, credential, cache, cancellation and trusted-bridge checks.
- Four Python packaging tests passed, covering required TTS asset staging, inventory parity and fail-closed behavior for missing or modified payloads.
- Speech browser acceptance passed 14 groups: disabled defaults, all four memory limits, draft voice testing, real PCM playback and analyser output, cancellation, silent input, pause before audio arrival, seek/replay, streamed completion, volume and 24 repeated pointer play/pause interactions, API recording preference auto-save/reopening and correct recording-provider playback labels.
- All four TTS sections were checked after scrolling in light/dark at 1280 × 850 and 680 × 540. The tab rows remain outside the scrolling content; hit testing confirms content cannot paint over them. Playback bars and dialogs remain within the viewport. No renderer errors or network requests occurred in these isolated browser checks.
- Native Linux screenshots were captured from the actual Electron 45.1.0 app with a temporary profile and bundled synthetic conversations: nine views include all four TTS settings pages. No renderer errors or HTTP(S) requests occurred.
- The self-contained HTML demo builds successfully and labels its generated test tone. It neither invokes native speech engines nor contacts speech services.

Remote-provider tests use isolated fixtures, not live paid API requests. CPU execution and final Windows/Linux package validation are reported by the suite build. The historical verification sections below are retained with their original version/runtime context.

---

# Alternative 1.2.0 source verification

Prepared 26 October 2026. This update adds display-only JSON formatting and canonical special-character native paths. Existing public image credential controls, corrupt-state protection, profile identity, server API, synthetic demo and pinned runtime remain preserved. No conversation or settings migration is introduced.

- **51 isolated unit tests passed**, with no failures or skips, under Node.js 24.22.1. The suite includes JSON token fidelity, conservative display repair/fallback, visibility and source identity, Windows/POSIX/UNC trust boundaries, read-only server behavior, image credential controls and corrupt-state preservation.
- New browser/native acceptance scripts cover literal JSON safety, raw message copy/export versus formatted code copy, three archive input forms, hidden thoughts and light/dark minimum-window geometry. Native-path acceptance covers sandboxed preload/IPC, state save/reload and public version identity under a synthetic special-character path.
- Local native source checks passed all **9 JSON groups and 4 light/dark layouts**, plus **3 special-path/IPC/state groups**, with zero renderer exceptions and no JSON fixture network requests. They used an available Electron 44.4.5 runtime and temporary root-host sandbox/single-instance accommodations; they are not validation of the release-pinned Electron 44.9.1 packages.
- A generated corpus of **5,000 synthetic cases** matched the current Reader JSON formatter exactly. Offline demo generation and application/build-script syntax checks passed.
- Public release workflow and package results are recorded by the suite verification report. Historical results below are baseline evidence, not new executions of 1.2.0.

---

# Alternative 1.1.0 source verification

Prepared 23 October 2026 as an unpublished candidate. No commits or GitHub uploads were made during this preparation.

- **31 unit tests passed**, with no failures or skips. Coverage includes existing server adapters, scoped identity/pagination, preserved corrupt settings, additive image preference migration, conservative empty-envelope filtering, and image-only request/response credential controls.
- The focused image-loading browser check passed four groups covering click mode with no initial network requests, keyboard activation in the renderer, linked-image browser isolation, themed failure artwork, automatic mode/cancellation, safe sources and disposal.
- The image-sizing browser check passed all **eight layouts**, including light/dark desktop, reading width/focus changes, and the 680 × 540 minimum window. Nine generated raster fixtures cover small/large landscapes, portraits, panoramas, square, emphasized standalone, inline, table and narrow rich-column contexts.
- Content rendering, offline demo (12 checks), conversational guides (10), Reader parity (9), syntax highlighting (10) and startup (12) browser suites passed. Network requests were absent except for explicitly intercepted synthetic image fixtures. The startup recovery suite generated its intentional test error only.
- The public vendor tree, synthetic demo-data source, assets and server client remain byte-identical to the public 1.0.0 baseline. The newer public Mermaid/DOMPurify/KaTeX bundle and public profile identity remain preserved.
- The standalone HTML demo is rebuilt from the exact candidate renderer. Node.js 24.19.0, npm 11.9.0 and Electron 44.9.1 remain the pinned public toolchain.

These are source/browser results. Native package and GUI results are recorded separately by the suite candidate verification report. Historical results below are retained as baseline evidence, not presented as new checks of 1.1.0.

---

# Alternative 1.0.0 verification

Public release preparation: 21 October 2026.

## Executed checks

- The existing server-adapter and isolated state suite passed **21 tests**, with zero failures or skips. It covers exact multi-conversation identity, paged search, expiry, stock-server limits, URL/response restrictions, cancellation and independent preference storage. Two release-audit regressions additionally verify that corrupt or oversized settings cannot be overwritten by autosave or close-flush attempts, and that explicit closed-profile recovery permits normal saving again.
- Application entry-point syntax and Python build-script compilation passed.
- The final publication audit also passed the content-rendering, syntax-highlighting, complete offline-demo, demo-guide and startup browser suites using an installed headless Chromium runtime. These cover rich rendering, safe links and copying, all 13 demonstration conversations, role/collection searches, light/dark and minimum-window layouts, offline route boundaries, and the persistent session-only recovery warning. Browser results are distinct from native OS acceptance checks.
- The highlighter and Mermaid repair adapter regenerate byte-for-byte from their included source.
- The Windows portable ZIP passed CRC integrity, root-native-EXE and public-version checks.
- The initial package validator checked all three native package formats and compared **32 application files per package** with the then-current source. Final CI repeats source parity and official runtime inventory/hash checks after the additional source-access notices and runtime update.
- Linux portable and Debian entry points resolve directly to native ELF executables. Debian ownership, executable modes, the 04755 sandbox helper and desktop entry passed inspection. No launcher scripts or build-only tools are present in runtime packages.
- The exact renderer builds into a standalone offline HTML demo. The demo fixtures are synthetic.
- Manual-capture native Linux Electron 44.4.5 checks passed through the real app: 13 demo conversations, light and dark themes, public version 1.0.0 in Settings, text search with the two expected results, opening the matching conversation, and the server connection dialog. The five manual PNGs were visually inspected. No renderer exceptions or HTTP(S) requests occurred. The harness used an isolated temporary profile, Xvfb, and test-only sandbox/single-instance accommodations; production entry points were unchanged.

The historical packaging and screenshot results are in `verification/package-validation.json` and `verification/native-capture.json`. Final package reports are generated by the successful **Build desktop packages** workflow.

## Toolchain

The final release pins Node.js 24.19.0 LTS, npm 11.9.0 and Electron 44.9.1. The manual screenshots above were captured earlier with Electron 44.4.5; their recorded runtime is preserved. Official runtime ZIP digests are pinned in `scripts/build.py`. Application package version is 1.0.0; the Windows numeric file/product version is 1.0.0.0. Historical development revision numbers are absent from public application metadata.

## Limits

Final CI checks native Windows and Linux runtime identity by launching each staged executable in Electron’s Node mode; this does not test Windows GUI interaction. Linux installation and sandbox operation vary by distribution and remain target-system checks. The native Linux capture exercised demo workflows, not connection to a live private archive. No previous private development evidence is presented as a fresh test of this release.
