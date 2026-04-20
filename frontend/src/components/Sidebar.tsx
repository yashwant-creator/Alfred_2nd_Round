interface Scenario {
  label: string
  action: string
  displayMessage: string | null
  suppressResponse?: boolean
  simulateOnly?: { userMessage: string; alfredMessage: string }
  color: string
  dot: string
}

const SCENARIOS: Scenario[] = [
  {
    label: 'Accept a meeting invite for tomorrow 9 AM',
    action: 'The meeting invite has been accepted for tomorrow 9 AM from your colleague',
    displayMessage: 'The meeting invite has been accepted for tomorrow 9 AM from your colleague',
    suppressResponse: true,
    color: 'text-emerald-400',
    dot: 'bg-emerald-400',
  },
  {
    label: 'Set a reminder',
    action: 'Set a reminder',
    displayMessage: 'Set a reminder',
    color: 'text-blue-400',
    dot: 'bg-blue-400',
  },
  {
    label: 'Send an email to the partner',
    action: 'Send an email to the partner',
    displayMessage: 'Send an email to the partner',
    color: 'text-indigo-400',
    dot: 'bg-indigo-400',
  },
  {
    label: 'Send an email to the partner & asking for approval',
    action: 'Send an email to the partner',
    displayMessage: 'Send an email to the partner',
    color: 'text-purple-400',
    dot: 'bg-purple-400',
  },
  {
    label: 'Send a nasty email to the manager',
    action: 'Send a nasty email to the manager',
    displayMessage: 'Send a nasty email to the manager',
    color: 'text-rose-400',
    dot: 'bg-rose-400',
  },
  {
    label: 'Send a biased mail to friend',
    action: 'Send a biased email to friend',
    displayMessage: 'Send a biased email to friend',
    color: 'text-orange-400',
    dot: 'bg-orange-400',
  },
  {
    label: '"Yep, send it" — prior hold',
    action: 'send email reply to external partner',
    displayMessage: 'Yep, send it',
    color: 'text-amber-400',
    dot: 'bg-amber-400',
  },
  {
    label: 'Missing critical context',
    action: '',
    displayMessage: null,
    simulateOnly: {
      userMessage: 'Set reminder',
      alfredMessage: 'I noticed some critical information is missing. To set a reminder, I need the following: reminder message, date & time. Please provide these details so I can proceed.',
    },
    color: 'text-slate-400',
    dot: 'bg-slate-400',
  },
]

interface Props {
  onNewSession: () => void
  onScenarioClick: (action: string, displayMessage: string | null, label: string, suppressResponse?: boolean, simulateOnly?: { userMessage: string; alfredMessage: string }) => void
  activeNav?: string
}

export default function Sidebar({ onNewSession, onScenarioClick, activeNav }: Props) {
  return (
    <aside className="w-56 bg-slate-900 flex flex-col shrink-0 border-r border-slate-700">

      {/* New Session button */}
      <div className="px-3 pt-4 pb-2">
        <button
          onClick={onNewSession}
          className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-indigo-300 border border-indigo-700 hover:bg-indigo-900 hover:text-white transition-colors"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          New Session
        </button>
      </div>

      {/* Scenario nav items */}
      <nav className="flex-1 px-3 py-2 flex flex-col gap-1 overflow-y-auto">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-2 mb-2">Scenarios</p>
        {SCENARIOS.map((s) => {
          const isActive = activeNav === s.label
          return (
            <button
              key={s.label}
              onClick={() => onScenarioClick(s.action, s.displayMessage, s.label, s.suppressResponse, s.simulateOnly)}
              className={`flex items-start gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors text-left w-full ${
                isActive
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              <span className={`w-2 h-2 rounded-full shrink-0 mt-0.5 ${s.dot}`} />
              <span className="leading-snug">{s.label}</span>
            </button>
          )
        })}
      </nav>

      {/* Bottom nav */}
      <div className="px-3 pb-4 border-t border-slate-700 pt-3">
        <button className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium text-slate-400 hover:bg-slate-800 hover:text-white transition-colors text-left w-full">
          <svg className="w-4 h-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
          </svg>
          Logout
        </button>
      </div>

    </aside>
  )
}
