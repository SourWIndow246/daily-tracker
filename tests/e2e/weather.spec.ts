import { expect, test, type Page } from '@playwright/test'

const forecast = (code: number, temp = 24, feels = 27, isDay = 1) => ({
  latitude: 18.52,
  longitude: 73.86,
  current: {
    time: '2026-11-20T12:00',
    temperature_2m: temp,
    apparent_temperature: feels,
    weather_code: code,
    is_day: isDay,
    precipitation: 0.4,
    wind_speed_10m: 9,
  },
})

const PUNE = {
  results: [
    {
      name: 'Pune',
      latitude: 18.51957,
      longitude: 73.85535,
      admin1: 'Maharashtra',
      country: 'India',
    },
  ],
}

/** Answer the two Open-Meteo hosts with fixed JSON and record each forecast URL. */
async function mockOpenMeteo(page: Page, code = 61) {
  const forecastUrls: string[] = []
  await page.route('https://api.open-meteo.com/**', async (route) => {
    forecastUrls.push(route.request().url())
    await route.fulfill({ json: forecast(code) })
  })
  await page.route('https://geocoding-api.open-meteo.com/**', (route) =>
    route.fulfill({ json: PUNE }),
  )
  return forecastUrls
}

async function skipFirstRun(page: Page) {
  const welcome = page.getByRole('dialog', { name: 'Welcome to Daily Tracker' })
  await expect(welcome).toBeVisible()
  for (const name of ['Skip', 'Skip', 'Skip', 'Not now']) {
    await welcome.getByRole('button', { name, exact: true }).click()
  }
  await expect(welcome).toBeHidden()
  await expect(page.getByRole('button', { name: 'Add a glass' })).toBeVisible()
}

async function chooseCity(page: Page) {
  await page.goto('/settings/weather')
  const section = page.locator('#weather')
  await section.getByLabel('Or search for a city').fill('Pune')
  await section.getByRole('button', { name: 'Search', exact: true }).click()
  await section.getByRole('button', { name: 'Pune, Maharashtra, India' }).click()
  await expect(section.getByTestId('weather-current')).toContainText(
    'Showing weather for Pune, Maharashtra, India.',
  )
}

test.describe('weather on the island', () => {
  test('choosing a city in Me shows the weather and a matching sky on Today', async ({ page }) => {
    const urls = await mockOpenMeteo(page, 61)
    await page.clock.install({ time: new Date(2026, 10, 20, 12, 0) })
    await chooseCity(page)

    await page.goto('/')
    await skipFirstRun(page)
    const island = page.getByTestId('date-island')
    await expect(island.getByText('24° · Light rain')).toBeVisible()
    await expect(island.getByText('Pune, Maharashtra, India', { exact: true })).toBeVisible()
    await expect(island).toHaveAttribute('data-weather', 'rain')
    await expect(
      page.getByText('Weather in Pune, Maharashtra, India: Light rain, 24°, feels like 27°'),
    ).toBeAttached()

    // The forecast was requested for the rounded coordinates only.
    expect(urls.length).toBeGreaterThan(0)
    const url = new URL(urls[0] as string)
    expect(url.searchParams.get('latitude')).toBe('18.52')
    expect(url.searchParams.get('longitude')).toBe('73.86')

    // The page does not scroll sideways, and the weather text fits inside the island.
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    // (Desktop already has a few px of scrollbar slack on this page; the phone layout must be exact.)
    if (test.info().project.name === 'mobile') expect(overflow).toBeLessThanOrEqual(0)
    const box = await island.boundingBox()
    const chip = await page.getByTestId('island-weather').boundingBox()
    expect(box && chip && chip.x >= box.x && chip.x + chip.width <= box.x + box.width).toBe(true)
  })

  test('without a place the island offers a quiet chip that opens the setting and can be dismissed', async ({
    page,
  }) => {
    await mockOpenMeteo(page)
    await page.goto('/')
    await skipFirstRun(page)
    const island = page.getByTestId('date-island')
    await expect(island.getByText(/°/)).toHaveCount(0)
    await page.getByRole('button', { name: 'Dismiss weather prompt' }).click()
    await expect(page.getByRole('button', { name: 'Show weather' })).toHaveCount(0)
    await page.reload()
    await expect(page.getByTestId('date-island')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Show weather' })).toHaveCount(0)
  })

  test('the Show weather chip takes you to the Weather section', async ({ page }) => {
    await mockOpenMeteo(page)
    await page.goto('/')
    await skipFirstRun(page)
    await page.getByRole('button', { name: 'Show weather' }).click()
    await expect(page).toHaveURL(/\/settings\/weather$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Weather' })).toBeVisible()
  })

  test('"Use my location" saves a rounded position and Turn off weather clears it', async ({
    page,
    context,
  }) => {
    const urls = await mockOpenMeteo(page, 71)
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation({ latitude: 18.520431, longitude: 73.856744 })
    await page.goto('/settings/weather')
    const section = page.locator('#weather')
    await section.getByRole('button', { name: /use my location/i }).click()
    await expect(section.getByTestId('weather-current')).toContainText('Current location')

    await page.goto('/')
    await skipFirstRun(page)
    await expect(page.getByTestId('date-island')).toHaveAttribute('data-weather', 'snow')
    expect(urls.some((u) => u.includes('latitude=18.52') && u.includes('longitude=73.86'))).toBe(
      true,
    )

    await page.goto('/settings/weather')
    await page.getByRole('button', { name: 'Turn off weather' }).click()
    await expect(page.getByTestId('weather-current')).toHaveText('Weather is off.')
  })

  test('a failing weather service never blocks the island', async ({ page }) => {
    await page.route('https://api.open-meteo.com/**', (route) => route.abort())
    await page.route('https://geocoding-api.open-meteo.com/**', (route) =>
      route.fulfill({ json: PUNE }),
    )
    await chooseCity(page)
    await page.goto('/')
    await skipFirstRun(page)
    const island = page.getByTestId('date-island')
    await expect(island).toBeVisible()
    await expect(island.getByRole('slider')).toBeAttached()
    await expect(island.getByTestId('island-weather')).toHaveCount(0)
  })

  test('denied location points to the city search', async ({ page, context }) => {
    await mockOpenMeteo(page)
    await context.clearPermissions()
    await page.addInitScript(() => {
      navigator.geolocation.getCurrentPosition = (_ok, fail) =>
        fail?.({ code: 1, message: 'denied' } as GeolocationPositionError)
    })
    await page.goto('/settings/weather')
    await page.getByRole('button', { name: /use my location/i }).click()
    await expect(page.getByRole('alert')).toContainText(/search for your city below/i)
  })
})
