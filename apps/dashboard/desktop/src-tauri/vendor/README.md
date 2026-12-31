# Vendored security backport
The `glib-0.18.5` directory is the published crates.io package, preserved with its original license and copyright. The upstream archive's SHA-256 is `233daaf6e83ae6a12a52055f568f9d7cf4671dabb78ff9560ab6da230ce00ee5` (the original Cargo.lock checksum).

The only upstream source modification is the two-line mutable out-pointer correction in `src/variant_iter.rs`, backported verbatim from [gtk-rs/gtk-rs-core#1343](https://github.com/gtk-rs/gtk-rs-core/pull/1343) for [RUSTSEC-2024-0429](https://rustsec.org/advisories/RUSTSEC-2024-0429.html). It fixes the unsafe immutable-reference write rather than merely suppressing the advisory. GTK3 requires glib 0.18, while the published fix is 0.20; remove this patch and folder when Tauri's GTK stack can move to a fixed release.

Run the upstream iterator regression tests on Linux with GLib development libraries installed:
```sh
cargo test --manifest-path vendor/glib-0.18.5/Cargo.toml --release --lib variant_iter
```
