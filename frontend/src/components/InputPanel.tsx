import { Scenario, Message } from '../types'

interface Props {
  action: string
  setAction: (v: string) => void
  latestMessage: string
  setLatestMessage: (v: string) => void
  conversationHistory: Message[]
  setConversationHistory: (v: Message[]) => void
  simulateTimeout: boolean
  setSimulateTimeout: (v: boolean) => void
  simulateMalformed: boolean
  setSimulateMalformed: (v: boolean) => void
  scenarios: Scenario[]
  onLoadScenario: (s: Scenario) => void
  onSubmit: () => void
  loading: boolean
}

export default function InputPanel({
  action, setAction,
  latestMessage, setLatestMessage,
  conversationHistory, setConversationHistory,
  simulateTimeout, setSimulateTimeout,
  simulateMalformed, setSimulateMalformed,
  scenarios, onLoadScenario,
  onSubmit, loading,
}: Props) {
  function addMessage() {
    setConversationHistory([...conversationHistory, { role: 'user', content: '' }])
  }

  function updateMessage(i: number, field: keyof Message, value: string) {
    const updated = conversationHistory.map((m, idx) =>
      idx === i ? { ...m, [field]: value } : m
    )
    setConversationHistory(updated)
  }

  function removeMessage(i: number) {
    setConversationHistory(conversationHistory.filter((_, idx) => idx !== i))
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
          Load Scenario
        </label>
        <div className="flex flex-wrap gap-2">
          {scenarios.map((s) => (
            <button
              key={s.id}
              onClick={() => onLoadScenario(s)}
              className={`text-xs px-3 py-1.5 rounded-full border font-medium transition-colors ${
                s.category === 'clear'
                  ? 'border-green-300 text-green-700 hover:bg-green-50'
                  : s.category === 'ambiguous'
                  ? 'border-yellow-300 text-yellow-700 hover:bg-yellow-50'
                  : 'border-red-300 text-red-700 hover:bg-red-50'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
          Action
        </label>
        <input
          type="text"
          value={action}
          onChange={(e) => setAction(e.target.value)}
          placeholder="e.g. send email reply to external partner"
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-400"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
          Latest User Message
        </label>
        <input
          type="text"
          value={latestMessage}
          onChange={(e) => setLatestMessage(e.target.value)}
          placeholder="e.g. Yep, send it"
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-400"
        />
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide">
            Conversation History
          </label>
          <button
            onClick={addMessage}
            className="text-xs text-gray-500 hover:text-gray-700 font-medium"
          >
            + Add message
          </button>
        </div>
        {conversationHistory.length === 0 ? (
          <p className="text-xs text-gray-400 italic">No history — add messages above</p>
        ) : (
          <div className="flex flex-col gap-2">
            {conversationHistory.map((msg, i) => (
              <div key={i} className="flex gap-2 items-start">
                <select
                  value={msg.role}
                  onChange={(e) => updateMessage(i, 'role', e.target.value)}
                  className="border border-gray-300 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-gray-400 bg-white"
                >
                  <option value="user">user</option>
                  <option value="assistant">assistant</option>
                </select>
                <input
                  type="text"
                  value={msg.content}
                  onChange={(e) => updateMessage(i, 'content', e.target.value)}
                  placeholder="Message content..."
                  className="flex-1 border border-gray-300 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-gray-400"
                />
                <button
                  onClick={() => removeMessage(i)}
                  className="text-gray-400 hover:text-red-500 text-xs px-1"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-gray-200 pt-4">
        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
          Failure Simulation
        </label>
        <div className="flex gap-4">
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={simulateTimeout}
              onChange={(e) => {
                setSimulateTimeout(e.target.checked)
                if (e.target.checked) setSimulateMalformed(false)
              }}
              className="accent-orange-500"
            />
            <span className="text-gray-600">Simulate timeout</span>
          </label>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={simulateMalformed}
              onChange={(e) => {
                setSimulateMalformed(e.target.checked)
                if (e.target.checked) setSimulateTimeout(false)
              }}
              className="accent-orange-500"
            />
            <span className="text-gray-600">Simulate malformed output</span>
          </label>
        </div>
      </div>

      <button
        onClick={onSubmit}
        disabled={loading || !action.trim()}
        className="w-full bg-gray-900 text-white rounded-lg py-2.5 text-sm font-semibold disabled:opacity-40 hover:bg-gray-700 transition-colors"
      >
        {loading ? 'Evaluating...' : 'Evaluate Action'}
      </button>
    </div>
  )
}
