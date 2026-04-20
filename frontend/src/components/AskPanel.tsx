import { useEffect, useRef } from 'react'
import { ChatTurn } from '../types'

interface Props {
  turns: ChatTurn[]
  loading: boolean
  action: string
  setAction: (v: string) => void
  onSubmit: () => void
  simulateTimeout: boolean
  simulateMalformed: boolean
  onToggleTimeout: () => void
  onToggleMalformed: () => void
}

export default function AskPanel({ turns, loading, action, setAction, onSubmit, simulateTimeout, simulateMalformed, onToggleTimeout, onToggleMalformed }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [turns, loading])

  function handleKey(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      onSubmit()
    }
  }

  return (
    <div className="flex flex-col h-full">
      <div className="px-6 py-4 border-b border-slate-100">
        <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-widest">Ask the Personal Assistant</h2>
      </div>

      {/* Chat history */}
      <div className="flex-1 overflow-y-auto px-6 py-4 flex flex-col gap-4">
        {turns.length === 0 && !loading && (
          <div className="flex flex-col items-center justify-center h-full text-center select-none">
            <div className="w-16 h-16 rounded-2xl bg-indigo-50 flex items-center justify-center mb-4">
              <svg className="w-8 h-8 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
            </div>
            <p className="text-slate-400 text-sm font-medium">How can alfred_ help you today?</p>
            <p className="text-slate-300 text-xs mt-1">Type a request below to get started</p>
          </div>
        )}

        {turns.map((turn, i) => (
          <div key={i} className="flex flex-col gap-2">
            {/* User bubble — hidden for silent scenarios */}
            {turn.action && (
              <div className="flex justify-end">
                <div className="max-w-[78%] bg-indigo-600 text-white rounded-2xl rounded-tr-sm px-4 py-3 text-sm shadow-sm">
                  <p className="font-medium leading-relaxed">{turn.action}</p>
                </div>
              </div>
            )}

            {/* Error bubble */}
            {turn.errorMessage && (
              <div className="flex justify-start">
                <div className="max-w-[78%] bg-red-50 border border-red-100 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
                  <p className="text-xs font-semibold text-red-400 mb-1">alfred_</p>
                  <p className="text-sm text-red-600">{turn.errorMessage}</p>
                </div>
              </div>
            )}

            {/* Alfred bubble */}
            {turn.response && !turn.hideResponse && (
              <div className="flex justify-start">
                <div className="max-w-[78%] bg-white border border-slate-100 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
                  <p className="text-xs font-semibold text-indigo-400 mb-1">alfred_</p>
                  <p className="text-sm text-slate-700 leading-relaxed">{turn.response.userMessage}</p>
                </div>
              </div>
            )}
          </div>
        ))}

        {/* Typing indicator */}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-white border border-slate-100 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
              <p className="text-xs font-semibold text-indigo-400 mb-2">alfred_</p>
              <div className="flex gap-1.5 items-center">
                <span className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Failure simulation toggles */}
      <div className="px-6 py-2 border-t border-slate-100 flex items-center gap-4">
        <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Simulate failure:</span>
        <label className={`flex items-center gap-1.5 cursor-pointer select-none text-xs font-medium ${simulateTimeout ? 'text-amber-600' : 'text-slate-400'}`}>
          <input type="checkbox" checked={simulateTimeout} onChange={onToggleTimeout} className="accent-amber-500" />
          Timeout
        </label>
        <label className={`flex items-center gap-1.5 cursor-pointer select-none text-xs font-medium ${simulateMalformed ? 'text-rose-600' : 'text-slate-400'}`}>
          <input type="checkbox" checked={simulateMalformed} onChange={onToggleMalformed} className="accent-rose-500" />
          Malformed output
        </label>
      </div>

      {/* Input bar */}
      <div className="px-6 py-4 border-t border-slate-100">
        <div className="flex gap-3 items-end">
          <textarea
            value={action}
            onChange={(e) => setAction(e.target.value)}
            onKeyDown={handleKey}
            placeholder="Type your request... (Enter to send)"
            rows={2}
            disabled={loading}
            className="flex-1 border border-slate-200 bg-slate-50 rounded-xl px-4 py-3 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:bg-white resize-none disabled:opacity-50 transition-colors"
          />
          <button
            onClick={onSubmit}
            disabled={loading || !action.trim()}
            className="bg-indigo-600 text-white rounded-xl px-5 py-3 text-sm font-semibold hover:bg-indigo-700 disabled:opacity-40 transition-colors shrink-0 flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
            </svg>
            Send
          </button>
        </div>
      </div>
    </div>
  )
}
