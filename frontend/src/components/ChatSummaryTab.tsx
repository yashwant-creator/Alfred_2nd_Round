import { ChatTurn } from '../types'

interface Props {
  turns: ChatTurn[]
}

export default function ChatSummaryTab({ turns }: Props) {
  const filled = turns.filter((t) => t.action || t.response)

  if (filled.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-48 text-center select-none">
        <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center mb-3">
          <svg className="w-6 h-6 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-3 3v-3z" />
          </svg>
        </div>
        <p className="text-sm text-slate-400 font-medium">No summary yet</p>
        <p className="text-xs text-slate-300 mt-1">Chat summary will appear here as you converse</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Conversation Summary</p>
      {filled.map((turn, i) => (
        <div key={i} className="bg-white rounded-xl border border-slate-100 shadow-sm p-4 flex flex-col gap-2">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-bold text-slate-400">#{i + 1}</span>
            <div className="h-px flex-1 bg-slate-100" />
          </div>

          {/* User message */}
          {turn.action && (
            <div className="flex gap-2 items-start">
              <span className="text-xs font-semibold text-indigo-500 w-12 shrink-0 pt-0.5">You</span>
              <p className="text-xs text-slate-600 leading-relaxed">{turn.action}</p>
            </div>
          )}

          {/* Alfred response */}
          {turn.response?.userMessage && (
            <div className="flex gap-2 items-start">
              <span className="text-xs font-semibold text-emerald-500 w-12 shrink-0 pt-0.5">alfred_</span>
              <p className="text-xs text-slate-600 leading-relaxed">{turn.response.userMessage}</p>
            </div>
          )}

          {/* Error */}
          {turn.errorMessage && (
            <div className="flex gap-2 items-start">
              <span className="text-xs font-semibold text-rose-400 w-12 shrink-0 pt-0.5">Error</span>
              <p className="text-xs text-rose-500 leading-relaxed">{turn.errorMessage}</p>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
