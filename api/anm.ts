// Vercel function: the ANM's actions on the register. The logic lives in server/registryRoutes.ts.
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { GeminiEnv } from '../server/gemini.ts'
import { serveApi } from '../server/nodeAdapter.ts'

export const config = { api: { bodyParser: false } }

export default function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  return serveApi(req, res, process.env as GeminiEnv)
}
