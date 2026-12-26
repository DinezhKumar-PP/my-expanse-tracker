/** Round steps from zero to just above the highest amount, such as 0, 20K, 40K, 60K. */
export function axisSteps(highest) {
  const rough = highest / 3
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map((size) => size * power).find((size) => size >= rough)
  return Array.from({ length: Math.ceil(highest / step) + 1 }, (_, index) => index * step)
}
