import axios from 'axios'

const proxy = import.meta.env.VITE_DATATOOLHUB_PROXY === '1'
const configured = (import.meta.env.VITE_API_URL as string | undefined)?.trim().replace(/\/$/, '')
export const API_BASE = proxy ? '' : configured || (import.meta.env.DEV ? 'http://localhost:8000' : '')
export const api = axios.create({ baseURL: API_BASE, timeout: 180_000 })

// A static GitHub Pages site cannot receive file uploads.
if (!proxy && !API_BASE && typeof location !== 'undefined' && location.hostname.endsWith('.github.io')) {
  api.interceptors.request.use(() => {
    throw new Error('Website chưa kết nối máy chủ xử lý. File chưa được gửi đi. Bạn vẫn có thể dùng các công cụ Local.')
  })
}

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
