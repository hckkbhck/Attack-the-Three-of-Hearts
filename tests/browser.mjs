// 先运行 npm start，再在另一个终端运行 npm run test:browser。
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const url = process.env.GAME_URL || 'http://127.0.0.1:4173';
const output = new URL('../artifacts/', import.meta.url);
const portrait = { width: 390, height: 844 };
const landscape = { width: 844, height: 390 };
const handSelector = '.hand__card[data-cid]';
const errors = [];
const pages = [];
const button = (page, label) => page.getByRole('button', { name: label, exact: true });
const shot = (page, file) => page.screenshot({
  path: fileURLToPath(new URL(file + '.png', output)), animations: 'disabled',
});
const handIds = page => page.locator(handSelector).evaluateAll(cards => cards.map(c => c.dataset.cid).sort());

await mkdir(output, { recursive: true });
const browser = await chromium.launch(process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH }
  : { channel: 'chrome' });
const timeout = setTimeout(() => {
  console.error('验收超过 175 秒，终止浏览器');
  process.exitCode = 1;
  void browser.close();
}, 175_000);

async function openGame(viewport) {
  const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true, locale: 'zh-CN' });
  const page = await context.newPage();
  pages.push(page);
  page.setDefaultTimeout(9_000);
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await button(page, '开始人机局').waitFor();
  return page;
}

