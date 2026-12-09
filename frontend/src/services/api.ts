import axios from 'axios'

export const API_BASE = import.meta.env.VITE_DATATOOLHUB_PROXY === '1'
  ? ''
  : ((import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8000').replace(/\/$/, '')
export const api = axios.create({ baseURL: API_BASE, timeout: 180_000 })

export function apiErrorMessage(err: unknown): string {
  const e = err as any
  if (e?.response?.data?.error) {
    const { message, hint } = e.response.data.error
    return hint ? `${message}\n(${hint})` : message
  }
  if (e?.response) return `Backend trả lỗi ${e.response.status}.`
  if (e?.code === 'ECONNABORTED') return 'Backend xử lý quá lâu (timeout). Thử file nhỏ hơn.'
  if (e?.request) return `Không kết nối được backend tại ${API_BASE}. Hãy chạy backend (uvicorn app.main:app --reload) hoặc đặt biến VITE_API_URL.`
  return e?.message ?? 'Lỗi không xác định.'
}
