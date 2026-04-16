import { useEffect, useState } from 'react'
import InputPanel from './components/InputPanel'
import DecisionPanel from './components/DecisionPanel'
import DebugPanel from './components/DebugPanel'
import { DecideResponse, Message, Scenario, UserState } from './types'

export default function App() {
  const [action, setAction] = useState('')
  const [latestMessage, setLatestMessage] = useState('')
  const [conversationHistory, setConversationHistory] = useState<Message[]>([])
  const [userState] = useState<UserState>({ trustLevel: 'standard' })
  const [simulateTimeout, setSimulateTimeout] = useState(false)
  const [simulateMalformed, setSimulateMalformed] = useState(false)
  const [response, setResponse] = useState<DecideResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [scenarios, setScenarios] = useState<Scenario[]>([])

  useEffect(() => {
    fetch('/api/scenarios')
      .then((r) => r.json())
      .then(setScenarios)
      .catch(() => {})
  }, [])

  function loadScenario(s: Scenario) {
    setAction(s.action)
    setLatestMessage(s.latestMessage)
    setConversationHistory(s.conversationHistory)
    setSimulateTimeout(false)
    setSimulateMalformed(false)
    setResponse(null)
    setError(null)
  }

  async function handleSubmit() {
    if (!action.trim()) return
    setLoading(true)
    setError(null)
    setResponse(null)

    try {
      const res = await fetch('/api/decide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          latestMessage,
          conversationHistory,
          userState,
          simulateTimeout,
          simulateMalformed,
        }),
      })
      if (!res.ok) {
        const text = await res.text()
        throw new Error(`Server error ${res.status}: ${text}`)
      }
      const data: DecideResponse = await res.json()
      setResponse(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unexpected error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <h1 className="text-lg font-bold text-gray-900 tracking-tight">
          alfred_ <span className="font-normal text-gray-400">/ Execution Decision Layer</span>
        </h1>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-6 flex flex-col gap-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <h2 className="text-sm font-bold text-gray-700 mb-4 uppercase tracking-wide">Input</h2>
            <InputPanel
              action={action}
              setAction={setAction}
              latestMessage={latestMessage}
              setLatestMessage={setLatestMessage}
              conversationHistory={conversationHistory}
              setConversationHistory={setConversationHistory}
              simulateTimeout={simulateTimeout}
              setSimulateTimeout={setSimulateTimeout}
              simulateMalformed={simulateMalformed}
              setSimulateMalformed={setSimulateMalformed}
              scenarios={scenarios}
              onLoadScenario={loadScenario}
              onSubmit={handleSubmit}
              loading={loading}
            />
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <h2 className="text-sm font-bold text-gray-700 mb-4 uppercase tracking-wide">Decision</h2>
            <DecisionPanel response={response} loading={loading} error={error} />
          </div>
        </div>

        <DebugPanel response={response} />
      </main>
    </div>
  )
}
