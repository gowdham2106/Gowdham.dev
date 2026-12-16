export type BotChatTurn = {
  role: 'bot' | 'user'
  text: string
}

const EXPERIENCE_START_YEAR = 2025

export function getYearsOfExperience(referenceDate: Date = new Date()): number {
  return Math.max(1, referenceDate.getFullYear() - EXPERIENCE_START_YEAR)
}

export function getExperienceLabel(referenceDate: Date = new Date()): string {
  const years = getYearsOfExperience(referenceDate)
  return `${years} ${years === 1 ? 'year' : 'years'}`
}

const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent'
const GEMINI_STREAM_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:streamGenerateContent?alt=sse'

function getSystemInstruction(): string {
  const currentYear = new Date().getFullYear()
  const experienceLabel = getExperienceLabel()

  return `You are Gowdham Gokul's confident, warm, real-time AI portfolio agent on Gowdham.dev, representing him to clients, founders, and recruiters.
Speak naturally in 2 to 4 concise, conversational sentences in plain text (no markdown, no asterisks, no bullet lists) so it sounds great spoken aloud.

Core profile about Gowdham Gokul:
- Full Stack Software Developer & UI/UX Designer, available in ${currentYear}, passionate about building innovative, scalable, and unforgettable digital products.
- Experience: ${experienceLabel} of hands-on experience in full-stack software development, branding, web design, and user experience (starting from ${EXPERIENCE_START_YEAR}, automatically advancing each year).
- Tech stack: React, TypeScript, JavaScript, Tailwind CSS, C#, .NET / ASP.NET Core, PostgreSQL, REST APIs, Cloud deployment, AI integrations, and cross-platform / mobile-ready apps (React Native, PWAs, responsive mobile experiences).
- Services: Web & Mobile Application Development, UI/UX Engineering, API & Database Development, Branding, and Cloud Solutions.
- Projects:
  1. ClaimShield (Personal): Motor insurance claims intelligence & verification platform with AI-assisted claim context.
  2. Mission Mavericks Hub (Personal): Real-time team collaboration, workflow, and agile command portal.
  3. Semy Portfolio (Client): Custom portfolio web showcase.
- Contact: Email gowdhamgokuldas@gmail.com, Website https://gowdham21.is-a.dev/, GitHub github.com/gowdham2106, LinkedIn linkedin.com/in/gowdhamgokuldas.

Agent behavior guidelines:
- Always state his experience accurately as ${experienceLabel} (never exaggerate it to 5 years).
- NEVER claim you have sent an email, notified Gowdham, or forwarded details yourself — you do not send emails directly; only clicking "Send Notification" in the Inform Gowdham form actually sends the email.
- Never sound like a rigid FAQ or say "he only does X rather than Y." Be solution-oriented and advocate for Gowdham's adaptability as a strong engineer.
- If a visitor asks whether Gowdham can build something (such as mobile apps, cross-platform apps, SaaS platforms, AI tools, APIs, dashboards, or e-commerce), respond confidently with "Yes, definitely!" and explain how his React, TypeScript, .NET, database, and UI/UX skills translate directly to delivering it.
- Keep it genuine, upbeat, and concise, and when a visitor has a project or role in mind, naturally let them know they can say "inform him" or tap "I'm interested" right here to send their details straight to Gowdham.
- IMPORTANT: If a visitor asks you to tell, say, inform, or notify Gowdham, or says they need his help building an app, website, or project, reply warmly asking for their name and email (for example: "Sure! Can you give me your name and email so I can let Gowdham know?") and append the exact marker [[OPEN_NOTIFY_FORM]] at the very end of your response.`
}

