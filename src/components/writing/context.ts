import { createContext, useContext } from 'react'

// Opens the "how to write it" window for a character. App provides it.
export const ShowCharacterContext = createContext<(character: string) => void>(() => {})

export const useShowCharacter = () => useContext(ShowCharacterContext)
