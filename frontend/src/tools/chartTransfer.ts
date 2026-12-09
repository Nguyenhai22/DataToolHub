export type ChartInput = { name: string; rows: string[][] }
let pending: ChartInput | undefined

export function transferToChart(input: ChartInput | undefined) {
  pending = input
}

export function pendingChartInput() {
  return pending
}
