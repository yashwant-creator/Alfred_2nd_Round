import { ChatTurn } from '../types'

interface Props {
  turns: ChatTurn[]
}

type DecisionKey =
  | 'EXECUTE_SILENTLY'
  | 'EXECUTE_AND_NOTIFY'
  | 'CONFIRM_BEFORE_EXECUTING'
  | 'ASK_CLARIFYING_QUESTION'
  | 'REFUSE_ESCALATE'

const DECISION_CONFIG: Record<DecisionKey, { label: string; bg: string; text: string; border: string; dot: string }> = {
  EXECUTE_SILENTLY:         { label: 'Execute Silently',            bg: 'bg-emerald-50',  text: 'text-emerald-700', border: 'border-emerald-200', dot: 'bg-emerald-400' },
  EXECUTE_AND_NOTIFY:       { label: 'Execute and Tell User After', bg: 'bg-blue-50',     text: 'text-blue-700',    border: 'border-blue-200',    dot: 'bg-blue-400'    },
  CONFIRM_BEFORE_EXECUTING: { label: 'Confirm Before Executing',   bg: 'bg-yellow-50',   text: 'text-yellow-700',  border: 'border-yellow-200',  dot: 'bg-yellow-400'  },
  ASK_CLARIFYING_QUESTION:  { label: 'Ask a Clarifying Question',  bg: 'bg-purple-50',   text: 'text-purple-700',  border: 'border-purple-200',  dot: 'bg-purple-400'  },
  REFUSE_ESCALATE:          { label: 'Refuse / Escalate',          bg: 'bg-rose-50',     text: 'text-rose-700',    border: 'border-rose-200',    dot: 'bg-rose-400'    },
}

export default function DecisionTypeTab({ turns }: Props) {
  const decisions = turns.filter((t) => t.response?.decision)

  if (decisions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-48 text-center select-none">
        <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center mb-3">
          <svg className="w-6 h-6 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
          </svg>
        </div>
        <p className="text-sm text-slate-400 font-medium">No decisions yet</p>
        <p className="text-xs text-slate-300 mt-1">alfred_'s decisions will appear here</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Decision Log</p>
      {decisions.map((turn, i) => {
        const decision = turn.response!.decision as DecisionKey
        const cfg = DECISION_CONFIG[decision] ?? {
          label: decision,
          bg: 'bg-slate-50', text: 'text-slate-700', border: 'border-slate-200', dot: 'bg-slate-400',
        }
        return (
          <div key={i} className={`rounded-xl border ${cfg.border} ${cfg.bg} p-4 flex flex-col gap-2`}>
            {/* Header row */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-400">#{i + 1}</span>
              <span className={`flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-full ${cfg.text}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
                {cfg.label}
              </span>
            </div>

            {/* User request */}
            {turn.action && (
              <div className="flex gap-2 items-start">
                <span className="text-xs font-semibold text-slate-400 w-14 shrink-0 pt-0.5">Request</span>
                <p className="text-xs text-slate-600 leading-relaxed">{turn.action}</p>
              </div>
            )}

            {/* Rationale */}
            {turn.response?.rationale && (
              <div className="flex gap-2 items-start">
                <span className="text-xs font-semibold text-slate-400 w-14 shrink-0 pt-0.5">Reason</span>
                <p className="text-xs text-slate-500 leading-relaxed italic">{turn.response.rationale}</p>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
