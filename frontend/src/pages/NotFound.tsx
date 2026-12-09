import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <div className="mx-auto mt-24 max-w-md text-center">
      <p className="font-display text-7xl font-extrabold text-uv-soft">404</p>
      <p className="mt-3 text-mute">Không tìm thấy trang hoặc công cụ này.</p>
      <Link to="/" className="btn-primary mt-6">Về Dashboard</Link>
    </div>
  )
}
