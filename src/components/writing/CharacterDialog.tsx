import { useEffect, useRef, useState } from 'react'
import Characters from './Characters.tsx'
import { StrokeSteps } from './StrokeFigure.tsx'
import StrokeStage from './StrokeStage.tsx'
import { useStrokes } from '../../hooks/useStrokes.ts'
import { useI18n } from '../../i18n/context.ts'
import { loadCharacters, otherParts, type CharacterData } from '../../lib/characters.ts'
import { describeEntry, partsToText, scriptOf } from '../../lib/definitions.ts'
import { distinctReadings, type Dictionary } from '../../lib/dictionary.ts'
import { toToneMarks } from '../../lib/pinyin.ts'
import styles from './Writing.module.css'

interface CharacterDialogProps {
  // Null while closed.
  character: string | null
  dictionary: Dictionary | null
  onClose: () => void
}

export default function CharacterDialog({ character, dictionary, onClose }: CharacterDialogProps) {
  const { t } = useI18n()
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (character && !dialog.open) dialog.showModal()
    if (!character && dialog.open) dialog.close()
  }, [character])

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="character-title"
      onClose={onClose}
      onClick={(event) => {
        // A click on the dimmed area outside the box closes it.
        if (event.target === dialogRef.current) onClose()
      }}
      // The page behind has its own shortcuts: arrows change the word, numbers answer a question.
      onKeyDown={(event) => event.stopPropagation()}
    >
      {character && (
        // Focusable, so a click on the drawing area keeps the keyboard inside the window.
        <div className={styles.dialogContent} tabIndex={-1}>
          <button
            type="button"
            className={`btn btn-ghost btn-icon ${styles.close}`}
            aria-label={t('common.close')}
            onClick={onClose}
          >
            ×
          </button>
          <CharacterDetails key={character} character={character} dictionary={dictionary} />
        </div>
      )}
    </dialog>
  )
}

function CharacterDetails({ character, dictionary }: { character: string; dictionary: Dictionary | null }) {
  const { t } = useI18n()
  const state = useStrokes(character)
  const [characters, setCharacters] = useState<CharacterData | null>(null)

  useEffect(() => {
    let active = true
    loadCharacters().then(
      (data) => {
        if (active) setCharacters(data)
      },
      // The parts are an extra; the strokes show without them.
      () => {},
    )
    return () => {
      active = false
    }
  }, [])

  const readings = distinctReadings(dictionary?.lookup(character) ?? [])
  const first = readings[0]
  const meaning = first
    ? describeEntry(first, scriptOf(character, first))
        .senses.slice(0, 2)
        .map((sense) => partsToText(sense.parts))
        .join('; ')
    : ''
  const info = characters?.get(character)
  const radical = info && info.radical !== character ? info.radical : ''
  const parts = info ? otherParts(info).filter((part) => part !== character) : []

  return (
    <>
      <h2 id="character-title" className={styles.dialogTitle}>
        <span className={styles.dialogCharacter} lang="zh">
          {character}
        </span>
        {readings.length > 0 && (
          <span className={styles.dialogPinyin}>{readings.map((entry) => toToneMarks(entry.pinyin)).join(' · ')}</span>
        )}
      </h2>
      {meaning && <p className={styles.dialogMeaning}>{meaning}</p>}

      {state.status === 'ready' ? (
        <>
          <StrokeStage character={character} strokes={state.strokes} />
          <h3 className={styles.stepsTitle}>{t('writing.strokeCount', { count: state.strokes.strokes.length })}</h3>
          <StrokeSteps strokes={state.strokes} />
        </>
      ) : (
        <p className={styles.dialogMeaning} role="status">
          {state.status === 'loading'
            ? t('common.loading')
            : state.status === 'missing'
              ? t('writing.noStrokes')
              : t('writing.loadFailed')}
        </p>
      )}

      {(radical || parts.length > 0) && (
        <dl className={styles.partList}>
          {radical && (
            <div>
              <dt>{t('writing.radical')}</dt>
              <dd>
                <Characters text={radical} />
              </dd>
            </div>
          )}
          {parts.length > 0 && (
            <div>
              <dt>{t('writing.parts')}</dt>
              <dd>
                <Characters text={parts.join(' ')} />
              </dd>
            </div>
          )}
        </dl>
      )}
    </>
  )
}
