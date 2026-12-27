import { IndicatorDesk } from './indicator-desk'
import type { WorkerProtocolRequest, WorkerProtocolResponse } from './protocol'

const desk = new IndicatorDesk()

self.onmessage = (event: MessageEvent<WorkerProtocolRequest>) => {
  if (event.data?.type !== 'compute') return

  desk.handle(event.data, (answers) => {
    const response: WorkerProtocolResponse = { type: 'result', answers }
    self.postMessage(response)
  })
}

export {}
