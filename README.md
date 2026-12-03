# Mohit Chouhan: Portfolio City

A portfolio built as a 3D architectural city. Each building is a section of the portfolio. See [CONCEPT.md](CONCEPT.md).

The earlier "Orbit Hub" version lives untouched in the sibling `portfolio` folder.

## Run it
```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # outputs to dist/
npm run preview
```

## Files
- `index.html`: page shell and the content of every building (inside the hidden `#store` element)
- `src/city.js`: builds the city, each building, day/night lighting, animation
- `src/textures.js`: canvas-drawn window textures and their night glow
- `src/main.js`: camera, controls, picking, side panel, theme toggle, intro
- `src/festivals/`: seasonal decorations. `index.js` is the registry and date logic, `christmas.js` is the Christmas dressing
- `src/style.css`: layout and light/dark tokens
- `public/resume.pdf`: the resume download

## Festival decorations
The city dresses itself for a festival when today's date falls inside that festival's window. Christmas runs 1 December to 1 January. While one is on, a pill in the header ("Merry Christmas") turns the decorations on and off, and the choice is remembered.

- Force one: `?festival=christmas`. Remove it: `?festival=off`.
- Add a festival: copy `src/festivals/christmas.js`, change the decorations, set its `window`, and add it to `FESTIVALS` in `src/festivals/index.js`. The file header in `index.js` describes the interface. Festivals with moving dates (Diwali, Holi, Eid) need their `window` set each year, or use the `?festival=` link.
- Christmas colours are the constants at the top of `christmas.js`.

## Editing content
Change the text of a building in its `<article data-panel="...">` in `index.html`. To change a building's shape, edit its block in `src/city.js`.
