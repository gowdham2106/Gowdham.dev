import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, Mail, Mic, MicOff, Radio, Send, Sparkles, Volume2, VolumeX, X } from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import avatarPortrait from '../assets/avatar-portrait.png'
import { isInterestNotificationIntent, streamGeminiAboutGowdham } from '../services/geminiAboutBot'
import { enqueueAndDispatchNotification } from '../services/notifyGowdham'
import { MagneticButton } from './MagneticButton'

type ChatMessage = {
  id: string
  role: 'bot' | 'user'
  text: string
}

type NotifyVoiceStep = 'name' | 'email' | 'details' | 'review' | null

function extractSpokenName(spoken: string): string {
  const cleaned = spoken
    .replace(/^(hi|hello|hey)[,.\s]+/i, '')
    .replace(/^(my name is|i am|i'm|im|this is|it's|its|call me)\s+/i, '')
    .replace(/[.!?,]+$/g, '')
    .trim()
  if (!cleaned) return spoken.trim()
  return cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase())
}

function normalizeSpokenEmail(spoken: string): string {
  return spoken
    .replace(/^(my email is|my email address is|email is|it's|its)\s+/i, '')
    .toLowerCase()
    .replace(/\bat\s+the\s+rate\b/g, '@')
    .replace(/\bat\b/g, '@')
    .replace(/\bdot\b/g, '.')
    .replace(/\bunderscore\b|\bunder score\b/g, '_')
    .replace(/\bdash\b|\bhyphen\b/g, '-')
    .replace(/\s+/g, '')
    .replace(/[,;!?]+$/g, '')
}

function inferInterestFromText(spoken: string): string | null {
  const lower = spoken.toLowerCase()
  if (/\b(hire|hiring|job|role|position|recruit|interview|full[- ]?time|internship)\b/.test(lower)) {
    return 'Hiring / Job Role'
  }
  if (/\b(freelance|project|build|app|website|client|landing|saas)\b/.test(lower)) {
    return 'Freelance Project'
  }
  if (/\b(collab|collaborate|collaboration|partner|team)\b/.test(lower)) {
    return 'Collaboration'
  }
  return null
}

function extractNameAndEmailFromInput(text: string): { name?: string; email?: string } {
  let email: string | undefined
  const directEmailMatch = text.match(/([a-zA-Z0-9._%+-]+)\s*@\s*([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i)
  if (directEmailMatch) {
    email = `${directEmailMatch[1]}@${directEmailMatch[2]}`.toLowerCase()
  } else {
    const spokenEmailClause = text.match(/\b(?:email|mail)\s*(?:is|id|:|=)?\s*([a-zA-Z0-9._%+\s-]+\bat\b[a-zA-Z0-9.\s-]+\bdot\b[a-zA-Z]{2,})/i)
    if (spokenEmailClause) {
      const normalized = normalizeSpokenEmail(spokenEmailClause[1])
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
        email = normalized
      }
    }
  }

  let name: string | undefined
  const nameBeforePhrase = text.match(/^([a-zA-Z][a-zA-Z .'-]{0,40}?)\s+is\s+my\s+name\b/i)
  const nameAfterPhrase = text.match(
    /\b(?:my name is|i am|i'm|im|this is|call me|name\s*[:=-])\s*([a-zA-Z][a-zA-Z .'-]{0,40}?)(?=\s+(?:and|my|email|mail)\b|[,;.]|$)/i
  )
  const rawName = nameBeforePhrase?.[1] || nameAfterPhrase?.[1]
  if (rawName) {
    name = extractSpokenName(rawName)
  }

  return { name, email }
}

type SpeechRecognitionResultEvent = {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>
}

type SpeechRecognitionErrorEvent = {
  error: string
}

type BrowserSpeechRecognition = {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  onstart: (() => void) | null
  onend: (() => void) | null
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition

const QUICK_PROMPTS = [
  'Tell me about Gowdham',
  'What tech stack do you use?',
  'Tell me about your projects',
  'What services do you offer?',
  'How can I contact you?',
]

const INTEREST_OPTIONS = ['Hiring / Job Role', 'Freelance Project', 'Collaboration', 'General Inquiry']

const INITIAL_GREETING =
  "Hi! I'm Gowdham's voice assistant. Tap the mic and ask me about my background, tech stack, services, or projects — or pick a topic below."

const NOTIFY_ASK_NAME_SPEECH =
  "Sure! Can you give me your name and email so I can let Gowdham know? First, what's your name?"

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
  return win.SpeechRecognition || win.webkitSpeechRecognition || null
}

function pickPreferredVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  return (
    voices.find((v) => v.lang.startsWith('en') && /natural|google|microsoft|aria|samantha/i.test(v.name)) ||
    voices.find((v) => v.lang.startsWith('en')) ||
    null
  )
}

export function VoiceBotTrigger({ onClick, isOpen }: { onClick: () => void; isOpen: boolean }) {
  return (
    <AnimatePresence>
      {!isOpen && (
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 18 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 14 }}
          transition={{ type: 'spring', stiffness: 320, damping: 20 }}
          className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-40 sm:bottom-6 sm:right-6"
        >
          <MagneticButton glowIntensity="strong">
            <motion.button
              type="button"
              onClick={onClick}
              aria-label="Open voice assistant about Gowdham"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 360, damping: 16 }}
              className="clay-accent-btn relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-full border border-white/25 uppercase tracking-[0.2em] text-white"
              style={{
                background: 'linear-gradient(123deg, #18011F 7%, #B600A8 37%, #7621B0 72%, #BE4C00 100%)',
                borderColor: 'rgba(255,255,255,0.75)',
                borderWidth: '2px',
                outline: '2px solid rgba(255,255,255,0.85)',
                outlineOffset: '-3px',
                padding: '0.6rem 1.3rem',
              }}
            >
              <motion.span
                aria-hidden="true"
                animate={{ x: ['-130%', '220%'] }}
                transition={{ duration: 2.8, repeat: Infinity, repeatDelay: 2.4, ease: 'easeInOut' }}
                className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/30 to-transparent"
              />
              <Mic className="relative h-3.5 w-3.5 shrink-0" />
              <span className="relative text-[9px] font-medium sm:text-[10px] md:text-xs">Voice Bot</span>
            </motion.button>
          </MagneticButton>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function VoiceAboutBot({
  isOpen,
  onClose,
}: {
  isOpen: boolean
  onClose: () => void
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 'welcome', role: 'bot', text: INITIAL_GREETING },
  ])
  const [input, setInput] = useState('')
  const [interimTranscript, setInterimTranscript] = useState('')
  const [isListening, setIsListening] = useState(false)
  const [isThinking, setIsThinking] = useState(false)
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null)
  const [isVoiceEnabled, setIsVoiceEnabled] = useState(true)
  const [isLiveMode, setIsLiveMode] = useState(false)
  const [voiceError, setVoiceError] = useState<string | null>(null)
  const [showNotifyForm, setShowNotifyForm] = useState(false)
  const [visitorName, setVisitorName] = useState('')
  const [visitorEmail, setVisitorEmail] = useState('')
  const [visitorInterest, setVisitorInterest] = useState(INTEREST_OPTIONS[0])
  const [visitorDetails, setVisitorDetails] = useState('')
  const [notifyError, setNotifyError] = useState<string | null>(null)
  const [notifyVoiceStep, setNotifyVoiceStep] = useState<NotifyVoiceStep>(null)

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null)
  const listEndRef = useRef<HTMLDivElement | null>(null)
  const hasGreetedRef = useRef(false)
  const isOpenRef = useRef(isOpen)
  const isLiveModeRef = useRef(isLiveMode)
  const showNotifyFormRef = useRef(showNotifyForm)
  const notifyVoiceStepRef = useRef<NotifyVoiceStep>(notifyVoiceStep)
  const reRecordOnlyRef = useRef(false)
  const skipDetailsStepRef = useRef(false)
  const speechSessionRef = useRef(0)
  const streamDoneRef = useRef(true)
  const startListeningRef = useRef<() => void>(() => {})
  const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window
  const recognitionSupported = getSpeechRecognitionCtor() !== null

  useEffect(() => {
    isOpenRef.current = isOpen
  }, [isOpen])

  useEffect(() => {
    isLiveModeRef.current = isLiveMode
  }, [isLiveMode])

  useEffect(() => {
    showNotifyFormRef.current = showNotifyForm
  }, [showNotifyForm])

  useEffect(() => {
    notifyVoiceStepRef.current = notifyVoiceStep
  }, [notifyVoiceStep])

  const isSpeaking = speakingMessageId !== null

  const stopSpeaking = useCallback(() => {
    speechSessionRef.current += 1
    if (speechSupported) {
      window.speechSynthesis.cancel()
    }
    setSpeakingMessageId(null)
  }, [speechSupported])

  const triggerLiveContinue = useCallback(() => {
    const activeNotifyPrompt =
      showNotifyFormRef.current &&
      (notifyVoiceStepRef.current === 'name' ||
        notifyVoiceStepRef.current === 'email' ||
        notifyVoiceStepRef.current === 'details')

    if (activeNotifyPrompt && isOpenRef.current && recognitionSupported) {
      window.setTimeout(() => {
        if (isOpenRef.current && showNotifyFormRef.current && notifyVoiceStepRef.current !== 'review') {
          startListeningRef.current()
        }
      }, 220)
      return
    }

    if (isLiveModeRef.current && isOpenRef.current && !showNotifyFormRef.current) {
      window.setTimeout(() => {
        if (isLiveModeRef.current && isOpenRef.current && !showNotifyFormRef.current) {
          startListeningRef.current()
        }
      }, 220)
    }
  }, [recognitionSupported])

  const queueSpeechChunk = useCallback(
    (text: string, messageId: string, sessionId: number) => {
      const clean = text.trim()
      if (!clean || !isVoiceEnabled || !speechSupported) {
        return
      }

      const utterance = new SpeechSynthesisUtterance(clean)
      const preferredVoice = pickPreferredVoice(window.speechSynthesis.getVoices())
      if (preferredVoice) {
        utterance.voice = preferredVoice
      }
      utterance.rate = 1.04
      utterance.pitch = 1
      utterance.onstart = () => {
        if (speechSessionRef.current === sessionId) {
          setSpeakingMessageId(messageId)
        }
      }
      utterance.onend = () => {
        if (speechSessionRef.current !== sessionId) return
        if (
          streamDoneRef.current &&
          !window.speechSynthesis.speaking &&
          !window.speechSynthesis.pending
        ) {
          setSpeakingMessageId(null)
          triggerLiveContinue()
        }
      }
      utterance.onerror = () => {
        if (speechSessionRef.current === sessionId) {
          setSpeakingMessageId(null)
        }
      }
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume()
      }
      window.speechSynthesis.speak(utterance)
    },
    [isVoiceEnabled, speechSupported, triggerLiveContinue]
  )

  const speakText = useCallback(
    (text: string, messageId: string = 'active') => {
      if (!isVoiceEnabled || !speechSupported) return

      speechSessionRef.current += 1
      streamDoneRef.current = true
      const sessionId = speechSessionRef.current
      window.speechSynthesis.cancel()
      queueSpeechChunk(text, messageId, sessionId)
    },
    [isVoiceEnabled, queueSpeechChunk, speechSupported]
  )

  const openNotifyFlow = useCallback(
    (userTriggerText?: string) => {
      const cleanedTrigger = userTriggerText?.trim() ?? ''
      const isGenericChipTrigger = /^i['’]?m interested\s*[—-]\s*inform gowdham$/i.test(cleanedTrigger)
      const inferredInterest = cleanedTrigger ? inferInterestFromText(cleanedTrigger) : null
      const hasProjectContext =
        Boolean(cleanedTrigger) &&
        !isGenericChipTrigger &&
        (Boolean(inferredInterest) ||
          /\b(app|website|site|project|help|build|develop|role|job|hire)\b/i.test(cleanedTrigger))

      if (inferredInterest) {
        setVisitorInterest(inferredInterest)
      }
      if (hasProjectContext) {
        setVisitorDetails(cleanedTrigger)
      }
      skipDetailsStepRef.current = hasProjectContext

      const botMsg: ChatMessage = {
        id: `b-notify-${Date.now()}`,
        role: 'bot',
        text: NOTIFY_ASK_NAME_SPEECH,
      }
      setMessages((prev) => {
        const next = [...prev]
        if (cleanedTrigger) {
          next.push({ id: `u-${Date.now()}`, role: 'user', text: cleanedTrigger })
        }
        next.push(botMsg)
        return next
      })
      setNotifyError(null)
      setShowNotifyForm(true)
      reRecordOnlyRef.current = false
      const initialStep: NotifyVoiceStep = recognitionSupported ? 'name' : 'review'
      notifyVoiceStepRef.current = initialStep
      setNotifyVoiceStep(initialStep)
      if (isVoiceEnabled && speechSupported) {
        speakText(NOTIFY_ASK_NAME_SPEECH, botMsg.id)
      } else if (recognitionSupported) {
        window.setTimeout(() => startListeningRef.current(), 150)
      }
    },
    [isVoiceEnabled, recognitionSupported, speakText, speechSupported]
  )

  const openNotifyFormFromGemini = useCallback((userTriggerText: string) => {
    const inferredInterest = inferInterestFromText(userTriggerText)
    if (inferredInterest) {
      setVisitorInterest(inferredInterest)
    }
    if (userTriggerText.trim()) {
      setVisitorDetails(userTriggerText.trim())
    }
    skipDetailsStepRef.current = true
    setNotifyError(null)
    setShowNotifyForm(true)
    reRecordOnlyRef.current = false
    const initialStep: NotifyVoiceStep = recognitionSupported ? 'name' : 'review'
    notifyVoiceStepRef.current = initialStep
    setNotifyVoiceStep(initialStep)
  }, [recognitionSupported])

  const handleNotifyVoiceAnswer = useCallback(
    (spoken: string) => {
      const step = notifyVoiceStepRef.current
      if (!step || step === 'review') return

      const isSingleFieldEdit = reRecordOnlyRef.current
      const inlineExtracted = extractNameAndEmailFromInput(spoken)
      let displayUserText = spoken
      let nextStep: NotifyVoiceStep = 'review'
      let botPrompt = ''

      if (step === 'name' && inlineExtracted.name && inlineExtracted.email) {
        setVisitorName(inlineExtracted.name)
        setVisitorEmail(inlineExtracted.email)
        nextStep = skipDetailsStepRef.current ? 'review' : 'details'
        botPrompt =
          nextStep === 'review'
            ? `Got it! I've filled in your name (${inlineExtracted.name}) and email (${inlineExtracted.email}) below. Review or edit anything if needed, then tap Send Notification.`
            : `Got it, ${inlineExtracted.name}! I've filled in your name and email. What role, project, or message would you like to tell Gowdham?`
      } else if (step === 'name') {
        const parsedName = inlineExtracted.name || extractSpokenName(spoken)
        setVisitorName(parsedName)
        displayUserText = parsedName
        if (isSingleFieldEdit) {
          nextStep = 'review'
          botPrompt = `Updated your name to ${parsedName}. You can edit any field below or tap Send Notification.`
        } else {
          nextStep = 'email'
          botPrompt = `Nice to meet you, ${parsedName}! What's your email address?`
        }
      } else if (step === 'email') {
        const parsedEmail = inlineExtracted.email || normalizeSpokenEmail(spoken)
        setVisitorEmail(parsedEmail)
        displayUserText = parsedEmail
        if (isSingleFieldEdit || skipDetailsStepRef.current) {
          nextStep = 'review'
          botPrompt = skipDetailsStepRef.current
            ? `Got it! I've filled in your name, email, and request below. Edit anything if needed, then tap Send Notification.`
            : `Updated your email to ${parsedEmail}. Edit anything below if needed, or tap Send Notification.`
        } else {
          nextStep = 'details'
          botPrompt = 'Got it! What role, project, or message would you like to tell Gowdham?'
        }
      } else if (step === 'details') {
        setVisitorDetails(spoken)
        const inferred = inferInterestFromText(spoken)
        if (inferred) {
          setVisitorInterest(inferred)
        }
        nextStep = 'review'
        botPrompt =
          "All set! I've filled in your details below. Feel free to edit any field to correct it, then tap Send Notification."
      }

      reRecordOnlyRef.current = false
      notifyVoiceStepRef.current = nextStep
      setNotifyVoiceStep(nextStep)

      const botMsg: ChatMessage = {
        id: `b-step-${Date.now() + 1}`,
        role: 'bot',
        text: botPrompt,
      }
      setMessages((prev) => [
        ...prev,
        { id: `u-step-${Date.now()}`, role: 'user', text: displayUserText },
        botMsg,
      ])

      if (isVoiceEnabled && speechSupported) {
        speakText(botPrompt, botMsg.id)
      } else if (nextStep !== 'review' && recognitionSupported) {
        window.setTimeout(() => startListeningRef.current(), 150)
      }
    },
    [isVoiceEnabled, recognitionSupported, speakText, speechSupported]
  )

  const startFieldVoiceEdit = (field: 'name' | 'email' | 'details') => {
    reRecordOnlyRef.current = true
    notifyVoiceStepRef.current = field
    setNotifyVoiceStep(field)
    startListeningRef.current()
  }

  const sendNotificationNow = useCallback(
    (override?: { name?: string; email?: string; details?: string }) => {
      const nameToSend = (override?.name ?? visitorName).trim()
      const emailToSend = (override?.email ?? visitorEmail).trim()
      const detailsToSend = override?.details ?? visitorDetails

      const queued = enqueueAndDispatchNotification({
        name: nameToSend,
        email: emailToSend,
        interest: visitorInterest,
        details: detailsToSend,
      })

      if (!queued.accepted) {
        setNotifyError(queued.reason || 'Please check your name and email address.')
        return
      }

      setNotifyError(null)
      const confirmText = `Thank you for reaching out, ${nameToSend}! Your details have been received and Gowdham will get back to you soon.`
      const botMsg: ChatMessage = {
        id: `b-sent-${Date.now()}`,
        role: 'bot',
        text: confirmText,
      }
      setMessages((prev) => [...prev, botMsg])
      setShowNotifyForm(false)
      notifyVoiceStepRef.current = null
      setNotifyVoiceStep(null)
      setVisitorName('')
      setVisitorEmail('')
      setVisitorDetails('')
      speakText(confirmText, botMsg.id)
    },
    [speakText, visitorDetails, visitorEmail, visitorInterest, visitorName]
  )

  const submitQuery = useCallback(
    async (rawQuery: string) => {
      const trimmed = rawQuery.trim()
      if (!trimmed || isThinking) return

      setVoiceError(null)
      setInput('')
      setInterimTranscript('')

      if (showNotifyFormRef.current) {
        const isSendCommand = /^(send|send it|send notification|submit|confirm)$/i.test(trimmed)
        if (isSendCommand && visitorName.trim() && visitorEmail.trim()) {
          setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: trimmed }])
          sendNotificationNow()
          return
        }

        const inlineDetails = extractNameAndEmailFromInput(trimmed)
        if (inlineDetails.name || inlineDetails.email) {
          const nextName = inlineDetails.name || visitorName.trim()
          const nextEmail = inlineDetails.email || visitorEmail.trim()
          if (inlineDetails.name) setVisitorName(inlineDetails.name)
          if (inlineDetails.email) setVisitorEmail(inlineDetails.email)

          let nextStep: NotifyVoiceStep = 'review'
          let botPrompt = ''
          if (nextName && nextEmail) {
            nextStep = skipDetailsStepRef.current || visitorDetails.trim() ? 'review' : 'details'
            botPrompt =
              nextStep === 'review'
                ? `Got it! I've filled in your name (${nextName}) and email (${nextEmail}) below. Edit anything if needed, then tap Send Notification (or type "send") to email Gowdham.`
                : `Got it, ${nextName}! I've filled in your email (${nextEmail}). What role, project, or message would you like to tell Gowdham?`
          } else if (nextName) {
            nextStep = 'email'
            botPrompt = `Got it, ${nextName}! What's your email address?`
          } else {
            nextStep = 'name'
            botPrompt = `Got your email (${nextEmail})! What's your name?`
          }

          notifyVoiceStepRef.current = nextStep
          setNotifyVoiceStep(nextStep)
          const botMsg: ChatMessage = {
            id: `b-fill-${Date.now() + 1}`,
            role: 'bot',
            text: botPrompt,
          }
          setMessages((prev) => [
            ...prev,
            { id: `u-${Date.now()}`, role: 'user', text: trimmed },
            botMsg,
          ])
          speakText(botPrompt, botMsg.id)
          return
        }

        if (
          notifyVoiceStepRef.current === 'name' ||
          notifyVoiceStepRef.current === 'email' ||
          notifyVoiceStepRef.current === 'details'
        ) {
          handleNotifyVoiceAnswer(trimmed)
          return
        }
      }

      if (isInterestNotificationIntent(trimmed)) {
        openNotifyFlow(trimmed)
        return
      }

      const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: trimmed }
      const botMsgId = `b-${Date.now() + 1}`
      const historySnapshot = messages
      setMessages((prev) => [...prev, userMsg])
      setIsThinking(true)

      speechSessionRef.current += 1
      streamDoneRef.current = false
      const sessionId = speechSessionRef.current
      if (speechSupported) {
        window.speechSynthesis.cancel()
      }

      const upsertBotMessage = (text: string) => {
        setMessages((prev) =>
          prev.some((m) => m.id === botMsgId)
            ? prev.map((m) => (m.id === botMsgId ? { ...m, text } : m))
            : [...prev, { id: botMsgId, role: 'bot', text }]
        )
      }

      let spokenOffset = 0

      try {
        const finalReply = await streamGeminiAboutGowdham(
          trimmed,
          historySnapshot,
          (textSoFar) => {
            if (!isOpenRef.current) return
            setIsThinking(false)
            upsertBotMessage(textSoFar)

            // Stream sentence-by-sentence into speech synthesis for low-latency voice replies
            const unspoken = textSoFar.slice(spokenOffset)
            const sentenceMatch = unspoken.match(/^([\s\S]*?[.!?])\s+([\s\S]*)$/)
            if (sentenceMatch && sentenceMatch[1].trim().length >= 16) {
              const sentence = sentenceMatch[1].trim()
              spokenOffset += sentenceMatch[1].length
              queueSpeechChunk(sentence, botMsgId, sessionId)
            }
          },
          () => openNotifyFormFromGemini(trimmed)
        )

        if (!isOpenRef.current) return
        streamDoneRef.current = true
        upsertBotMessage(finalReply)

        if (!isVoiceEnabled || !speechSupported) {
          setSpeakingMessageId(null)
          triggerLiveContinue()
          return
        }

        const remainingTail = finalReply.slice(spokenOffset).trim()
        if (remainingTail) {
          queueSpeechChunk(remainingTail, botMsgId, sessionId)
        } else if (
          !window.speechSynthesis.speaking &&
          !window.speechSynthesis.pending
        ) {
          setSpeakingMessageId(null)
          triggerLiveContinue()
        }
      } finally {
        streamDoneRef.current = true
        setIsThinking(false)
      }
    },
    [
      handleNotifyVoiceAnswer,
      isThinking,
      isVoiceEnabled,
      messages,
      openNotifyFlow,
      openNotifyFormFromGemini,
      queueSpeechChunk,
      sendNotificationNow,
      speechSupported,
      speakText,
      triggerLiveContinue,
      visitorDetails,
      visitorEmail,
      visitorName,
    ]
  )

  const handleNotifySubmit = (e: FormEvent) => {
    e.preventDefault()
    sendNotificationNow()
  }

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop()
    }
    setIsListening(false)
  }, [])

  const startListening = useCallback(() => {
    const RecognitionCtor = getSpeechRecognitionCtor()
    if (!RecognitionCtor) {
      setVoiceError('Voice input is not supported in this browser. You can type or tap a question below.')
      return
    }

    stopSpeaking()
    setVoiceError(null)
    setInterimTranscript('')

    const recognition = new RecognitionCtor()
    recognition.lang = 'en-US'
    recognition.interimResults = true
    recognition.continuous = false
    recognition.maxAlternatives = 1

    let finalTranscript = ''
    let latestInterim = ''

    recognition.onstart = () => {
      setIsListening(true)
    }

    recognition.onresult = (event) => {
      let finals = ''
      let interim = ''
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i]
        const text = result[0]?.transcript ?? ''
        if (result.isFinal) {
          finals += `${text} `
        } else {
          interim += text
        }
      }
      finalTranscript = finals.trim()
      latestInterim = interim.trim()
      setInterimTranscript(latestInterim || finalTranscript)
    }

    recognition.onerror = (event) => {
      setIsListening(false)
      setInterimTranscript('')
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setVoiceError('Microphone permission denied. Please allow mic access or type below.')
      } else if (event.error !== 'aborted' && event.error !== 'no-speech') {
        setVoiceError('Could not hear clearly. Please try again or type your question.')
      }
    }

    recognition.onend = () => {
      setIsListening(false)
      setInterimTranscript('')
      const spoken = (finalTranscript || latestInterim).trim()
      if (spoken) {
        if (
          showNotifyFormRef.current &&
          (notifyVoiceStepRef.current === 'name' ||
            notifyVoiceStepRef.current === 'email' ||
            notifyVoiceStepRef.current === 'details')
        ) {
          handleNotifyVoiceAnswer(spoken)
        } else {
          submitQuery(spoken)
        }
      }
    }

    recognitionRef.current = recognition
    try {
      recognition.start()
    } catch {
      setIsListening(false)
      setVoiceError('Unable to start microphone. Please try again.')
    }
  }, [handleNotifyVoiceAnswer, stopSpeaking, submitQuery])

  useEffect(() => {
    startListeningRef.current = startListening
  }, [startListening])

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, interimTranscript, isOpen, isThinking, showNotifyForm])

  const handleClose = useCallback(() => {
    isOpenRef.current = false
    setIsLiveMode(false)
    notifyVoiceStepRef.current = null
    setNotifyVoiceStep(null)
    recognitionRef.current?.abort()
    setIsListening(false)
    stopSpeaking()
    onClose()
  }, [onClose, stopSpeaking])

  useEffect(() => {
    if (isOpen && !hasGreetedRef.current) {
      const timer = window.setTimeout(() => {
        if (!isOpenRef.current || hasGreetedRef.current) return
        hasGreetedRef.current = true
        speakText(INITIAL_GREETING, 'welcome')
      }, 60)
      return () => window.clearTimeout(timer)
    }
    if (!isOpen) {
      recognitionRef.current?.abort()
      if (speechSupported) {
        window.speechSynthesis.cancel()
      }
    }
  }, [isOpen, speakText, speechSupported])

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort()
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  const toggleLiveMode = () => {
    if (!recognitionSupported) {
      setVoiceError('Live voice mode requires browser speech recognition support.')
      return
    }
    const next = !isLiveMode
    setIsLiveMode(next)
    if (next && !isListening && !isSpeaking && !isThinking) {
      startListening()
    } else if (!next && isListening) {
      stopListening()
    }
  }

  const toggleVoiceOutput = () => {
    if (isVoiceEnabled) {
      stopSpeaking()
      setIsVoiceEnabled(false)
    } else {
      setIsVoiceEnabled(true)
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.aside
          initial={{ opacity: 0, y: 24, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.94 }}
          transition={{ type: 'spring', stiffness: 320, damping: 24 }}
          aria-label="Gowdham Voice Assistant"
          className="clay-panel fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-50 flex h-[min(520px,calc(100dvh-2rem-env(safe-area-inset-bottom)))] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-[32px] border border-white/15 bg-[#111115]/95 text-[#D7E2EA] backdrop-blur-xl sm:bottom-6 sm:right-6 sm:w-[390px]"
        >
          {/* Header */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2 sm:px-4 sm:py-3.5"
            style={{
              background: 'linear-gradient(120deg, rgba(24,1,31,0.92), rgba(118,33,176,0.35), rgba(190,76,0,0.22))',
            }}
          >
            <div className="flex items-center gap-3">
              <div className="clay-chip relative h-10 w-10 overflow-hidden rounded-full border border-white/25 bg-[#0C0C0C]">
                <img src={avatarPortrait} alt="Gowdham AI avatar" className="h-full w-full object-cover" />
                {(isListening || isSpeaking) && (
                  <span className="absolute inset-0 animate-ping rounded-full border-2 border-[#B600A8]/70" />
                )}
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-white">
                  <span>Gowdham Voice AI</span>
                  <Sparkles className="h-3.5 w-3.5 text-[#E879F9]" />
                </div>
                <p className="text-[11px] tracking-wide text-[#D7E2EA]/75">
                  {isListening
                    ? 'Listening to your voice...'
                    : isThinking
                      ? 'Thinking...'
                      : isSpeaking
                        ? 'Speaking...'
                        : isLiveMode
                          ? 'Live Voice Agent Active'
                          : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {recognitionSupported && (
                <button
                  type="button"
                  onClick={toggleLiveMode}
                  aria-label={isLiveMode ? 'Disable hands-free live voice mode' : 'Enable hands-free live voice mode'}
                  title={isLiveMode ? 'Live Voice Mode: ON' : 'Live Voice Mode: OFF'}
                  className={`clay-chip flex h-8 items-center gap-1 rounded-full border px-2.5 text-[10px] font-medium uppercase tracking-wider transition ${
                    isLiveMode
                      ? 'border-[#FF4FD8]/70 bg-[#B600A8]/40 text-white'
                      : 'border-white/15 bg-white/[0.07] text-[#D7E2EA]/80 hover:border-white/35 hover:text-white'
                  }`}
                >
                  <Radio className={`h-3 w-3 ${isLiveMode ? 'animate-pulse text-[#FF4FD8]' : ''}`} />
                  <span>Live</span>
                </button>
              )}
              <button
                type="button"
                onClick={toggleVoiceOutput}
                aria-label={isVoiceEnabled ? 'Mute voice replies' : 'Enable voice replies'}
                title={isVoiceEnabled ? 'Mute voice replies' : 'Enable voice replies'}
                className="clay-chip flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/[0.07] text-[#D7E2EA] transition hover:border-white/35 hover:text-white"
              >
                {isVoiceEnabled ? <Volume2 className="h-4 w-4 text-[#E879F9]" /> : <VolumeX className="h-4 w-4 text-white/50" />}
              </button>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close voice chatbot"
                className="clay-chip flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/[0.07] text-[#D7E2EA] transition hover:border-white/35 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Voice activity visualizer */}
          {(isListening || isSpeaking) && (
            <div className="flex items-center justify-center gap-1.5 border-b border-white/10 bg-black/40 py-2">
              {[0.4, 0.9, 0.6, 1, 0.7, 0.85, 0.5].map((scale, idx) => (
                <motion.span
                  key={idx}
                  animate={{ scaleY: [0.35, scale, 0.35] }}
                  transition={{ duration: 0.65, repeat: Infinity, delay: idx * 0.08, ease: 'easeInOut' }}
                  className="h-4 w-1 origin-center rounded-full bg-gradient-to-t from-[#B600A8] to-[#BE4C00]"
                />
              ))}
              <span className="ml-2 text-[10px] uppercase tracking-[0.18em] text-[#E879F9]">
                {isListening ? 'Mic Active' : 'Speaking'}
              </span>
            </div>
          )}

          {/* Messages */}
          <div className="no-scrollbar flex-1 space-y-3 overflow-y-auto px-4 py-3.5 text-xs leading-relaxed">
            {messages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-[22px] px-4 py-2.5 ${
                    msg.role === 'user'
                      ? 'clay-bubble-user rounded-br-md bg-gradient-to-r from-[#B600A8] to-[#7621B0] text-white'
                      : 'clay-bubble-bot rounded-bl-md border border-white/10 bg-[#18181f] text-[#D7E2EA]'
                  }`}
                >
                  <p>{msg.text}</p>
                  {msg.role === 'bot' && speechSupported && (
                    <button
                      type="button"
                      onClick={() => (speakingMessageId === msg.id ? stopSpeaking() : speakText(msg.text, msg.id))}
                      className="mt-1.5 inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.14em] text-[#E879F9] opacity-85 transition hover:opacity-100"
                    >
                      <Volume2 className="h-3 w-3" />
                      <span>{speakingMessageId === msg.id ? 'Stop' : 'Listen'}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}

            {interimTranscript && (
              <div className="flex justify-end">
                <div className="clay-bubble-user max-w-[85%] rounded-[22px] rounded-br-md border border-[#B600A8]/50 bg-[#B600A8]/25 px-4 py-2 text-white/85 italic">
                  {interimTranscript}...
                </div>
              </div>
            )}

            {isThinking && (
              <div className="flex justify-start">
                <div className="clay-bubble-bot rounded-[22px] rounded-bl-md border border-white/10 bg-[#18181f] px-4 py-2.5 text-[#D7E2EA]/75">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#E879F9] [animation-delay:-0.2s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#E879F9] [animation-delay:-0.1s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#E879F9]" />
                  </span>
                </div>
              </div>
            )}

            {voiceError && (
              <p className="clay-bubble-bot rounded-2xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2 text-[11px] text-amber-200">
                {voiceError}
              </p>
            )}

            {/* Inline Interest / Inform Gowdham Form */}
            {showNotifyForm && (
              <form
                onSubmit={handleNotifySubmit}
                className="clay-surface space-y-3 rounded-[26px] border border-[#B600A8]/40 bg-[#181820] p-4 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E879F9]">
                    <Mail className="h-3.5 w-3.5" />
                    Inform Gowdham
                  </span>
                  <div className="flex items-center gap-2.5">
                    {notifyVoiceStep && notifyVoiceStep !== 'review' && (
                      <button
                        type="button"
                        onClick={() => {
                          stopListening()
                          notifyVoiceStepRef.current = 'review'
                          setNotifyVoiceStep('review')
                        }}
                        className="text-[10px] uppercase tracking-wider text-[#E879F9] hover:text-white"
                      >
                        Edit manually
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        stopListening()
                        notifyVoiceStepRef.current = null
                        setNotifyVoiceStep(null)
                        setShowNotifyForm(false)
                      }}
                      className="text-[10px] uppercase tracking-wider text-white/55 hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                </div>

                <p className="text-[10px] text-[#D7E2EA]/70">
                  {notifyVoiceStep && notifyVoiceStep !== 'review'
                    ? `Voice fill active (${notifyVoiceStep}) — speak now, or type to edit any field.`
                    : 'Auto-filled from voice — edit any field to correct, or tap a field mic.'}
                </p>

                <div className="relative flex items-center gap-1.5">
                  <input
                    type="text"
                    required
                    value={visitorName}
                    onChange={(e) => {
                      setVisitorName(e.target.value)
                      if (notifyVoiceStep === 'name') {
                        stopListening()
                        notifyVoiceStepRef.current = 'review'
                        setNotifyVoiceStep('review')
                      }
                    }}
                    placeholder="Your name *"
                    className={`clay-input h-11 min-w-0 flex-1 rounded-2xl border bg-[#0f0f14] px-3.5 text-xs text-white placeholder:text-white/45 focus:border-[#B600A8] focus:outline-none ${
                      notifyVoiceStep === 'name' ? 'border-[#E879F9]' : 'border-white/10'
                    }`}
                  />
                  {recognitionSupported && (
                    <button
                      type="button"
                      onClick={() => startFieldVoiceEdit('name')}
                      title="Voice fill name"
                      aria-label="Voice fill name"
                      className={`clay-chip flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border transition ${
                        isListening && notifyVoiceStep === 'name'
                          ? 'animate-pulse border-[#FF4FD8] bg-[#B600A8] text-white'
                          : 'border-white/10 bg-[#14141b] text-[#E879F9] hover:border-[#E879F9]'
                      }`}
                    >
                      <Mic className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="relative flex items-center gap-1.5">
                  <input
                    type="email"
                    required
                    value={visitorEmail}
                    onChange={(e) => {
                      setVisitorEmail(e.target.value)
                      if (notifyVoiceStep === 'email') {
                        stopListening()
                        notifyVoiceStepRef.current = 'review'
                        setNotifyVoiceStep('review')
                      }
                    }}
                    placeholder="Your email *"
                    className={`clay-input h-11 min-w-0 flex-1 rounded-2xl border bg-[#0f0f14] px-3.5 text-xs text-white placeholder:text-white/45 focus:border-[#B600A8] focus:outline-none ${
                      notifyVoiceStep === 'email' ? 'border-[#E879F9]' : 'border-white/10'
                    }`}
                  />
                  {recognitionSupported && (
                    <button
                      type="button"
                      onClick={() => startFieldVoiceEdit('email')}
                      title="Voice fill email"
                      aria-label="Voice fill email"
                      className={`clay-chip flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border transition ${
                        isListening && notifyVoiceStep === 'email'
                          ? 'animate-pulse border-[#FF4FD8] bg-[#B600A8] text-white'
                          : 'border-white/10 bg-[#14141b] text-[#E879F9] hover:border-[#E879F9]'
                      }`}
                    >
                      <Mic className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {INTEREST_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setVisitorInterest(opt)}
                      className={`clay-chip rounded-full border px-3 py-1 text-[10px] transition ${
                        visitorInterest === opt
                          ? 'border-[#E879F9]/70 bg-[#B600A8]/40 text-white'
                          : 'border-white/10 bg-[#14141b] text-[#D7E2EA]/80 hover:border-white/25'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>

                <div className="relative flex items-start gap-1.5">
                  <textarea
                    rows={2}
                    value={visitorDetails}
                    onChange={(e) => {
                      setVisitorDetails(e.target.value)
                      if (notifyVoiceStep === 'details') {
                        stopListening()
                        notifyVoiceStepRef.current = 'review'
                        setNotifyVoiceStep('review')
                      }
                    }}
                    placeholder="Role, project details, or phone/LinkedIn (optional)"
                    className={`clay-input w-full flex-1 resize-none rounded-2xl border bg-[#0f0f14] px-3.5 py-2.5 text-xs text-white placeholder:text-white/45 focus:border-[#B600A8] focus:outline-none ${
                      notifyVoiceStep === 'details' ? 'border-[#E879F9]' : 'border-white/10'
                    }`}
                  />
                  {recognitionSupported && (
                    <button
                      type="button"
                      onClick={() => startFieldVoiceEdit('details')}
                      title="Voice fill details"
                      aria-label="Voice fill details"
                      className={`clay-chip flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border transition ${
                        isListening && notifyVoiceStep === 'details'
                          ? 'animate-pulse border-[#FF4FD8] bg-[#B600A8] text-white'
                          : 'border-white/10 bg-[#14141b] text-[#E879F9] hover:border-[#E879F9]'
                      }`}
                    >
                      <Mic className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {notifyError && (
                  <p className="clay-bubble-bot rounded-2xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                    {notifyError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={!visitorName.trim() || !visitorEmail.trim()}
                  className="clay-accent-btn inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#B600A8] via-[#7621B0] to-[#BE4C00] px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white transition hover:brightness-110 active:translate-y-[1px] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Send Notification</span>
                </button>
              </form>
            )}

            {/* Inline Quick Suggestions */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {!showNotifyForm && (
                <button
                  type="button"
                  onClick={() => openNotifyFlow("I'm interested — inform Gowdham")}
                  className="clay-chip inline-flex items-center gap-1 rounded-full border border-[#E879F9]/55 bg-gradient-to-r from-[#B600A8]/35 to-[#BE4C00]/30 px-3 py-1.5 text-[10px] font-medium tracking-wide text-white transition hover:brightness-110"
                >
                  <Mail className="h-3 w-3 text-[#E879F9]" />
                  <span>I&apos;m interested — Inform him</span>
                </button>
              )}
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => submitQuery(prompt)}
                  className="clay-chip rounded-full border border-white/10 bg-[#181820] px-3 py-1.5 text-[10px] tracking-wide text-[#D7E2EA] transition hover:border-[#B600A8] hover:bg-[#B600A8]/25 hover:text-white"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <div ref={listEndRef} />
          </div>

          {/* Voice + Text Controls */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              submitQuery(input)
            }}
            className="flex items-center gap-2 border-t border-white/10 bg-[#0d0d12]/80 p-3"
          >
            <button
              type="button"
              disabled={isThinking}
              onClick={isListening ? stopListening : startListening}
              aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
              title={
                recognitionSupported
                  ? isListening
                    ? 'Stop listening'
                    : 'Tap to speak'
                  : 'Voice input unavailable in this browser'
              }
              className={`clay-accent-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition active:translate-y-[1px] ${
                isListening
                  ? 'animate-pulse border-[#FF4FD8] bg-[#B600A8] text-white'
                  : 'border-white/25 bg-gradient-to-br from-[#B600A8] to-[#7621B0] text-white hover:brightness-110'
              }`}
            >
              {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={isListening ? 'Listening...' : 'Tap mic or type a question...'}
              className="clay-input h-11 min-w-0 flex-1 rounded-full border border-white/10 bg-[#14141b] px-4 text-base sm:text-xs text-white placeholder:text-white/45 focus:border-[#B600A8] focus:outline-none"
            />

            <button
              type="submit"
              disabled={!input.trim() || isThinking}
              aria-label="Send message"
              className="clay-chip flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#1b1b24] text-white transition hover:bg-white/20 active:translate-y-[1px] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </motion.aside>
      )}
    </AnimatePresence>
  )
}
