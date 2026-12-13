/** What to tell her for each way speech can fail (shared by the chat and the ANM's rating box). */
import type { PromptKey } from '../data/prompts'
import type { SpeechErrorKind } from './stt'

export const ERROR_NOTICE: Record<SpeechErrorKind, PromptKey> = {
  permission: 'ui.permission',
  'no-mic': 'ui.noMic',
  network: 'ui.network',
  server: 'ui.serverDown',
  service: 'ui.serviceError',
  busy: 'ui.busy',
  other: 'ui.speechError',
}
