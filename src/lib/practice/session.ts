import type { PoolWord } from './context.ts'
import { shuffle, type Random } from './random.ts'
import type { Question } from './types.ts'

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
