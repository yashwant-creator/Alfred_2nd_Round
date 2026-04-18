import { useState } from 'react'
import Logo from './components/Logo'
import Sidebar from './components/Sidebar'
import AskPanel from './components/AskPanel'
import EmailDraftWidget from './components/EmailDraftWidget'
import LLMReasoningTab from './components/LLMReasoningTab'
import { ChatTurn, DecideResponse, DraftEmail, Message, UserState } from './types'

type RightTab = 'content' | 'reasoning'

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
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [chatTurns, setChatTurns] = useState<ChatTurn[]>([])
  const [lastResponse, setLastResponse] = useState<DecideResponse | null>(null)
  const [draftEmail, setDraftEmail] = useState<DraftEmail | null>(null)
  const [activeTab, setActiveTab] = useState<RightTab>('content')

  function newSession() {
    setSessionId(null)
    setAction('')
    setChatTurns([])
    setLastResponse(null)
    setDraftEmail(null)
    setActiveTab('conversation')
  }

  async function handleSubmit() {
    if (!action.trim() || loading) return
    setLoading(true)
    const submittedAction = action
    setAction('')

    try {
      const res = await fetch('/api/decide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: submittedAction,
          latestMessage: submittedAction,
          conversationHistory,
          userState,
          simulateTimeout: false,
          simulateMalformed: false,
          sessionId,
        }),
      })
      if (!res.ok) throw new Error(`${res.status}`)
      const data: DecideResponse = await res.json()

      setSessionId(data.sessionId)
      setLastResponse(data)
      setChatTurns((prev) => [...prev, { action: submittedAction, latestMessage: submittedAction, response: data }])

      if (data.draftEmail) {
        setDraftEmail(data.draftEmail)
        setActiveTab('content')
      } else {
        setActiveTab('reasoning')
      }
    } catch (e) {
      setChatTurns((prev) => [...prev, {
        action: submittedAction,
        latestMessage: submittedAction,
        errorMessage: friendlyError(e),
      }])
    } finally {
      setLoading(false)
    }
  }

  const tabs: { id: RightTab; label: string }[] = [
    { id: 'content',   label: 'Content' },
    { id: 'reasoning', label: 'LLM Reasoning' },
  ]

  return (
    <div className="h-screen flex flex-col bg-slate-50 overflow-hidden">
      {/* ── Header ── */}
      <header className="h-14 shrink-0 bg-white border-b border-slate-200 flex items-center px-0 z-10">
        {/* Logo block — same width as sidebar */}
        <div className="w-56 shrink-0 flex items-center gap-2.5 px-5 border-r border-slate-200 h-full">
          <Logo size={32} />
          <span className="text-sm font-bold text-slate-800 tracking-tight">alfred_</span>
        </div>

        {/* Title — center */}
        <div className="flex-1 flex items-center justify-center">
          <h1 className="text-base font-semibold text-slate-700 tracking-tight">
            alfred_ <span className="text-slate-400 font-normal">Personal Assistant</span>
          </h1>
        </div>

        {/* User — right */}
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

        {/* Left sidebar */}
        <Sidebar onNewSession={newSession} />

        {/* Middle — chat */}
        <main className="flex-1 flex flex-col bg-white border-r border-slate-200 overflow-hidden min-w-0">
          <AskPanel
            turns={chatTurns}
            loading={loading}
            action={action}
            setAction={setAction}
            onSubmit={handleSubmit}
          />
        </main>

        {/* Right — tabs */}
        <aside className="w-[420px] shrink-0 flex flex-col bg-slate-50 overflow-hidden">
          {/* Tab bar */}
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

          {/* Tab content */}
          <div className="flex-1 overflow-y-auto p-5">
            {activeTab === 'content' && (
              draftEmail
                ? <EmailDraftWidget draft={draftEmail} />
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
            {activeTab === 'reasoning' && (
              <LLMReasoningTab response={lastResponse} />
            )}
          </div>
        </aside>

      </div>
    </div>
  )
}
