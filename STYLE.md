# Look of the game

Reference: https://maeli.itch.io/gridbasedfps-gd (dungeon crawler by maeli).
Use it for the **look only**. Keep our own gameplay, controls, camera and story.
Do not copy or download its pictures, sounds or files. Draw everything ourselves in code.

## The feeling

An old pixel-art dungeon: almost everything is black, and only the stones near a light can be seen.
Our government building should feel like that: cold, heavy, secret. No clean office, no neon.

## Colours

Measured from the reference screenshots.

| Use | Colour |
| --- | --- |
| Background, fog, unlit areas | `#090a0d` `#0e0f13` `#121317` |
| Wall stone, far from light | `#323134` |
| Wall stone, middle | `#4c4a4c` |
| Wall stone, close to light (slightly warm) | `#615d5a` |
| Gaps between stones | `#0e0f13` |
| Lantern glow, screens, important things | `#d1b488` |
| Danger, health | `#823b32` |
| Energy, safe, information | `#697fa4` |
| Dark clothes | `#252f39` |

Most of the screen stays in the first row. Use the last four rarely, so they stand out.
Do not use bright yellow, cyan or green.

The school has its own paint, so it can be recognised as a school. It is dusty, and only bright near a light:

| Use | Colour |
| --- | --- |
| Plaster walls above, posts and clock tower | `#c4b38c` |
| Lower half of the walls, signs | `#3f5f86` |
| Roofs, every second locker | dark red |
| Doors, desks, chairs, classroom floor | wood, `#7d5229` to `#a8743f` |
| Grass, trees | `#3d5733` `#527a43` |
| School bus | dark orange-yellow, the only yellow thing |

The six maze floors inside the computers are dusty cheese under warm lamps:

| Use | Colour |
| --- | --- |
| Cheese floor | dusty mustard `#b08a3a`, never bright yellow |
| Edge of the floor, rims of the pits | `#a8752a`, dents `#8a6426` |
| Pillars | grey-brown `#6e5d54` |
| Stage wall (floor 6) | wood, painted cream and blue on the front |
| Containers (floor 4) | brown `#8f5f49` and grey-blue `#6f7f84` |
| Walls | school plaster on floor 2, brick on floor 1 |
| Ceiling | ribbed dark brown `#3a302c`, brown pipes, electric cables in black, grey and dark red |

Vision cones are more solid there, because gold is hard to see on mustard.

## Rules

1. **Big pixels.** Draw the 3D view small, about 270 pixels high, and scale it up with hard edges
   (`image-rendering: pixelated`). Turn antialias off. If guards become hard to read, try 360.
2. **Stone walls** (only where stone is used; the school has painted plaster, windows and brick, the mazes have their own blocks). Large blocks with cut corners, uneven sizes and wide black gaps, in shifted rows like bricks.
   Each block is one flat colour. No cracks, noise or shine.
3. **Light in steps.** Stone changes between the three wall colours in clear steps as it gets further from a light.
   No smooth gradients. The player carries the main light, and terminals and guards have small ones.
4. **Darkness hides the distance.** Past the light everything fades into the background colour.
5. **Pixel textures.** Small canvas textures (16 to 64 pixels), `NearestFilter` for both filters, no mipmaps,
   and flat materials with no metal or gloss.
6. **Characters.** Few colours, simple shapes, dark clothes, and one bright detail: a lamp, a visor or a badge.
   Keep them as 3D models, not flat pictures, because the player must see which way a guard is looking.
   The player (hamster), the guards (police cat), the head of the school (rat in a suit, no bones), the last boss (police gorilla) and four maze enemies (lizard, cowboy dog, robot fly, man in a suit) and the cheese gun are Tripo models in `models/`. They keep their own
   colours, with a 256-pixel picture, hard pixel edges and the same stepped light. The others all have bones, moved by code in `js/art.js`.
   Ghost is the one exception: a flat face of pale squares (`#e6ecf8`) that always looks at you, because it is made of light.
7. **Very little on screen.** Thin flat bars at the bottom centre, no boxes or rounded panels.
   Text in a pixel font (Pixelify Sans from Google Fonts, with `monospace` as fallback).

8. **Hits in the network.** Bursts are flying square pixels (`createSparks` in `js/art.js`). White and pale for rewards, `#823b32` for
   danger, `#697fa4` for electricity, always with some dark pixels, because the floor is gold too. Screen flashes have hard
   steps, at most 3 a second, and "Flash and shake" in Settings turns them off.

## Big school pieces

The clock tower front, gate sign, bus, chair, lockers and blackboard are made with the modelling tool sculta.
Change `models/src/school.sculta`, then build `models/school.glb` with the command at the top of that file.
Wall, floor and door pictures are drawn in code, in `js/art.js`.

## Where we differ from the reference

- Our camera looks down from behind the player, so the floor fills much of the screen. A pure black floor would look
  empty. Give it faint stone tiles, only a little lighter than the background.
- This is a stealth game, so fairness comes before mood. Guards, cameras and vision cones must be visible even in the
  dark. Draw cones in flat `#d1b488`, turning `#823b32` when the player is seen.
