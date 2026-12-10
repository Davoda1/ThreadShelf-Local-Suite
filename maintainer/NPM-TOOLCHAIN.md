# Managed npm toolchain

Suite 1.5.0 builds use **Node.js 26.15.0 LTS** and an isolated, verified copy of
**npm 12.2.3**. The bootstrap replaces complete upstream dependency packages:
Undici **6.29.2**, glob **14.0.9**, minimatch **11.0.12**, path-scurry **3.0.3**,
`@isaacs/nonrecursive-glob-match` **1.1.0** and tar **7.5.24**. npm still reports **12.2.3**. This
managed profile is a local toolchain modification, not an official npm release.

Official npm 12.2.3 already includes Undici 6.29.1. The regression check exercises both
the pristine and managed versions. The glob 14 line matches `@electron/asar`’s
published dependency range. The managed profile updates tar, glob and minimatch
to the latest compatible patches. On December 10, 2026 the npm registry reported 21 high
and one moderate advisory for tar 7.5.24.
The upstream tar 8 API returns Web Streams and a clean install test confirmed
that it cannot serve npm 12.2.3’s pacote 22 Node-stream extractor. The latest
stable pacote 22.0.2 still declares `tar: ^7.4.3`. This exposure
applies to maintenance of package archives by the build tool. The application lockfiles
and Electron's embedded runtime are independent of these build dependencies.
No npm toolchain files enter desktop packages.

## Commands

Select Node 26.15.0 first. From the repository root:

```sh
node tools/npm.mjs --report
```

Pass npm arguments after `--`; commands retain the current working directory.
From an application directory:

```sh
node scripts/npm-toolchain.mjs -- ci
node scripts/npm-toolchain.mjs -- test
node scripts/npm-toolchain.mjs -- run build
```

From `tools/mermaid-bundle`, use `node ../npm.mjs -- ci --ignore-scripts`.
An absolute path to `tools/npm.mjs` works from any project directory. Reader and
Analytics include identical standalone helpers. Source run.sh/run.ps1 wrappers,
the suite build helper and CI all use the same managed profile.

Preparation downloads pinned official registry archives, verifies SHA-512
integrity before extraction, and verifies the complete resulting file tree.
It does not execute package lifecycle scripts, change global npm, or fall back
to an unverified system copy. All seven archive URLs and SHA-512 values are in
`apps/reader/scripts/npm-toolchain.mjs` and its identical Analytics copy.

## Exact upstream inputs

These archive SHA-256 hashes were independently measured from the downloaded
bytes, in addition to the pinned SHA-512 checks. They are not publisher signatures.

| Package | Version | Compressed bytes | SHA-256 |
| --- | --- | ---: | --- |
| npm | 12.2.3 | 3,072,353 | `fa0711dd513fa1386bbad3962a292cb813461cb57dedf07d6eb7efe76dffe897` |
| undici | 6.29.2 | 299,286 | `34fa0efc6d579df3d7519bdcd17ada0d9f5dfe5f655b76481a2bd5c9e43e76fb` |
| glob | 14.0.9 | 459,058 | `2496cc925f2b0e50b74b565ba97add36146ee3cf995c3e602f2a9e5a4333c0ba` |
| minimatch | 11.0.12 | 126,366 | `f71e452f231d8f2530f6198aa88622753d3a34fbcac49a22a74d09275f80645a` |
| path-scurry | 3.0.3 | 106,766 | `04c716229f6826ef24c96592d30a2433f0956bb8df9575ea06b3c8a3c5404157` |
| @isaacs/nonrecursive-glob-match | 1.1.0 | 106,359 | `d8eab172188bcaa83b950160fcd7c0b9dc68f44f7c470660e5d7f4c8a437d658` |
| tar | 7.5.24 | 472,688 | `c6720e7bb10839d1bc01261741b12ec0e5f46d16f15f5e5691ce6bae561d85f6` |

## Verification contract

The managed package contains **2,284 regular files**. Its inventory fingerprint
is `9eda614a02eeed1aad512c72ad1ce454766c0c8b01ed43a91145611ea5a202a6`.
It is SHA-256 over sorted UTF-8 records of relative path, NUL, byte length, NUL,
file SHA-256 and newline. Unexpected files, missing files and symlinks fail the
check. The metadata and command shims live outside this immutable package tree;
command shims are separately checked for contents and executable permissions.

Every managed npm invocation verifies its complete inventory and all replacement
package versions. It additionally checks that node-gyp 13.0.0 resolves the exact
managed Undici path and compatible `^6.25.0` contract. A failed check stops the
command. `npm --version` or application audit output alone cannot establish this.

Extraction preserves the tested Windows subprocess boundary: native Node cwd
selects the destination, archive arguments are relative and use forward slashes,
and GNU tar never receives an absolute Windows drive path or a `-C` argument.

`tools/tests/npm-toolchain.test.mjs` exercises archive tampering, changed and
missing files, dependency resolution, concurrent preparation, command shims,
nested lifecycle re-verification and safe handling of the content-encoding
advisory. Historical npm 12.2.1 validation remains in REVIEW-1.3.0.md; the current
release review records validation performed against this updated profile.
