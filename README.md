# Tsinghua Challenge Cup: Net-Climbing Wheel Concept

This project is a browser simulation (TypeScript + Canvas) for a wheel concept designed to climb nets.
It was prepared for Tsinghua University's Challenge Cup and visualizes piston-based hook motion, synchronization, and extension limits.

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

## Controls

- `Start/Stop`
- `Run Demo` / `Record Demo`
- `RPM` slider
- `Crank Angle` input (`Set` to apply)
- `Piston Count`
- `Engine Rotation`
- `Sync Right`, `Max Circles`, `Hooks`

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
