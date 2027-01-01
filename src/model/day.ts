export type Day = 'today' | 'yesterday' | 'earlier'

/** Compares calendar days, not hours: 23:59 and 00:01 are two different days. */
export function dayOf(time: number, now: number): Day {
  const daysAgo = (days: number) => {
    const date = new Date(now)
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() - days).getTime()
  }
  if (time >= daysAgo(0)) return 'today'
  return time >= daysAgo(1) ? 'yesterday' : 'earlier'
}
