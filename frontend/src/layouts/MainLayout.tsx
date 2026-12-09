import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { ErrorBoundary } from '../components/ErrorBoundary'
import Header from '../components/layout/Header'
import Sidebar from '../components/layout/Sidebar'

export default function MainLayout() {
  const [open, setOpen] = useState(false)
  return (
    <div className="min-h-full lg:pl-72">
      <Sidebar open={open} onClose={() => setOpen(false)} />
      <Header onMenu={() => setOpen(true)} />
      <main className="px-4 py-5 lg:px-8"><ErrorBoundary><Outlet /></ErrorBoundary></main>
    </div>
  )
}
