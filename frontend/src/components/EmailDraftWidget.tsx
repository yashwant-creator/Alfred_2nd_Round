import { useState, useEffect } from 'react'
import { DraftEmail } from '../types'

interface Props {
  draft: DraftEmail
}

export default function EmailDraftWidget({ draft }: Props) {
  const [to, setTo] = useState(draft.to)
  const [subject, setSubject] = useState(draft.subject)
  const [body, setBody] = useState(draft.body)
  const [status, setStatus] = useState<'idle' | 'sent' | 'discarded'>('idle')

  useEffect(() => {
    setTo(draft.to)
    setSubject(draft.subject)
    setBody(draft.body)
    setStatus('idle')
  }, [draft])

  if (status === 'sent') {
    return (
      <div className="flex flex-col items-center justify-center h-48 gap-2 text-center">
        <div className="text-3xl">✅</div>
        <p className="text-sm font-semibold text-green-700">Email sent</p>
        <p className="text-xs text-gray-400">To: {to}</p>
      </div>
    )
  }

  if (status === 'discarded') {
    return (
      <div className="flex flex-col items-center justify-center h-48 gap-2 text-center">
        <div className="text-3xl">🗑️</div>
        <p className="text-sm font-semibold text-gray-500">Draft discarded</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
        <div className="w-7 h-7 rounded-lg bg-indigo-100 flex items-center justify-center">
          <svg className="w-4 h-4 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          </svg>
        </div>
        <span className="text-sm font-semibold text-slate-700">Draft Email</span>
        <span className="ml-auto text-xs bg-indigo-50 text-indigo-600 border border-indigo-100 px-2 py-0.5 rounded-full font-medium">Draft</span>
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">To</label>
        <input type="text" value={to} onChange={(e) => setTo(e.target.value)}
          className="w-full border border-slate-200 bg-slate-50 rounded-lg px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:bg-white transition-colors" />
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Subject</label>
        <input type="text" value={subject} onChange={(e) => setSubject(e.target.value)}
          className="w-full border border-slate-200 bg-slate-50 rounded-lg px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:bg-white transition-colors" />
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Body</label>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={8}
          className="w-full border border-slate-200 bg-slate-50 rounded-lg px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:bg-white resize-none leading-relaxed transition-colors" />
      </div>

      <div className="flex gap-2">
        <button onClick={() => setStatus('sent')}
          className="flex-1 bg-indigo-600 text-white rounded-lg py-2.5 text-sm font-semibold hover:bg-indigo-700 transition-colors">
          Send
        </button>
        <button onClick={() => setStatus('discarded')}
          className="flex-1 border border-slate-200 text-slate-500 rounded-lg py-2.5 text-sm font-medium hover:bg-slate-50 transition-colors">
          Discard
        </button>
      </div>
    </div>
  )
}
