# Unrender

**[Play it now](https://mjjaber.github.io/unrender/)**

![A swordsman on a rooftop facing two hunters](site/cover.jpg)

A third-person action game that runs in the browser, with nothing to install. Sprint up skyscrapers, slow time, send bullets back with a katana, hijack a car that fires rockets, and bring buildings down.

The first time you play, a short story shows how you get there: a rainy evening, a message from Juno, and a headset on the table. Every scene has a Skip button, and the menu can play the intro again.

It needs a browser with WebGL 2 (current Chrome, Edge, Firefox or Safari). On a weak computer, pause and set Graphics to Low.

On a phone the game is always in landscape, even with the rotation lock on. The menu has a Full screen button. iPhones only allow full screen from a Home Screen icon, so there the button shows how to add one.

## The rounds

| Round | Bots | Then you are hunted by |
|---|---|---|
| 1 | 10: gunmen and swordsmen | Kuroha, the Shadow |
| 2 | 15: spiders that leap, ninjas that vanish | Tetsu, the Iron Oni |
| 3 | 20: shield guards, heavy gunners, diving bombers | The Warden |

The city is quiet when you start: nobody attacks until you choose Hunt in the menu, or Start the hunt in the pause menu. If you land in the city in the middle of a level, the game asks whether to go back to your checkpoint or to roam.

You can't outrun a hunter: they follow you across the whole city. Each hunter you beat gives you new powers. The game remembers the round you reached.

## The Skywalls

Long walls hang in the air above the city. There are eleven levels, all open from the start. Pick one under Skywalls in the menu, or jump on the first wall from the first rooftop.

| Level | What it is |
| --- | --- |
| The Crown | The long climb from the first rooftop to the crown of the city, a bit of everything |
| Slipstream | Green strips double your speed, and the gaps grow with you |
| Corkscrew | Run round the inside of the towers, and the corners carry you up |
| Slingshot | Jump through a ring and it throws you across the city |
| Outrun | Something deletes the city behind you |
| Over the Edge | Straight up one side of a tower, straight down the other |
| Rush Hour | The walls are trains |
| The Long Way Up | All of it, up to a second crown |
| Updraft | Three flights of walls, and each one ends in a climb straight up |
| Spindle | Five towers, one on top of the other |
| Sheer | Three cliffs of light, straight up |

The first half of every level is only for running. From the middle on, the platforms are held by guards: ninja bots first, then elites, and a mini boss on every third platform and at the end. You can run past them. But a platform only becomes your checkpoint when its guards are down, so if you fall you go back to the last one you won. The clock waits while you stand on a guarded platform. Sword bots block more and more when you only spam the attack, so parry them or dodge and hit back.

A fall takes you back to the last platform and costs nothing but time. Each level has bronze, silver and gold times, and your best run comes along as a golden light to race. Reaching the crown gives you a third jump in the air. More long walls float all over the city, just for running.

## The weapons

Twelve weapons are hidden in the city. Walk up to one and take it. Each one has its own trail, its own marks on the ground and walls, and its own sound: Ember burns, Winterbite freezes the ground, Stormcall throws lightning, and there are Petalfall, Eventide, Prism, Tidebound, Hollow Moon, Groundswell, Loud One, Zero and Crownlight. They look different and hit the same. You keep what you find.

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
| Take a car or a weapon | F | Y |
| Change weapon | X, Z | D-pad right, left |
| Rockets, in a car | Left mouse | X |
| Get out | E | B |

### Phone

The left thumb runs. Push it past the ring and it catches fire: that is boost. The right thumb drags to look and uses six buttons: Attack, Jump, Dodge, Slow-mo, Defense and Special. Buttons to take a car or a weapon, and to change weapon, show up when you need them. There is no flying on a phone.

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
- `site/js/scenes.js` is the story, `room.js` the living room, `levels.js` the Skywalls and `weapons.js` the weapons.
- `tools/` holds the scripts that sculpt Ashmaw into `site/assets/ashmaw.json` and pick the sitting animations for `site/assets/scenes.json`.
- `tools/audio/` holds the Python scripts that synthesize every track and sound effect. They need numpy, scipy, numba, pyloudnorm and ffmpeg.
- Every push to `main` puts the game online through GitHub Actions.

Credits are in [THIRD_PARTY.md](THIRD_PARTY.md).
