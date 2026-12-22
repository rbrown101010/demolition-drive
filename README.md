# Demolition Drive

A driving and demolition game that runs in the browser. Twenty-two buildings, each made of real pieces, and all of them come down: drive through them, blow them up, or call in an air strike. Built with three.js and Jolt Physics.

## Play it locally

```sh
npm install
npm run dev      # http://127.0.0.1:5188
npm run build    # production build in dist/
```

`SINGLE=1 npm run build` packs the whole game into one HTML file in `dist-single/`.

## Controls

| Key | Does |
| --- | --- |
| W A S D | Drive, or walk |
| Shift | Nitro, or sprint |
| Space | Handbrake, or jump |
| Click | Fire at whatever you click, from the car or on foot |
| X | Fire straight ahead from the car |
| 1 2 3 4 | Grenade, bunker buster, cluster, charges |
| G | Set off the charges |
| B | Air strike |
| E | Get out, get back in |
| N, V | Next car, next paint |
| F | Slow motion |
| C | Camera |
| R, T | Fresh car, rebuild the city |

## How it is put together

- `src/sim`: physics in a worker at a fixed 60 steps a second: car, structures, explosions, the player on foot
- `src/render`: everything you see
- `src/shared`: the city layout and tables both sides read
- `tools`: scripts that turned the source models into the game's assets
- `test`: physics checks and scripted play in headless Chrome

Model and material credits are in [CREDITS.md](CREDITS.md).
