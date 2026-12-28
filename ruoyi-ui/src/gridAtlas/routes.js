// Shared conductor centerlines for the overhead wires and the illustrative flow overlay.
export const bays = [-3.3, 1.3]
export const phases = [-1, 0, 1]

export function span(x, p) {
  const a = x + p
  const tower = [-6.562, 2.365 + p * 0.684, -4.78]
  const turn = x < 0 ? [-6.08, 2.06 + p * 0.39, -4.47] : [-4.88, 2.42 + p * 0.38, -5.6]
  const inlet = [a, 2.82, -4.19]
  const bus = [a, 2.82, 0.28]
  return [
    [tower, turn, inlet],
    [inlet, [a, 2.52, -2.05], bus],
    [bus, [a, 2.68, 1.44], [x + p * 0.73, 3.17, 2.33]]
  ]
}
