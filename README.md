# Tsinghua Challenge Cup: Net-Climbing Wheel Concepts

This project contains two browser simulations (TypeScript + Canvas) for a wheel designed to climb nets.
It was prepared for Tsinghua University's Challenge Cup.

## Mechanism Versions

Open `/` for the mechanism selector, then choose either simulation.

### Production-Style Rack-and-Pinion Hook Wheel

The default version replaces the single radial engine with a small rack-and-pinion actuator for every hook:

- Every hook has its own guided radial rack, geared-motor pinion, and extension command.
- Individual hook sliders control extension from fully retracted to fully extended.
- The hooks reuse the exact profile from the radial-engine version.
- As in the reference mechanism, each rack-end pin drives a fixed-length connecting rod and hook rocker, swinging the hook from a stowed angle into its radial hooking position.
- Motors, gears, racks, guides, and linkages remain behind the wheel skin; exterior view shows only the hooks crossing the rim. An optional `Internals` cutaway reveals the mechanism.
- The production cutaway includes a carrier plate, hub slip ring and cable routing, supported output shafts, dual rack-guide blocks, moving carriages, hard stops, home sensors, bushed plate links, torsion-return springs, cover fasteners, and service clearances.
- The animation uses a module 1.5, 18-tooth, 20-degree pressure-angle gear pair, keeps at least four rack teeth available at either stroke limit, and preserves the rack-travel/pinion-rotation constraint without an undercut pinion.
- Automatic motion uses a smooth extend/dwell/retract profile with zero velocity and acceleration at each transition instead of an instantaneous reversal.
- Packaging clearance is checked against hook count and stroke. The readouts also show nominal rack-speed and pinion-output limits for the selected configuration.
- Wheel rotation and the optional automatic extension sequence are animated independently.
- The default wheel direction is clockwise, matching the intended climbing motion; the signed wheel-speed control can still reverse it.
- `Sync Right` encoder-locks the extension pattern to the wheel angle so the active deployment lobe remains on the right-hand climbing side.
- Rack travel, actuator count, drive phase, and visual overlays are interactive.
- `Run Demo` presents the exterior synchronized climb, synchronized cutaway, independent hook positioning, full envelope, free-running auto sequence, and final production view in order. `Record Demo` captures the same sequence.
- `Generate Production CAD` downloads the current rack design as a ZIP containing part STL solids, OpenSCAD parameters and inspection layout, BOM, manifest, and engineering-validation notes.

Open `/rack-pinion.html` for this version.

The cutaway is a production-oriented kinematic concept, not a released manufacturing design. Hook loads, motor torque, shaft deflection, fastener preload, fatigue, thermal behavior, sealing, materials, and tolerances still require engineering validation before fabrication.

### Production-Style Radial Engine Wheel

The original radial-engine kinematics now use the same production-oriented visual language as the rack-and-pinion concept:

- A sealed exterior view hides the crank, rods, guides, and bearings so only deployed hook material crosses the wheel rim.
- The optional cutaway reveals the carrier plate, structural ribs, dual piston-guide blocks, hard stops, home sensors, supported crank disc, bushed rod plates, bearing bosses, and internal cable harness.
- The animation preserves the exact crank/rod constraints and the same hook profile used by the rack-and-pinion design.
- Hooks are visible by default, while crank speed, wheel rotation, piston count, synchronization, extension envelope, recording, and 3D-print export remain interactive.
- `Generate Production CAD` packages the current radial design as STL part solids plus OpenSCAD parameters, BOM, manifest, assembly guidance, and validation notes.

Open `/radial-engine.html` for this version. Every page links back to the selector and between mechanisms.

## Run

```bash
npm install
./start.sh
```

Then open the local URL printed by Vite.

## Run On GitHub

Push to `main` and GitHub Actions will deploy automatically to GitHub Pages.
After enabling Pages for the repo (Source: `GitHub Actions`), the app will be available at:

`https://lenniaconrad.github.io/zbot-simulation/`

## Radial-Engine Controls

- `Start/Stop`
- `Run Demo` / `Record Demo`
- `Generate Production CAD` (STL + OpenSCAD parameters + BOM + manifest)
- `RPM` slider
- `Crank Angle` input (`Set` to apply)
- `Piston Count`
- `Engine Rotation`
- `Sync Right`, `Max Circles`, `Hooks`
- `Internals` switches between sealed exterior and production cutaway

## Rack-and-Pinion Controls

- `Start/Stop`, `Reset`, `Run Demo`, and `Record Demo`
- `Generate Production CAD` (STL + OpenSCAD parameters + BOM + manifest)
- `Auto Sequence` for a free-running extension cycle
- `Sync Right` to hold the deployed hook pattern on the right side as the wheel rotates
- Individual hook sliders, `All In`, and `All Out`
- Cycle RPM, clockwise-by-default wheel rotation, rack travel, drive angle, and hook count
- `Internals`, `Labels`, and maximum-envelope overlays

## CAD Export Status

Both downloads are fabrication candidates, not signed production releases. The packages preserve the simulated geometry and include explicit millimeter units and clearance inputs, but STL is tessellated surface geometry and does not carry materials, GD&T, process plans, or qualification data. Complete the included load, fatigue, fit, material, guarding, environmental, and process-specific validation items before fabrication or production use.

## Demo Recording

<video src="./assets/radial-engine-demo-2026-03-09T08-48-57-285Z.mp4" controls width="900"></video>

[Open recording](./assets/radial-engine-demo-2026-03-09T08-48-57-285Z.mp4)

## Stage Snapshots

1. Start with default settings  
   ![01 Start Default](./assets/stages/01-start-default.jpg)
2. Increase piston count to 10  
   ![02 Pistons 10](./assets/stages/02-pistons-10.jpg)
3. Restart animation  
   ![03 Restart](./assets/stages/03-restart.jpg)
4. Increase piston count to 48  
   ![04 Pistons 48](./assets/stages/04-pistons-48.jpg)
5. Decrease RPM to 10  
   ![05 RPM 10](./assets/stages/05-rpm-10.jpg)
6. Enable synchronization  
   ![06 Sync On](./assets/stages/06-sync-on.jpg)
7. Enable max circles  
   ![07 Max Circles On](./assets/stages/07-max-circles-on.jpg)
8. Enable hooks  
   ![08 Hooks On](./assets/stages/08-hooks-on.jpg)
