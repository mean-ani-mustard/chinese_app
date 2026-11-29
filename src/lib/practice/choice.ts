import { shuffle, type Random } from './random.ts'
import type { ChoiceOption, ChoiceQuestion, ComparisonRow } from './types.ts'

export interface ChoiceItem {
  option: ChoiceOption
  row: ComparisonRow
}

type ChoiceDetails = Pick<ChoiceQuestion, 'kind' | 'label' | 'instruction' | 'target' | 'prompt' | 'note'>

// Shuffles the options and keeps the comparison table in the same order as the buttons.
export function makeChoice(
  details: ChoiceDetails,
  correct: ChoiceItem,
  wrong: ChoiceItem[],
  random: Random,
): ChoiceQuestion {
  const items = shuffle([correct, ...wrong], random)
  return {
    ...details,
    type: 'choice',
    id: '',
    options: items.map((item) => item.option),
    answer: items.indexOf(correct),
    comparison: items.map((item) => item.row),
  }
}
