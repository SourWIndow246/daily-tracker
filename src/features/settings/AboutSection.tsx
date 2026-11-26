import { isNative } from '@/core/platform'
import { Button } from '@/ui/Button'
import { Card, CardHeader } from '@/ui/Card'
import { useInstallPrompt } from './useInstallPrompt'

// Kept in step with package.json by hand until the build exposes it (see the report's requests).
const APP_VERSION = '0.1.0'

/** Install help plus version information. */
export function AboutSection() {
  const { canInstall, installed, showIosHint, install } = useInstallPrompt()
  const native = isNative()
  return (
    <Card>
      <CardHeader title="Install and about" />
      <div className="flex flex-col gap-3">
        {native && <p className="text-ink-muted">You are using the Daily Tracker Android app.</p>}
        {native && (
          <p className="text-ink-muted">
            Home-screen widgets: touch and hold your home screen, tap Widgets and pick Daily. The
            Daily widget lets you choose what it shows and in what order, and you can resize every
            widget. On Android 12 and newer, touch and hold a placed Daily widget to change its
            sections later.
          </p>
        )}
        {!native && installed && (
          <p className="text-ink-muted">Daily Tracker is installed on this device.</p>
        )}
        {!native && canInstall && (
          <div className="flex flex-col items-start gap-2">
            <p className="text-ink-muted">
              Add it to your home screen to open it like any other app.
            </p>
            <Button onClick={() => void install()}>Install app</Button>
          </div>
        )}
        {!native && showIosHint && (
          <p className="text-ink-muted">
            To install on iPhone or iPad, tap Share, then Add to Home Screen.
          </p>
        )}
        <p className="text-sm text-ink-muted">
          Daily Tracker version <span className="tabular">{APP_VERSION}</span>. Your data is stored
          on this device and only leaves it if you turn on sync. The project README explains how
          everything works.
        </p>
      </div>
    </Card>
  )
}
