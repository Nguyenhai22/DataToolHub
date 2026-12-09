import { useCallback, useEffect, useState } from 'react'

function read(key: string): string[] {
  try { return JSON.parse(localStorage.getItem(key) ?? '[]') } catch { return [] }
}

export function useLocalList(key: string, max = 50) {
  const [list, setList] = useState<string[]>(() => read(key))
  useEffect(() => {
    const on = () => setList(read(key))
    window.addEventListener('dth-storage', on)
    return () => window.removeEventListener('dth-storage', on)
  }, [key])
  const save = useCallback((next: string[]) => {
    try { localStorage.setItem(key, JSON.stringify(next.slice(0, max))) } catch { /* bỏ qua */ }
    setList(next.slice(0, max))
    window.dispatchEvent(new Event('dth-storage'))
  }, [key, max])
  return { list, save }
}

export function useFavorites() {
  const { list, save } = useLocalList('dth:favorites')
  const toggle = (id: string) => save(list.includes(id) ? list.filter((x) => x !== id) : [id, ...list])
  return { favorites: list, toggle, isFav: (id: string) => list.includes(id) }
}

export function useRecents() {
  const { list, save } = useLocalList('dth:recents', 8)
  return { recents: list, push: (id: string) => save([id, ...list.filter((x) => x !== id)]) }
}

export function useBackendStatus(ping: () => Promise<boolean>) {
  const [ok, setOk] = useState<boolean | null>(null)
  useEffect(() => {
    let live = true
    const run = () => ping().then((r) => live && setOk(r))
    run()
    const t = setInterval(run, 20000)
    return () => { live = false; clearInterval(t) }
  }, [ping])
  return ok
}