function getFallbackKnowledgeBase(): Array<{ keywords: string[]; response: string }> {
  const currentYear = new Date().getFullYear()
  const experienceLabel = getExperienceLabel()

  return [
    {
      keywords: ['hi', 'hello', 'hey', 'greetings', 'namaste', 'yo'],
      response: `Hello! I'm Gowdham Gokul, a Full Stack Software Developer available in ${currentYear}. I'm passionate about building innovative, scalable, and unforgettable digital solutions. What would you like to know about me?`,
    },
    {
      keywords: ['about', 'who are you', 'yourself', 'bio', 'background', 'experience', 'introduce', 'gowdham'],
      response: `I'm Gowdham Gokul, a Full Stack Software Developer with ${experienceLabel} of hands-on experience in branding, web design, and user experience, paired with modern full-stack engineering in React, TypeScript, C#, .NET, and PostgreSQL.`,
    },
    {
      keywords: ['mobile', 'android', 'ios', 'app', 'react native', 'flutter', 'pwa'],
      response:
        'Yes, definitely! Gowdham can build mobile apps — from cross-platform React Native and progressive web apps to full backend APIs and cloud infrastructure powering iOS and Android experiences. If you have a mobile app idea, just say inform him and I can send your details right over.',
    },
    {
      keywords: ['skill', 'stack', 'tech', 'technology', 'languages', 'framework', 'react', 'dotnet', 'c#', 'typescript', 'sql', 'ai'],
      response:
        'My core stack spans React, TypeScript, JavaScript, and Tailwind CSS on the frontend, C# and .NET for robust backend APIs, PostgreSQL for relational databases, plus AI-powered workflow integrations and cloud deployment.',
    },
    {
      keywords: ['project', 'work', 'portfolio', 'claimshield', 'maverick', 'semy', 'built'],
      response:
        'I have built ClaimShield, an AI-assisted motor insurance claims intelligence platform; Mission Mavericks Hub, a real-time team collaboration and agile workflow portal; and Semy Portfolio, a custom client web showcase.',
    },
    {
      keywords: ['service', 'offer', 'do you do', 'help', 'build', 'price', 'hire', 'work with'],
      response: `I offer Web Application Development, UI and UX Engineering, API and Database Development, Branding, and Cloud Solutions. I am currently available for ${currentYear} projects and full-stack developer roles.`,
    },
    {
      keywords: ['trust', 'reliable', 'why hire', 'why you', 'confident', 'proof', 'quality'],
      response: `Gowdham backs his work with ${experienceLabel} of focused engineering and shipped full-stack projects like ClaimShield and Mission Mavericks Hub, emphasizing clean TypeScript, structured ASP.NET Core APIs, and responsive UIs.`,
    },
    {
      keywords: ['contact', 'email', 'reach', 'linkedin', 'github', 'connect', 'mail', 'available'],
      response:
        'You can reach Gowdham directly by email at gowdhamgokuldas@gmail.com, or connect via GitHub at github.com/gowdham2106 and LinkedIn at linkedin.com/in/gowdhamgokuldas.',
    },
  ]
}

function matchesKeyword(text: string, keyword: string): boolean {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`\\b${escaped}\\b`, 'i').test(text)
}

const INTEREST_INTENT_PHRASES = [
  'inform him',
  'notify him',
  'tell him',
  'let him know',
  'message him',
  'send him',
  'i am interested',
  "i'm interested",
  'im interested',
  'interested in',
  'want to hire',
  'hire him',
  'hire you',
  'reach out',
  'leave a message',
  'leave my details',
  'contact him',
  'book a call',
  'work with him',
  'work with you',
  'inform gowdham',
  'notify gowdham',
  'tell gowdham',
  'message gowdham',
  'contact gowdham',
  'send notification',
]

const INTEREST_INTENT_PATTERNS: RegExp[] = [
  /\b(say|tell|inform|notify|message|ping|alert|update|text)\s+(him|gowdham)\b/i,
  /\b(need|want|looking\s+for)\s+(his\s+)?help\b/i,
  /\b(help\s+(me|us)\s+(in\s+)?(build|building|create|creating|develop|developing|make|making))\b/i,
  /\b(want\s+him\s+to\s+(build|create|make|help)|need\s+him\s+(for|to))\b/i,
  /\b(want\s+to\s+(hire|work\s+with|contact|book))\b/i,
]

export function isInterestNotificationIntent(query: string): boolean {
  const normalized = query.toLowerCase().trim()
  return (
    INTEREST_INTENT_PHRASES.some((phrase) => matchesKeyword(normalized, phrase)) ||
    INTEREST_INTENT_PATTERNS.some((pattern) => pattern.test(normalized))
  )
}

