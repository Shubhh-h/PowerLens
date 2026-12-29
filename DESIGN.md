---
name: PowerLens
description: A desktop instrument for inspecting battery draw and hardware activity.
colors:
  bg: '#1b1b1d'
  rail: '#141416'
  panel: '#232325'
  surface: '#2a2a2d'
  ink: '#f6f6f5'
  trace: '#fff'
  muted: '#b1b1b6'
  quiet: '#a4a4aa'
  line: '#38383b'
  control: '#47474b'
  track: '#464648'
  yellow: '#ffcf43'
  action-text: '#211c0e'
  accent: '#ffcf43'
  amber: '#ffb568'
  error: '#ff8981'
  hover: '#2d2d30'
  yellow-hover: '#ffdc75'
typography:
  reading:
    fontFamily: Instrument Sans, system-ui, sans-serif
    fontSize: 3rem
    fontWeight: 575
    lineHeight: 1.12
    letterSpacing: -0.026em
  title:
    fontFamily: Instrument Sans, system-ui, sans-serif
    fontSize: 1.94rem
    fontWeight: 640
    lineHeight: 1.2
    letterSpacing: -0.028em
  section:
    fontFamily: Instrument Sans, system-ui, sans-serif
    fontSize: 1.19rem
    fontWeight: 625
    lineHeight: 1.36
    letterSpacing: -0.018em
  body:
    fontFamily: Instrument Sans, system-ui, sans-serif
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: Instrument Sans, system-ui, sans-serif
    fontSize: 0.87rem
    fontWeight: 400
    lineHeight: 1.45
rounded:
  control: 7px
  switch: 9px
  evidence: 12px
  instruments: 14px
spacing:
  padded: clamp(21px, 2.7vw, 44px)
  row-gap: clamp(24px, 3.4vh, 38px)
  control-gap: 8px
  heading-gap: 10px
components:
  primary:
    backgroundColor: '{colors.yellow}'
    textColor: '{colors.action-text}'
    rounded: '{rounded.control}'
    padding: 7px 12px
  secondary:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.ink}'
    rounded: '{rounded.control}'
    padding: 7px 12px
  danger:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.error}'
    rounded: '{rounded.control}'
    padding: 7px 12px
  primary-hover:
    backgroundColor: '{colors.yellow-hover}'
  navigation:
    backgroundColor: '{colors.yellow}'
    textColor: '{colors.action-text}'
    rounded: '{rounded.control}'
    padding: 10px 12px
  filter:
    backgroundColor: '{colors.yellow}'
    textColor: '{colors.action-text}'
    rounded: '{rounded.control}'
    padding: 7px 13px
  select:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.ink}'
    rounded: '{rounded.control}'
    padding: 7px 12px
  evidence:
    backgroundColor: '{colors.panel}'
    textColor: '{colors.ink}'
    rounded: '{rounded.evidence}'
    padding: clamp(18px, 2.5vw, 32px)
---

# Design System: PowerLens

## Overview
**Creative North Star: "The Battery Instrument"**

PowerLens puts charge and processor activity in one divided instrument. Large figures give the current reading. A white trace and quiet time labels show how the load changed.

The Issues inspector keeps the selected finding beside its evidence. Yellow marks the next action, while severity has its own icon, label and color.

**Key Characteristics:**
- Charcoal surfaces divided by hairlines
- Tabular readings with smaller units
- White traces and warm yellow selections
- A dedicated evidence panel for findings

## Colors
The dark theme separates controls, readings and diagnostics by hue and brightness.

### Primary
- **Warm yellow** fills primary buttons, current destinations and pressed filters. Dark action text keeps their labels readable.
- **Accent** marks links, keyboard focus and measurement pointers. Light mode deepens this color while keeping yellow fills.

### Secondary
- **Amber** identifies findings to review. **Error red** identifies errors, alert outlines and destructive controls.

### Neutral
- **Rail**, **background**, **panel** and **surface** progress from the darkest navigation area to selected rows. Use line for separators and control for field borders.
- **Ink** carries labels and readings. Muted and quiet support captions and ticks. Trace draws measured activity over the track.

**The Trace Rule.** Use white for measured traces in dark mode and dark ink in light mode. Keep pointers visually distinct from the series.

## Typography
**Display and body** use locally bundled Instrument Sans with system-ui and sans-serif fallbacks. Tabular numerals keep changing readings aligned. Source paths use ui-monospace and monospace at 0.87em.

### Hierarchy
- **Reading** (575, 3rem, 1.12) leads the meter and processor plot. Units sit at 0.58em in muted ink.
- **Title** (640, 1.94rem, 1.2) identifies the current page.
- **Section** (625, 1.19rem, 1.36) groups related measurements.
- **Body** (400, 1rem, 1.45) uses a 92.5% root size and paragraphs up to 72ch.
- **Label** (0.87rem) supports the axes and captions.

## Layout
A sticky 202px rail borders a centered main area up to 1390px wide. Horizontal padding follows the padded token. Groups follow row-gap, with 10px below headings. The overview gives the wider column to the processor plot. Issues gives it to evidence.

At 1320px the rail expands to 223px. At 1010px and below it shrinks to 179px, then to a 66px icon rail between 681px and 899px. At 760px and below, evidence follows the issue list. At 680px the menu moves above the content and the instruments stack.

## Elevation & Depth
**Shadow Vocabulary** is flat throughout. Surface changes, 1px rules and spacing separate layers. With motion enabled, evidence enters over 155ms from 4px above its resting position and 80% opacity. Live readings remain still between updates.

## Shapes
Controls have 7px corners inside a 9px segmented frame. Evidence uses 12px corners. The 14px instrument enclosure clips its shared dividers. Issue rows meet at square edges.

## Components
**Buttons** carry a short action. Use 7px by 12px padding, an 8px icon gap and a 34px minimum height. Yellow lightens on hover. Secondary surfaces brighten and destructive controls use error borders. Disabled controls fall to 55% opacity. Keyboard focus uses a 2px accent outline offset by 3px.

**Navigation** pairs an icon with a destination. Rows have 10px by 12px padding. Hover strengthens the label and the current page retains a solid yellow fill.

**Issue filters** share a rail-colored frame with 3px padding and 2px gaps. Each segment uses 7px by 13px padding. The pressed segment takes the primary button colors.

**Inputs** use control borders. Selects share button sizing and hover. The search field wraps its icon and text in a panel with 11px horizontal padding and a shared focus outline.

**Instruments** share a panel with a 1px divider. Each side uses 17px top padding, 18px below and 17–30px at the sides. The meter pairs a white arc with a yellow pointer.

**Issues** pairs a list and an evidence panel. Selected rows use a surface fill and accent chevron. The evidence panel uses 18–32px padding and groups the reading, source, next check and verification steps.

## Do's and Don'ts
### Do:
- **Do** keep the 2px focus outline visible around keyboard targets.
- **Do** pair severity color with an icon and a written label.
- **Do** keep time labels and units close to the readings they describe.

### Don't:
- **Don't** draw a missing measurement as a measured zero.
- **Don't** use yellow selection fills to signal errors.
- **Don't** add shadows to separate adjacent readings.
