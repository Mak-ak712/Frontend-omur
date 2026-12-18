export function formatETB(amount: number, fractionDigits = 2) {
  return `ETB ${amount.toLocaleString(undefined, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  })}`
}
