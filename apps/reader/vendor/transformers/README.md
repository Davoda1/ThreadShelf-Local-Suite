# Transformers.js 4.3.2 with stable ONNX Runtime 1.31.1

This is a local integration build of upstream Transformers.js 4.3.2, identified
as `4.3.2+threadshelf.onnx.1.31.1`. It is not an unmodified upstream distribution.
The ThreadShelf application version is unchanged.

`source/` contains byte-identical upstream `src`, `types`, LICENSE and README
files extracted from the npm archive identified by `source-lock.json`.
Every source file is checked by SHA-256 before rebuilding. The original npm
archive is not included because its prebuilt bundles contain an older ONNX
development runtime. Its upstream URL and SHA-512 integrity remain recorded.

The local package manifest pins `onnxruntime-node`, `onnxruntime-web`, and
`onnxruntime-common` to stable **1.31.1**. All three entry bundles are rebuilt
from source with esbuild **0.28.2**. Dependencies remain external; no ONNX
implementation is copied into the bundles. Node bundles exclude the unused
browser backend, and the browser bundle excludes native-only modules. These
platform exclusions follow upstream's existing platform separation.

The local build also applies the explicit privacy patch in
`scripts/transformers-privacy-patches.mjs`: requested model downloads no longer
send the Transformers version and CI-state User-Agent fingerprint. This patch
is applied to all compiled entries and the installed `src/utils/hub.js` file.
The pristine source inventory remains unchanged for upstream verification.
Content downloads, authentication and model behavior remain available.

After `npm ci`, reproduce the dependency archive using:

```sh
python3 scripts/rebuild-transformers.py
```

The source archive includes the generated local dependency tarball, so normal
`npm ci` does not need to bootstrap this build. The build report records each
bundle's hash, external imports, source-input count and the tarball hash.
The tarball uses sorted members, fixed permissions/owners/timestamps and a
fixed gzip timestamp for reproducibility. Updating it requires refreshing
the application's package lock deliberately.

The license is upstream Apache-2.0, preserved in `source/LICENSE` and in the
installed package. `package-template.json` records the dependency changes;
the privacy patch is separate from the verified upstream source files.
