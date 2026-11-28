// A capture script to copy and change. It captures ONE page as one state with two boxes:
//
//   node tools/capture-example.js <url> [set]         e.g.  node tools/capture-example.js https://example.com site
//
// A real film needs a script of its own: open the product, walk to each screen the film shows, and call
// cap.shot() there with the boxes the film will frame, click or label. Name states after what is on them
// ("list", "form-filled", "report"), not after the order they were taken in.
const { Capture } = require('./capture');

(async () => {
  const [url, set = 'site'] = process.argv.slice(2);
  if (!url) { console.log('usage: node tools/capture-example.js <url> [set]'); process.exit(1); }
  const cap = new Capture(set);
  const page = await cap.open(url);
  await cap.shot('home', {
    heading: page.locator('h1, h2, [role="heading"]'),
    action: page.locator('a, button'),
  });
  await cap.close();
  console.log(`use it in a film script:  captures: ['${set}']  and the state  '${set}:home'`);
})().catch((e) => { console.log('error:', e.message.split('\n')[0]); process.exit(1); });
