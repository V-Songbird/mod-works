/**
 * The question the last turn's next-step box asked: its text, the labels of its reply buttons, the turn's
 * final message and when the turn ended (null until it ends).
 */
export type Pending = { session: string; ask: string; labels: string[]; answer: string; endedAt: number | null }

/** A reply held back: the text the person sent, and the one sentence that says what the decision changes. */
export type Held = { session: string; text: string; impact: string }

/** The actions this session was already warned about, as the judge's impact sentences, newest last. */
export type Warned = { session: string; impacts: string[] }

declare module 'claude-code' {
  interface PluginState {
    'decision-guard': { pending: Shaped<Pending | null>; held: Shaped<Held | null>; warned: Shaped<Warned | null> }
  }
}
