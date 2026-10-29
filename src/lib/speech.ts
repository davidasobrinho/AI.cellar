import { useRef, useState } from 'react'
import { lang } from './i18n'

// Speaking instead of typing, with the browser's own speech recognition.
// Chrome on Android and desktop, and Safari on iPhone, have it; other browsers
// do not, and the microphone button is then not shown.

interface Recognition {
  lang: string
  interimResults: boolean
  continuous: boolean
  start: () => void
  stop: () => void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
}

const Engine: (new () => Recognition) | undefined =
  (window as unknown as { SpeechRecognition?: new () => Recognition }).SpeechRecognition ??
  (window as unknown as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition

export const speechAvailable = Boolean(Engine)

// Starts and stops listening; what is said is added to the text through onText.
export function useSpeech(onText: (text: string) => void) {
  const [listening, setListening] = useState(false)
  const engine = useRef<Recognition | null>(null)

  const toggle = () => {
    if (!Engine) return
    if (listening) {
      engine.current?.stop()
      return
    }
    const r = new Engine()
    r.lang = lang === 'pt' ? 'pt-PT' : 'en-GB'
    r.interimResults = false
    r.continuous = false
    r.onresult = (e) => {
      const said = Array.from(e.results)
        .map((result) => result[0].transcript)
        .join(' ')
        .trim()
      if (said) onText(said)
    }
    r.onend = () => setListening(false)
    r.onerror = () => setListening(false)
    engine.current = r
    setListening(true)
    r.start()
  }

  return { listening, toggle }
}
