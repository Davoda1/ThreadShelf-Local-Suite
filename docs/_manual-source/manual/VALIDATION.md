# Manual validation — 1.5.0

Run the following checks from the standalone website checkout. Both commands use the bundled Gopher HTTP 3.0.0 publisher. The builder checks source structure, file checksums and every local HTML link, image and fragment.

```sh
python3 _manual-source/rebuild.py --check-only
python3 _manual-source/rebuild.py --output ../rebuilt-manual
```

The Suite source checkout provides `python3 manual/build.py` for the same website payload. The release freeze manifest and qualification results accompany the Suite source under `maintainer/verification/1.5.0/`. `SCREENSHOTS.md` documents the native application, Preview and Demo captures for 1.5.0.
