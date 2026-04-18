import { useEffect, useState } from 'react'

interface Instruction {
  id: number
  content: string
  active: boolean
  createdAt: string
}

interface Props {
  onClose: () => void
}

export default function SettingsPanel({ onClose }: Props) {
  const [instructions, setInstructions] = useState<Instruction[]>([])
  const [newContent, setNewContent] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetchInstructions()
  }, [])

  async function fetchInstructions() {
    setLoading(true)
    try {
      const res = await fetch('/api/instructions')
      const data = await res.json()
      setInstructions(data)
    } finally {
      setLoading(false)
    }
  }

  async function addInstruction() {
    if (!newContent.trim()) return
    setSaving(true)
    try {
      const res = await fetch('/api/instructions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: newContent.trim() }),
      })
      const item = await res.json()
      setInstructions((prev) => [...prev, item])
      setNewContent('')
    } finally {
      setSaving(false)
    }
  }

  async function toggleInstruction(id: number, active: boolean) {
    await fetch(`/api/instructions/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active }),
    })
    setInstructions((prev) => prev.map((i) => i.id === id ? { ...i, active } : i))
  }

  async function deleteInstruction(id: number) {
    await fetch(`/api/instructions/${id}`, { method: 'DELETE' })
    setInstructions((prev) => prev.filter((i) => i.id !== id))
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl mx-4 flex flex-col max-h-[85vh]">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-100 flex items-center justify-center">
              <svg className="w-4 h-4 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-800">Settings</h2>
              <p className="text-xs text-slate-400">Manage Alfred's permanent instructions</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Instructions list */}
        <div className="flex-1 overflow-y-auto px-6 py-4 flex flex-col gap-3">
          {loading ? (
            <div className="flex items-center justify-center h-24">
              <div className="w-6 h-6 border-2 border-slate-200 border-t-indigo-500 rounded-full animate-spin" />
            </div>
          ) : instructions.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-24 text-slate-300 select-none">
              <p className="text-sm">No instructions yet. Add one below.</p>
            </div>
          ) : (
            instructions.map((item) => (
              <div key={item.id} className={`flex items-start gap-3 p-4 rounded-xl border transition-colors ${item.active ? 'bg-indigo-50 border-indigo-100' : 'bg-slate-50 border-slate-100 opacity-60'}`}>
                {/* Toggle */}
                <button
                  onClick={() => toggleInstruction(item.id, !item.active)}
                  className={`mt-0.5 w-9 h-5 rounded-full transition-colors shrink-0 relative ${item.active ? 'bg-indigo-500' : 'bg-slate-300'}`}
                >
                  <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${item.active ? 'translate-x-4' : 'translate-x-0.5'}`} />
                </button>

                {/* Content */}
                <p className="flex-1 text-sm text-slate-700 leading-relaxed">{item.content}</p>

                {/* Delete */}
                <button
                  onClick={() => deleteInstruction(item.id)}
                  className="text-slate-300 hover:text-rose-400 transition-colors shrink-0 mt-0.5"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
              </div>
            ))
          )}
        </div>

        {/* Add new instruction */}
        <div className="px-6 py-4 border-t border-slate-100">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Add New Instruction</p>
          <div className="flex gap-2">
            <textarea
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="e.g. Always respond in a formal tone"
              rows={2}
              className="flex-1 border border-slate-200 bg-slate-50 rounded-xl px-4 py-3 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:bg-white resize-none transition-colors"
            />
            <button
              onClick={addInstruction}
              disabled={saving || !newContent.trim()}
              className="bg-indigo-600 text-white rounded-xl px-5 text-sm font-semibold hover:bg-indigo-700 disabled:opacity-40 transition-colors shrink-0"
            >
              {saving ? '...' : 'Add'}
            </button>
          </div>
        </div>

      </div>
    </div>
  )
}
