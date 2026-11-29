import { useEffect, useState } from 'react'

// The current time, refreshed every `interval` milliseconds, so things like "words due" stay right
// while a page is open and render never has to read the clock itself.
export function useNow(interval = 60_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), interval)
    return () => clearInterval(timer)
  }, [interval])
  return now
}
