import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './Tabs'

describe('Tabs', () => {
  it('switches panels with click and arrow keys', async () => {
    render(
      <Tabs defaultValue="a">
        <TabsList aria-label="Range">
          <TabsTrigger value="a">Week</TabsTrigger>
          <TabsTrigger value="b">Month</TabsTrigger>
        </TabsList>
        <TabsContent value="a">week panel</TabsContent>
        <TabsContent value="b">month panel</TabsContent>
      </Tabs>,
    )
    expect(screen.getByText('week panel')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Month' }))
    expect(screen.getByText('month panel')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Month' })).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{ArrowLeft}')
    expect(screen.getByRole('tab', { name: 'Week' })).toHaveFocus()
  })
})
