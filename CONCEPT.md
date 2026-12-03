# Concept: The Portfolio City

The portfolio is a small architectural model of a city, shown from a fixed three-quarter angle like a white-card maquette on a plinth. Each main building is one section of the portfolio, and each one carries its own idea instead of being a plain box.

| # | Building | Section | The idea |
|---|----------|---------|----------|
| 01 | Hub Tower | About | A stepped gateway tower. A pulse circles its crown like a request passing through the Hub BFF I built. |
| 02 | Glass Tower | Deloitte USI | One slim charcoal tower on a podium, with a single orange band for what I added. |
| 03 | Campus | Tata Consultancy | Low blocks joined by a sky bridge, the way services were joined by Kafka. Orange pavilion = the team I led. |
| 04 | Stack Tower | Skills | Stacked slabs, one per layer of the stack. Hover it and the floors slide apart. |
| 05 | Academy | Education and certificates | A classical columned front. The one old-fashioned building, on purpose. |
| 06 | Glass Dome | Creative lab | A dome with a wireframe solid turning inside. Three.js, Blender, GSAP, Web3. Links to the 3D portfolio. |
| 07 | Signal Tower | Contact | A lattice mast with a dish and rings rolling out over the city. |

Around them: roads, plazas, trees, moving cars and quiet filler blocks that stay white so the seven main buildings read first.

## Interaction
- Drag to orbit, scroll or pinch to zoom, no panning so the model never gets lost.
- Hover or tap a building (or its pin, or the bottom bar) and it lifts and warms to orange.
- Click: the camera flies to that building at the same angle every time, the scene slides left, and a panel opens with the details. Previous/next walk the tour. Esc returns to the overview.
- Day/night toggle: the city's windows light up at night, with the same neutral and orange palette as the first portfolio.
- Deep links: `#about`, `#deloitte`, `#tcs`, `#skills`, `#academy`, `#lab`, `#contact`.

## Festivals
Each festival is its own file in `src/festivals/` and dresses the same buildings with the same one-idea-per-building rule. Christmas: the Hub Tower wears a Santa hat, the Glass Tower is a gift with a bow, the Stack Tower is a stack of presents, the Academy hangs a wreath, the Campus has the big team tree, the dome is a snow globe, and the Signal Tower is the tallest tree, wound in lights. Snow caps every roof, fairy lights run along the roof edges, and Santa's sleigh crosses the sky now and then.

## Look
Same rules as the first portfolio: heavy Bricolage Grotesque, neutral backgrounds, one orange accent (#d2331b light, #ff6a4d dark), no beige.

## Weight
Three.js, GSAP and Vite only. All textures (windows and their night glow) are drawn on canvas at runtime, so there are no model or image files to download.
