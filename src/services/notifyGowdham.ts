export const NOTIFY_TARGET_EMAIL = '21gowtham06@gmail.com'
const FORMSUBMIT_AJAX_ENDPOINT = `https://formsubmit.co/ajax/${NOTIFY_TARGET_EMAIL}`
const OUTBOX_STORAGE_KEY = 'gowdham_notify_outbox_v1'
const MAX_DELIVERY_ATTEMPTS = 6

export type VisitorInterestPayload = {
  name: string
  email: string
  interest: string
  details: string
}

type OutboxItem = {
  id: string
  createdAt: string
  attempts: number
  pageUrl: string
  payload: VisitorInterestPayload
}

const inFlightIds = new Set<string>()
let isFlushing = false
let syncInitialized = false

function readOutbox(): OutboxItem[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(OUTBOX_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as OutboxItem[]) : []
  } catch {
    return []
  }
}

function writeOutbox(items: OutboxItem[]): void {
  if (typeof window === 'undefined') return
  try {
    if (items.length === 0) {
      window.localStorage.removeItem(OUTBOX_STORAGE_KEY)
    } else {
      window.localStorage.setItem(OUTBOX_STORAGE_KEY, JSON.stringify(items))
    }
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

function removeFromOutbox(id: string): void {
  writeOutbox(readOutbox().filter((item) => item.id !== id))
}

function incrementOutboxAttempt(id: string): void {
  const updated = readOutbox()
    .map((item) => (item.id === id ? { ...item, attempts: item.attempts + 1 } : item))
    .filter((item) => item.attempts < MAX_DELIVERY_ATTEMPTS)
  writeOutbox(updated)
}

export async function sendInterestNotification(
  payload: VisitorInterestPayload,
  pageUrl?: string,
  submittedAt?: string
): Promise<{
  ok: boolean
  needsActivation?: boolean
  message?: string
}> {
  const cleanName = payload.name.trim()
  const cleanEmail = payload.email.trim()
  const cleanInterest = payload.interest.trim() || 'Portfolio Inquiry'
  const cleanDetails =
    payload.details.trim() || 'Visitor expressed interest via the Gowdham Voice AI chatbot.'

  // URLSearchParams is a simple CORS request (no OPTIONS preflight) and works reliably with keepalive: true.
  const bodyParams = new URLSearchParams({
    name: cleanName,
    email: cleanEmail,
    interest: cleanInterest,
    message: cleanDetails,
    source: 'Gowdham.dev Voice AI Chatbot',
    pageUrl:
      pageUrl ?? (typeof window !== 'undefined' ? window.location.href : 'https://gowdham21.is-a.dev/'),
    submittedAt: submittedAt ?? new Date().toISOString(),
    _subject: `Portfolio Interest from ${cleanName} (${cleanInterest})`,
    _replyto: cleanEmail,
    _captcha: 'false',
    _template: 'table',
  })

  const response = await fetch(FORMSUBMIT_AJAX_ENDPOINT, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
    },
    body: bodyParams,
    keepalive: true,
  })

  const rawText = await response.text()
  let data: { success?: boolean | string; message?: string } = {}
  try {
    data = JSON.parse(rawText) as { success?: boolean | string; message?: string }
  } catch {
    return {
      ok: false,
      message: `Unexpected response (${response.status}) from mail service.`,
    }
  }

  const isSuccess = response.ok && (data.success === true || data.success === 'true')
  const needsActivation =
    !isSuccess && typeof data.message === 'string' && /activat/i.test(data.message)

  return {
    ok: isSuccess,
    needsActivation,
    message: data.message,
  }
}

export async function flushNotifyOutbox(): Promise<void> {
  if (isFlushing || typeof window === 'undefined') return
  const queue = readOutbox()
  if (queue.length === 0) return

  isFlushing = true
  try {
    for (const item of queue) {
      if (inFlightIds.has(item.id)) continue
      inFlightIds.add(item.id)
      try {
        const result = await sendInterestNotification(item.payload, item.pageUrl, item.createdAt)
        if (result.ok) {
          removeFromOutbox(item.id)
        } else {
          incrementOutboxAttempt(item.id)
          if (result.needsActivation) {
            console.warn(
              '[NotifyOutbox] FormSubmit needs one-time activation on this domain. Check 21gowtham06@gmail.com.'
            )
          }
        }
      } catch {
        incrementOutboxAttempt(item.id)
      } finally {
        inFlightIds.delete(item.id)
      }
    }
  } finally {
    isFlushing = false
  }
}

export function enqueueAndDispatchNotification(payload: VisitorInterestPayload): {
  accepted: boolean
  reason?: string
} {
  const cleanName = payload.name.trim()
  const cleanEmail = payload.email.trim()
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)

  if (!cleanName || !emailValid) {
    return {
      accepted: false,
      reason: !cleanName ? 'Please enter your name.' : 'Please enter a valid email address.',
    }
  }

  const item: OutboxItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    attempts: 0,
    pageUrl: typeof window !== 'undefined' ? window.location.href : 'https://gowdham21.is-a.dev/',
    payload: {
      name: cleanName,
      email: cleanEmail,
      interest: payload.interest.trim() || 'Portfolio Inquiry',
      details:
        payload.details.trim() || 'Visitor expressed interest via the Gowdham Voice AI chatbot.',
    },
  }

  // Commit atomically to durable localStorage before dispatching in the background.
  const current = readOutbox()
  writeOutbox([...current, item])
  void flushNotifyOutbox()

  return { accepted: true }
}

export function initNotificationOutboxSync(): () => void {
  if (typeof window === 'undefined') return () => {}
  if (!syncInitialized) {
    syncInitialized = true
    void flushNotifyOutbox()
  }

  const onOnline = () => {
    void flushNotifyOutbox()
  }
  window.addEventListener('online', onOnline)
  return () => {
    window.removeEventListener('online', onOnline)
  }
}

export function buildMailtoFallback(payload: VisitorInterestPayload): string {
  const subject = encodeURIComponent(
    `Portfolio Interest from ${payload.name.trim() || 'Visitor'} (${payload.interest})`
  )
  const body = encodeURIComponent(
    [
      `Name: ${payload.name.trim()}`,
      `Email: ${payload.email.trim()}`,
      `Interest: ${payload.interest}`,
      `Details: ${payload.details.trim() || 'Interested in connecting via Gowdham.dev'}`,
    ].join('\n')
  )
  return `mailto:${NOTIFY_TARGET_EMAIL}?subject=${subject}&body=${body}`
}
