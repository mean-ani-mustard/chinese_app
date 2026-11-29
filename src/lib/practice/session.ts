import type { PoolWord, PracticeContext } from './context.ts'
import { samePinyinQuestion, sharedCharacterQuestion, sharedPartsQuestion } from './lookalikes.ts'
import { fillGapQuestion, meaningWordQuestion, wordMeaningQuestion, wordPinyinQuestion } from './quiz.ts'
import { shuffle, type Random } from './random.ts'
import { toneQuestion } from './tones.ts'
import type { Question } from './types.ts'

type Make = (target: PoolWord, ctx: PracticeContext) => Question | null

const REVIEW_DRILLS: Make[] = [
  meaningWordQuestion,
  fillGapQuestion,
  sharedCharacterQuestion,
  wordMeaningQuestion,
  samePinyinQuestion,
  sharedPartsQuestion,
  wordPinyinQuestion,
  (target, ctx) => toneQuestion(target, ctx, { mode: 'see', pairsOnly: false, pairs: new Set() }),
]

// One question for a word due for review. `turn` rotates the drill type from word to word; if a
// drill can't be built for this word, the next one is tried.
export function reviewQuestion(target: PoolWord, ctx: PracticeContext, turn: number): Question | null {
  for (let attempt = 0; attempt < REVIEW_DRILLS.length; attempt++) {
    const question = REVIEW_DRILLS[(turn + attempt) % REVIEW_DRILLS.length](target, ctx)
    if (question) return { ...question, id: `${target.word}-${turn}` }
  }
  return null
}

export type QuestionMaker = (target: PoolWord) => Question | null

// Takes turns between the chosen question types; a word that can't make one type tries the next.
export function buildQuestions(pool: PoolWord[], makers: QuestionMaker[], count: number, random: Random): Question[] {
  const questions: Question[] = []
  let turn = 0
  for (const target of shuffle(pool, random)) {
    if (questions.length >= count) break
    for (let attempt = 0; attempt < makers.length; attempt++) {
      const question = makers[(turn + attempt) % makers.length](target)
      if (question) {
        questions.push({ ...question, id: String(questions.length) })
        turn++
        break
      }
    }
  }
  return questions
}
