import { useEffect, useRef } from 'react'
import { ChatTurn, Decision } from '../types'

const DECISION_CONFIG: Record<Decision, { label: string; color: string; bg: string; border: string; icon: string }> = {
  EXECUTE_SILENTLY:        { label: 'Execute Silently',        color: 'text-green-800',  bg: 'bg-green-100',  border: 'border-green-300',  icon: '✓' },
  EXECUTE_AND_NOTIFY:      { label: 'Execute & Notify',        color: 'text-blue-800',   bg: 'bg-blue-100',   border: 'border-blue-300',   icon: '↗' },
  CONFIRM_BEFORE_EXECUTING:{ label: 'Confirm Before Executing',color: 'text-yellow-800', bg: 'bg-yellow-100', border: 'border-yellow-300', icon: '⚠' },
  ASK_CLARIFYING_QUESTION: { label: 'Ask Clarifying Question', color: 'text-purple-800', bg: 'bg-purple-100', border: 'border-purple-300', icon: '?' },
  REFUSE_ESCALATE:         { label: 'Refuse / Escalate',       color: 'text-red-800',    bg: 'bg-red-100',    border: 'border-red-300',    icon: '✕' },
}

interface Props {
  turns: ChatTurn[]
  loading: boolean
}

export default function ChatPanel({ turns, loading }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [turns, loading])

  if (turns.length === 0 && !loading) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-64 text-center px-4">
        <div className="text-3xl mb-3">💬</div>
        <p className="text-gray-400 text-sm">Submit an action to start the conversation</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 overflow-y-auto max-h-[70vh] pr-1">
      {turns.map((turn, i) => (
        <div key={i} className="flex flex-col gap-3">
          {/* User message — right aligned */}
          <div className="flex justify-end">
            <div className="max-w-[80%] bg-gray-900 text-white rounded-2xl rounded-tr-sm px-4 py-3">
              <p className="text-xs font-semibold text-gray-400 mb-1">You</p>
              <p className="text-sm font-medium">{turn.action}</p>
              {turn.latestMessage && (
                <p className="text-sm text-gray-300 mt-1">"{turn.latestMessage}"</p>
              )}
            </div>
          </div>

          {/* Error bubble */}
          {turn.errorMessage && (
            <div className="flex justify-start">
              <div className="max-w-[80%] bg-red-50 border border-red-200 rounded-2xl rounded-tl-sm px-4 py-3">
                <p className="text-xs font-semibold text-red-400 mb-1">alfred_</p>
                <p className="text-sm text-red-700">{turn.errorMessage}</p>
              </div>
            </div>
          )}

          {/* Alfred response — left aligned */}
          {turn.response && (
            <div className="flex justify-start">
              <div className="max-w-[80%] bg-white border border-gray-200 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
                <p className="text-xs font-semibold text-gray-400 mb-2">alfred_</p>
                <DecisionBadge decision={turn.response.decision} />
                <p className="text-sm text-gray-700 leading-relaxed mt-2">{turn.response.rationale}</p>
                {turn.response.clarifyingQuestion && (
                  <div className="mt-2 rounded-lg bg-purple-50 border border-purple-200 px-3 py-2">
                    <p className="text-xs text-purple-700">{turn.response.clarifyingQuestion}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      ))}

      {/* Loading bubble */}
      {loading && (
        <div className="flex justify-start">
          <div className="bg-white border border-gray-200 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
            <p className="text-xs font-semibold text-gray-400 mb-2">alfred_</p>
            <div className="flex gap-1 items-center h-5">
              <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
          </div>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  )
}

function DecisionBadge({ decision }: { decision: Decision }) {
  const cfg = DECISION_CONFIG[decision]
  return (
    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold ${cfg.color} ${cfg.bg} ${cfg.border}`}>
      {cfg.icon} {cfg.label}
    </span>
  )
}
