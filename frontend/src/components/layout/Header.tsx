import { Menu } from 'lucide-react'

export default function Header({ onMenu }: { onMenu: () => void }) {
  return (
    <header className="sticky top-0 z-20 flex h-12 items-center border-b border-line bg-ink-950/80 px-4 backdrop-blur lg:hidden">
      <button className="btn-ghost !p-2" onClick={onMenu} aria-label="Mở menu"><Menu size={18} /></button>
    </header>
  )
}
