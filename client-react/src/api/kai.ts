// KAI assistant — response handler STUB.
//
// Right now this returns a canned reply after a short delay so the chat UI
// (typing indicator, auto-scroll, bubbles) is fully exercisable with zero
// backend dependency.
//
// TODO: wire to the Anthropic API later. Replace the body of sendKaiMessage
// with a call to your backend, which should proxy to Anthropic, e.g.:
//
//   const res = await fetch('/api/kai-chat', {
//     method: 'POST',
//     credentials: 'include',
//     headers: { 'Content-Type': 'application/json' },
//     body: JSON.stringify({ message, history }),
//   })
//   const data = await res.json()
//   return data.text
//
// Keep the (message, history) signature so the call site doesn't change.

import type { ChatMessage } from '../types'

const CANNED: string[] = [
  "I'm KAI, your KODBANK assistant. Once I'm wired to the Anthropic API I'll be able to answer that properly!",
  'Good question — I can help with balances, transfers, and statements. (This is a stubbed reply for now.)',
  "I'm still a stub right now, but here's what I'd normally do: look that up for you and explain it clearly.",
  'Noted! When my AI backend is connected I’ll give you a real answer here.',
]

function pickReply(message: string): string {
  // Deterministic pick (no Math.random) so behavior is predictable in dev.
  let hash = 0
  for (let i = 0; i < message.length; i++) hash = (hash + message.charCodeAt(i)) | 0
  const idx = Math.abs(hash) % CANNED.length
  return CANNED[idx]
}

export function sendKaiMessage(
  message: string,
  _history: ChatMessage[] = [],
): Promise<string> {
  return new Promise((resolve) => {
    const delay = 700 + Math.min(message.length * 15, 900)
    setTimeout(() => resolve(pickReply(message)), delay)
  })
}
