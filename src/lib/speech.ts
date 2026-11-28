// Uses the browser's built-in text-to-speech with a Chinese voice from the operating system.
// macOS also ships robotic novelty voices named like "Eddy (Chinese (China mainland))", so prefer
// Tingting, then any mainland voice without that naming, then whatever Chinese voice there is.
export function findChineseVoice(): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === 'undefined') return null
  const voices = speechSynthesis.getVoices()
  const language = (voice: SpeechSynthesisVoice) => voice.lang.replace('_', '-').toLowerCase()
  const mainland = voices.filter((voice) => language(voice) === 'zh-cn')
  return (
    mainland.find((voice) => /ting-?ting/i.test(voice.name)) ??
    mainland.find((voice) => !voice.name.includes('(')) ??
    mainland[0] ??
    voices.find((voice) => language(voice).startsWith('zh')) ??
    null
  )
}

export function speakChinese(text: string): boolean {
  const voice = findChineseVoice()
  if (!voice) return false
  speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.voice = voice
  utterance.lang = voice.lang
  utterance.rate = 0.75
  speechSynthesis.speak(utterance)
  return true
}
