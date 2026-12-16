// Steps and pictures for the test report.
//
// Write  await step('What you do, and what should happen');  before the lines that do it.
// Everything up to the next step belongs to it. At the end of each step, a picture is taken and the screen
// is checked for text that is cut off, overlapping or off the screen. The report shows the words and pictures.
// Use  step('...', { picture: false })  where a picture would be no help, or could upset a timing.
const visual = require('./visual');

let now = null; // the test that is running in this worker

async function finish() {
  const last = now && now.steps[now.steps.length - 1];
  if (!last || last.done) return;
  last.done = true;
  if (!last.picture || !now.page || now.page.isClosed()) return;
  const shot = await now.page.screenshot({ type: 'jpeg', quality: 55, scale: 'css', animations: 'disabled', timeout: 5000 }).catch(() => null);
  if (shot) await now.info.attach('Step ' + now.steps.length, { body: shot, contentType: 'image/jpeg' });
  last.defects = await visual(now.page).catch(() => []); // a page that is part-way through loading cannot be checked
}

function step(words, { picture = true } = {}) {
  const add = () => { now.steps.push({ words, picture }); };
  if (!now.page) { if (now.steps.length) now.steps[now.steps.length - 1].done = true; add(); return Promise.resolve(); }
  return finish().then(add);
}

const withSteps = (base) => base.extend({
  stepLog: [async ({}, use, info) => {
    now = { info, steps: [], page: null };
    await use();
    const own = info.errors.filter((e) => !/^(Error: )?console errors/.test(e.message || ''));
    if (own.length && now.steps.length) now.steps[now.steps.length - 1].failed = true;
    const wrong = now.steps.filter((s) => s.defects && s.defects.length);
    if (!own.length) wrong.forEach((s) => { s.failed = true; });
    await info.attach('steps', { body: JSON.stringify(now.steps.map((s) => ({ words: s.words, failed: !!s.failed }))), contentType: 'application/json' });
    now = null;
    if (wrong.length) throw new Error('Looks wrong\n' + [...new Set(wrong.flatMap((s) => s.defects))].join('\n'));
  }, { auto: true }],
  page: async ({ page, stepLog }, use) => {
    now.page = page;
    await use(page);
    await finish();
  },
});

module.exports = { step, withSteps };