// 检查每张牌都有实际可触及的部分，防止页面用 overflow:hidden 掩盖裁切。
async function resize(page, viewport) {
  await page.setViewportSize(viewport);
  await page.waitForFunction(width => innerWidth === width, viewport.width);
  await page.evaluate(() => new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

async function checkHand(page, count) {
  await page.waitForFunction(({selector, count}) => document.querySelectorAll(selector).length === count,
    { selector: handSelector, count });
  const sizes = await page.evaluate(selector => {
    const cards = [...document.querySelectorAll(selector)];
    const rects = cards.map(c => c.getBoundingClientRect());
    const clipped = rects.filter(({left, right, top, bottom}) =>
      left < -1 || right > innerWidth + 1 || top < -1 || bottom > innerHeight + 1);
    const covered = rects.filter(({left, width, top, height}, i) => {
      for (let x = left + 2; x < left + width; x += 4) {
        if (cards[i].contains(document.elementFromPoint(x, top + height / 2))) return false;
      }
      return true;
    });
    return {
      width: innerWidth, height: innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
      cardWidth: Math.min(...rects.map(r => r.width)),
      cardHeight: Math.min(...rects.map(r => r.height)),
      clipped: clipped.length, covered: covered.length,
    };
  }, handSelector);
  console.log('手牌布局', sizes);
  assert.equal(sizes.width, page.viewportSize().width, '请设置移动端 viewport');
  assert.ok(sizes.scrollWidth <= sizes.width + 1 && sizes.scrollHeight <= sizes.height + 1, '牌桌页面溢出');
  assert.ok(sizes.cardWidth >= 24 && sizes.cardHeight >= 36, '牌面过小');
  assert.equal(sizes.clipped, 0, '手牌超出屏幕');
  assert.equal(sizes.covered, 0, '手牌无法点选');
}

async function localGame() {
  const page = await openGame(portrait);
  const hand = page.locator(handSelector);
  const selected = page.locator(handSelector + '.is-selected');
  const result = page.getByTestId('result');
  const play = button(page, '出牌');
  const hint = button(page, '提示');
  const pass = button(page, '不出');
  const enabled = page.locator('button:enabled:not([aria-disabled="true"])');
  const turn = hint.or(pass).and(enabled).first();
  await shot(page, 'lobby');
  await button(page, '3 人').click();
  await button(page, '开始人机局').click();
  await page.getByTestId('table').waitFor();
  await turn.waitFor();
  for (const [name, viewport] of [['portrait', portrait], ['landscape', landscape]]) {
    await resize(page, viewport);
    await shot(page, 'three-' + name);
    await checkHand(page, 18);
  }
  await hand.last().tap();
  await selected.waitFor();
  await shot(page, 'selected');
  await hand.last().tap();
  await selected.waitFor({ state: 'detached' });

  // 走几轮真人操作，至少成功出一手并跳过一次，然后让电脑接手到结算。
  let played = 0;
  let passed = 0;
  for (let n = 0; n < 18 && !(played >= 2 && passed); n++) {
    await turn.or(result).first().waitFor({ timeout: 16_000 });
    if (await result.isVisible()) break;
    if (played && !passed && await pass.and(enabled).isVisible()) {
      await pass.click();
      passed++;
      await turn.waitFor({ state: 'hidden' });
      continue;
    }
    if (await hint.and(enabled).isVisible()) await hint.click();
    if (await play.and(enabled).isVisible()) {
      const before = await hand.count();
      const used = await selected.count();
      assert.ok(used >= 1 && used <= 4, '提示应选中一组合法手牌');
      await play.click();
      await page.waitForFunction(({selector, count}) => document.querySelectorAll(selector).length === count,
        { selector: handSelector, count: before - used });
      await page.locator('.cardrow').first().waitFor();
      if (!played++) await shot(page, 'played');
    } else {
      await pass.click();
      passed++;
      await turn.waitFor({ state: 'hidden' });
    }
  }
  assert.ok(played && passed, '需要覆盖提示出牌和不出');
  if (!await result.isVisible()) {
    await button(page, '托管').click();
    await button(page, '取消托管').waitFor();
  }
  await result.waitFor({ timeout: 140_000 });
  await shot(page, 'result');
  await button(page, '再来一局').click();
  await result.waitFor({ state: 'hidden' });
  await page.getByTestId('table').waitFor();
  await hand.nth(17).waitFor();
  console.log('三人局已结算并重开', { played, passed });
  await page.context().close();
}

async function moreLayouts() {
  const page = await openGame({ width: 1366, height: 768 });
  await shot(page, 'desktop-lobby');
  await button(page, '规则').click();
  await page.getByText('阵营与亮明').waitFor();
  await button(page, '关闭').click();
  await button(page, '5 人').click();
  await button(page, '开始人机局').click();
  await page.getByTestId('table').waitFor();
  await page.locator(handSelector).nth(9).waitFor();
  await page.locator('button:enabled').and(button(page, '提示').or(button(page, '不出'))).first().waitFor();
  const count = await page.locator(handSelector).count();
  assert.ok(count === 10 || count === 11);
  assert.equal(await page.locator('.opponent').count(), 4);
  assert.equal(await page.getByText(/♦3/).count() >= 1, true);
  for (const [width, height] of [[1366,768],[320,568],[568,320],[844,390],[390,844]]) {
    await resize(page, {width, height});
    await shot(page, 'five-' + width);
    await checkHand(page, count);
    const overlap = await page.evaluate(() => {
      const btn = document.querySelector('.controls button').getBoundingClientRect();
      const me = document.querySelector('.myInfo').getBoundingClientRect();
      return Math.min(me.right, btn.right) > Math.max(me.left, btn.left)
        && Math.min(me.bottom, btn.bottom) > Math.max(me.top, btn.top);
    });
    assert.ok(!overlap, '身份提示不能遮挡操作按钮');
    const seats = await page.locator('.opponent').evaluateAll(nodes =>
      nodes.map(n => n.getBoundingClientRect().x + n.clientWidth / 2));
    assert.ok(seats[0] < width / 2 && seats.at(-1) > width / 2, '左右座次应按逆时针排列');
  }
  await button(page, '牌谱').click();
  await page.getByText('出牌记录').waitFor();
  await button(page, '关闭').click();
  await button(page, '离开牌桌').click();
  await button(page, '返回大厅').click();
  await button(page, '开始人机局').waitFor();
  await page.context().close();
}

async function multiplayer() {
  const host = await openGame(landscape);
  const guest = await openGame(portrait);
  const seats = host.getByTestId('room-seat');
  for (const [page, name] of [[host, '春风'], [guest, '星河']]) {
    await button(page, '好友组局').click();
    await page.getByPlaceholder('昵称').fill(name);
  }
  await button(host, '创建房间').click();
  const code = (await host.getByTestId('room-code').innerText()).trim();
  assert.match(code, /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}$/);
  await guest.getByPlaceholder('房间号').fill(code);
  await button(guest, '加入房间').click();
  assert.equal((await guest.getByTestId('room-code').innerText()).trim(), code);
  await seats.filter({hasText: '星河'}).waitFor();
  assert.equal(await seats.count(), 4);
  await shot(host, 'room');
  // 兼容开局自动补位和显式添加电脑。
  const fill = host.getByRole('button', { name: /添加电脑|补齐电脑|加入电脑/ }).first();
  for (let i = 0; i < 2 && await fill.isVisible(); i++) {
    const bots = seats.filter({hasText: '移除电脑'});
    const before = await bots.count();
    await fill.click();
    await bots.nth(before).waitFor();
  }
  await button(host, '开始对局').click();
  for (const page of [host, guest]) {
    await page.getByTestId('table').waitFor();
    await page.locator(handSelector).nth(12).waitFor();
  }
  const a = await handIds(host);
  const b = await handIds(guest);
  assert.ok([13,14].includes(a.length) && [13,14].includes(b.length), '每端只显示本座手牌');
  assert.equal(new Set([...a, ...b]).size, a.length + b.length, '两端不应出现相同的牌');
  await guest.reload({ waitUntil: 'domcontentloaded' });
  await guest.getByTestId('table').waitFor();
  await guest.locator(handSelector).nth(b.length - 1).waitFor();
  assert.deepEqual(await handIds(guest), b, '刷新后应恢复原座位手牌');
  await shot(host, 'online-host');
  await shot(guest, 'online-reconnected');
  console.log('四人房两名真人开局，手牌隔离，刷新后恢复原座位');
  // 两个座位分别在页面点选操作，随后托管到结算。
  await Promise.all([host, guest].map(async page => {
    const hint = button(page, '提示');
    const pass = button(page, '不出');
    const enabled = page.locator('button:enabled');
    await hint.or(pass).and(enabled).first().waitFor({ timeout: 16_000 });
    if (await hint.isEnabled()) {
      await hint.click();
      await button(page, '出牌').click();
    } else await pass.click();
    await hint.or(pass).and(enabled).first().waitFor({ state: 'hidden' });
    await button(page, '托管').click();
    await button(page, '取消托管').waitFor();
    await page.getByTestId('result').waitFor({ timeout: 140_000 });
  }));
  const finalScores = page => page.locator('tbody tr').evaluateAll(rows =>
    rows.map(row => Array.from(row.cells).slice(1).map(cell => cell.textContent)));
  assert.deepEqual(await finalScores(guest), await finalScores(host));
  await shot(guest, 'online-result');
  await button(host, '再来一局').click();
  for (const page of [host, guest]) {
    await page.getByTestId('result').waitFor({ state: 'hidden' });
    await page.locator(handSelector).nth(12).waitFor();
    await button(page, '托管').waitFor();
  }
  console.log('四人联机两端分别操作后托管到结算，双方阵营、名次及试算分一致并进入下一局');
  await Promise.all([host.context().close(), guest.context().close()]);
}

try {
  await Promise.all([localGame(), multiplayer(), moreLayouts()]);
  assert.deepEqual(errors, [], '浏览器脚本异常');
} catch (error) {
  await Promise.allSettled(pages.filter(page => !page.isClosed()).map((page, i) => shot(page, 'failure-' + i)));
  throw error;
} finally {
  clearTimeout(timeout);
  await browser.close();
}
