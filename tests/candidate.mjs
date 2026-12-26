// Run with node --import tsx tests/candidate.mjs after npm start.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { game } from '../ai/referee.mjs';

const version=Number(process.env.MODEL_VERSION||5);
const model=JSON.parse(readFileSync('ai/v'+version+'.json'));
const browser=await chromium.launch(process.env.CHROME_PATH
  ? {executablePath:process.env.CHROME_PATH} : {channel:'chrome'});
try {
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const button=name=>page.getByRole('button',{name,exact:true});
  let seed=1;
  while(game(seed,Array(5).fill(model.weights)).winner!=='draw') seed++;
  await page.addInitScript(seed=>{
    Math.random=()=>seed/4294967296;
    const native=window.setTimeout.bind(window);
    window.setTimeout=(fn,delay,...args)=>native(fn,delay>=550 && delay<=900?8:delay,...args);
  },seed);
  await page.goto((process.env.GAME_URL||'http://127.0.0.1:4173')+'/?ai='+(process.env.MODEL_VERSION?'v'+version:'candidate'));
  await button('5 人').click();
  await page.getByText('五人人机 · 训练版 v'+model.version).waitFor();
  await button('开始人机局').click();
  await button('托管').click();
  const result=page.getByTestId('result');
  await result.waitFor({timeout:15000});
  assert.match(await result.innerText(),/全员零分/);
  assert.deepEqual(await result.locator('tbody td:last-child').allTextContents(),Array(5).fill('0'));
  assert.equal(await result.locator('.won').count(),0);
  await button('再来一局').click();
  await page.getByText(/第 2 局/).waitFor();
  assert.deepEqual(errors,[]);
  console.log('candidate',model.version,'seed',seed,'draw, five zero scores, no winners, rematch OK');
} finally {
  await browser.close();
}
