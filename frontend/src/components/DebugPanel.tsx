import { useState } from 'react'
import { DecideResponse } from '../types'

interface Props {
  response: DecideResponse | null
}

export default function DebugPanel({ response }: Props) {
  const [open, setOpen] = useState(false)

  if (!response) return null

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 hover:bg-gray-100 transition-colors text-sm font-semibold text-gray-600"
      >
        <span>Look under the hood</span>
        <span className="text-gray-400">{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className="p-4 flex flex-col gap-5 bg-white">
          <Section title="Parsed Decision">
            <CodeBlock>{response.parsedDecision}</CodeBlock>
          </Section>

          <Section title="Signals (raw)">
            <CodeBlock>{JSON.stringify(response.signals, null, 2)}</CodeBlock>
          </Section>

          {response.promptSent && (
            <Section title="Full Prompt Sent to LLM">
              <CodeBlock>{response.promptSent}</CodeBlock>
            </Section>
          )}

          {response.rawModelOutput && (
            <Section title="Raw Model Output">
              <CodeBlock>{response.rawModelOutput}</CodeBlock>
            </Section>
          )}

          {!response.promptSent && (
            <p className="text-xs text-gray-400 italic">
              No LLM call was made — missing context detected in signals.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">{title}</p>
      {children}
    </div>
  )
}

function CodeBlock({ children }: { children: React.ReactNode }) {
  return (
    <pre className="bg-gray-950 text-gray-100 rounded-lg p-3 text-xs overflow-x-auto whitespace-pre-wrap leading-relaxed">
      {children}
    </pre>
  )
}
