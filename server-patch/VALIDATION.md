# Search patch validation for Suite 1.5.0

The Linux x64 source run used Node.js 26.15.0 and synthetic test databases.
Exact commits, source and adapter hashes, backend lock digest, audit counts,
and per-target results are in [validation-1.5.0.json](validation-1.5.0.json).

## Executed checks

- 86 integrity, dispatch and installer tests passed. Each target verified its original source, applied the reviewable diff cleanly and restored its tracked files byte for byte after uninstall.
- All three patched servers passed TypeScript checks. Native LanceDB and HTTP tests passed 12 checks for upstream 1.3.0, 24 for 1.4.1 and 26 for 1.5.0. The newest target exercised 13,017 semantic hits, legacy metadata, a malformed collection registry, concurrent writes, and upstream 1.5.0 ranking of code identifiers and ordinary prose.
- All three unpatched sources passed five server and adapter checks each. Reader used its stock live-message search. Alternative showed a bounded result set with an unknown exhaustive total. A 64-row synthetic collection returned the upstream maximum of 50 hits.
- The exact patched upstream 1.5.0 and unmodified Enhanced 1.5.0 sources each passed 19 checks. Both used the stable backend dependency graph and the same four SHA-256-verified MiniLM files from revision `2c4055b12046f11709e9df2c122e59ffbdc2f900`. Each server ingested 210 synthetic passages via HTTP. Each of the 210 stored vectors had 384 finite components and a nonzero norm. English and Hungarian queries retrieved the expected translated passages. Reader pages reached 100, 100 and 10 hits, and Alternative traversed the entire result set using the advertised cursor. These runs used the Suite source adapters. The release workflow separately requires receipts from extracted desktop adapters.
- The backend graph pins Multer 2.5.0, Express 5.3.0 and native, common and web ONNX Runtime 1.31.1. LanceDB 0.29.0 and TypeScript 6.0.3 are the latest stable versions within the upstream source's declared ranges. The lock contains 219 dependencies and zero prereleases. Staging and full-server startup check the installed graph, the three externalized Transformers bundles, and all three ONNX package versions. The full npm audit returned zero findings on December 10, 2026.

The deterministic native tests inject a three-dimensional query vector to isolate ranking and pagination behavior. The two full-server runs use the real multilingual q8 embedding model and the complete server router. Enhanced publishes its current vector-table name in a SQLite registry. The check reads that record and inspects the active LanceDB table.

## Reproduce from the Suite root

```sh
node --test server-patch/tests/integrity.test.mjs server-patch/tests/dispatcher.test.mjs server-patch/1.3.0/tests/installer.test.mjs server-patch/1.4.1/tests/installer.test.mjs server-patch/1.5.0/tests/installer.test.mjs
node server-patch/stage-runtime.mjs ../ThreadShelf
node server-patch/tests/full-server.mjs ../ThreadShelf --stock --suite .
node server-patch/manage.mjs install ../ThreadShelf
node server-patch/1.5.0/tests/run-native.mjs ../ThreadShelf
python3 server-patch/tests/prepare-model.py ../threadshelf-test-model-cache
node server-patch/tests/full-server.mjs ../ThreadShelf --model-cache ../threadshelf-test-model-cache --suite .
node server-patch/manage.mjs uninstall ../ThreadShelf
```

For Enhanced, use the public 1.5.0 checkout at commit
`fdd3f9b1a6ee902e7d218981a2ef405ea5f21875`. Run the stable staging command on
that checkout and call the full-server runner directly. Its source already
implements the extension. The stock and native checks on 1.3.0 and 1.4.1 use
their own pinned checkouts and matching native runner. Model preparation
requires access to the pinned public files. Staging requires the complete Suite
source checkout and npm registry access or a populated package cache.

The package gate takes extracted Reader and Alternative application directories:

```sh
python3 server-patch/tests/qualify-packaged.py READER_APP ALTERNATIVE_APP --report report.json
```

It verifies the release identities, binds both adapter hashes into its receipt,
and runs the two actual servers in isolated temporary directories. The local
source results here cover Linux x64. The platform-specific desktop artifacts
have their own qualification gates.
