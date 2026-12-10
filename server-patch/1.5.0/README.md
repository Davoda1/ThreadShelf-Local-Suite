# Upstream 1.5.0 target

This directory contains patch version **1.2.0** for upstream ThreadShelf
**1.5.0**, commit `33b824901c19cc18628f525e656f86ef7fad61a0`.

Use the `manage.mjs` dispatcher in the parent `server-patch/` directory. Full installation,
verification, rollback, API and resource-limit instructions are in
[`../README.md`](../README.md). Executed results and limits are in
[`../VALIDATION.md`](../VALIDATION.md).

`supported-source.json` binds the target to the exact upstream source and
payload hashes. `threadshelf-1.5.0-reader-search.patch` is for human review;
install through the dispatcher to retain preflight, backup and rollback checks.
