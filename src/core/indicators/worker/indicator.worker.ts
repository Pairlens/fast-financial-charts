import { IndicatorDesks } from './indicator-desk'
import type { WorkerProtocolRequest } from './protocol'

const desks = new IndicatorDesks()

self.onmessage = (event: MessageEvent<WorkerProtocolRequest>) => {
  desks.handle(event.data, (response) => self.postMessage(response))
}

export {}
