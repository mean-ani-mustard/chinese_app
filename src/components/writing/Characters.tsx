import { Fragment } from 'react'
import { useShowCharacter } from './context.ts'
import { useI18n } from '../../i18n/context.ts'
import { isHan } from '../../lib/strokes.ts'
import styles from './Writing.module.css'

// Chinese text whose every character opens how it's written. Takes its font and size from around it.
export default function Characters({ text }: { text: string }) {
  const { t } = useI18n()
  const show = useShowCharacter()
  return (
    <span lang="zh">
      {Array.from(text).map((character, index) =>
        isHan(character) ? (
          <button
            key={index}
            type="button"
            className={styles.character}
            title={t('writing.howToWrite', { character })}
            aria-label={t('writing.howToWrite', { character })}
            onClick={() => show(character)}
          >
            {character}
          </button>
        ) : (
          <Fragment key={index}>{character}</Fragment>
        ),
      )}
    </span>
  )
}
