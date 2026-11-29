import { Component, type ErrorInfo, type ReactNode } from 'react'

type State = { error: Error | null }

/** 任何畫面出錯時，顯示可以重新整理的提示，而不是整片空白 */
export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Doggo Life] 畫面錯誤', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="app-shell">
        <div className="phone-frame">
          <div className="card" style={{ marginTop: 24 }}>
            <h1 className="title">哎呀，出了點問題 🐾</h1>
            <p className="muted">請重新整理頁面。如果一直發生，請把下面的訊息截圖給開發者。</p>
            <pre className="muted" style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>{this.state.error.message}</pre>
            <button className="btn" onClick={() => window.location.reload()}>
              重新整理
            </button>
          </div>
        </div>
      </div>
    )
  }
}
