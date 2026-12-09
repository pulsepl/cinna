# Cinna home: how it's built, and what filmed footage would replace

## How it works now
- **One journey.** `#journey` is a single 1500vh section with one sticky frame. One scroll listener converts
  scroll position into a target progress `T`. The render loop eases the displayed progress `P` toward it
  (frame-rate-independent damping, about 0.13 s). Everything (camera, balls, lights, fog, captions, hotspots,
  map, phone, ending) is a pure function of `P`, so scrolling backwards replays it exactly.
- **One world, one camera.** The arena with the titanium symbol, the basketball court, three tennis courts,
  the football pitch inside a 400 m track, and the pickleball, volleyball and golf areas all sit in one
  Three.js scene. The camera follows one monotone-cubic path, so its position and speed never jump.
- **Hand-offs (no fades to black):**
  1. Symbol → basketball: the camera flies through the star's upper-right negative space into the same dark arena.
  2. Basketball → tennis ball: the ball bounces up and fills the lens, and the tennis ball takes its place
     at identical framing (object-matched). The tennis ball starts from rest so it never meets the lens.
  3. Tennis → football: the camera rides the sideline. One painted line runs across the track and becomes the touchline.
  4. Football → running → aerial: the camera moves onto lane 2, follows it into the curve, and rises.
  5. Aerial → map: at the top-down moment the MapLibre map is set to the same scale (zoom calculated from
     camera height and field of view) and north-up orientation, then continues the rise and tilt over Toronto.
  6. Map → app: the live map is clipped down into the iPhone screen, and the app preview sits on top of it.
- **Fallback.** With reduced motion turned on, or no WebGL, the page shows the same content as calm static sections.

## Known limitations
- No filmed or photoreal people. The sports environments are real-time 3D with generated textures.
- The 3D sports park is illustrative. The aerial hands off over Christie Pits, but the park isn't a model of it.
- Games, profiles, brackets and dashboard numbers are samples and are labelled as such. The places on the map are real.

## Footage that would raise it to film quality (optional)
Deliver each clip as a scroll-scrubbable image sequence (WebP, 1920×1080 desktop and 1080×1920 mobile,
24–30 fps), or as all-intra MP4. The opening and closing frames must match the 3D camera at the listed points.

| # | Shot | Starts on (must match) | Ends on (must match) | Length |
|---|------|------------------------|----------------------|--------|
| 1 | Titanium symbol reveal, light sweep | Black frame, symbol centred | Lens entering the upper-right gap | 4 s |
| 2 | Basketball suspended, slow orbit | Ball centred, 0.8 m away, court dark | Ball 1.2 m above lit hardwood | 5 s |
| 3 | Ball drops, bounces, rolls; players warming up at the far hoop | Previous end frame | Ball bouncing up to fill the lens | 6 s |
| 4 | Tennis ball leaves the lens across a night court | Felt filling the frame | Wide of the lit court | 5 s |
| 5 | Low dolly along the sideline across the track onto the pitch touchline | Sideline centred, 0.3 m high | Touchline centred | 6 s |
| 6 | Runners on lane 2 into the curve, crane up | Lane 2 centred | Looking straight down at the complex, north up | 7 s |

The hotspots, headlines and buttons stay as HTML on top, so footage never needs text burned into it.
