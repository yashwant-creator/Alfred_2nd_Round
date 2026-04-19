import { DecideResponse, Decision, Taxonomy } from '../types'

const DECISION_CONFIG: Record<Decision, { label: string; color: string; bg: string; dot: string; icon: string }> = {
  EXECUTE_SILENTLY:         { label: 'Execute Silently',         color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200', dot: 'bg-emerald-500', icon: '✓' },
  EXECUTE_AND_NOTIFY:       { label: 'Execute & Notify',         color: 'text-sky-700',     bg: 'bg-sky-50 border-sky-200',         dot: 'bg-sky-500',     icon: '↗' },
  CONFIRM_BEFORE_EXECUTING: { label: 'Confirm Before Executing', color: 'text-amber-700',   bg: 'bg-amber-50 border-amber-200',     dot: 'bg-amber-500',   icon: '⚠' },
  ASK_CLARIFYING_QUESTION:  { label: 'Ask Clarifying Question',  color: 'text-violet-700',  bg: 'bg-violet-50 border-violet-200',   dot: 'bg-violet-500',  icon: '?' },
  REFUSE_ESCALATE:          { label: 'Refuse / Escalate',        color: 'text-rose-700',    bg: 'bg-rose-50 border-rose-200',       dot: 'bg-rose-500',    icon: '✕' },
}

interface Props {
  response: DecideResponse | null
  loading: boolean
}

export default function ConversationTab({ response, loading }: Props) {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-48 gap-3">
        <div className="w-7 h-7 border-2 border-slate-200 border-t-indigo-500 rounded-full animate-spin" />
        <p className="text-sm text-slate-400">alfred_ is thinking...</p>
      </div>
    )
  }

  if (!response) {
    return (
      <div className="flex flex-col items-center justify-center h-48 text-center select-none">
        <div className="w-12 h-12 rounded-xl bg-slate-50 flex items-center justify-center mb-3">
          <svg className="w-6 h-6 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <p className="text-sm text-slate-400">Alfred's decision will appear here</p>
      </div>
    )
  }

  const cfg = DECISION_CONFIG[response.decision]

  return (
    <div className="flex flex-col gap-4">
      {/* Decision */}
      <div className={`flex items-center gap-3 px-4 py-3 rounded-xl border ${cfg.bg}`}>
        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${cfg.dot}`} />
        <span className={`text-sm font-semibold ${cfg.color}`}>{cfg.icon} {cfg.label}</span>
      </div>

      {/* Rationale */}
      <div className="bg-slate-50 rounded-xl border border-slate-100 p-4">
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Rationale</p>
        <p className="text-sm text-slate-700 leading-relaxed">{response.rationale}</p>
      </div>

      {/* Clarifying question */}
      {response.clarifyingQuestion && (
        <div className="bg-violet-50 border border-violet-100 rounded-xl p-4">
          <p className="text-xs font-semibold text-violet-400 uppercase tracking-wider mb-2">Clarifying Question</p>
          <p className="text-sm text-violet-800">{response.clarifyingQuestion}</p>
        </div>
      )}

      {/* Taxonomy */}
      {response.signals.taxonomy && (
        <TaxonomyCard taxonomy={response.signals.taxonomy} />
      )}

      {/* Execution signals */}
      <div className="bg-slate-50 rounded-xl border border-slate-100 p-4">
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Execution Signals</p>
        <div className="grid grid-cols-2 gap-2">
          <Signal label="Reversible"       value={response.signals.reversible} />
          <Signal label="External Party"   value={response.signals.externalParty} invert />
          <Signal label="Prior Hold"       value={response.signals.holdDetected} invert />
          <Signal label="Intent Resolved"  value={response.signals.intentResolved} />
          <Signal label="Money / Legal"    value={response.signals.containsMoneyOrLegal} invert />
          <Signal label="Ambiguous Ref"    value={response.signals.ambiguousReference} invert />
          <Signal label="High Impact"      value={response.signals.highImpact} invert />
        </div>
        {response.signals.missingParams?.length > 0 && (
          <p className="mt-3 text-xs text-amber-600 font-medium">
            Missing slots: {response.signals.missingParams.join(', ')}
          </p>
        )}
      </div>
    </div>
  )
}

function TaxonomyCard({ taxonomy }: { taxonomy: Taxonomy }) {
  const slots = Object.entries(taxonomy.slots ?? {})
  return (
    <div className="bg-slate-50 rounded-xl border border-slate-100 p-4">
      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Action Taxonomy</p>
      <div className="flex flex-wrap gap-2 mb-3">
        <Badge label="domain"  value={taxonomy.domain} color="indigo" />
        <Badge label="intent"  value={taxonomy.intent} color="violet" />
        <Badge label="target"  value={taxonomy.target_entity} color="slate" />
      </div>
      {slots.length > 0 && (
        <div className="mt-2">
          <p className="text-xs text-slate-400 mb-1.5">Extracted slots</p>
          <div className="flex flex-wrap gap-1.5">
            {slots.map(([k, v]) => (
              <span key={k} className="text-xs bg-white border border-slate-200 rounded-md px-2 py-0.5 text-slate-600">
                <span className="text-slate-400">{k}:</span> {String(v)}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function Badge({ label, value, color }: { label: string; value: string; color: string }) {
  const colors: Record<string, string> = {
    indigo: 'bg-indigo-50 text-indigo-700 border-indigo-100',
    violet: 'bg-violet-50 text-violet-700 border-violet-100',
    slate:  'bg-slate-100 text-slate-600 border-slate-200',
  }
  return (
    <span className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${colors[color] ?? colors.slate}`}>
      <span className="opacity-60">{label}/</span>{value}
    </span>
  )
}

function Signal({ label, value, invert = false }: { label: string; value: boolean; invert?: boolean }) {
  const good = invert ? !value : value
  return (
    <div className="flex items-center justify-between bg-white rounded-lg px-3 py-2 border border-slate-100">
      <span className="text-xs text-slate-500">{label}</span>
      <span className={`text-xs font-semibold ${good ? 'text-emerald-600' : 'text-rose-500'}`}>
        {value ? 'Yes' : 'No'}
      </span>
    </div>
  )
}
