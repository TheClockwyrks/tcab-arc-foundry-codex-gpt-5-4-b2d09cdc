# Arc Foundry

Arc Foundry is a browser tower-defense game set in a cold, overloaded substation yard. You stamp random electrical components into the maze, keep exactly one firing tower per build phase, and let the rest harden into blockers that reroute the Load through a longer killbox.

## Install

```bash
npm ci
```

## Development

```bash
npm run dev
```

## Production Build

```bash
npm run build
```

The static build is emitted to `dist/` and uses only committed assets. Asset-generation tools are not invoked by the build.

## One-Time Asset Generation

```bash
npm run generate:assets
```

This writes the produced sprites, particle systems, and audio under `assets/`.

## Proof Capture

```bash
npm run proof
```

This serves the production build, drives it with Playwright, and writes the required screenshots and clips into `proof/`.

## Controls

- `B`: stamp a rock
- `K`: keep selected candidate
- `C`: combine selected structure
- `G`: downgrade selected candidate
- `U`: upgrade selected combo, otherwise upgrade quality
- `T`: cycle targeting
- `F`: cycle speed `1x/2x/4x/8x`
- `Space`: in-place pause during a live wave
- `V`: toggle combo recipe book
- `L`: toggle damage board
- `M`: mute
- `Esc`: cancel held rock, deselect, back, or open the pause menu
- `X`, `Delete`, `Backspace`: dismantle selected structure in the build phase
- Mouse: full menu, panel, and board interaction
