/**
 * 1536 → "1.5 KB". File sizes use 1024 like the rest of the admin panel, so a
 * size here reads the same as the one Payload shows next to the file. A quota
 * is counted in thousands, like the Compressor dashboard: pass 1000.
 */
export const formatBytes = (bytes: null | number | undefined, base: 1000 | 1024 = 1024): string => {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) {
    return '-'
  }

  const units = ['bytes', 'KB', 'MB', 'GB', 'TB']
  let value = Math.abs(bytes)
  let unit = 0

  while (value >= base && unit < units.length - 1) {
    value /= base
    unit += 1
  }

  const digits = unit === 0 || value >= 100 ? 0 : 1

  return `${bytes < 0 ? '-' : ''}${value.toFixed(digits)} ${units[unit]}`
}

export const formatPercent = (value: null | number | undefined): string =>
  value === null || value === undefined ? '-' : `${value.toFixed(1).replace(/\.0$/, '')}%`
