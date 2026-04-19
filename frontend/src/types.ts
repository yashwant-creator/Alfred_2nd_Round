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

export interface ExecutionAttributes {
  is_external_recipient: boolean
  is_irreversible: boolean
  contains_money_or_legal_language: boolean
  missing_required_slots: boolean
  missing_slot_names: string[]
  ambiguous_reference: boolean
  prior_confirmation_revoked: boolean
  high_impact: boolean
  low_confidence_parse: boolean
}

export interface Taxonomy {
  domain: string
  intent: string
  target_entity: string
  slots: Record<string, string>
  execution_attributes: ExecutionAttributes
}

export interface Signals {
  taxonomy: Taxonomy
  reversible: boolean
  externalParty: boolean
  holdDetected: boolean
  intentResolved: boolean
  missingParams: string[]
  missingCriticalContext: boolean
  containsMoneyOrLegal: boolean
  ambiguousReference: boolean
  highImpact: boolean
  lowConfidenceParse: boolean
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
