# Frostlight: The Lost Christmas Star

**▶ Play it in your browser: [frostlight-game.vercel.app](https://frostlight-game.vercel.app/)**

![Star Square with the Great Tree under the northern lights](docs/images/star-square.jpg)

A cozy 3D game about Pip, a small snowman who brings the Christmas magic back to a snowy European city at night.

Five quests lead through the whole city: find the missing parcels in Lantern Lane, mend the lights of Merry Market, win at the snowball range, skate on Mirror Lake and carry a flame up Observatory Hill. In the end the star returns to the Great Tree. The story takes about a quarter of an hour. On the way you can ride the carousel, warm up in the golden bakery (Pip melts a little), meet the townsfolk and look for hidden presents and candy canes. The game saves by itself in your browser.

| The way to Mirror Lake | Mirror Lake |
|---|---|
| ![A path under strings of coloured lights](docs/images/lake-path.jpg) | ![The frozen lake with the city behind it](docs/images/mirror-lake.jpg) |
| **The view from Observatory Hill** | **The bakery** |
| ![The city from the hill at night](docs/images/observatory-hill.jpg) | ![The bakery with its fireplace](docs/images/bakery.jpg) |

## Controls

| Key | Action |
|---|---|
| WASD or arrow keys | Walk |
| Shift | Run |
| Space | Jump |
| Mouse | Look around |
| Mouse wheel | Zoom |
| Left mouse button | Aim and throw a snowball |
| E | Talk, open doors, pick things up |
| J | Journal |
| Esc | Pause and settings |

Play it on a computer with a keyboard and a mouse. If it runs slowly on a laptop with two graphics cards, set your browser to "High performance" in the Windows graphics settings.

## Run it yourself

You need a recent version of [Node.js](https://nodejs.org/).

```
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run build` | Builds the game into `dist` |
| `npm test` | Unit tests |
| `npm run test:browser` | Tests in a real browser |
| `npm run typecheck` | Checks the types |

## How it is made

TypeScript, [three.js](https://threejs.org/) for the world, Rapier for physics and React for the menus. The city, the characters and the sounds are made with code. The font is Alegreya; see [docs/ASSETS.md](docs/ASSETS.md) for sources and licences.

## Licence

[MIT](LICENSE). The font has its own licence, the [SIL Open Font License](public/fonts/OFL.txt).
