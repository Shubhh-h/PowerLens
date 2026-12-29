# PowerLens

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Laptop owners and developers investigating short battery life, high idle load, heat and graphics devices that stay awake. The first test environment is a hybrid Intel and NVIDIA laptop on EndeavourOS and Hyprland.

## Product Purpose

Let someone trace a concerning measurement back to its operating system source, see when evidence is missing and compare two runs without having to change system settings.

## Positioning

The desktop app combines local hardware measurements, an explanation of findings, their limits, and a repeatable way to compare changes. It runs offline and leaves power policy to the owner.

## Operating Context

A Tauri desktop window with a React and TypeScript interface. Windows can be tiled alongside other tasks. The Rust worker records bounded local history. A foreground recorder supports longer observations without a window.

## Capabilities and Constraints

Keep every existing view accessible, including battery, processor, graphics, sleep, applications, sensor diagnostics, experiments, history and settings. Centralize problems and make evidence easy to inspect. Preserve keyboard navigation and themes. Target Linux, Windows and macOS with explicit per-platform sensor availability. Do not access NVIDIA management tools, guess individual app watts or present untested hardware as verified.

## Brand Commitments

PowerLens. Charcoal surfaces with warm yellow controls and white charts in the primary dark appearance. Keep labels straightforward. Reserve clear, distinct treatments for warnings and errors.

## Evidence on Hand

Real telemetry from the Linux laptop, locally captured interface screenshots, release measurements in docs/ and automated fixtures. No live macOS or Windows laptop measurements are available here.

## Product Principles

- Prefer passive inspection and minimal idle cost.
- Keep missing readings distinct from measured zero.
- Link findings to sources, confidence and a way to verify them.
- Keep the user's hardware settings and private data under their control.
