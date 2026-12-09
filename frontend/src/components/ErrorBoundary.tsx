import { Component, type ReactNode } from 'react'

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="mx-auto mt-20 max-w-lg rounded-xl border border-bad/50 bg-bad/10 p-6">
        <h2 className="font-display text-xl font-bold">Giao diện công cụ gặp lỗi</h2>
        <p className="mt-2 text-sm text-mute">Trang không bị sập – chỉ công cụ này lỗi. Hãy tải lại hoặc quay về Dashboard.</p>
        <pre className="mt-3 overflow-auto rounded bg-ink-900 p-3 font-mono text-xs text-bad">{this.state.error.message}</pre>
        <a href="/" className="btn-primary mt-4">Về Dashboard</a>
      </div>
    )
  }
}
