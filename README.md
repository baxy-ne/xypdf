<p align="center">
  <img src="assets/app-icon/xypdf-small.svg" width="128" height="128" alt="xypdf icon: two stacked pages with a highlighter mark on blue">
</p>

<h1 align="center">xypdf</h1>

<p align="center">
  <b>A fast, native PDF reader and editor for Windows and Linux, written in Rust.</b><br>
  Read, organize, combine, split, comment, fill, sign, redact and edit PDFs. No account, no telemetry.
</p>

<p align="center">
  <img alt="License: MIT OR Apache-2.0" src="https://img.shields.io/badge/license-MIT%20OR%20Apache--2.0-0B5FCC?style=flat-square">
  <img alt="Written in Rust" src="https://img.shields.io/badge/written%20in-Rust-0B5FCC?style=flat-square">
  <img alt="Platforms: Windows, Linux" src="https://img.shields.io/badge/runs%20on-Windows%20%C2%B7%20Linux-0B5FCC?style=flat-square">
</p>

> [!NOTE]
> xypdf is in early development. The engine is mature; the new desktop interface (Tauri + React) and the
> installer with automatic updates are being built. There are no releases yet.

## What it does

- **Read** — fast rendering, thumbnails, bookmarks, search, two-page and continuous views, dark mode.
- **Organize** — combine files, split, extract, insert, rotate, reorder and delete pages, page labels.
- **Comment and review** — highlights, notes, shapes, stamps, freehand ink, threaded replies.
- **Forms** — fill and create AcroForm fields, calculations and scripts.
- **Protect** — passwords and permissions, redaction, removing hidden data.
- **Sign** — digital signatures with certificates, timestamps and validation.
- **Edit** — change existing text and images, add content.
- **More** — OCR, export, optimize, compare, measure, print, accessibility checks.

## Building

Requirements: Rust (stable), and on Windows the Visual Studio C++ build tools.

```sh
cargo run -p xypdf -- file.pdf          # desktop app
cargo run -p xypdf-cli -- --help        # command line and automation
cargo test --workspace
```

See [docs/development.md](docs/development.md) for details and [AGENTS.md](AGENTS.md) for the project rules.

## Credits and licence

The desktop app's release and update design (Tauri updater, stable and canary channels) follows
[l8db](https://github.com/Leon-Achteresch/l8db) and [l8git](https://github.com/Leon-Achteresch/l8git) by Leon Achteresch.

xypdf is a fork of [PdfCraft](https://github.com/storytold/pdfcraft) by the ArtCraft Team and the PdfCraft
contributors, whose engine it builds on. xypdf is an independent project and is not made or endorsed by them.

Licensed under either of [Apache License, Version 2.0](LICENSE-APACHE) or [MIT license](LICENSE-MIT) at your option.
Copyright (c) 2026 the xypdf contributors; portions Copyright (c) 2026 ArtCraft Team and the PdfCraft contributors.
Required notices are in [NOTICE](NOTICE); third-party assets are listed in [ATTRIBUTION.md](ATTRIBUTION.md).
