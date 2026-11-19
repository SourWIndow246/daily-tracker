import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { module } from './index'

function Where() {
  const loc = useLocation()
  return <output aria-label="location">{loc.pathname + loc.search}</output>
}

describe('/health route', () => {
  it('redirects to the Mood view of Trends', () => {
    const route = module.routes[0]
    if (!route) throw new Error('missing /health route')
    render(
      <MemoryRouter initialEntries={['/health']}>
        <Routes>
          <Route path={route.path} element={route.element} />
          <Route path="/insights" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByLabelText('location')).toHaveTextContent('/insights?view=mood')
  })
})
