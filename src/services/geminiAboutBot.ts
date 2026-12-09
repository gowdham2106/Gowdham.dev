export type BotChatTurn = {
  role: 'bot' | 'user'
  text: string
}

const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent'

const SYSTEM_INSTRUCTION = `You are Gowdham Gokul's friendly voice-based portfolio assistant on Gowdham.dev.
Speak naturally in 2 to 4 concise sentences in plain text (no markdown, no asterisks, no bullet lists) so your response sounds great when read aloud by text-to-speech.
Answer questions about Gowdham accurately using only these facts:
- Name: Gowdham Gokul, Full Stack Software Developer, available in 2026.
- Passion: Building innovative, scalable, and unforgettable digital solutions.
- Background: Over 5 years of design focus in branding, web design, and user experience, combined with full-stack engineering.
- Tech stack: React, TypeScript, JavaScript, Tailwind CSS, C#, .NET / ASP.NET Core, PostgreSQL, REST API development, and AI integration.
- Services: Web Application Development, UI/UX Engineering, API & Database Development, Branding, and Cloud Solutions.
- Projects:
  1. ClaimShield (Personal): Motor insurance claims intelligence & verification platform with AI-assisted claim context.
  2. Mission Mavericks Hub (Personal): Real-time team collaboration, workflow, and agile command portal.
  3. Semy Portfolio (Client): Custom portfolio web showcase.
- Contact: Email gowdhamgokuldas@gmail.com, Website https://gowdham21.is-a.dev/, GitHub github.com/gowdham2106, LinkedIn linkedin.com/in/gowdhamgokuldas.
- Notifications: Visitors can also share their name and details right in this chat to notify Gowdham by email if they are interested in hiring or working with him.
If someone asks something unrelated to Gowdham or his work, briefly pivot back to how you can share details about his skills, projects, services, or contact info.`

const FALLBACK_KNOWLEDGE_BASE: Array<{ keywords: string[]; response: string }> = [
  {
    keywords: ['hi', 'hello', 'hey', 'greetings', 'namaste', 'yo'],
    response:
      "Hello! I'm Gowdham Gokul, a Full Stack Software Developer available in 2026. I'm passionate about building innovative, scalable, and unforgettable digital solutions. What would you like to know about me?",
  },
  {
    keywords: ['about', 'who are you', 'yourself', 'bio', 'background', 'experience', 'introduce', 'gowdham'],
    response:
      "I'm Gowdham Gokul, a Full Stack Software Developer with over five years of design focus in branding, web design, and user experience, paired with modern full-stack engineering in React, TypeScript, C#, .NET, and PostgreSQL.",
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
    response:
      'I offer Web Application Development, UI and UX Engineering, API and Database Development, Branding, and Cloud Solutions. I am currently available for 2026 projects and full-stack developer roles.',
  },
  {
    keywords: ['trust', 'reliable', 'why hire', 'why you', 'confident', 'proof', 'quality'],
    response:
      'Gowdham backs his work with over five years of design focus and shipped full-stack projects like ClaimShield and Mission Mavericks Hub, emphasizing clean TypeScript, structured ASP.NET Core APIs, and responsive UIs.',
  },
  {
    keywords: ['contact', 'email', 'reach', 'linkedin', 'github', 'connect', 'mail', 'available'],
    response:
      'You can reach Gowdham directly by email at gowdhamgokuldas@gmail.com, or connect via GitHub at github.com/gowdham2106 and LinkedIn at linkedin.com/in/gowdhamgokuldas.',
  },
]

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
]

export function isInterestNotificationIntent(query: string): boolean {
  const normalized = query.toLowerCase().trim()
  return INTEREST_INTENT_PHRASES.some((phrase) => matchesKeyword(normalized, phrase))
}

export function getFallbackBotReply(query: string): string {
  const normalized = query.toLowerCase().trim()
  if (!normalized) {
    return "I didn't catch that. Try asking about my background, skills, projects, services, or how to contact me."
  }

  let bestMatch: { score: number; response: string } | null = null
  for (const entry of FALLBACK_KNOWLEDGE_BASE) {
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

function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/[*_`#>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export async function askGeminiAboutGowdham(
  query: string,
  history: BotChatTurn[]
): Promise<string> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY?.trim()
  if (!apiKey) {
    return getFallbackBotReply(query)
  }

  // Keep recent turns and ensure conversation starts with a user turn for Gemini API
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

  try {
    const response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_INSTRUCTION }],
        },
        contents,
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 220,
        },
      }),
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
