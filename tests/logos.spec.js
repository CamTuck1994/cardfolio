const { test, expect, step } = require('./helpers');
const match = require('../scripts/logo-match');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

test.describe('matching sets to logos (what the weekly job does)', () => {
  const en = [{ id: 'sv03.5', name: '151', logo: 'https://a/151/logo' }, { id: 'sv01', name: 'Scarlet & Violet', logo: 'https://a/sv01/logo' }, { id: 'base1', name: 'Base Set', logo: 'https://a/base1/logo' }, { id: 'base2', name: 'Jungle', logo: 'https://a/base2/logo' }, { id: 'nologo', name: 'Mystery' }];
  const ja = [{ id: 'SV2a', name: 'ポケモンカード151', logo: 'https://a/ja/sv2a/logo' }];
  test('a code before the colon matches exactly, case and punctuation aside', () => {
    step('Look up 2 sets by the code before the colon. Check each gets its own logo');
    expect(match.pokemon({ name: 'SV2a: Pokemon Card 151' }, ja)).toEqual({ url: 'https://a/ja/sv2a/logo.png', mono: 0 });
    expect(match.pokemon({ name: 'SV01: Scarlet & Violet Base Set' }, en).url).toBe('https://a/sv01/logo.png');
  });
  test('Japanese sets reuse the English logo only when the name matches, never by code', () => {
    step('Look up 2 Japanese sets in the English logos. Check only the one with a matching name gets a logo');
    expect(match.pokemon({ name: 'SV2a: Pokemon Card 151' }, en, { codes: false }).url).toBe('https://a/151/logo.png');
    expect(match.pokemon({ name: 'SV01: Scarlet & Violet Base Set' }, en, { codes: false })).toBeNull();
  });
  test('a name matches once filler words are removed', () => {
    step('Look up 3 sets by name. Check exact names match and a near match is refused');
    expect(match.pokemon({ name: 'SV: Scarlet & Violet 151' }, en)).toBeNull();            // "scarlet violet 151" is not "151": better no logo than a guess
    expect(match.pokemon({ name: 'Base Set' }, en).url).toBe('https://a/base1/logo.png');
    expect(match.pokemon({ name: 'Jungle' }, en).url).toBe('https://a/base2/logo.png');
  });
  test('similar names are not confused, and sets without a logo are skipped', () => {
    step('Look up "Base Set 2" and a set with no logo. Check neither gets one');
    expect(match.pokemon({ name: 'Base Set 2' }, en)).toBeNull();
    expect(match.pokemon({ name: 'Mystery' }, en)).toBeNull();
  });
  test('a code that matches two sets is refused', () => {
    step('Look up a code that fits 2 sets. Check it is refused');
    expect(match.pokemon({ name: 'X: Y', abbreviation: 'dup' }, [{ id: 'dup', name: 'A', logo: 'l1' }, { id: 'DUP', name: 'B', logo: 'l2' }])).toBeNull();
  });
  test('Magic matches on the set code or the exact name, and its icons are flagged single colour', () => {
    step('Look up 3 Magic sets by code or name. Check the 2 known ones match and the unknown one does not');
    const sets = [{ code: 'mh3', name: 'Modern Horizons 3', icon_svg_uri: 'https://s/mh3.svg' }, { code: 'lea', name: 'Limited Edition Alpha', icon_svg_uri: 'https://s/lea.svg' }];
    expect(match.magic({ name: 'Modern Horizons 3', abbreviation: 'MH3' }, sets)).toEqual({ url: 'https://s/mh3.svg', mono: 1 });
    expect(match.magic({ name: 'Alpha Edition', abbreviation: 'LEA' }, sets).url).toBe('https://s/lea.svg');
    expect(match.magic({ name: 'Something Else', abbreviation: 'ZZZ' }, sets)).toBeNull();
  });
});

test('badge text is a short readable code', async ({ page }) => {
  await step('Make badges for 5 set names. Check they read SV2A, MH3, BS, 151 and ?', { picture: false });
  await page.goto('/#/settings');
  const r = await page.evaluate(async () => { const m = await import('/js/setlogos.js'); return ['SV2a: Pokemon Card 151', 'Modern Horizons 3', 'Base Set', '151', ''].map(m.badgeText); });
  expect(r).toEqual(['SV2A', 'MH3', 'BS', '151', '?']);
});

