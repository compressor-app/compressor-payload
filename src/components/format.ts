/** 1536 → "1.5 kB". Decimal units, the way file managers show sizes. */
export const formatBytes = (bytes: null | number | undefined): string => {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) {
    return '-'
  }

  const units = ['B', 'kB', 'MB', 'GB', 'TB']
  let value = Math.abs(bytes)
  let unit = 0

  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000
    unit += 1
  }

  const digits = unit === 0 || value >= 100 ? 0 : 1

  return `${bytes < 0 ? '-' : ''}${value.toFixed(digits)} ${units[unit]}`
}

export const formatPercent = (value: null | number | undefined): string =>
  value === null || value === undefined ? '-' : `${value.toFixed(1).replace(/\.0$/, '')}%`
