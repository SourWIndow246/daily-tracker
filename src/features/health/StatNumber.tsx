import { CountUp } from '@/ui/CountUp'

/** Stat number that counts up to its value (Stat only ticks whole numbers). */
export function StatNumber({
  value,
  decimals = 0,
  suffix = '',
  format,
}: {
  value: number
  decimals?: number
  suffix?: string
  format?: (n: number) => string
}) {
  return <CountUp value={value} format={format ?? ((n) => `${n.toFixed(decimals)}${suffix}`)} />
}