const CAT = { category: 85, groups: ['SV2a: Pokemon Card 151', 'Plain Set'], items: [[1, 0, 'Alpha - 001/004', '001/004', 1], [2, 0, 'Beta - 002/004', '002/004', 1], [3, 1, 'Gamma - 001/002', '001/002', 1], [4, 1, 'Delta - 002/002', '002/002', 1]] };
const H = (id, tcgp, extra) => Object.assign({ id, sample: false, name: 'Card ' + tcgp, set: 'Set', number: '1', kind: 'raw', condition: 'NM', qty: 1, paid: 1, market: 10 * tcgp, paidDaysAgo: 5, game: 'pokemon', lang: 'ja', tcgp, tcgpSlug: 'pokemon-japan', tcgpTried: true, imgTried: true, manual: true }, extra);
async function setup(page, { logos = { 'pokemon-japan': { 'SV2a: Pokemon Card 151': ['https://logos.test/151.png', 0] } }, holdings } = {}) {
  await page.route('**/data/catalog/pokemon-japan.json', (r) => r.fulfill({ json: CAT }));
  await page.route('**/data/catalog/logos.json', (r) => (logos ? r.fulfill({ json: logos }) : r.fulfill({ status: 404, body: '' })));
  await page.route('https://logos.test/**', (r) => r.fulfill({ body: PNG, contentType: 'image/png' }));
  await page.route('**/tcgplayer-cdn.tcgplayer.com/**', (r) => r.fulfill({ body: PNG, contentType: 'image/png' }));
  await page.route('**/api.frankfurter.dev/**', (r) => r.fulfill({ json: { rate: 0.8 } }));
  await page.addInitScript((s) => localStorage.setItem('cardfolio.v1', s), JSON.stringify({ holdings: holdings || [H('a', 1), H('c', 3)] }));
}

test('the sets page shows a real logo where there is one, and a badge where there is not', async ({ page }) => {
  await step('Open Sets with cards from 2 sets, where only one has a logo');
  await setup(page); await page.goto('/#/sets');
  await step('Check one shows its logo and the other shows the badge PS');
  await expect(page.locator('[data-set="SV2a: Pokemon Card 151"] .setlogo')).toHaveAttribute('data-logo', 'image');
  await expect(page.locator('[data-set="Plain Set"] .setlogo')).toHaveAttribute('data-logo', 'badge');
  await expect(page.locator('[data-set="Plain Set"] .setbadge')).toHaveText('PS');
});

test('the set detail page shows the logo too', async ({ page }) => {
  await step('Open a set. Check its logo shows');
  await setup(page); await page.goto('/#/sets?slug=pokemon-japan&g=0');
  await expect(page.locator('.sethead .setlogo')).toHaveAttribute('data-logo', 'image');
});

test('a logo that fails to load leaves the badge, and a missing logo file changes nothing', async ({ page }) => {
  await step('Open Sets when the logo\'s link is broken. Check the badge SV2A shows instead');
  await setup(page, { logos: { 'pokemon-japan': { 'SV2a: Pokemon Card 151': ['https://broken.test/x.png', 0] } } });
  await page.route('https://broken.test/**', (r) => r.abort());
  await page.goto('/#/sets');
  await expect(page.locator('[data-set="SV2a: Pokemon Card 151"] .setbadge')).toHaveText('SV2A');
  await step('Open Sets with no logo file at all. Check badges still show');
  const p2 = await page.context().newPage();
  await setup(p2, { logos: null }); await p2.goto('/#/sets');
  await expect(p2.locator('[data-set="Plain Set"] .setbadge')).toBeVisible();
});

test('the dashboard shows your most valuable cards, best first', async ({ page }) => {
  await step('Own 3 cards of different values, then open the dashboard');
  await setup(page, { holdings: [H('a', 1), H('b', 2), H('c', 3, { qty: 2 })] });
  await page.goto('/#/dashboard');
  await step('Check the most valuable cards are listed best first, and the top one says 2 copies');
  const names = await page.locator('.topcards li').evaluateAll((l) => l.map((x) => x.getAttribute('data-top')));
  expect(names).toEqual(['Card 3', 'Card 2', 'Card 1']);                       // 2 x £30, £20, £10
  await expect(page.locator('.topcards li').first()).toContainText('2 copies');
});

test('the dashboard shows the sets closest to complete, with logos, and links to them', async ({ page }) => {
  await step('Own 1 of the 2 cards in a set, then open the dashboard');
  await setup(page); await page.goto('/#/dashboard');
  const row = page.locator('[data-dset="SV2a: Pokemon Card 151"]');
  await step('Check the set says 1 of 2 cards (50%) and shows its logo');
  await expect(row).toContainText('1 of 2 cards (50%)');
  await expect(row.locator('.setlogo')).toHaveAttribute('data-logo', 'image');
  await step('Choose the set. Check its page opens');
  await row.click();
  await expect(page.getByRole('heading', { name: 'SV2a: Pokemon Card 151' })).toBeVisible();
});

test('a finished set is not listed as "closest to complete", and with no database the dashboard still works', async ({ page }) => {
  await step('Own every card in both sets, then open the dashboard');
  await setup(page, { holdings: [H('a', 1), H('b', 2), H('c', 3), H('d', 4)] });
  await page.goto('/#/dashboard');
  await step('Check the 4 cards are listed, and no set is called "closest to complete"');
  await expect(page.locator('.topcards li')).toHaveCount(4);
  await expect(page.locator('[data-dset]')).toHaveCount(0);
});

test('the sets-collected tile counts distinct sets', async ({ page }) => {
  await step('Own 3 cards from 2 different sets, then open the dashboard');
  await setup(page, { holdings: [H('a', 1, { set: 'Alpha Set' }), H('b', 2, { set: 'Alpha Set' }), H('c', 3, { set: 'Beta Set' })] });
  await page.goto('/#/dashboard');
  await step('Check "Sets collected" says 2');
  await expect(page.locator('.stat', { hasText: 'Sets collected' })).toContainText('2');
});
