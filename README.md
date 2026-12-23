# Festhalten!

**[Play it in your browser](https://zempcol1.github.io/postauto-game/)**

*"Festhalten!"* See how stressful a day in a Swiss Postauto can be when you are the one behind the wheel.

[![Gameplay: a yellow Postauto brakes hard for three cows crossing a mountain road. The coffee spills over, and a complaint about it has just arrived in the customer service panel on the right.](media/screenshot.png)](https://zempcol1.github.io/postauto-game/)

The S-Bahn won't wait, there are cows on the road, the coffee is sloshing in the back, and someone is still running for the bus. Drive well and you get praise. Drive badly and you get complaints, and you can watch live what customer service does with them.

A round takes about four minutes and runs in the browser, on a computer or a phone. The game itself is in Swiss-flavoured German.

## Controls

| | Keyboard | Phone |
|---|---|---|
| Accelerate, brake gently | ↑ ↓ or W S | pedals on the right |
| Steer | ← → or A D | buttons on the left |
| Emergency brake | Space | red button |
| Post horn | H | horn button |
| Sound on and off | M | speaker button |

Tip: brake gently and there will still be coffee in the cup when you arrive.

## Under the hood

A small experiment: trying out [Three.js](https://github.com/mrdoob/three.js), finding out how far a purely static page can go, and practising a bit of game design.

- **No server, no build step.** Just HTML, CSS and plain JavaScript modules.
- **No 3D model files, no images.** The bus, the cows and the landscape are built in code.

Lessons learned:

- A bus that turns around its middle feels like a box on ice. The rear axle has to follow the front wheels.
- Speed, braking and steering got good by playing, not by planning.
- The start screen got better with everything that was taken away.
- A static page is enough for 3D, sound and the whole game logic.

---

Unofficial game. Not made, commissioned or endorsed by PostAuto AG.
