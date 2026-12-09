import type { Field, Result, Values } from '../types'
import { api, API_BASE, apiErrorMessage } from './api'

function absolutize(r: Result): Result {
  if (r.download?.url) r.download = { ...r.download, url: API_BASE + r.download.url }
  return r
}

/** Gửi file + tham số tới endpoint FastAPI (multipart). */
export async function postFiles(endpoint: string, fields: Field[], v: Values): Promise<Result> {
  const fd = new FormData()
  for (const f of fields) {
    if (f.showIf && !f.showIf(v)) continue
    const val = v[f.name]
    if (f.type === 'file') {
      const list: File[] = Array.isArray(val) ? val : val ? [val] : []
      if (!list.length && !f.optional) throw new Error(`Hãy chọn ${f.multiple ? 'ít nhất một file' : 'file'} ở mục “${f.label}”.`)
      list.forEach((file) => fd.append(f.name, file))
    } else if (f.type === 'checkbox') fd.append(f.name, String(!!val))
    else fd.append(f.name, String(val ?? ''))
  }
  try {
    const { data } = await api.post<Result>(endpoint, fd)
    return absolutize(data)
  } catch (err) {
    throw new Error(apiErrorMessage(err))
  }
}

export async function postJson(endpoint: string, body: unknown): Promise<Result> {
  try {
    const { data } = await api.post<Result>(endpoint, body)
    return data
  } catch (err) {
    throw new Error(apiErrorMessage(err))
  }
}

export async function pingBackend(): Promise<boolean> {
  try {
    await api.get('/api/health', { timeout: 2500 })
    return true
  } catch {
    return false
  }
}
