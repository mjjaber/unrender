# Unrender

**[Play it now](https://mjjaber.github.io/unrender/)**

![A swordsman on a rooftop facing two hunters and a giant horned beast](site/cover.jpg)

A third-person action game that runs in the browser, with nothing to install. Sprint up skyscrapers, slow time, send bullets back with a katana, hijack a car that fires rockets, and bring buildings down.

It needs a browser with WebGL 2 (current Chrome, Edge, Firefox or Safari). On a weak computer, pause and set Graphics to Low.

On a phone the game is always in landscape, even with the rotation lock on. The menu has a Full screen button. iPhones only allow full screen from a Home Screen icon, so there the button shows how to add one.

## The rounds

| Round | Bots | Then you are hunted by |
|---|---|---|
| 1 | 10: gunmen and swordsmen | Kuroha, the Shadow |
| 2 | 15: spiders that leap, ninjas that vanish | Tetsu, the Iron Oni |
| 3 | 20: shield guards, heavy gunners, diving bombers | The Warden |
| Last | | Ashmaw, a giant |

You can't outrun a hunter or Ashmaw: they follow you across the whole city. Each hunter you beat gives you new powers. The game remembers the round you reached.

## The Skywalls

Long walls hang in the air from the first rooftop to a crown high above the city. Jump on the first wall, or pick Skywalls in the menu.

| Stretch | What it asks for |
| --- | --- |
| 1. The first rooftop | Long, wide walls, one after the other |
| 2. Red lines | Go over or under the red panels |
| 3. The shaft | Straight up, jumping from side to side |
| 4. Restless walls | Walls that slide while you run |
| 5. Blink | Walls that come and go |
| 6. Falling behind | Walls that crumble behind you |
| 7. The last wall | Straight up between moving red bars |

A fall takes you back to the last platform and costs nothing but time. Platforms and your best time are saved. Reaching the crown gives you a third jump in the air and a golden blade. More long walls float all over the city, just for running.

## Controls

| | Keyboard and mouse | Xbox controller |
|---|---|---|
| Move and look | W A S D, mouse | Sticks |
| Super speed | Shift | RT |
| Jump, flip | Space | A |
| Fly | F | Y |
| Katana | Left mouse | X |
| Defense, sends bullets back | Right mouse | RB |
| Slow time | Q | LB |
| Dodge | E | B |
| Special move | R | LT |
| Take a car | F | Y |
| Rockets, in a car | Left mouse | X |
| Get out | E | B |

### Phone

The left thumb runs. Push it past the ring and it catches fire: that is boost. The right thumb drags to look and uses six buttons: Attack, Jump, Dodge, Slow-mo, Defense and Special. There is no flying on a phone.

## Music

Ten original tracks that change by themselves: Neon Arteries, Chrome Teeth, Zero Hour, Acid Rain, Night Circuit, Iron Choir, Razor Line, Overclock, Skywall and Black Voltage. Each boss brings his own, and so do the Skywalls. The pause menu has a music slider and a Next track button.

## Run it locally

Any static file server works:

```bash
python3 -m http.server 8000 -d site
```

Then open http://localhost:8000.

## How it is put together

- `site/` is the whole game: plain JavaScript modules, no build step.
- `tools/` holds the scripts that sculpt Ashmaw into `site/assets/ashmaw.json`.
- `tools/audio/` holds the Python scripts that synthesize every track and sound effect. They need numpy, scipy, numba, pyloudnorm and ffmpeg.
- Every push to `main` puts the game online through GitHub Actions.

Credits are in [THIRD_PARTY.md](THIRD_PARTY.md).
