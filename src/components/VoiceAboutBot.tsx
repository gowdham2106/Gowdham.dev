import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, Copy, Mail, Mic, MicOff, Send, Sparkles, Volume2, VolumeX, X } from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import avatarPortrait from '../assets/avatar-portrait.png'
import { askGeminiAboutGowdham, isInterestNotificationIntent } from '../services/geminiAboutBot'
import { buildMailtoFallback, sendInterestNotification } from '../services/notifyGowdham'

type ChatMessage = {
  id: string
  role: 'bot' | 'user'
  text: string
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

const NOTIFY_PROMPT_SPEECH =
  "Great! I'd love to inform Gowdham right away. Please share your name, email, and a short note below so I can send your details to him."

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
    <motion.button
      type="button"
      onClick={onClick}
      aria-label={isOpen ? 'Close voice assistant' : 'Open voice assistant about Gowdham'}
      whileHover={{ scale: 1.04, y: -2 }}
      whileTap={{ scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 360, damping: 16 }}
      className="relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-full border border-white/20 uppercase tracking-[0.2em] text-white shadow-[0_4px_14px_rgba(181,1,167,0.3)]"
      style={{
        background: 'linear-gradient(123deg, #18011F 7%, #B600A8 37%, #7621B0 72%, #BE4C00 100%)',
        boxShadow: '4px 4px 12px #7721B1 inset',
        borderColor: 'rgba(255,255,255,0.8)',
        borderWidth: '2px',
        outline: '2px solid rgba(255,255,255,0.9)',
        outlineOffset: '-3px',
        padding: '0.55rem 1.25rem',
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
  const [voiceError, setVoiceError] = useState<string | null>(null)
  const [showNotifyForm, setShowNotifyForm] = useState(false)
  const [visitorName, setVisitorName] = useState('')
  const [visitorEmail, setVisitorEmail] = useState('')
  const [visitorInterest, setVisitorInterest] = useState(INTEREST_OPTIONS[0])
  const [visitorDetails, setVisitorDetails] = useState('')
  const [isSendingNotify, setIsSendingNotify] = useState(false)
  const [notifyError, setNotifyError] = useState<string | null>(null)
  const [copiedFallback, setCopiedFallback] = useState(false)

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null)
  const listEndRef = useRef<HTMLDivElement | null>(null)
  const hasGreetedRef = useRef(false)
  const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window
  const recognitionSupported = getSpeechRecognitionCtor() !== null

  const isSpeaking = speakingMessageId !== null

  const stopSpeaking = useCallback(() => {
    if (speechSupported) {
      window.speechSynthesis.cancel()
    }
    setSpeakingMessageId(null)
  }, [speechSupported])

  const speakText = useCallback(
    (text: string, messageId: string = 'active') => {
      if (!isVoiceEnabled || !speechSupported) return

      window.speechSynthesis.cancel()
      const utterance = new SpeechSynthesisUtterance(text)
      const preferredVoice = pickPreferredVoice(window.speechSynthesis.getVoices())
      if (preferredVoice) {
        utterance.voice = preferredVoice
      }
      utterance.rate = 1.02
      utterance.pitch = 1
      utterance.onstart = () => setSpeakingMessageId(messageId)
      utterance.onend = () => setSpeakingMessageId(null)
      utterance.onerror = () => setSpeakingMessageId(null)
      window.speechSynthesis.speak(utterance)
    },
    [isVoiceEnabled, speechSupported]
  )

  const openNotifyFlow = useCallback(
    (userTriggerText?: string) => {
      const botMsg: ChatMessage = {
        id: `b-notify-${Date.now()}`,
        role: 'bot',
        text: NOTIFY_PROMPT_SPEECH,
      }
      setMessages((prev) => {
        const next = [...prev]
        if (userTriggerText) {
          next.push({ id: `u-${Date.now()}`, role: 'user', text: userTriggerText })
        }
        next.push(botMsg)
        return next
      })
      setNotifyError(null)
      setShowNotifyForm(true)
      if (userTriggerText && visitorDetails.trim() === '') {
        setVisitorDetails(userTriggerText)
      }
      speakText(NOTIFY_PROMPT_SPEECH, botMsg.id)
    },
    [speakText, visitorDetails]
  )

  const submitQuery = useCallback(
    async (rawQuery: string) => {
      const trimmed = rawQuery.trim()
      if (!trimmed || isThinking) return

      setVoiceError(null)
      setInput('')
      setInterimTranscript('')

      if (isInterestNotificationIntent(trimmed)) {
        openNotifyFlow(trimmed)
        return
      }

      const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: trimmed }
      const historySnapshot = messages
      setMessages((prev) => [...prev, userMsg])
      setIsThinking(true)

      try {
        const reply = await askGeminiAboutGowdham(trimmed, historySnapshot)
        const botMsg: ChatMessage = { id: `b-${Date.now() + 1}`, role: 'bot', text: reply }
        setMessages((prev) => [...prev, botMsg])
        speakText(reply, botMsg.id)
      } finally {
        setIsThinking(false)
      }
    },
    [isThinking, messages, openNotifyFlow, speakText]
  )

  const handleNotifySubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!visitorName.trim() || !visitorEmail.trim() || isSendingNotify) return

    setNotifyError(null)
    setIsSendingNotify(true)

    try {
      const result = await sendInterestNotification({
        name: visitorName,
        email: visitorEmail,
        interest: visitorInterest,
        details: visitorDetails,
      })

      if (!result.ok) {
        if (result.needsActivation) {
          setNotifyError(
            'Form activation pending: check 21gowtham06@gmail.com for the FormSubmit "Activate Form" email and click it once.'
          )
        } else {
          setNotifyError(
            result.message ||
              'Could not send automatically right now. Use "Open Email App" below or try again.'
          )
        }
        return
      }

      const confirmText = `Thanks, ${visitorName.trim()}! I've notified Gowdham by email with your ${visitorInterest.toLowerCase()} details. He'll reach out to you soon.`
      const botMsg: ChatMessage = {
        id: `b-sent-${Date.now()}`,
        role: 'bot',
        text: confirmText,
      }
      setMessages((prev) => [...prev, botMsg])
      setShowNotifyForm(false)
      setVisitorName('')
      setVisitorEmail('')
      setVisitorDetails('')
      speakText(confirmText, botMsg.id)
    } catch (err) {
      const reason = err instanceof Error && err.message ? ` (${err.message})` : ''
      setNotifyError(
        `Could not reach the mail service from this browser/network${reason}. Tap "Open Email App" or copy the details below.`
      )
    } finally {
      setIsSendingNotify(false)
    }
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

    recognition.onstart = () => {
      setIsListening(true)
    }

    recognition.onresult = (event) => {
      let interim = ''
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i]
        const text = result[0]?.transcript ?? ''
        if (result.isFinal) {
          finalTranscript += `${text} `
        } else {
          interim += text
        }
      }
      setInterimTranscript(interim.trim())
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
      const spoken = finalTranscript.trim()
      if (spoken) {
        submitQuery(spoken)
      }
    }

    recognitionRef.current = recognition
    try {
      recognition.start()
    } catch {
      setIsListening(false)
      setVoiceError('Unable to start microphone. Please try again.')
    }
  }, [stopSpeaking, submitQuery])

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, interimTranscript, isOpen, isThinking, showNotifyForm])

  const handleClose = useCallback(() => {
    recognitionRef.current?.abort()
    setIsListening(false)
    stopSpeaking()
    onClose()
  }, [onClose, stopSpeaking])

  useEffect(() => {
    if (isOpen && !hasGreetedRef.current) {
      hasGreetedRef.current = true
      speakText(INITIAL_GREETING, 'welcome')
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
          className="fixed bottom-4 right-4 z-50 flex h-[min(520px,calc(100vh-2rem))] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-[26px] border border-white/20 bg-[#111115]/95 text-[#D7E2EA] shadow-[0_20px_60px_rgba(0,0,0,0.75),0_0_32px_rgba(182,0,168,0.22)] backdrop-blur-xl sm:bottom-6 sm:right-6 sm:w-[390px]"
        >
          {/* Header */}
          <div
            className="flex items-center justify-between border-b border-white/10 px-4 py-3"
            style={{
              background: 'linear-gradient(120deg, rgba(24,1,31,0.92), rgba(118,33,176,0.35), rgba(190,76,0,0.22))',
            }}
          >
            <div className="flex items-center gap-3">
              <div className="relative h-10 w-10 overflow-hidden rounded-full border border-white/30 bg-[#0C0C0C]">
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
                        : 'Powered by Gemini AI'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleVoiceOutput}
                aria-label={isVoiceEnabled ? 'Mute voice replies' : 'Enable voice replies'}
                title={isVoiceEnabled ? 'Mute voice replies' : 'Enable voice replies'}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-[#D7E2EA] transition hover:border-white/35 hover:text-white"
              >
                {isVoiceEnabled ? <Volume2 className="h-4 w-4 text-[#E879F9]" /> : <VolumeX className="h-4 w-4 text-white/50" />}
              </button>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close voice chatbot"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-[#D7E2EA] transition hover:border-white/35 hover:text-white"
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
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 ${
                    msg.role === 'user'
                      ? 'rounded-br-sm bg-gradient-to-r from-[#B600A8] to-[#7621B0] text-white'
                      : 'rounded-bl-sm border border-white/10 bg-white/[0.06] text-[#D7E2EA]'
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
                <div className="max-w-[85%] rounded-2xl rounded-br-sm border border-[#B600A8]/50 bg-[#B600A8]/20 px-3.5 py-2 text-white/80 italic">
                  {interimTranscript}...
                </div>
              </div>
            )}

            {isThinking && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-sm border border-white/10 bg-white/[0.06] px-3.5 py-2.5 text-[#D7E2EA]/75">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#E879F9] [animation-delay:-0.2s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#E879F9] [animation-delay:-0.1s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#E879F9]" />
                  </span>
                </div>
              </div>
            )}

            {voiceError && (
              <p className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                {voiceError}
              </p>
            )}

            {/* Inline Interest / Inform Gowdham Form */}
            {showNotifyForm && (
              <form
                onSubmit={handleNotifySubmit}
                className="space-y-2.5 rounded-2xl border border-[#B600A8]/45 bg-white/[0.06] p-3.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E879F9]">
                    <Mail className="h-3.5 w-3.5" />
                    Inform Gowdham
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowNotifyForm(false)}
                    className="text-[10px] uppercase tracking-wider text-white/55 hover:text-white"
                  >
                    Cancel
                  </button>
                </div>

                <input
                  type="text"
                  required
                  value={visitorName}
                  onChange={(e) => setVisitorName(e.target.value)}
                  placeholder="Your name *"
                  className="h-9 w-full rounded-xl border border-white/15 bg-black/40 px-3 text-xs text-white placeholder:text-white/45 focus:border-[#B600A8] focus:outline-none"
                />

                <input
                  type="email"
                  required
                  value={visitorEmail}
                  onChange={(e) => setVisitorEmail(e.target.value)}
                  placeholder="Your email *"
                  className="h-9 w-full rounded-xl border border-white/15 bg-black/40 px-3 text-xs text-white placeholder:text-white/45 focus:border-[#B600A8] focus:outline-none"
                />

                <div className="flex flex-wrap gap-1.5">
                  {INTEREST_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setVisitorInterest(opt)}
                      className={`rounded-full border px-2.5 py-1 text-[10px] transition ${
                        visitorInterest === opt
                          ? 'border-[#E879F9] bg-[#B600A8]/35 text-white'
                          : 'border-white/15 bg-black/30 text-[#D7E2EA]/80 hover:border-white/30'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={2}
                  value={visitorDetails}
                  onChange={(e) => setVisitorDetails(e.target.value)}
                  placeholder="Role, project details, or phone/LinkedIn (optional)"
                  className="w-full resize-none rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/45 focus:border-[#B600A8] focus:outline-none"
                />

                {notifyError && (
                  <div className="space-y-1.5 rounded-xl border border-amber-400/30 bg-amber-500/10 p-2 text-[11px] text-amber-200">
                    <p>{notifyError}</p>
                    <div className="flex flex-wrap items-center gap-3">
                      <a
                        href={buildMailtoFallback({
                          name: visitorName,
                          email: visitorEmail,
                          interest: visitorInterest,
                          details: visitorDetails,
                        })}
                        className="inline-flex items-center gap-1 font-medium text-[#E879F9] underline"
                      >
                        Open Email App
                      </a>
                      <button
                        type="button"
                        onClick={async () => {
                          const summary = `To: 21gowtham06@gmail.com\nName: ${visitorName}\nEmail: ${visitorEmail}\nInterest: ${visitorInterest}\nDetails: ${visitorDetails}`
                          await navigator.clipboard?.writeText(summary)
                          setCopiedFallback(true)
                          window.setTimeout(() => setCopiedFallback(false), 2000)
                        }}
                        className="inline-flex items-center gap-1 font-medium text-white/80 underline hover:text-white"
                      >
                        <Copy className="h-3 w-3" />
                        <span>{copiedFallback ? 'Copied!' : 'Copy Details'}</span>
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSendingNotify || !visitorName.trim() || !visitorEmail.trim()}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#B600A8] via-[#7621B0] to-[#BE4C00] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{isSendingNotify ? 'Sending...' : 'Send Notification'}</span>
                </button>
              </form>
            )}

            {/* Inline Quick Suggestions */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {!showNotifyForm && (
                <button
                  type="button"
                  onClick={() => openNotifyFlow("I'm interested — inform Gowdham")}
                  className="inline-flex items-center gap-1 rounded-full border border-[#E879F9]/55 bg-gradient-to-r from-[#B600A8]/30 to-[#BE4C00]/25 px-2.5 py-1 text-[10px] font-medium tracking-wide text-white transition hover:brightness-110"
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
                  className="rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-1 text-[10px] tracking-wide text-[#D7E2EA] transition hover:border-[#B600A8] hover:bg-[#B600A8]/20 hover:text-white"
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
            className="flex items-center gap-2 border-t border-white/10 bg-black/50 p-3"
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
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition ${
                isListening
                  ? 'animate-pulse border-[#FF4FD8] bg-[#B600A8] text-white shadow-[0_0_16px_rgba(182,0,168,0.8)]'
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
              className="h-10 flex-1 rounded-full border border-white/15 bg-white/[0.06] px-3.5 text-xs text-white placeholder:text-white/45 focus:border-[#B600A8] focus:outline-none"
            />

            <button
              type="submit"
              disabled={!input.trim() || isThinking}
              aria-label="Send message"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </motion.aside>
      )}
    </AnimatePresence>
  )
}
