import { useEffect, useRef, useState } from 'react'
import type HanziWriter from 'hanzi-writer'
import { useI18n } from '../../i18n/context.ts'
import { cx } from '../../lib/classNames.ts'
import type { CharacterStrokes } from '../../lib/strokes.ts'
import styles from './Writing.module.css'

const SIZE = 240

type Mode = 'watch' | 'trace' | 'memory'

const themeColor = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

// The big square: watch the character being written, trace it, or write it from memory.
export default function StrokeStage({ character, strokes }: { character: string; strokes: CharacterStrokes }) {
  const { t } = useI18n()
  const stageRef = useRef<HTMLDivElement>(null)
  const writerRef = useRef<HanziWriter | null>(null)
  const [ready, setReady] = useState(false)
  const [mode, setMode] = useState<Mode>('watch')
  const [mistakes, setMistakes] = useState<number | null>(null)

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    let active = true
    // The drawing library loads the first time a character is opened.
    import('hanzi-writer').then(
      ({ default: Writer }) => {
        if (!active) return
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches
        const writer = Writer.create(stage, character, {
          width: SIZE,
          height: SIZE,
          padding: 14,
          showCharacter: still,
          showOutline: true,
          strokeColor: themeColor('--text'),
          outlineColor: themeColor('--border'),
          highlightColor: themeColor('--gold'),
          drawingColor: themeColor('--primary'),
          drawingWidth: 24,
          delayBetweenStrokes: 350,
          charDataLoader: (_character, onLoad) => onLoad(strokes),
        })
        writerRef.current = writer
        setReady(true)
        if (!still) void writer.animateCharacter()
      },
      () => {},
    )
    return () => {
      active = false
      writerRef.current?.cancelQuiz()
      writerRef.current = null
      stage.replaceChildren()
    }
  }, [character, strokes])

  const watch = () => {
    const writer = writerRef.current
    if (!writer) return
    setMode('watch')
    setMistakes(null)
    writer.cancelQuiz()
    void writer.showOutline({ duration: 0 })
    void writer.animateCharacter()
  }

  const write = (next: 'trace' | 'memory') => {
    const writer = writerRef.current
    if (!writer) return
    setMode(next)
    setMistakes(null)
    writer.cancelQuiz()
    void (next === 'trace' ? writer.showOutline({ duration: 0 }) : writer.hideOutline({ duration: 0 }))
    void writer.quiz({
      showHintAfterMisses: next === 'trace' ? 1 : 2,
      onComplete: ({ totalMistakes }) => setMistakes(totalMistakes),
    })
  }

  const drawing = mode !== 'watch' && mistakes === null
  const status =
    mistakes !== null
      ? mistakes === 0
        ? t('writing.allRight')
        : t('writing.mistakes', { count: mistakes })
      : mode === 'trace'
        ? t('writing.traceHint')
        : mode === 'memory'
          ? t('writing.memoryHint')
          : ''

  return (
    <div className={cx(styles.stageWrap, mode === 'memory' && drawing && styles.recalling)}>
      <div
        ref={stageRef}
        className={cx(styles.stage, drawing && styles.stageDrawing)}
        style={{ width: SIZE, height: SIZE }}
        role="img"
        aria-label={t('writing.stageLabel', { character })}
      />
      <div className={styles.stageActions}>
        <button type="button" className="btn btn-small" disabled={!ready} onClick={watch}>
          {t('writing.watch')}
        </button>
        <button
          type="button"
          className={cx('btn btn-small', mode === 'trace' && 'btn-saved')}
          disabled={!ready}
          onClick={() => write('trace')}
        >
          {t('writing.trace')}
        </button>
        <button
          type="button"
          className={cx('btn btn-small', mode === 'memory' && 'btn-saved')}
          disabled={!ready}
          onClick={() => write('memory')}
        >
          {t('writing.memory')}
        </button>
      </div>
      <p className={styles.stageStatus} role="status">
        {status}
      </p>
    </div>
  )
}
