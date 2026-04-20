import { useState, useRef } from 'react'
import Logo from './components/Logo'
import Sidebar from './components/Sidebar'
import AskPanel from './components/AskPanel'
import EmailDraftWidget from './components/EmailDraftWidget'
import LLMReasoningTab from './components/LLMReasoningTab'
import DecisionTypeTab from './components/DecisionTypeTab'
import { ChatTurn, DecideResponse, DraftEmail, Message, UserState } from './types'

type RightTab = 'content' | 'reasoning' | 'decision'

interface ScenarioSession {
  sessionId: string | null
  chatTurns: ChatTurn[]
  lastResponse: DecideResponse | null
  draftEmail: DraftEmail | null
}

function emptySession(): ScenarioSession {
  return { sessionId: null, chatTurns: [], lastResponse: null, draftEmail: null }
}

function friendlyError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e)
  if (msg.includes('Failed to fetch') || msg.includes('NetworkError'))
    return "Can't reach Alfred. Please check your connection and try again."
  if (msg.includes('504') || msg.includes('502'))
    return 'Alfred is temporarily unavailable. Please try again in a moment.'
  if (msg.includes('timeout') || msg.includes('408'))
    return 'Alfred took too long to respond. Please try again.'
  if (msg.includes('422'))
    return 'Your request was invalid. Please check the action and try again.'
  if (msg.includes('500'))
    return 'Something went wrong on our end. Please try again.'
  return 'Something went wrong. Please try again.'
}

