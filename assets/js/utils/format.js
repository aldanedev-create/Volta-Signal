// @ts-check

/**
 * Number of decimal places to display for a price, derived from Deriv's
 * `pip_size` (e.g. 0.001 → 3 decimals, 0.00001 → 5, 1 → 0).
 *
 * @param {number | null | undefined} pipSize
 * @returns {number}
 */
export function decimalsForPipSize(pipSize) {
  if (pipSize == null || !Number.isFinite(pipSize) || pipSize <= 0) return 4;
  if (pipSize >= 1) return 0;
  return Math.ceil(-Math.log10(pipSize));
}
