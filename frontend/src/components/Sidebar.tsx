interface Props {
  onNewSession: () => void
}

export default function Sidebar({ onNewSession }: Props) {
  return (
    <aside className="w-56 bg-slate-900 flex flex-col shrink-0 border-r border-slate-700">
      {/* Nav items */}
      <nav className="flex-1 px-3 py-4 border border-dashed border-slate-600 m-3 rounded-xl flex flex-col gap-1">
        <button
          onClick={onNewSession}
          className="flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors text-left w-full"
        >
          <span className="text-indigo-400">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          </span>
          All Requests
        </button>
      </nav>

      {/* Bottom nav */}
      <div className="px-3 pb-4 border border-dashed border-slate-600 m-3 mt-0 rounded-xl flex flex-col gap-1">
        <button className="flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors text-left w-full">
          <span className="text-indigo-400">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
          </span>
          Logout
        </button>
      </div>
    </aside>
  )
}
