export const NOTIFY_TARGET_EMAIL = '21gowtham06@gmail.com'
const FORMSUBMIT_FORM_ID = 'a8977e5431b586fc3d79da9b4c525808'
const FORMSUBMIT_AJAX_ENDPOINT = `https://formsubmit.co/ajax/${FORMSUBMIT_FORM_ID}`

export type VisitorInterestPayload = {
  name: string
  email: string
  interest: string
  details: string
}

export async function sendInterestNotification(payload: VisitorInterestPayload): Promise<{
  ok: boolean
  needsActivation?: boolean
  message?: string
}> {
  const cleanName = payload.name.trim()
  const cleanEmail = payload.email.trim()
  const cleanInterest = payload.interest.trim() || 'Portfolio Inquiry'
  const cleanDetails =
    payload.details.trim() || 'Visitor expressed interest via the Gowdham Voice AI chatbot.'

  // Use FormData without a custom Content-Type header so browsers send a simple CORS request (no OPTIONS preflight).
  const formData = new FormData()
  formData.append('name', cleanName)
  formData.append('email', cleanEmail)
  formData.append('interest', cleanInterest)
  formData.append('message', cleanDetails)
  formData.append('source', 'Gowdham.dev Voice AI Chatbot')
  formData.append(
    'pageUrl',
    typeof window !== 'undefined' ? window.location.href : 'https://gowdham21.is-a.dev/'
  )
  formData.append('submittedAt', new Date().toISOString())
  formData.append('_subject', `Portfolio Interest from ${cleanName} (${cleanInterest})`)
  formData.append('_replyto', cleanEmail)
  formData.append('_captcha', 'false')
  formData.append('_template', 'table')

  const response = await fetch(FORMSUBMIT_AJAX_ENDPOINT, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
    },
    body: formData,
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
