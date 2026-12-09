import type { ToolSpec, Values } from '../types'

export function initialValues(spec: ToolSpec): Values {
  const values: Values = {}
  for (const field of spec.fields) {
    const { name, type, options, multiple } = field
    if (type === 'checkbox') values[name] = false
    else if (type === 'file') values[name] = multiple ? [] : null
    else if (type === 'select' && Array.isArray(options)) values[name] = options[0]?.value ?? ''
    else values[name] = ''
  }
  return { ...values, ...spec.defaults }
}

export async function sampleValues(spec: ToolSpec, loadFile: (name: string) => Promise<File>): Promise<Values> {
  const values = { ...initialValues(spec), ...spec.sample }
  const fields = spec.fields.filter((field) => field.type === 'file' && (!field.showIf || field.showIf(values)))
  const files = await Promise.all((spec.sampleFiles ?? []).map(({ href }) => loadFile(href)))
  let offset = 0
  for (const [index, field] of fields.entries()) {
    if (field.multiple) {
      values[field.name] = files.slice(offset, Math.max(offset, files.length - (fields.length - index - 1)))
      offset += values[field.name].length
    } else if (files[offset]) values[field.name] = files[offset++]
  }
  return values
}
