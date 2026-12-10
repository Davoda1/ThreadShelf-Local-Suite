# Release procedure

All three 1.5.0 applications use Electron 45.7.0. Stage nine native packages, the two standalone HTML previews, exact tagged source ZIP and TAR.GZ archives, the 1.5.0 offline manual, the runtime source update, verification report and evidence ZIP, and one release-wide checksum. The source update supplies the delta from the original 1.3.0 runtime collection to the shipped Electron, Chromium and embedded Node versions. The ONNX source collection and sharp/libvips source companion retain their original release links.

Reader and Alternative add image carousels and export-viewer icons. The matching Analytics and Reader builds must preserve read-only access, record identity and capture interoperability. The publication gate requires native evidence for both supported compression formats and compatibility with published 1.4.7 captures. Current source-level evidence is under [verification/1.5.0](verification/1.5.0/).

1. Review changes and ensure application version metadata agrees with the intended release.
2. Build the affected components with the pinned toolchain; run tests and package validators.
3. Rebuild the manual and check links, search and screenshots if its content changes; preserve the existing manual for application-only updates.
4. Run the public-tree check and review the complete source/release inputs for private data.
5. Stage exactly three packages per updated application: Windows ZIP, Linux TAR.GZ and DEB. Include a complete source snapshot of the tested commit. Preserve direct links to unchanged applications and the Native-Sources companion and **every numbered Runtime-Sources part** described in the component source notices. Refresh source companions when their covered dependencies change. Keep the numbered 1.3.0 source ZIP parts intact; extract only their metadata ZIPs and use the offline assemblers described in [source verification](RUNTIME-SOURCE-PREPARATION.md).
6. Create a single release-level `SHA256SUM.txt` covering every asset attached to the new release except the checksum file itself. Keep unchanged assets and their original checksum manifest in the earlier release; do not rename them as a new application version.
7. Verify checksums after copying or downloading the distribution.
8. Commit the reviewed implementation to `master` with a descriptive title and body, then push the version tag for that exact commit. A tag push runs all six native package jobs. Reader/Alternative Linux jobs also build the HTML demos and run the focused MathJax, file-citation and inline-formatting gates; Reader additionally exercises native duplicate cleanup and settings layouts. Both native hosts execute isolated HTML-preview security and lifecycle tests before publication. Manual partial-component workflow runs never publish releases.
9. After all six package jobs and the three package-set qualification jobs succeed, the tag-only publication job downloads their artifacts. `tools/assemble-release.py` requires successful native validation/GUI records, buffered/streaming CPU speech evidence for Reader/Alternative, and tagged-commit publication ledgers, verifies all input bytes, creates exact `git archive` source ZIP/TAR.GZ files and the offline manual ZIP, builds the hash-pinned runtime source-update TAR.GZ, and generates the verification report/evidence ZIP and single checksum manifest. It uploads to a draft, verifies the complete GitHub asset name/size/SHA-256 ledger, then publishes. Failed gates leave the release unpublished; draft retries may replace the same assets. An already public release is only accepted as an identical no-op and is never partially overwritten. The separate Checks workflow retains its own status; its result is not inferred from the package jobs.

For **1.2.0**, Reader and Alternative supply six new native packages, two HTML previews, the complete source ZIP/TAR.GZ and a verification report, plus one checksum manifest. Analytics remains **1.0.0**. The offline manual, Native-Sources and all three Runtime-Sources parts remain at **v1.0.0**. The root README and release notes link to the exact current component downloads across the current and earlier releases. The old combined `1.0.0-Releases.tar.gz` remains a historical 1.0.0 bundle.

## Asynchronous publication

The release workflow performs its validation and publication gates without requiring an interactive session to wait for CI. After pushing a tag, report the workflow as queued or running until GitHub records its actual result. Do not claim completed packages, passed CI or a published release before those statuses exist. The generated report records only successful native package jobs and their exact evidence. The maintainer may rerun a failed workflow after correcting the cause. Only the publication job receives `contents: write`; build jobs retain read-only repository access.

## Resume publication after a publisher-only failure

If all six native package jobs passed but the publication job failed, run **Publish validated release** (`publish-release.yml`) from `master`, supplying the existing release tag and original package workflow run ID. The workflow uses the corrected publisher from `master` with the unchanged tagged application source. It verifies the original repository, workflow, tag/commit and all six successful package jobs before downloading their existing artifacts. It then repeats assembly and asset verification and publishes the draft. No application rebuild or tag replacement is needed.

