import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { lazy, Suspense } from 'react'
import MainLayout from './layouts/MainLayout'
import Dashboard from './pages/Dashboard'
import NotFound from './pages/NotFound'
import ToolView from './pages/ToolView'

const ChartStudio = lazy(() => import('./pages/ChartStudio'))
const FlowStudio = lazy(() => import('./pages/FlowStudio'))
const DatabaseWorkspace = lazy(() => import('./pages/DatabaseWorkspace'))

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <Routes>
        <Route element={<MainLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="database" element={<Suspense fallback={<p role="status">Đang mở trình truy vấn…</p>}><DatabaseWorkspace /></Suspense>} />
          <Route path="charts" element={<Suspense fallback={<p role="status">Đang mở trang biểu đồ…</p>}><ChartStudio /></Suspense>} />
          <Route path="flowcharts" element={<Suspense fallback={<p role="status">Đang mở trang lưu đồ…</p>}><FlowStudio /></Suspense>} />
          <Route path="tool/:toolId" element={<ToolView />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
