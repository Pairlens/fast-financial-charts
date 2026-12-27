import { provideClientHydration } from '@angular/platform-browser'
import type { ApplicationConfig } from '@angular/core'

export const config: ApplicationConfig = {
  providers: [provideClientHydration()],
}
