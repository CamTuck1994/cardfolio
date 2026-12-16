const { test, expect, step } = require('./helpers');

const calc = (page, args) => page.evaluate(async (a) => (await import('/js/gradecalc.js')).gradeDecision(a), args);
const O = (p10, v10, p9, v9) => [{ label: 'Grade 10', p: p10, price: v10 }, { label: 'Grade 9', p: p9, price: v9 }];

test.describe('Grade or don\'t: the sums', () => {
  test.beforeEach(async ({ page }) => { await page.goto('/#/settings'); });
  test('worked example: expected gain after cost', async ({ page }) => {
    // raw 20, cost 25. 50% a 100 slab, 50% a 40 slab -> expected 70, minus 25, minus 20 raw = +25
    await step('Work out a £20 card that costs £25 to grade: half the time it sells for £100, half for £40', { picture: false });
    const r = await calc(page, { raw: 20, cost: 25, outcomes: O(50, 100, 50, 40) });
    await step('Check the expected gain is £25, the advice is to grade, and a grade 9 alone would lose £5', { picture: false });
    expect(r.ok).toBe(true); expect(r.expected).toBeCloseTo(70); expect(r.net).toBeCloseTo(25); expect(r.verdict).toBe('grade');
    expect(r.perGrade[1].profit).toBeCloseTo(-5);                      // a grade 9 loses money here
  });
  test('a cheap card is not worth grading', async ({ page }) => {
    await step('Work out a £5 card that costs £25 to grade', { picture: false });
    const r = await calc(page, { raw: 5, cost: 25, outcomes: O(30, 20, 70, 12) });
    await step('Check the advice is to sell it raw', { picture: false });
    expect(r.verdict).toBe('sell raw'); expect(r.net).toBeLessThan(0);
  });
  test('chance not accounted for counts as the card staying worth its raw price', async ({ page }) => {
    await step('Work out a £10 card with only a 50% chance accounted for', { picture: false });
    const r = await calc(page, { raw: 10, cost: 0, outcomes: [{ label: 'Grade 10', p: 50, price: 30 }] });
    await step('Check the other 50% counts as the card keeping its £10 value', { picture: false });
    expect(r.expected).toBeCloseTo(20);                                // 15 + 0.5 x 10
  });
  test('chances over 100% are refused with a plain message', async ({ page }) => {
    await step('Enter chances that add up to 120%', { picture: false });
    const r = await calc(page, { raw: 10, cost: 5, outcomes: O(80, 50, 40, 20) });
    await step('Check it is refused, with a message that mentions 120%', { picture: false });
    expect(r.ok).toBe(false); expect(r.reason).toContain('120%');
  });
  test('missing or negative numbers are refused', async ({ page }) => {
    await step('Enter a negative cost, then chances of zero. Check both are refused', { picture: false });
    expect((await calc(page, { raw: 10, cost: -1, outcomes: O(50, 5, 50, 5) })).ok).toBe(false);
    expect((await calc(page, { raw: 10, cost: 5, outcomes: O(0, 5, 0, 5) })).ok).toBe(false);
  });
  test('break-even chance, and "cannot pay off" when even the top grade loses', async ({ page }) => {
    await step('Work out the chance needed to break even. Check it is correct', { picture: false });
    const a = await calc(page, { raw: 20, cost: 25, outcomes: O(50, 100, 50, 40) });
    expect(a.breakEven).toBeCloseTo(((20 + 25 - 40) / (100 - 40)) * 100);
    await step('Try a card where even the top grade loses money. Check it says it cannot pay off', { picture: false });
    const b = await calc(page, { raw: 50, cost: 25, outcomes: O(50, 60, 50, 30) });
    expect(b.breakEven).toBeNull();
  });
});

const seed = (extra) => JSON.stringify({ holdings: [Object.assign({ id: 'g1', sample: false, name: 'Pikachu', set: 'Base', number: '58/102', kind: 'raw', condition: 'NM', qty: 1, paid: 5, market: 20, paidDaysAgo: 4, game: 'pokemon', tcgpTried: true, imgTried: true, manual: true }, extra)] });

test('the card detail helps you decide whether to grade, and remembers your numbers', async ({ page }) => {
  await step('Open a raw Pikachu worth £20');
  await page.addInitScript((s) => localStorage.setItem('cardfolio.v1', s), seed());
  await page.goto('/#/portfolio');
  await page.locator('.ctile').first().click();
  await step('Open "Grade or don\'t?". Check it asks for the cost and what each grade sells for');
  await page.getByText("Grade or don't?").click();
  await expect(page.getByText('Enter the cost and what each grade sells for')).toBeVisible();
  await step('Enter a £25 cost and a price for each grade. Check it says Worth grading, +£9.50');
  await page.locator('#gc-cost').fill('25');
  for (const [k, v] of [['g10', 100], ['g9', 40], ['g8', 25], ['g7', 15]]) await page.locator('#gc-v-' + k).fill(String(v));
  // defaults 30/50/15/5 -> 30 + 20 + 3.75 + 0.75 = 54.5; minus 25 minus 20 = +9.50
  await expect(page.locator('.gc-verdict')).toContainText('Worth grading');
  await expect(page.locator('.gc-verdict')).toContainText('+£9.50');
  await step('Lower the chance of a grade 10 to 5%. Check it now says Sell it raw');
  await page.locator('#gc-p-g10').fill('5');                                    // now chances add to 75%, the rest stays raw
  await expect(page.locator('.gc-verdict')).toContainText('Sell it raw');
  await step('Close the card and open it again. Check the £25 cost is remembered');
  await page.keyboard.press('Escape');
  await page.locator('.ctile').first().click();
  await page.getByText("Grade or don't?").click();
  await expect(page.locator('#gc-cost')).toHaveValue('25');
});

test('chances over 100% show a message in the card detail', async ({ page }) => {
  await step('Open a raw card, then open "Grade or don\'t?"');
  await page.addInitScript((s) => localStorage.setItem('cardfolio.v1', s), seed());
  await page.goto('/#/portfolio');
  await page.locator('.ctile').first().click();
  await page.getByText("Grade or don't?").click();
  await step('Enter a cost and prices, then set the chance of a grade 10 to 90%');
  await page.locator('#gc-cost').fill('10');
  for (const k of ['g10', 'g9', 'g8', 'g7']) await page.locator('#gc-v-' + k).fill('30');
  await page.locator('#gc-p-g10').fill('90');
  await step('Check it says the chances must add up to 100% or less');
  await expect(page.locator('.gc-out .err')).toContainText('must add up to 100% or less');
});

test('graded cards do not get the grading calculator', async ({ page }) => {
  await step('Open a card already graded PSA 10');
  await page.addInitScript((s) => localStorage.setItem('cardfolio.v1', s), seed({ kind: 'graded', condition: undefined, company: 'PSA', grade: '10' }));
  await page.goto('/#/portfolio');
  await page.locator('.ctile').first().click();
  await step('Check "Grade or don\'t?" is not offered');
  await expect(page.getByText("Grade or don't?")).toHaveCount(0);
});
