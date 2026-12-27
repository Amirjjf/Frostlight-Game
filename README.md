# Frostlight: The Lost Christmas Star

**▶ Play it in your browser: [frostlight-game.vercel.app](https://frostlight-game.vercel.app/)**

![Star Square with the Great Tree under the northern lights](docs/images/star-square.jpg)

A cozy 3D game about Pip, a small snowman who brings the Christmas magic back to a snowy European city at night.

The game is still growing. You can explore Gingerbread Row and Star Square, warm up in the golden bakery (Pip melts a little), visit the Christmas market, meet the townsfolk and throw snowballs.

| Gingerbread Row | The bakery |
|---|---|
| ![Gingerbread Row with coloured lights](docs/images/gingerbread-row.jpg) | ![The bakery with its fireplace](docs/images/bakery.jpg) |

## Controls

| Key | Action |
|---|---|
| WASD or arrow keys | Walk |
| Shift | Run |
| Space | Jump |
| Mouse | Look around |
| Mouse wheel | Zoom |
| Left mouse button | Aim and throw a snowball |
| E | Talk, open doors |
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
