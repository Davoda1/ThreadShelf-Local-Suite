# ThreadShelf Local Suite 1.5.0 implementation review

Reviewed on 2026-12-10 against public Suite 1.4.7. Reader, Analytics and Alternative use product version 1.5.0, Node.js 26.15.0, managed npm 12.2.3 and Electron 45.7.0. Analytics keeps its existing persisted storage and capture format identifiers.

## Local verification

| Scope | Observed result |
| --- | --- |
| Reader source tests | 1,021 passed, four skipped, zero failures. The 1,025-test run covered the promoted rendering and archive changes. |
| Alternative source tests | 256 passed, zero skips or failures. The offline Demo supplied all 13 authored synthetic conversations. |
| Analytics source tests | 459 passed, zero skips or failures. The full run exercised Reader integration, public captures, evidence and first-window startup, including delayed Wayland paints. |
| Release tooling | 108 tests passed, including compatibility-receipt validation and preservation of historical release behavior. |
| Reader rendering | The component browser run exercised 193 synthetic cases across the recorded appearance settings, including 19 themes, five locales and ten code themes. Archive and Analytics evidence digests matched before and after the rendering checks. |
| Desktop startup preflight | The pinned Electron 45.7.0 opened an isolated, sandboxed BrowserWindow. The full packaged application is qualified in the native jobs. |
| Semantic search | The configured multilingual model ran through the production native and portable workers. Both 7z and ZIP/deflate level 6 retained-index checks preserved the 1.4.7 generation, vector bytes, rankings and scores on the recorded synthetic passages. [Model results](verification/1.5.0/real-model.json) · [7z results](verification/1.5.0/retained-index-7z.json) · [ZIP results](verification/1.5.0/retained-index-zip6.json) |
| Servers | The installer and integrity checks passed 86 tests. All three upstream baselines passed TypeScript checks and byte-for-byte rollback. On Linux, patched upstream 1.5.0 and unmodified Enhanced 1.5.0 each passed 19 search checks using the source adapters and 210 embedded passages. [Server results](../server-patch/validation-1.5.0.json) |
| Manual and screenshots | The 337-file website matched across the standalone manual, Suite, offline rebuild and Git ZIP. The build checked 126 HTML pages and 3,057 relative references. All 50 gallery images retain their previously reviewed checksums. The five README image paths are documented with their current captures. [Qualification](https://github.com/Davoda1/ThreadShelf-Local-Suite/blob/v1.5.0/maintainer/verification/1.5.0/manual-qualification.json) · [Manifest](https://github.com/Davoda1/ThreadShelf-Local-Suite/blob/v1.5.0/maintainer/verification/1.5.0/manual-payload-sha256.txt) |

The Windows source and package jobs exposed a CRLF offset mismatch in fenced Markdown. The corrected Reader preserves the original LF, CRLF and mixed line endings. On both platforms, the native Alternative clipboard assertion also caught an extra newline after fenced code. The regression checks preserve the number of trailing blank lines. The packaged Markdown bundle now exercises both cases before native builds. All four Linux Reader native renderer harnesses passed. Alternative’s code-options harness also passed against its staged Linux payload with the local single-instance test shim. Hosted qualification exercises the production application lock.

A targeted Sway replay of the original Linux packages showed Reader and Alternative opening their first native windows. Analytics loaded its startup page but waited for a hidden window to paint. Analytics now shows the loaded window on Wayland and starts its capture service on the native show event. The release check requires a visible, nonzero xdg-shell surface owned by the launched process.

The Reader cleanup test now waits for the selected deletion to finish before checking the record count. The previous assertion reproduced when the worker was delayed. Both native layout suites and the delayed case passed. The Analytics storage tests cover a report directory disappearing during measurement and the rejection of a persistent hard link. APT resolved the three DEB dependency sets against signed Ubuntu 24.04 indexes. Installed application and display results are recorded by the native workflow.

The preceding 332-file manual passed the Windows-style checkout, repeat ZIP and browser checks. Its 80 browser page loads included eight searches and 400 gallery image decodes. The qualification receipt identifies that payload by its manifest hash. The local workflow review covered the actual working directories, Bash command syntax and repository script paths, including a checkout path containing spaces.

The Linux Alternative TAR.GZ and DEB were built with the normal Suite commands. All 7,209 runtime files matched across the two packages. The DEB provides its executable under /usr/bin and its helper with mode 4755. Native display and installed-package receipts are collected on the hosted lanes.

## Distribution and dependencies

Reader and Alternative ship 2,280 icons with public-source provenance. Each can import the full set of 2,457 from a locally selected matching export viewer. The additional 177 shapes remain in the local user catalogue. The public package includes the importer and its verification map. The original viewer, conversation data and local catalogue stay with the user. [Origin verification](../tools/verify-viewer-icon-origins.py)

The stable server dependency lock reported zero npm audit findings in the recorded run. The separate managed npm build tool has a documented `tar` 7 compatibility constraint. Its audit and affected scope are recorded with the toolchain. [Build-tool audit](verification/1.5.0/profile-audit-final.json) · [Managed npm explanation](NPM-TOOLCHAIN.md)

## Native package and publication evidence

At the time of this source review, the six final native package jobs, three paired compatibility jobs and final asset-ledger verification were pending. The release workflow binds each receipt and package digest to the candidate commit. The resulting `ThreadShelf-Local-Suite-1.5.0-Verification.md`, `ThreadShelf-Local-Suite-1.5.0-Verification-Evidence.zip` and `SHA256SUM.txt` identify the published bytes and completed gates. The independent Checks workflow reports its own outcome.

The three paired jobs cover Windows portable ZIPs, Linux portable TAR.GZ archives and DEBs installed directly on the Ubuntu 24.04 runner. Their scope includes Reader archives and retained Analytics captures, the first Wayland window on Linux and search using the extracted desktop adapters against both 1.5.0 servers. Separate package jobs exercise sandboxed production startup, speech, the native icon import controls and package-privacy checks. All test conversations and search passages are synthetic.

The candidate asset set contains nine native packages, the Reader Preview HTML, the Alternative Demo HTML, two Suite source archives, the offline manual ZIP, the runtime source update, the verification report and evidence ZIP, and the checksum manifest. The README lists exact desktop filenames and links. After extracting the manual, open `ThreadShelf-Local-Suite-1.5.0-Manual/index.html`.
