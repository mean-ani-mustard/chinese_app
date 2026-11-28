export async function fetchJson<T>(file: string): Promise<T> {
  const response = await fetch(`${import.meta.env.BASE_URL}${file}`)
  if (!response.ok) throw new Error(`Couldn't load ${file} (HTTP ${response.status}).`)
  return (await response.json()) as T
}