Drafts are resolved through the authenticated release list and read/published by numeric release ID. The tag lookup endpoint may return 404 for an existing draft and must not be used to establish that a draft is absent. Existing public releases remain protected against differing replacement assets.

## Windows checksum verification

Run this PowerShell code in a directory containing the files listed in the chosen release's checksum manifest. It accepts the SHA-256 manifest's two-space separator and fails on a missing file or mismatch. If downloading individual files only, compare their `Get-FileHash -Algorithm SHA256` output with the corresponding manifest entries.

```powershell
$failed = $false
Get-Content -LiteralPath '.\SHA256SUM.txt' | ForEach-Object {
    if ($_ -match '^([0-9a-fA-F]{64})  (.+)$') {
        $expected = $Matches[1].ToLowerInvariant()
        $relative = $Matches[2]
        if (-not (Test-Path -LiteralPath $relative -PathType Leaf)) {
            Write-Host "MISSING $relative"
            $failed = $true
        } else {
            $actual = (Get-FileHash -LiteralPath $relative -Algorithm SHA256).Hash.ToLowerInvariant()
            if ($actual -ne $expected) {
                Write-Host "MISMATCH $relative"
                $failed = $true
            } else {
                Write-Host "OK $relative"
            }
        }
    } elseif ($_.Trim()) {
        throw 'Malformed checksum manifest line.'
    }
}
if ($failed) { throw 'Checksum verification failed.' }
```

On GNU/Linux, use `sha256sum -c SHA256SUM.txt` from the same directory.

## Source archive versus release archive

The source archive is an extracted repository snapshot containing code, tests, notices, build tools and both editable/built documentation. It excludes `.git` history, ordinary installed dependencies, build caches, personal state and native release packages. Intentional vendored dependency source and required codec assets are retained.

The historical 1.0.0 combined release archive is a distribution container with nine native packages and an offline manual. Versions 1.1.0 and 1.2.0 use individual component downloads and does not replace that historical container.

The separate `ThreadShelf-Local-Suite-1.0.0-Native-Sources.tar.gz` supplies the covered native dependency sources, patches and build recipes. **All numbered** `ThreadShelf-Local-Suite-1.0.0-Runtime-Sources-*.tar.gz` parts supply the complete pinned runtime Git dependency graph and supplemental build sources/data described in the source manifest. Both companions are release assets beside the binaries; they are separate from the combined application release archive.

Offer direct links to the current suite source and all applicable shared source companions beside the binary downloads, even when unchanged companions remain in an earlier release. Preserve component notices, manifests, provenance, build data and rebuild instructions. Use each asset's original release checksum manifest. See [BUILD.md](BUILD.md) for verification/assembly commands and [runtime source access](../apps/reader/licenses/ELECTRON-SOURCE-ACCESS.md) for exact coverage and external SDK/tool prerequisites.

### Package compatibility and privacy evidence

For 1.5.0 the complete native build runs three additional jobs using the package ledgers and the actual release archives. Windows tests the portable Reader and Analytics ZIPs. Linux tests the TARs on X11 and native headless Wayland. A separate job installs all three DEBs in signed Devuan Excalibur userspace with OpenRC on the hosted Linux kernel and runs the installed launchers as an unprivileged user. The compositor must observe a visible xdg-shell window for each application. The Linux TAR job exercises the packaged search adapters against both exact server releases.

The Reader and Analytics cases retain the exact question, answer and source identities through archive capture, reopen, merge, offline reindex, cleanup and restore. They cover 7z and ZIP6 and open a capture created by the published 1.4.7 Analytics binary. Hashes of the Reader profile before and after each Analytics session establish read-only access.

Each native job scans its actual ZIP, TAR or DEB and any generated standalone demo or preview before uploading artifacts. The scan inspects application text and bundled text data URLs, recognizes ASAR contents, and checks for credential signatures, literal home paths, private endpoints, private profile filenames and personal-edition branding. Third-party legal text, dependency trees and speech-runtime assets have separate integrity checks. Diagnostics report a rule and hashed member identifier. Publication and recovery match the resulting receipts to every package and preview SHA-256 and verify the full offline manual ZIP against the reviewed website manifest.
