import type { FeatureModule } from '@/app/feature'

import { StepsWidget } from './StepsWidget'

export const module: FeatureModule = {
  id: 'steps',
  routes: [],
  todayWidgets: [
    {
      id: 'steps-today',
      order: 32,
      size: 'sm',
      // StepsWidget checks the day's stored row, including rows synced from a phone.
      Component: StepsWidget,
    },
  ],
}
