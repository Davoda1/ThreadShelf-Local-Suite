# ThreadShelf Local Suite manual

The user manual covers Local Reader 1.5.0, Local Analytics 1.5.0,
Local Alternative 1.5.0 and the optional search patch for upstream ThreadShelf
1.3.0, 1.4.1 and 1.5.0. Open `../docs/index.html` directly in a browser; no web server is required.
Extract the offline manual ZIP and open `ThreadShelf-Local-Suite-1.5.0-Manual/index.html`.

## Edit and build

The instructions below describe the Suite source archive. In the published
website checkout, use its `_manual-source/rebuild.py` wrapper and the accompanying
`_manual-source/README.md` to preserve the current website screenshots and captions.

Requirements: Python 3.10+ and PHP CLI 8.2+ with the standard ctype extension.
There are no Composer, npm, CDN or network dependencies for manual generation.
The bundled publisher is the supplied Gopher HTTP **3.0.0**, with the original
MIT license retained in `builder/LICENSE`.

From the Suite repository root:

```sh
python3 manual/build.py --check-only
python3 manual/build.py
```

On Windows, use `py -3` instead of `python3`. Pass `--php PATH` if PHP is not on
PATH. The script runs Gopher's strict source validation, writes `docs/`, then
checks every generated local HTML link, image and fragment. Existing output is
replaced only if it carries Gopher's own build marker; an unrelated directory
is refused. `--check-only` does not write output.

The source images under `content/Images/` show the public 1.5.0 applications.
The website image map records the dimensions and SHA-256 checksum of every PNG.
`website-source/` retains the website's README, offline rebuild wrapper and image
provenance map. A normal build refreshes `docs/_manual-source/` from the editable
sources and regenerates its image map, so the offline site retains matching
authoring sources without storing a second copy of the PNGs. The standalone
website rebuild command above remains usable without an application checkout.

Edit Markdown in `content/`. `.menu.json` orders chapters; `.catalog.json`
provides titles, descriptions and tags. Update those metadata files when adding
or renaming content. `builder/docs/CONTENT.md` documents the supported markup
and configuration. `builder/src/`, `assets/` and `tools/package.php` are the
editable publisher source; `builder/index.php` is the supplied bundled entry
point. Repackage publisher changes with `php builder/tools/package.php` from
this directory, and review the resulting diff before rebuilding the manual.

## Offline and GitHub Pages

`docs/` is self-contained. Navigation, images, styles and static search use
relative paths. It works from a file URL or at the hosted manual address:
`https://davoda1.github.io/ThreadShelf-Local-Suite-Manual/`.
The public `Davoda1/ThreadShelf-Local-Suite-Manual` repository publishes a copy of
the generated files and required notices through GitHub Pages. Application
sources and releases stay in the public main suite repository.

The `base_url` in `content/.site.json` controls canonical, feed and sitemap URLs;
change it when publishing elsewhere. No visitor account, analytics service or
remote font is required. GitHub operates the hosting service and handles request
logs under GitHub's privacy policy. The build writes `.nojekyll` to retain
underscore-prefixed assets when using branch-based GitHub Pages. See
`../maintainer/GITHUB-SETUP.md` for publication and synchronization instructions.

## Screenshot provenance

This edition’s galleries contain 53 screenshots from version 1.5.0. The 45 native
screenshots comprise 19 from Reader, 13 from Analytics and 13 from Alternative.
Eight browser screenshots show the Reader and Analytics Previews and the
Alternative Demo. Every capture uses synthetic data.

Read `SCREENSHOTS.md` for the capture methods and `content/Screenshots/` for the
illustrated workflows. `capture-1.5.0.json` identifies the sources, capture
conditions and checksum of each image.

## License

Original suite documentation and build wrappers are covered by the repository's
MIT license, `Copyright (c) 2026 davoda1`. Gopher HTTP retains a separate MIT
notice. Application screenshots inherit the applications' notices; bundled
third-party libraries retain their respective licenses. See the repository and
component third-party notices.

## Dependency and runtime source companions

The 1.5.0 applications use Electron 45.7.0. Their source instructions pair the six numbered v1.3.0 Runtime-Sources ZIPs and metadata ZIP with the matching v1.5.0 Runtime-Source-Update supplement. Each application's `licenses/ELECTRON-SOURCE-ACCESS.md` identifies the inputs, checksums and assembly instructions. Reader's ONNX Runtime 1.31.1 source companion comes from v1.3.0. The v1.0.0 Native-Sources companion supplies the unchanged sharp/libvips sources.

Reader and Alternative retain preparation instructions, pinned asset inventories
and original notices for their bundled CPU speech engines/models. Source builds
must prepare and verify those required assets before packaging.

See [the developer reference](content/Reference/development.md) and the packaged
source-access notices for verification, extraction, rebuilding and redistribution
requirements. Retain the correct dependency versions and their existing source
links rather than renaming historical companions to the application version.
