# Real screens

A film shows the product as it is: captures of real states, never a drawing of an interface. A viewer who
later opens the product must find what the film showed.

## What a capture is

`tools/capture.js` drives a browser (Playwright) at 1600x900 CSS pixels, device scale 2, and writes into
`public/captures/<set>/`:

- `states/<name>.png`: the viewport at that moment (3200x1800 pixels, sharp when the camera pushes in);
- `states.json`: per state its file, the address shown in the film's browser bar, and **boxes**: named
  rectangles (CSS pixels of the 1600x900 viewport) of the things the film frames, clicks or labels.

A film's script names the set (`captures: ['app']`) and uses `'app:<name>'` as a state and box names as
`focus`, action targets, callout targets and crops.

## Writing a capture script

Copy `tools/capture-example.js`. Walk to each screen the film shows and take a shot there:

```js
const { Capture } = require('./capture');
const cap = new Capture('app');
const page = await cap.open('https://app.example.com/inspections', { before: signIn });
await cap.shot('list', { table: page.locator('table'), row: page.locator('tbody tr').first(), add: page.getByRole('button', { name: 'New' }) });
await page.getByRole('row', { name: /Harbor Street/ }).click();
await cap.settle();
await cap.shot('form', { checklist: page.locator('#checklist'), create: page.getByRole('button', { name: 'Create report' }) });
await cap.close();
```

- Name states after what is on them (`list`, `form-filled`, `report`), not after the order.
- Take a box for everything the script will point at. A `MISSING` box in the output means the locator
  found nothing: fix it now, the builder refuses a script that names a missing box.
- `cap.settle()` waits for the page to go quiet and its fonts to load. A capture taken mid-animation or in
  a fallback font is a defect you will see in every frame.
- For text that types itself in the film, capture the field empty and filled, and pass
  `{ writeOn: await cap.textBox(field) }` as the third argument of the filled shot. The film's shot then
  uses `type: 'type', base: '<empty state>'`.
- A long run (a job in progress) is several states a few seconds apart; the film plays them as a `cycle`.

Playwright is not installed with the kit: `npm i -D playwright@1.59.1` (the version the template's other video
skills pin, so one browser download serves them all) and `npx playwright install chromium`.

## Privacy and honesty

- Capture with an account made for it and data made for it. Never a real customer's.
- Sign in without showing a form: set a session cookie or a token in `open()`'s `before` hook, read from
  the environment. No e-mail and no secret is ever on a frame or in the script.
- Whatever personal detail is still visible gets a mask in the film's script:
  `masks: { 'app:list': [{ x: 1180, y: 24, w: 260, h: 36 }] }` (a blurred copy of that region).
- Show features that exist and work today. If a screen has a visible bug, capture another state or tell
  the user; do not retouch a capture.
- On a production system, take pictures only: no step of a capture script should change real data unless
  the user said so for a named test account.

## Crops that look right

A `wall`, a `tiles` card and a trailer `glimpse` show a crop (`box`) of a state.

- Leave a margin around text. A glimpse is pushed in slowly; a word that starts on the crop's edge is cut
  a second later.
- Do not cut through a picture or a control. End a crop in the gap between two cards, not in the middle
  of one.
- A wide crop is small in the 4:5 and 9:16 frames: give a glimpse a closer `boxV` there.
- Floating things (a chat button, a cookie bar) sit on top of the corner you wanted. Hide them in the
  capture script, or crop around them.

## Without a browser

The kit's sample screens are SVG files with a hand-written `states.json`: any image of a 1600x900 viewport
works as a state. That is how to use a picture the user gives you (a design export, a photo of a device
screen is not): put it in `public/captures/<set>/states/`, write its boxes by hand.
