import { Fragment } from 'react'
import type { DefinitionPart } from '../lib/definitions.ts'
import styles from './DefinitionText.module.css'

export default function DefinitionText({ parts }: { parts: DefinitionPart[] }) {
  return (
    <>
      {parts.map((part, k) =>
        typeof part === 'string' ? (
          <Fragment key={k}>{part}</Fragment>
        ) : (
          <span key={k} className={styles.reference}>
            {part.forms.length > 0 && (
              <span className={styles.forms} lang="zh">
                {part.forms[0]}
                {part.forms[1] && <span className={styles.alt}>{part.forms[1]}</span>}
              </span>
            )}
            {part.pinyin && <span className={styles.pinyin}>{part.pinyin}</span>}
          </span>
        ),
      )}
    </>
  )
}
