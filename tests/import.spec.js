const { test, expect, step } = require('./helpers');

const CSV = [
  'Portfolio Name,Category,Set,Product Name,Card Number,Rarity,Variance,Grade,Card Condition,Average Cost Paid,Quantity,Market Price (As of 2026-12-09),Price Override,Watchlist,Date Added,Notes',
  'Main,Pokemon,Scarlet & Violet 151,"Charizard ex",199/165,Special Illustration Rare,Holofoil,Ungraded,Near Mint,$250.00,1,$300.00,,,2026-01-02,',
  'Main,Pokemon,Prismatic Evolutions,Umbreon ex,161/131,SIR,Normal,PSA 10,Near Mint,"$1,000.00",1,"$1,200.00",,,2026-02-02,',
  'Main,Pokemon,Fusion Strike,"Gengar VMAX, Alt Art",271/264,,Normal,Ungraded,Lightly Played,,2,$150.00,,,,',
  'Main,Magic: The Gathering,Alpha,Black Lotus,1,,Normal,Ungraded,Near Mint,$1.00,1,$1.00,,,,',
  'Main,Pokemon,Celebrations,Pikachu,005/025,,Normal,Ungraded,Moderately Played,$5.00,0,$6.00,,,,'
].join('\r\n');

async function open(page) {
  await page.goto('/#/portfolio');
  await page.getByRole('button', { name: 'Import' }).first().click();
}
const file = (name, text) => ({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });

