import { describe, expect, it } from 'vitest'
import { partialEditInput } from './live-edit'

describe('partialEditInput', () => {
  it('reads a cut-off JSON string', () => {
    const json = String.raw`{"file_path":"a.ts","old_string":"a\nb","new_string":"c` + '\\'
    expect(partialEditInput('Edit', json)).toEqual({ file_path: 'a.ts', old_string: 'a\nb', new_string: 'c' })
    expect(partialEditInput('Write', '{"file_path":"a')).toBeUndefined()
  })
})
