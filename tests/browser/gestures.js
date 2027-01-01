const pause = (page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)))

/**
 * Moves fingers in straight lines. Each finger is [from, to], each position [x, y].
 * `hold` keeps them still for some milliseconds at the end. Without it, a fast drag is a swipe for
 * Chrome, and a tap directly afterwards only ends the swipe.
 */
export async function touch(page, cdp, fingers, { steps = 8, hold = 0 } = {}) {
  const at = (share) =>
    fingers.map(([from, to], id) => ({
      id,
      x: from[0] + (to[0] - from[0]) * share,
      y: from[1] + (to[1] - from[1]) * share,
    }))
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) })
  for (let step = 1; step <= steps; step++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(step / steps) })
    await pause(page)
  }
  if (hold > 0) {
    await page.waitForTimeout(hold)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(0.999) })
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await pause(page)
}

export async function middleOf(locator) {
  const box = await locator.boundingBox()
  return [box.x + box.width / 2, box.y + box.height / 2]
}
