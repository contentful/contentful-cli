import {
  fieldChange,
  fieldIndex,
  getChangeKey,
  getFieldIdForIndex,
  getLastIndexFromPath,
  getNestedPropertyNames,
  isNestedMoveOperation
} from '../../../../lib/utils/merge/utils'
import type { Operation } from '../../../../lib/utils/merge/types'
import type { ContentTypeProps } from 'contentful-management'

const model = [
  { sys: { id: 'blog' }, fields: [{ id: 'title' }, { id: 'body' }] }
] as unknown as ContentTypeProps[]

const op = (path: string, kind = 'replace') =>
  ({ op: kind, path, value: 1 } as unknown as Operation)

test('getChangeKey returns the last path segment', () => {
  expect(getChangeKey(op('/fields/0/name'))).toBe('name')
})

test('getFieldIdForIndex finds the field or reports unknown', () => {
  expect(getFieldIdForIndex(model, 'blog', 1)).toBe('body')
  expect(getFieldIdForIndex(model, 'blog', 2)).toBe('unknown')
  expect(getFieldIdForIndex(model, 'missing', 0)).toBe('unknown')
})

test('fieldIndex parses field paths and rejects others', () => {
  expect(fieldIndex('/fields/3/name')).toBe(3)
  expect(fieldIndex('/name')).toBe(-1)
})

test('fieldChange returns the changed field property', () => {
  expect(fieldChange(op('/fields/3/required'))).toBe('required')
  expect(fieldChange(op('/displayField'))).toBe('')
})

test('isNestedMoveOperation only matches deep moves', () => {
  expect(isNestedMoveOperation(op('/fields/0/items', 'move'))).toBe(true)
  expect(isNestedMoveOperation(op('/fields/0', 'move'))).toBe(false)
  expect(isNestedMoveOperation(op('/fields/0/items', 'replace'))).toBe(false)
})

test('getLastIndexFromPath parses the trailing index', () => {
  expect(getLastIndexFromPath('/fields/4')).toBe(4)
  expect(getLastIndexFromPath('/fields/4/name')).toBe(-1)
})

test('getNestedPropertyNames drops fields and indices', () => {
  expect(getNestedPropertyNames(op('/fields/0/validations/1/size'))).toEqual([
    'validations',
    'size'
  ])
})
