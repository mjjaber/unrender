# Unrender

**[Play it now](https://mjjaber.github.io/unrender/)**

![A jet flying at a giant armored beast in a neon city](site/cover.jpg)

A third-person action game that runs in the browser, with nothing to install. Sprint up skyscrapers, fly, slow time, reflect bullets with a katana, hijack a car, turn it into a jet, and bring down buildings and a giant called Ashmaw.

It needs a browser with WebGL 2 (current Chrome, Edge, Firefox or Safari). On a weak computer, pause and set Graphics to Low.

On a phone, hold it sideways. On an iPhone, use Share, then Add to Home Screen, to play in full screen.

## Controls

| | Keyboard and mouse | Xbox controller |
|---|---|---|
| Move and look | W A S D, mouse | Sticks |
| Super speed | Shift | RT |
| Jump, flip | Space | A |
| Fly | F | Y |
| Katana | Left mouse | X |
| Reflect bullets | Right mouse | RB |
| Slow time | Q | LB |
| Dodge | E | B |
| Special move | R | LT |
| Take a car, then car to jet and back | F | Y |
| Rockets, in a car or jet | Left mouse | X |
| Get out | E | B |

### Phone

The left thumb moves, and pushing past the ring gives super speed. The right thumb drags to look and uses five buttons: Attack, Jump, Dodge, Fly and Special. They change to fit flying, driving and the jet. Blocking bullets and slow motion happen automatically.

## Run it locally

Any static file server works:

```bash
python3 -m http.server 8000 -d site
```

Then open http://localhost:8000.

## How it is put together

- `site/` is the whole game: plain JavaScript modules, no build step.
- `tools/` holds the script that sculpts Ashmaw into `site/assets/ashmaw.json`.
- Every push to `main` puts the game online through GitHub Actions.

Credits are in [THIRD_PARTY.md](THIRD_PARTY.md).
