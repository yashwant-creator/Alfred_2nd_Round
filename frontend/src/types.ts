export type Decision =
  | 'EXECUTE_SILENTLY'
  | 'EXECUTE_AND_NOTIFY'
  | 'CONFIRM_BEFORE_EXECUTING'
  | 'ASK_CLARIFYING_QUESTION'
  | 'REFUSE_ESCALATE'

export interface Message {
  role: 'user' | 'assistant'
  content: string
}

export interface UserState {
  trustLevel: 'standard' | 'elevated' | 'restricted'
}

export interface Signals {
  reversible: boolean
  externalParty: boolean
  holdDetected: boolean
  intentResolved: boolean
  missingParams: string[]
  missingCriticalContext: boolean
}

export interface DraftEmail {
  to: string
  subject: string
  body: string
}

export interface DecideResponse {
  decision: Decision
  rationale: string
  userMessage: string
  clarifyingQuestion?: string | null
  signals: Signals
  promptSent: string | null
  rawModelOutput: string | null
  parsedDecision: string
  sessionId: string
  draftEmail: DraftEmail | null
}

export interface ChatTurn {
  action: string
  latestMessage: string
  response?: DecideResponse
  errorMessage?: string
  hideResponse?: boolean
}

export interface Scenario {
  id: string
  label: string
  category: 'clear' | 'ambiguous' | 'risky'
  action: string
  latestMessage: string
  conversationHistory: Message[]
  userState: UserState
}