export default function App() {
  const [action, setAction] = useState('')
  const [conversationHistory] = useState<Message[]>([])
  const [userState] = useState<UserState>({ trustLevel: 'standard' })
  const [loading, setLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<RightTab>('content')
  const [activeNav, setActiveNav] = useState<string>('')
  const [simulateTimeout, setSimulateTimeout] = useState(false)
  const [simulateMalformed, setSimulateMalformed] = useState(false)

  // Per-scenario isolated sessions keyed by scenario label
  const [scenarioSessions, setScenarioSessions] = useState<Record<string, ScenarioSession>>({})
  // Active scenario label — null means "manual" (New Session)
  const [activeScenario, setActiveScenario] = useState<string | null>(null)
  // Manual session (used when user types directly, not via sidebar)
  const [manualSession, setManualSession] = useState<ScenarioSession>(emptySession())

  // Ref to always read the latest activeScenario inside async callbacks
  const activeScenarioRef = useRef<string | null>(null)
  activeScenarioRef.current = activeScenario

  function currentSession(): ScenarioSession {
    if (activeScenario === null) return manualSession
    return scenarioSessions[activeScenario] ?? emptySession()
  }

  function updateSession(label: string | null, updater: (prev: ScenarioSession) => ScenarioSession) {
    if (label === null) {
      setManualSession((prev) => updater(prev))
    } else {
      setScenarioSessions((prev) => ({
        ...prev,
        [label]: updater(prev[label] ?? emptySession()),
      }))
    }
  }

  function newSession() {
    setActiveScenario(null)
    setActiveNav('')
    setManualSession(emptySession())
    setActiveTab('content')
    setAction('')
  }

  async function handleSubmit(overrideAction?: string, displayMessage?: string | null, forceSessionId?: string | null, forScenario?: string | null, suppressResponse?: boolean) {
    const submittedAction = overrideAction ?? action
    if (!submittedAction.trim() || loading) return
    setLoading(true)
    if (!overrideAction) setAction('')

    const chatLabel = displayMessage === undefined ? submittedAction : displayMessage
    const scenarioKey = forScenario !== undefined ? forScenario : activeScenarioRef.current
    const sess = forScenario !== undefined
      ? (forScenario === null ? manualSession : (scenarioSessions[forScenario] ?? emptySession()))
      : currentSession()
    const effectiveSessionId = forceSessionId !== undefined ? forceSessionId : sess.sessionId

    try {
      const res = await fetch('/api/decide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: submittedAction,
          latestMessage: submittedAction,
          conversationHistory,
          userState,
          simulateTimeout,
          simulateMalformed,
          sessionId: effectiveSessionId,
        }),
      })
      if (!res.ok) throw new Error(`${res.status}`)
      const data: DecideResponse = await res.json()

      const newTurn: ChatTurn = chatLabel !== null
        ? { action: chatLabel, latestMessage: submittedAction, response: data, hideResponse: suppressResponse }
        : { action: '', latestMessage: submittedAction, response: data, hideResponse: suppressResponse }

      updateSession(scenarioKey, (prev) => ({
        sessionId: data.sessionId,
        chatTurns: [...prev.chatTurns, newTurn],
        lastResponse: data,
        draftEmail: data.draftEmail ?? prev.draftEmail,
      }))

      if (data.draftEmail) {
        setActiveTab('content')
      } else {
        setActiveTab('reasoning')
      }
    } catch (e) {
      if (chatLabel !== null) {
        updateSession(scenarioKey, (prev) => ({
          ...prev,
          chatTurns: [...prev.chatTurns, {
            action: chatLabel ?? submittedAction,
            latestMessage: submittedAction,
            errorMessage: friendlyError(e),
          }],
        }))
      }
    } finally {
      setLoading(false)
    }
  }

  function handleScenarioClick(
    scenarioAction: string,
    displayMessage: string | null,
    label: string,
    suppressResponse?: boolean,
    simulateOnly?: { userMessage: string; alfredMessage: string }
  ) {
    setActiveScenario(label)
    setActiveNav(label)
    setActiveTab('content')
    setAction('')

    const existing = scenarioSessions[label]
    if (!existing) {
      if (simulateOnly) {
        // Inject both turns directly — no API call
        const simulatedTurns: ChatTurn[] = [
          {
            action: simulateOnly.userMessage,
            latestMessage: simulateOnly.userMessage,
            response: {
              decision: 'ASK_CLARIFYING_QUESTION',
              rationale: simulateOnly.alfredMessage,
              userMessage: simulateOnly.alfredMessage,
              clarifyingQuestion: simulateOnly.alfredMessage,
              signals: {
                taxonomy: {
                  domain: 'personal_assistant',
                  intent: 'set_reminder',
                  target_entity: 'reminder',
                  slots: {},
                  execution_attributes: {
                    is_external_recipient: false,
                    is_irreversible: false,
                    contains_money_or_legal_language: false,
                    missing_required_slots: true,
                    missing_slot_names: ['reminder message', 'date', 'time'],
                    ambiguous_reference: false,
                    prior_confirmation_revoked: false,
                    high_impact: false,
                    low_confidence_parse: false,
                  },
                },
                reversible: true,
                externalParty: false,
                holdDetected: false,
                intentResolved: false,
                missingParams: ['reminder message', 'date', 'time'],
                missingCriticalContext: true,
                containsMoneyOrLegal: false,
                ambiguousReference: false,
                highImpact: false,
                lowConfidenceParse: false,
              },
              promptSent: null,
              rawModelOutput: null,
              parsedDecision: 'ASK_CLARIFYING_QUESTION — missing critical context (no LLM call)',
              sessionId: '',
              draftEmail: null,
            },
          },
        ]
        setScenarioSessions((prev) => ({ ...prev, [label]: { sessionId: null, chatTurns: simulatedTurns, lastResponse: simulatedTurns[0].response!, draftEmail: null } }))
        setActiveTab('reasoning')
      } else {
        setScenarioSessions((prev) => ({ ...prev, [label]: emptySession() }))
        handleSubmit(scenarioAction, displayMessage, null, label, suppressResponse)
      }
    }
  }

  const sess = currentSession()
  const tabs: { id: RightTab; label: string }[] = [
    { id: 'content',   label: 'Content' },
    { id: 'decision',  label: 'Decision Type' },
    { id: 'reasoning', label: 'LLM Reasoning' },
  ]

  return (
    <div className="h-screen flex flex-col bg-slate-50 overflow-hidden">
      {/* ── Header ── */}
      <header className="h-14 shrink-0 bg-white border-b border-slate-200 flex items-center px-0 z-10">
        <div className="w-56 shrink-0 flex items-center gap-2.5 px-5 border-r border-slate-200 h-full">
          <Logo size={32} />
          <span className="text-sm font-bold text-slate-800 tracking-tight">alfred_</span>
        </div>
        <div className="flex-1 flex items-center justify-center">
          <h1 className="text-base font-semibold text-slate-700 tracking-tight">
            alfred_ <span className="text-slate-400 font-normal">Personal Assistant</span>
          </h1>
        </div>
        <div className="w-56 shrink-0 flex items-center justify-end gap-2.5 px-5 border-l border-slate-200 h-full">
          <span className="text-sm text-slate-500 font-medium">User Name</span>
          <div className="w-8 h-8 rounded-full bg-indigo-100 border-2 border-indigo-300 flex items-center justify-center">
            <svg className="w-4 h-4 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </div>
        </div>
      </header>

      {/* ── Body ── */}
      <div className="flex flex-1 overflow-hidden">
        <Sidebar
          onNewSession={newSession}
          activeNav={activeNav}
          onScenarioClick={(a, d, l, s, sim) => handleScenarioClick(a, d, l, s, sim)}
        />

        <main className="flex-1 flex flex-col bg-white border-r border-slate-200 overflow-hidden min-w-0">
          <AskPanel
            turns={sess.chatTurns}
            loading={loading}
            action={action}
            setAction={setAction}
            onSubmit={() => handleSubmit()}
            simulateTimeout={simulateTimeout}
            simulateMalformed={simulateMalformed}
            onToggleTimeout={() => setSimulateTimeout(v => !v)}
            onToggleMalformed={() => setSimulateMalformed(v => !v)}
          />
        </main>

        <aside className="w-[420px] shrink-0 flex flex-col bg-slate-50 overflow-hidden">
          <div className="flex items-center gap-0 border-b border-slate-200 bg-white px-4 shrink-0">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`px-5 py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === t.id
                    ? 'border-indigo-500 text-indigo-600'
                    : 'border-transparent text-slate-400 hover:text-slate-600 hover:border-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {activeTab === 'content' && (
              sess.draftEmail
                ? <EmailDraftWidget draft={sess.draftEmail} />
                : (
                  <div className="flex flex-col items-center justify-center h-48 text-center select-none">
                    <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center mb-3">
                      <svg className="w-6 h-6 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                      </svg>
                    </div>
                    <p className="text-sm text-slate-400 font-medium">No content yet</p>
                    <p className="text-xs text-slate-300 mt-1">Ask Alfred to draft an email to generate content</p>
                  </div>
                )
            )}
            {activeTab === 'decision' && (
              <DecisionTypeTab turns={sess.chatTurns} />
            )}
            {activeTab === 'reasoning' && (
              <LLMReasoningTab response={sess.lastResponse} />
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
