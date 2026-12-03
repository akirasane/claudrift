import { describe, expect, it } from 'vitest'
import { countTasks } from './format'

describe('countTasks', () => {
  it('names agents and background shells separately', () => {
    expect(countTasks([{}])).toBe('1 agent')
    expect(countTasks([{ taskType: 'local_agent' }, {}])).toBe('2 agents')
    expect(countTasks([{ taskType: 'local_bash' }])).toBe('1 shell')
    expect(countTasks([{ taskType: 'local_agent' }, { taskType: 'local_bash' }, { taskType: 'local_bash' }])).toBe(
      '1 agent · 2 shells'
    )
  })
})
