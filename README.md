# Pedal Rush — online server

This folder is the whole game plus its own online race server.

- `public/index.html` — the game
- `server.js` — serves the game and runs the online race rooms
- `package.json` — tells Render how to start it

## Put it on Render

1. Make a new GitHub repository (for example `pedal-rush`) and upload everything in this folder: `server.js`, `package.json`, `README.md` and the `public` folder.
2. On render.com choose **New → Web Service** and connect that repository.
3. Use these settings:
   - **Runtime:** Node
   - **Build command:** `npm install`
   - **Start command:** `npm start`
4. Press **Create Web Service**. After a minute or two Render gives you a link like `https://pedal-rush.onrender.com`.

## Racing with friends

Everyone opens your Render link, types the same room code and taps **Join**. The first rider in the room is the host, picks the map and presses **Start race**. Up to 16 riders can be in one room.

On Render's free plan the server goes to sleep when nobody is playing, so the first visit after a break can take up to a minute to load. Paid plans stay awake.

## Updating the game

Replace `public/index.html` with a newer version and push to GitHub. Render redeploys by itself.

## Trying it on your computer

With Node.js installed, open a terminal in this folder and run `npm install`, then `npm start`, then open http://localhost:3000
