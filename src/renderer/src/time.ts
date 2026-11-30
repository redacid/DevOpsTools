/** Human span like "3 days", "5 months", "2.1 years". */
export function span(ms: number): string {
  const s = Math.abs(ms) / 1000
  if (s < 90) return `${Math.round(s)} seconds`
  if (s < 5400) return `${Math.round(s / 60)} minutes`
  if (s < 129600) return `${Math.round(s / 3600)} hours`
  const days = Math.round(s / 86400)
  if (days < 60) return `${days} day${days === 1 ? '' : 's'}`
  if (days < 730) return `${Math.round(days / 30.4)} months`
  return `${(days / 365.25).toFixed(1)} years`
}
