// Runs before every deploy (see firebase.json). Stops it if the site would be built without accounts,
// or with accounts from a different Firebase project than the one it's being deployed to.
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const envFile = fileURLToPath(new URL('../.env.production', import.meta.url))
if (existsSync(envFile)) process.loadEnvFile(envFile)

const NEEDED = ['API_KEY', 'AUTH_DOMAIN', 'PROJECT_ID', 'APP_ID'].map((name) => `VITE_FIREBASE_${name}`)
const missing = NEEDED.filter((name) => !process.env[name])
const target = process.env.GCLOUD_PROJECT
const configured = process.env.VITE_FIREBASE_PROJECT_ID

let problem = ''
if (missing.length > 0) problem = `.env.production is missing ${missing.join(', ')}. See "Putting it online" in README.md.`
else if (target && target !== configured)
  problem = `Deploying to "${target}", but .env.production connects accounts to "${configured}".`

if (problem) {
  console.error(problem)
  process.exit(1)
}
