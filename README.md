# Play Or Die

An animated 3D underwater board game for 2–8 players: buy streets, build homes and towers, and be the last friend with money left.

**Play it:** https://playordie.playordiegame.workers.dev (works in Chrome, and can be installed as an app)

![Homes and towers](site/client/app/shot-wide.jpg)

## What's here

| Path | What it is |
|---|---|
| `index.html` | the whole game in one page (three.js) |
| `site/` | the website, app and online room server on Cloudflare (see `site/README.md`) |

## Run it

- **On one computer:** open `index.html` in Chrome.
- **Website with online rooms:** in `site/`, run `npm install`, then `npm run dev` and open http://localhost:8787.
- **Publish:** in `site/`, run `npm run deploy` (needs a Cloudflare account).
