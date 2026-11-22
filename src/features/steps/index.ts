import type { FeatureModule } from '@/app/feature'
import { isNative } from '@/core/platform'
import { StepsWidget } from './StepsWidget'
import { stepsCardOffered } from './steps.logic'

export const module: FeatureModule = {
  id: 'steps',
  routes: [],
  todayWidgets: [
    {
      id: 'steps-today',
      order: 32,
      size: 'sm',
      when: (s) => stepsCardOffered(s, isNative()),
      Component: StepsWidget,
    },
  ],
}
