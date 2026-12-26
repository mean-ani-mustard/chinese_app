import { cx } from '../../lib/classNames.ts'
import type { CharacterStrokes } from '../../lib/strokes.ts'
import styles from './Writing.module.css'

interface StrokeFigureProps {
  strokes: CharacterStrokes
  // The stroke to pick out, from 0.
  highlight: number
  // Strokes after the highlighted one: faint, so you see where it's heading.
  rest?: 'faint' | 'plain'
}

// A still picture of a character with one stroke picked out.
export function StrokeFigure({ strokes, highlight, rest = 'faint' }: StrokeFigureProps) {
  return (
    <svg className={styles.figure} viewBox="0 0 1024 1024" aria-hidden="true">
      <g transform="translate(0, 900) scale(1, -1)">
        {strokes.strokes.map((path, index) => (
          <path
            key={index}
            d={path}
            className={cx(
              index === highlight && styles.strokeNow,
              index < highlight && styles.strokeDone,
              index > highlight && (rest === 'plain' ? styles.strokeDone : styles.strokeLater),
            )}
          />
        ))}
      </g>
    </svg>
  )
}

// One picture per stroke: what's written so far, with the new stroke picked out.
export function StrokeSteps({ strokes }: { strokes: CharacterStrokes }) {
  return (
    <span className={styles.steps}>
      {strokes.strokes.map((_, index) => (
        <span key={index} className={styles.step}>
          <StrokeFigure strokes={strokes} highlight={index} />
          <span className={styles.stepNumber}>{index + 1}</span>
        </span>
      ))}
    </span>
  )
}
