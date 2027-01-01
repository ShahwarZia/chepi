const pause = (page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)))

/** Moves fingers in straight lines. Each finger is [from, to], each position [x, y]. */
export async function touch(page, cdp, fingers, { steps = 8 } = {}) {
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
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await pause(page)
}

export async function middleOf(locator) {
  const box = await locator.boundingBox()
  return [box.x + box.width / 2, box.y + box.height / 2]
}
