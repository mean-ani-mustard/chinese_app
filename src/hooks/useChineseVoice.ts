import { useEffect, useState } from 'react'
import { findChineseVoice } from '../lib/speech.ts'

// null while the browser is still loading its voice list.
export function useChineseVoice(): boolean | null {
  const [available, setAvailable] = useState<boolean | null>(() => {
    if (typeof speechSynthesis === 'undefined') return false
    return findChineseVoice() ? true : null
  })

  useEffect(() => {
    if (typeof speechSynthesis === 'undefined') return
    const update = () => setAvailable(findChineseVoice() !== null)
    speechSynthesis.addEventListener('voiceschanged', update)
    // Some browsers never fire voiceschanged, so decide after a moment either way.
    const timer = window.setTimeout(update, 1500)
    return () => {
      speechSynthesis.removeEventListener('voiceschanged', update)
      window.clearTimeout(timer)
    }
  }, [])

  return available
}
