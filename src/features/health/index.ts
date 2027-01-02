import { createElement } from 'react'
import { Navigate } from 'react-router'
import { BedSingle, Droplets, Dumbbell, HeartPulse, CloudSun } from 'lucide-react'
import type { FeatureModule } from '@/app/feature'
import { MoodQuickAdd } from './MoodQuickAdd'
import { MoodWidget } from './MoodWidget'
import { NapQuickAdd } from './NapQuickAdd'
import { SleepWidget } from './SleepWidget'
import { WaterWidget } from './WaterWidget'
import { WorkoutQuickAdd } from './WorkoutQuickAdd'
import { quickAddWater } from './water.actions'

export const module: FeatureModule = {
  id: 'health',
  routes: [
    {
      // Health charts now live in Trends; old links and bookmarks land on the Mood view.
      path: '/health',
      element: createElement(Navigate, { to: '/insights?view=mood', replace: true }),
    },
  ],
  nav: { label: 'Health', icon: HeartPulse, path: '/health', order: 7, mobileTab: false },
  todayWidgets: [
    { id: 'health-mood', order: 5, size: 'md', Component: MoodWidget },
    { id: 'health-sleep', order: 30, size: 'sm', Component: SleepWidget },
    { id: 'health-water', order: 14, size: 'sm', Component: WaterWidget },
  ],
  quickAdd: [
    { id: 'health-water', label: 'Water +1', icon: Droplets, run: quickAddWater },
    { id: 'health-mood', label: 'Log mood', icon: CloudSun, Component: MoodQuickAdd },
    { id: 'health-workout', label: 'Log workout', icon: Dumbbell, Component: WorkoutQuickAdd },
    { id: 'health-nap', label: 'Log nap', icon: BedSingle, Component: NapQuickAdd },
  ],
}