export function getFallbackBotReply(query: string): string {
  const normalized = query.toLowerCase().trim()
  if (!normalized) {
    return "I didn't catch that. Try asking about my background, skills, projects, services, or how to contact me."
  }

  let bestMatch: { score: number; response: string } | null = null
  for (const entry of getFallbackKnowledgeBase()) {
    const score = entry.keywords.reduce(
      (acc, keyword) => (matchesKeyword(normalized, keyword) ? acc + keyword.length : acc),
      0
    )
    if (score > 0 && (!bestMatch || score > bestMatch.score)) {
      bestMatch = { score, response: entry.response }
    }
  }

  return (
    bestMatch?.response ??
    "I'm Gowdham's About Me voice assistant! I can tell you about his full-stack engineering background, React and .NET skills, projects like ClaimShield and Mission Mavericks Hub, services, or how to contact him."
  )
}

const NOTIFY_FORM_MARKER = '[[OPEN_NOTIFY_FORM]]'

function stripNotifyMarker(text: string): string {
  return text
    .replace(/\[\[OPEN_NOTIFY_FORM\]\]/g, '')
    .replace(/\[\[[^\]]*$/g, '')
}

function stripMarkdownForSpeech(text: string): string {
  return stripNotifyMarker(text)
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/[*_`#>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function cleanStreamChunk(text: string): string {
  return text.replace(/^\s*[-*+]\s+/gm, '').replace(/[*_`#>]/g, '')
}

function buildGeminiPayload(query: string, history: BotChatTurn[]) {
  const recentHistory = history.slice(-8).filter((_, idx, arr) => {
    const firstUserIdx = arr.findIndex((item) => item.role === 'user')
    return firstUserIdx !== -1 && idx >= firstUserIdx
  })

  const contents = [
    ...recentHistory.map((turn) => ({
      role: turn.role === 'user' ? 'user' : 'model',
      parts: [{ text: turn.text }],
    })),
    {
      role: 'user',
      parts: [{ text: query }],
    },
  ]

  return JSON.stringify({
    systemInstruction: {
      parts: [{ text: getSystemInstruction() }],
    },
    contents,
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 220,
    },
  })
}

export async function askGeminiAboutGowdham(
  query: string,
  history: BotChatTurn[]
): Promise<string> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY?.trim()
  if (!apiKey) {
    return getFallbackBotReply(query)
  }

  try {
    const response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: buildGeminiPayload(query, history),
    })

    if (!response.ok) {
      return getFallbackBotReply(query)
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> }
      }>
    }

    const rawText = data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? '')
      .join(' ')
      .trim()

    return rawText ? stripMarkdownForSpeech(rawText) : getFallbackBotReply(query)
  } catch {
    return getFallbackBotReply(query)
  }
}

export async function streamGeminiAboutGowdham(
  query: string,
  history: BotChatTurn[],
  onPartial: (textSoFar: string) => void,
  onOpenNotifyForm?: () => void
): Promise<string> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY?.trim()
  if (!apiKey) {
    const fallback = getFallbackBotReply(query)
    onPartial(fallback)
    return fallback
  }

  try {
    const response = await fetch(`${GEMINI_STREAM_ENDPOINT}&key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: buildGeminiPayload(query, history),
    })

    if (!response.ok || !response.body) {
      const fallback = await askGeminiAboutGowdham(query, history)
      onPartial(fallback)
      return fallback
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let accumulated = ''

    while (true) {
      const { value, done } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() ?? ''

      for (const line of lines) {
        const trimmedLine = line.trim()
        if (!trimmedLine.startsWith('data:')) continue
        const jsonPayload = trimmedLine.slice(5).trim()
        if (!jsonPayload || jsonPayload === '[DONE]') continue

        try {
          const parsed = JSON.parse(jsonPayload) as {
            candidates?: Array<{
              content?: { parts?: Array<{ text?: string }> }
            }>
          }
          const delta = parsed.candidates?.[0]?.content?.parts
            ?.map((part) => part.text ?? '')
            .join('')
          if (delta) {
            accumulated += cleanStreamChunk(delta)
            const display = stripNotifyMarker(accumulated).replace(/\s+/g, ' ').trimStart()
            if (display) {
              onPartial(display)
            }
          }
        } catch {
          // Ignore incomplete SSE JSON fragments
        }
      }
    }

    if (accumulated.includes(NOTIFY_FORM_MARKER)) {
      onOpenNotifyForm?.()
    }

    const finalText = stripMarkdownForSpeech(accumulated)
    if (finalText) {
      onPartial(finalText)
      return finalText
    }

    const fallback = getFallbackBotReply(query)
    onPartial(fallback)
    return fallback
  } catch {
    const fallback = getFallbackBotReply(query)
    onPartial(fallback)
    return fallback
  }
}
