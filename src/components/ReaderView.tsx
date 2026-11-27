import { Fragment, memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import WordPanel from './WordPanel.tsx'
import { cx } from '../lib/classNames.ts'
import type { Dictionary } from '../lib/dictionary.ts'
import { toToneMarks } from '../lib/pinyin.ts'
import { sentenceAround, type Paragraph } from '../lib/segment.ts'
import type { PinyinMode } from '../types.ts'
import styles from './ReaderView.module.css'

const PINYIN_MODES: { value: PinyinMode; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'saved', label: 'Saved words' },
  { value: 'all', label: 'All' },
]

interface Position {
  paragraph: number
  token: number
}

interface ReaderViewProps {
  paragraphs: Paragraph[]
  dictionary: Dictionary
  savedForms: ReadonlySet<string>
  pinyinMode: PinyinMode
  onPinyinModeChange: (mode: PinyinMode) => void
  onToggleSaved: (word: string, sentence: string) => void
  onEdit: () => void
}

export default function ReaderView({
  paragraphs,
  dictionary,
  savedForms,
  pinyinMode,
  onPinyinModeChange,
  onToggleSaved,
  onEdit,
}: ReaderViewProps) {
  const [selected, setSelected] = useState<Position | null>(null)
  const textRef = useRef<HTMLElement>(null)
  const panelRef = useRef<HTMLElement>(null)

  const wordPositions = useMemo(
    () =>
      paragraphs.flatMap((paragraph, p) =>
        paragraph.tokens.flatMap((token, t) => (token.isWord ? [{ paragraph: p, token: t }] : [])),
      ),
    [paragraphs],
  )

  const paragraph = selected ? paragraphs[selected.paragraph] : undefined
  const token = selected ? paragraph?.tokens[selected.token] : undefined

  // One click handler for the whole text instead of one per word.
  const handleTextClick = (event: MouseEvent<HTMLElement>) => {
    if (!(event.target instanceof Element)) return
    if (window.getSelection()?.isCollapsed === false) return
    const word = event.target.closest<HTMLElement>('[data-token]')
    if (!word) return
    const position = { paragraph: Number(word.dataset.paragraph), token: Number(word.dataset.token) }
    setSelected((current) =>
      current?.paragraph === position.paragraph && current.token === position.token ? null : position,
    )
  }

  useEffect(() => {
    if (!selected) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelected(null)
        return
      }
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      const index = wordPositions.findIndex(
        (position) => position.paragraph === selected.paragraph && position.token === selected.token,
      )
      const next = wordPositions[index + (event.key === 'ArrowRight' ? 1 : -1)]
      if (next) {
        event.preventDefault()
        setSelected(next)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [selected, wordPositions])

  // Keep the selected word visible above the panel, which is pinned to the bottom of the screen.
  useLayoutEffect(() => {
    if (!selected) return
    const root = document.documentElement
    root.style.scrollPaddingBottom = `${(panelRef.current?.offsetHeight ?? 0) + 16}px`
    textRef.current
      ?.querySelector(`[data-paragraph="${selected.paragraph}"][data-token="${selected.token}"]`)
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    return () => {
      root.style.scrollPaddingBottom = ''
    }
  }, [selected])

  return (
    <div>
      <div className={styles.toolbar}>
        <button type="button" className="btn" onClick={onEdit}>
          Edit text
        </button>
        <div className={styles.pinyinControl}>
          <span id="pinyin-label" className={styles.controlLabel}>
            Pinyin
          </span>
          <div className="segmented" role="group" aria-labelledby="pinyin-label">
            {PINYIN_MODES.map((mode) => (
              <button
                key={mode.value}
                type="button"
                aria-pressed={pinyinMode === mode.value}
                onClick={() => onPinyinModeChange(mode.value)}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <article
        ref={textRef}
        lang="zh"
        className={cx(styles.text, selected && styles.withPanel)}
        onClick={handleTextClick}
      >
        {paragraphs.map((item, index) => (
          <ParagraphView
            key={index}
            paragraph={item}
            index={index}
            selectedToken={selected?.paragraph === index ? selected.token : -1}
            savedForms={savedForms}
            pinyinMode={pinyinMode}
            dictionary={dictionary}
          />
        ))}
      </article>

      {paragraph && token && (
        <WordPanel
          ref={panelRef}
          word={token.text}
          entries={dictionary.lookup(token.text)}
          isSaved={savedForms.has(token.text)}
          onToggleSaved={() =>
            onToggleSaved(token.text, sentenceAround(paragraph.text, token.start, token.text.length))
          }
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  )
}

interface ParagraphViewProps {
  paragraph: Paragraph
  index: number
  selectedToken: number
  savedForms: ReadonlySet<string>
  pinyinMode: PinyinMode
  dictionary: Dictionary
}

// Memoized so that selecting a word re-renders only the paragraphs whose selection changed.
const ParagraphView = memo(function ParagraphView({
  paragraph,
  index,
  selectedToken,
  savedForms,
  pinyinMode,
  dictionary,
}: ParagraphViewProps) {
  return (
    <p>
      {paragraph.tokens.map((token, t) => {
        if (!token.isWord) return <Fragment key={t}>{token.text}</Fragment>
        const isSaved = savedForms.has(token.text)
        const showPinyin = pinyinMode === 'all' || (pinyinMode === 'saved' && isSaved)
        const pinyin = showPinyin ? dictionary.lookup(token.text)[0]?.pinyin : undefined
        return (
          <span
            key={t}
            data-paragraph={index}
            data-token={t}
            className={cx(styles.word, isSaved && styles.saved, t === selectedToken && styles.selected)}
          >
            {pinyin ? <Annotated word={token.text} pinyin={pinyin} /> : token.text}
          </span>
        )
      })}
    </p>
  )
})

function Annotated({ word, pinyin }: { word: string; pinyin: string }) {
  const characters = Array.from(word)
  const syllables = toToneMarks(pinyin).split(' ')
  if (characters.length !== syllables.length) {
    return (
      <ruby>
        {word}
        <rt>{syllables.join(' ')}</rt>
      </ruby>
    )
  }
  return (
    <ruby>
      {characters.map((character, k) => (
        <Fragment key={k}>
          {character}
          <rt>{syllables[k]}</rt>
        </Fragment>
      ))}
    </ruby>
  )
}
