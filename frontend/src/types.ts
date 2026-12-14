export type Values = Record<string, any>
export type Option = { value: string; label: string }

export type Field = {
  name: string
  label: string
  type: 'text' | 'textarea' | 'number' | 'select' | 'checkbox' | 'file'
  placeholder?: string
  hint?: string
  options?: Option[] | ((v: Values) => Option[])
  accept?: string
  multiple?: boolean
  optional?: boolean
  rows?: number
  mono?: boolean
  half?: boolean
  min?: number
  max?: number
  step?: number
  loadFile?: boolean
  showIf?: (v: Values) => boolean
}

export type TableData = { title?: string | null; columns: string[]; rows: any[][]; total?: number }
export type Pareto = { labels: string[]; bars: number[]; line: number[]; unit?: string }
export type ProductionChartData = {
  labels: string[]
  series: { name: string; values: (number|null)[] }[]
  unit: string
  stack?: boolean
  target?: number
}
export type Download = { url?: string; blob?: Blob; filename: string }

export type Result = {
  forecast?: {labels:string[];data:number[];future:string[];hold:number;ranked:import('./tools/forecast/models').Candidate[]}
  stats?: [string, string][]
  tables?: TableData[]
  text?: string | null
  textLang?: string
  warnings?: string[]
  download?: Download | null
  chart?: Pareto | null
  balance?: {names:string[];takt:number;tasks:{name:string;seconds:number;station:number}[]}
  correction?: {original:string;changes:string[]}
  oee?: number[]
  productionChart?: ProductionChartData
}

export type ToolSpec = {
  fields: Field[]
  defaults?: Values
  sample?: Values
  sampleFiles?: { label: string; href: string }[]
  run: (v: Values) => Result | Promise<Result>
  live?: boolean
  actionLabel?: string
  help: string[]
}

export type Runtime = 'local' | 'server'
export type ToolMeta = { id: string; no: number; group: string; name: string; desc: string; icon: string; runtime: Runtime; keywords?: string }
export type GroupMeta = { id: string; name: string; short: string; desc: string; color: string; icon: string }
