import { Decision, DecideResponse } from '../types'

const DECISION_CONFIG: Record<Decision, { label: string; color: string; bg: string; border: string }> = {
  EXECUTE_SILENTLY: {
    label: 'Execute Silently',
    color: 'text-green-800',
    bg: 'bg-green-100',
    border: 'border-green-300',
  },
  EXECUTE_AND_NOTIFY: {
    label: 'Execute & Notify',
    color: 'text-blue-800',
    bg: 'bg-blue-100',
    border: 'border-blue-300',
  },
  CONFIRM_BEFORE_EXECUTING: {
    label: 'Confirm Before Executing',
    color: 'text-yellow-800',
    bg: 'bg-yellow-100',
    border: 'border-yellow-300',
  },
  ASK_CLARIFYING_QUESTION: {
    label: 'Ask Clarifying Question',
    color: 'text-purple-800',
    bg: 'bg-purple-100',
    border: 'border-purple-300',
  },
  REFUSE_ESCALATE: {
    label: 'Refuse / Escalate',
    color: 'text-red-800',
    bg: 'bg-red-100',
    border: 'border-red-300',
  },
}

interface Props {
  response: DecideResponse | null
  loading: boolean
  error: string | null
}

export default function DecisionPanel({ response, loading, error }: Props) {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-48 gap-3">
        <div className="w-8 h-8 border-2 border-gray-300 border-t-gray-700 rounded-full animate-spin" />
        <p className="text-sm text-gray-500">Evaluating action...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-lg bg-red-50 border border-red-200 p-4">
        <p className="text-sm font-semibold text-red-700 mb-1">Error</p>
        <p className="text-sm text-red-600">{error}</p>
      </div>
    )
  }

  if (!response) {
    return (
      <div className="flex flex-col items-center justify-center h-48">
        <p className="text-gray-400 text-sm">Submit an action to see the decision</p>
      </div>
    )
  }

  const config = DECISION_CONFIG[response.decision]

  return (
    <div className="flex flex-col gap-4">
      <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full border font-semibold text-sm w-fit ${config.color} ${config.bg} ${config.border}`}>
        <span className="text-base">
          {response.decision === 'EXECUTE_SILENTLY' && '✓'}
          {response.decision === 'EXECUTE_AND_NOTIFY' && '↗'}
          {response.decision === 'CONFIRM_BEFORE_EXECUTING' && '⚠'}
          {response.decision === 'ASK_CLARIFYING_QUESTION' && '?'}
          {response.decision === 'REFUSE_ESCALATE' && '✕'}
        </span>
        {config.label}
      </div>

      <div>
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Rationale</p>
        <p className="text-sm text-gray-800 leading-relaxed">{response.rationale}</p>
      </div>

      {response.clarifyingQuestion && (
        <div className="rounded-lg bg-purple-50 border border-purple-200 p-3">
          <p className="text-xs font-semibold text-purple-600 uppercase tracking-wide mb-1">
            Clarifying Question
          </p>
          <p className="text-sm text-purple-800">{response.clarifyingQuestion}</p>
        </div>
      )}

      <div>
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Signals</p>
        <div className="grid grid-cols-2 gap-2">
          <SignalRow label="Reversible" value={response.signals.reversible} />
          <SignalRow label="External Party" value={response.signals.externalParty} />
          <SignalRow label="Hold Detected" value={response.signals.holdDetected} invert />
          <SignalRow label="Intent Resolved" value={response.signals.intentResolved} />
        </div>
        {response.signals.missingParams.length > 0 && (
          <p className="mt-2 text-xs text-orange-600">
            Missing: {response.signals.missingParams.join(', ')}
          </p>
        )}
      </div>
    </div>
  )
}

function SignalRow({ label, value, invert = false }: { label: string; value: boolean; invert?: boolean }) {
  const isGood = invert ? !value : value
  return (
    <div className="flex items-center justify-between bg-gray-50 rounded px-3 py-1.5">
      <span className="text-xs text-gray-600">{label}</span>
      <span className={`text-xs font-semibold ${isGood ? 'text-green-600' : 'text-red-600'}`}>
        {value ? 'Yes' : 'No'}
      </span>
    </div>
  )
}
