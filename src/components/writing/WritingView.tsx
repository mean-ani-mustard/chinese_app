import { useMemo, useState } from 'react'
import Characters from './Characters.tsx'
import { useShowCharacter } from './context.ts'
import { StrokeFigure, StrokeSteps } from './StrokeFigure.tsx'
import { useStrokes } from '../../hooks/useStrokes.ts'
import { useI18n } from '../../i18n/context.ts'
import { hanCharacters } from '../../lib/strokes.ts'
import { BASIC_STROKES, ORDER_RULES, type BasicStroke } from '../../lib/writingLessons.ts'
import type { SavedWord } from '../../types.ts'
import styles from './Writing.module.css'

const MAX_LOOKUP = 24
const MAX_SAVED = 48

export default function WritingView({ savedWords }: { savedWords: SavedWord[] }) {
  const { t } = useI18n()
  const [input, setInput] = useState('')
  const typed = hanCharacters(input).slice(0, MAX_LOOKUP)
  const saved = useMemo(
    () => hanCharacters(savedWords.map((word) => word.word).join('')).slice(0, MAX_SAVED),
    [savedWords],
  )

  return (
    <div className={styles.page}>
      <section aria-labelledby="writing-lookup">
        <h2 id="writing-lookup" className={styles.sectionTitle}>
          {t('writing.lookupTitle')}
        </h2>
        <p className={styles.sectionText}>{t('writing.lookupText')}</p>
        <input
          className={styles.lookup}
          value={input}
          lang="zh"
          onChange={(event) => setInput(event.target.value)}
          placeholder={t('writing.lookupPlaceholder')}
          aria-label={t('writing.lookupLabel')}
          autoComplete="off"
        />
        {typed.length > 0 && (
          <p className={styles.characterRow}>
            <Characters text={typed.join('')} />
          </p>
        )}
        {input.trim() !== '' && typed.length === 0 && (
          <p className={styles.sectionText} role="status">
            {t('writing.lookupNone')}
          </p>
        )}
        {saved.length > 0 && (
          <>
            <h3 className={styles.smallTitle}>{t('writing.fromSaved')}</h3>
            <p className={styles.characterRow}>
              <Characters text={saved.join('')} />
            </p>
          </>
        )}
      </section>

      <section aria-labelledby="writing-strokes">
        <h2 id="writing-strokes" className={styles.sectionTitle}>
          {t('writing.strokesTitle')}
        </h2>
        <p className={styles.sectionText}>{t('writing.strokesText')}</p>
        <ul className={styles.strokeGrid}>
          {BASIC_STROKES.map((stroke) => (
            <StrokeCard key={stroke.name} stroke={stroke} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="writing-rules">
        <h2 id="writing-rules" className={styles.sectionTitle}>
          {t('writing.rulesTitle')}
        </h2>
        <p className={styles.sectionText}>{t('writing.rulesText')}</p>
        <ol className={styles.rules}>
          {ORDER_RULES.map((rule) => (
            <li key={rule.title} className={styles.rule}>
              <h3 className={styles.ruleTitle}>{t(rule.title)}</h3>
              <p className={styles.ruleText}>{t(rule.text)}</p>
              <div className={styles.examples}>
                {rule.examples.map((character) => (
                  <Example key={character} character={character} />
                ))}
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}

function StrokeCard({ stroke }: { stroke: BasicStroke }) {
  const { t } = useI18n()
  const show = useShowCharacter()
  const state = useStrokes(stroke.example)
  return (
    <li>
      <button type="button" className={styles.strokeCard} onClick={() => show(stroke.example)}>
        <span className={styles.strokePicture}>
          {state.status === 'ready' && (
            <StrokeFigure strokes={state.strokes} highlight={stroke.stroke} rest="plain" />
          )}
        </span>
        <span>
          <span className={styles.strokeName}>
            <span lang="zh">{stroke.name}</span> <span className={styles.strokePinyin}>{stroke.pinyin}</span>
          </span>
          <span className={styles.strokeText}>{t(stroke.text)}</span>
        </span>
      </button>
    </li>
  )
}

function Example({ character }: { character: string }) {
  const { t } = useI18n()
  const show = useShowCharacter()
  const state = useStrokes(character)
  return (
    <button
      type="button"
      className={styles.example}
      aria-label={t('writing.howToWrite', { character })}
      onClick={() => show(character)}
    >
      <span className={styles.exampleCharacter} lang="zh">
        {character}
      </span>
      {state.status === 'ready' && <StrokeSteps strokes={state.strokes} />}
    </button>
  )
}
