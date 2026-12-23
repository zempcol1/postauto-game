# Festhalten!

*"Festhalten!"* See how stressful a day in a Swiss Postauto can be when you are the one behind the wheel.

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

I built this to try out [Three.js](https://threejs.org) and to see how far a game gets on a purely static page.

- **No server, no framework, no build step.** Just HTML, CSS and plain JavaScript modules.
- **No 3D model files, no images, no recordings.** The bus, the cows and the landscape are built in code, and the browser makes the sounds itself with the Web Audio API.
- **Biggest lesson:** a bus that simply turns around its middle feels like a box on ice. It only felt like a bus once the rear axle followed the front wheels.

---

Unofficial game. Not made, commissioned or endorsed by PostAuto AG.