test('a Collectr export is previewed and imported in pounds', async ({ page }) => {
  await page.route('**/api.frankfurter.dev/**', (r) => r.fulfill({ json: { rate: 0.8 } }));
  await step('Open Import and choose a Collectr file priced in US dollars');
  await open(page);
  await page.selectOption('#imp-cur', 'USD');
  await page.setInputFiles('#imp-file', file('collectr.csv', CSV));
  await step('Check 4 rows are ready (5 cards) and 1 is skipped');
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('4 rows ready (5 cards), 1 skipped');
  await expect(page.getByRole('dialog').getByText('1 cards have no purchase price').or(page.getByRole('dialog').getByText('1 card has no purchase price'))).toBeAttached();
  await expect(page.getByRole('dialog')).not.toContainText('null');
  await step('Import the 4 rows. Check the window closes');
  await page.getByRole('button', { name: 'Import 4 rows' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await step('Check prices are in pounds, and grades, conditions, commas and other games came through');
  await expect(page.locator('.ctile', { hasText: 'Umbreon ex' }).locator('.tprice .v')).toHaveText('£960.00');   // 1200 x 0.8
  await expect(page.locator('.ctile', { hasText: 'Umbreon ex' })).toContainText('PSA 10');
  await expect(page.locator('.ctile', { hasText: 'Gengar VMAX, Alt Art' })).toContainText('Raw LP');             // comma inside quotes survived
  await expect(page.locator('.ctile', { hasText: 'Black Lotus' })).toContainText('Magic: The Gathering');
});

test('sample cards are removed on import by default and kept if unticked', async ({ page }) => {
  await step('Open Import and choose a file with 1 card');
  await open(page);
  await page.setInputFiles('#imp-file', file('a.csv', 'Product Name,Quantity,Average Cost Paid,Market Price\nIono,1,10,12'));
  await step('Import it. Check the sample cards are gone and the new card is there');
  await page.getByRole('button', { name: 'Import 1 row' }).click();
  await expect(page.locator('.ctile', { hasText: 'Charizard ex' })).toHaveCount(0);
  await expect(page.locator('.ctile', { hasText: 'Iono' })).toBeVisible();
});

test('keeping the samples works', async ({ page }) => {
  await step('Open Import, choose a file and untick "Remove the sample cards when importing"');
  await open(page);
  await page.setInputFiles('#imp-file', file('a.csv', 'Name,Qty,Price\nIono,1,12'));
  await page.getByLabel('Remove the sample cards when importing').uncheck();
  await step('Import it. Check the sample cards and the new card are both there');
  await page.getByRole('button', { name: 'Import 1 row' }).click();
  await expect(page.locator('.ctile', { hasText: 'Charizard ex' }).first()).toBeVisible();
  await expect(page.locator('.ctile', { hasText: 'Iono' }).first()).toBeVisible();
});

test('a file with no name column explains what is wrong and imports nothing', async ({ page }) => {
  await step('Open Import and choose a file with no name column');
  await open(page);
  await page.setInputFiles('#imp-file', file('bad.csv', 'Foo,Bar\n1,2'));
  await step('Check it says what is wrong and the Import button is switched off');
  await expect(page.getByRole('dialog')).toContainText('No card name column');
  await expect(page.getByRole('button', { name: /^Import \d/ })).toBeDisabled();
});

test('importing in dollars when the exchange rate is down says so and does not import', async ({ page }) => {
  await step('Open Import with the exchange-rate service down, and choose a file in US dollars');
  await open(page);                                    // default mock aborts the exchange-rate call
  await page.selectOption('#imp-cur', 'USD');
  await page.setInputFiles('#imp-file', file('a.csv', 'Name,Qty,Price\nIono,1,12'));
  await step('Check it says it could not get the exchange rate and the Import button is switched off');
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('Could not get the exchange rate');
  await expect(page.getByRole('button', { name: /^Import/ }).last()).toBeDisabled();
});

test('a card named with HTML is shown as plain text after import', async ({ page }) => {
  await step('Open Import and choose a file where a card\'s name is HTML code');
  await open(page);
  await page.setInputFiles('#imp-file', file('x.csv', 'Name,Qty,Price\n"<img src=x onerror=alert(1)>",1,5'));
  await step('Import it. Check the name is shown as plain text');
  await page.getByRole('button', { name: 'Import 1 row' }).click();
  await expect(page.locator('.ctile', { hasText: '<img src=x' })).toBeVisible();
});

test('other card games and sealed products are kept, grouped and filterable', async ({ page }) => {
  await step('Open Import and choose a file with a Pokémon card, a Magic card and a sealed product');
  await open(page);
  const csv = 'Category,Product Name,Set,Card Number,Quantity,Market Price\nPokemon,Pikachu,Base,58/102,1,10\nMagic: The Gathering,Black Lotus,Alpha,1,1,900\nPokemon,151 Elite Trainer Box,SV 151,,1,80';
  await page.setInputFiles('#imp-file', file('m.csv', csv));
  await step('Import all 3. Check there is a Sealed products section');
  await page.getByRole('button', { name: 'Import 3 rows' }).click();
  await expect(page.getByRole('heading', { name: 'Sealed products' })).toBeVisible();
  await expect(page.locator('.ctile', { hasText: 'Elite Trainer Box' })).toContainText('Sealed');
  await step('Filter by Magic: The Gathering. Check only 1 card shows');
  await page.selectOption('#game', { label: 'Magic: The Gathering' });
  await expect(page.locator('.ctile')).toHaveCount(1);
  await step('Open the dashboard. Check it lists Sealed products');
  await page.goto('/#/dashboard');
  await expect(page.getByText('Sealed products').first()).toBeVisible();
});

test('adding a non-Pokémon card by hand needs no card search', async ({ page }) => {
  await step('Open Portfolio and the Add a card form');
  await page.goto('/#/portfolio');
  await page.getByRole('button', { name: 'Add a card' }).first().click();
  await step('Choose Yu-Gi-Oh!. Check the card search is hidden');
  await page.selectOption('#f-game', 'yugioh');
  await expect(page.locator('#f-search')).toBeHidden();
  await step('Fill in the form by hand and add the card. Check it is labelled Yu-Gi-Oh!');
  await page.fill('#f-name', 'Blue-Eyes White Dragon'); await page.fill('#f-paid', '5'); await page.fill('#f-market', '12');
  await page.getByRole('button', { name: 'Add card', exact: true }).click();
  await expect(page.locator('.ctile', { hasText: 'Blue-Eyes White Dragon' })).toContainText('Yu-Gi-Oh!');
});
