import { DecideResponse } from '../types'

interface Props {
  response: DecideResponse | null
}

export default function LLMReasoningTab({ response }: Props) {
  if (!response) {
    return (
      <div className="flex flex-col items-center justify-center h-48 text-center select-none">
        <div className="w-12 h-12 rounded-xl bg-slate-50 flex items-center justify-center mb-3">
          <svg className="w-6 h-6 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
          </svg>
        </div>
        <p className="text-sm text-slate-400">LLM reasoning will appear here</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <Section title="Parsed Decision">
        <Code>{response.parsedDecision}</Code>
      </Section>

      <Section title="Signals">
        <Code>{JSON.stringify(response.signals, null, 2)}</Code>
      </Section>

      {response.promptSent
        ? <Section title="Prompt Sent to LLM"><Code>{response.promptSent}</Code></Section>
        : <p className="text-xs text-slate-400 italic px-1">No LLM call — missing context detected in signals.</p>
      }

      {response.rawModelOutput && (
        <Section title="Raw Model Output">
          <Code>{response.rawModelOutput}</Code>
        </Section>
      )}
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">{title}</p>
      {children}
    </div>
  )
}

function Code({ children }: { children: React.ReactNode }) {
  return (
    <pre className="bg-slate-900 text-emerald-400 rounded-xl p-4 text-xs overflow-x-auto whitespace-pre-wrap leading-relaxed font-mono">
      {children}
    </pre>
  )
}
