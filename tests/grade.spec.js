const { test, expect, step } = require('./helpers');

test.beforeEach(async ({ page }) => { await page.goto('/#/grade'); });

test('sample card gives the expected centring verdicts', async ({ page }) => {
  // The sample front is 57.5/42.5, which breaks 55/45 but not 60/40.
  await step('Open the Grade page. Check the sample card could get up to 9 from PSA and BGS, and up to 10 from ACE');
  const row = (name) => page.locator('#verdicts li', { hasText: name });
  await expect(row('PSA')).toContainText('Up to 9');
  await expect(row('BGS')).toContainText('Up to 9');
  await expect(row('ACE')).toContainText('Up to 10');
});

test('the readout shows front and back ratios that add up to 100', async ({ page }) => {
  await step('Open the Grade page. Check each pair of measurements adds up to 100');
  const text = await page.locator('#readout').innerText();
  const pairs = [...text.matchAll(/(\d+\.\d) \/ (\d+\.\d)/g)];
  expect(pairs.length).toBeGreaterThanOrEqual(4);
  for (const [, a, b] of pairs) expect(Number(a) + Number(b)).toBeCloseTo(100, 0);
});

test('dragging a guide changes the measurement', async ({ page, isMobile }) => {
  test.skip(isMobile, 'mouse drag; touch is covered by the keyboard test');
  await step('Open the Grade page and choose Front');
  await page.locator('#side-front').click();
  const before = await page.locator('#readout').innerText();
  await step('Drag a guide line. Check the measurement changes');
  const box = await page.locator('#stage').boundingBox();
  // Left printed-border guide sits near the left edge of the sample card.
  await page.mouse.move(box.x + box.width * 0.106, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.5, { steps: 8 });
  await page.mouse.up();
  expect(await page.locator('#readout').innerText()).not.toBe(before);
});

test('arrow keys nudge the selected guide and [ ] switch guides', async ({ page }) => {
  await step('Open the Grade page and select the photo');
  const before = await page.locator('#readout').innerText();
  await page.locator('#stage').focus();
  await step('Press ] to move to the next guide. Check a different guide is selected');
  const name = page.locator('#selname');
  const first = await name.innerText();
  await page.keyboard.press(']');
  expect(await name.innerText()).not.toBe(first);
  await step('Press [ to go back, then press the right arrow 10 times. Check the measurement changes');
  await page.keyboard.press('[');
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight');
  expect(await page.locator('#readout').innerText()).not.toBe(before);
});

test('Reset guides restores the starting measurements', async ({ page }) => {
  await step('Open the Grade page and move a guide with the right arrow');
  const before = await page.locator('#readout').innerText();
  await page.locator('#stage').focus();
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight');
  await step('Press Reset guides. Check the starting measurements come back');
  await page.getByRole('button', { name: 'Reset guides' }).click();
  expect(await page.locator('#readout').innerText()).toBe(before);
});

test('choosing a different grader updates the limits line', async ({ page }) => {
  await step('Open the Grade page and choose the first grader');
  await page.selectOption('#target', { index: 0 });
  const first = await page.locator('#limits').innerText();
  const opts = await page.locator('#target option').count();
  await step('Choose the last grader. Check the limits change');
  await page.selectOption('#target', { index: opts - 1 });
  expect(await page.locator('#limits').innerText()).not.toBe(first);
});

test('the tool opens on the back, and Front and Back switch the photo being measured', async ({ page }) => {
  await step('Open the Grade page. Check it starts on the back');
  await expect(page.locator('#side-back')).toHaveAttribute('aria-pressed', 'true');
  await step('Choose Front. Check Front is selected');
  await page.locator('#side-front').click();
  await expect(page.locator('#side-front')).toHaveAttribute('aria-pressed', 'true');
  await step('Choose Back. Check only Back is selected');
  await page.locator('#side-back').click();
  await expect(page.locator('#side-back')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#side-front')).toHaveAttribute('aria-pressed', 'false');
});

test('uploading a non-image shows a message and keeps working', async ({ page }) => {
  await step('Open the Grade page and upload a text file instead of a photo');
  await page.setInputFiles('#up-front', { name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await step('Check a message appears and the tool still works');
  await expect(page.locator('#msg')).not.toBeEmpty();
  await expect(page.locator('#stage')).toBeVisible();
});
