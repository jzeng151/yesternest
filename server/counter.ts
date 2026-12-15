import { createHmac } from 'node:crypto'

// https://github.com/nerdconf/shipmas-starter/tree/main/ai-system#linq-imessage-agent-nodejs-20-server-side-hmac
export async function countSender(
  sender: string,
  env: NodeJS.ProcessEnv = process.env,
  request = fetch,
) {
  const { MS_INGEST_KEY: key, MS_PROJECT_ID: project } = env
  if (env.NODE_ENV !== 'production' || !key || !project || !sender) return
  const digest = createHmac('sha256', key).update(`${project}:linq:${sender}`).digest('hex')
  try {
    const response = await request('https://app.merryshipmas.com/api/v1/public/users', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
      headers: { 'Content-Type': 'application/json', 'X-MS-Ingest-Key': key },
      body: JSON.stringify({
        project_id: project,
        channel: 'linq',
        hashed_person_id: `u_${digest.slice(0, 24)}`,
      }),
    })
    return response.ok
  } catch {
    return false
  }
}

// Pin the reviewed script: the journal shares this origin and stores local photos.
export function counterTag(project?: string) {
  if (!project || !/^[a-zA-Z0-9_-]{1,128}$/.test(project)) return ''
  return `<script defer src="https://app.merryshipmas.com/u.js" data-project="${project}" crossorigin="anonymous" integrity="sha384-oNxRwlRNucAnVTL9aDOnvBfc3nz0PPPtapGZLMtsKp0WimGNUDwZcYwqQbtUDAsG"></script>`
}
