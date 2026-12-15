# Play Or Die: your own website

This folder turns the game into a website with its own room server, hosted on Cloudflare.

## Put it online

The game is at https://playordie.playordiegame.workers.dev

1. Open a terminal in this folder and run `npm install` (only if `node_modules` is missing).
2. Run `npx wrangler login` if you are signed out, and press Allow.
3. Run `npm run deploy`. The new version replaces the old one at the same address.

To take the game offline, run `npx wrangler delete`.

To add your own domain, buy it in the Cloudflare dashboard, then add
`"routes": [{ "pattern": "your-domain.com", "custom_domain": true }]` to `wrangler.jsonc` and deploy again.

## Play

The host chooses **Play online**, **Create room**, **Copy invite link** and sends the link to friends.
The host must keep the game tab open and visible.

## Install it as an app

Open the game's address and press **Install app** on the start page. On iPhone and iPad choose Share, then Add to Home Screen.
The app has its own icon and window, updates itself, and plays on one device without internet. Online rooms need internet.

## Change the game

Edit `../index.html`, then run `npm run deploy` again. Deploying ends any online games being played.
`npm run dev` runs the whole site on this computer at http://localhost:8787.

| File | What it is |
|---|---|
| `build.mjs` | makes `public/` from the game page |
| `client/app.js` | the Install button |
| `client/sw.js` | keeps the offline copy |
| `client/app/` | app icons and store pictures |
| `client/net.js` | connects the game to the room server |
| `src/worker.js` | the room server |
| `wrangler.jsonc` | Cloudflare settings |
