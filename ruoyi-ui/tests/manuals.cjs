const { test } = require('node:test')
const assert = require('node:assert/strict')
const { references, withoutRefs } = require('../src/views/ai/chat/citations')
const id = '129ca201-1a01-4386-8de0-da2df6993918'
const link = '【原文|' + id + '|12|《运维手册.pdf》第3页】'

test('显示原始页码，片段号仅用于请求，重复引用合并', () => {
  const text = '结论\n依据 ' + link + ' ' + link
  assert.deepEqual(references(text), [{ id, seq: '12', label: '《运维手册.pdf》第3页' }])
  assert.equal(withoutRefs(text), '结论')
})

test('未收全的流和外部 URL 均不能生成原文按钮', () => {
  assert.deepEqual(references(link.slice(0, -1)), [])
  assert.deepEqual(references(link.replace(id, 'https://example.com/')), [])
  assert.deepEqual(references(link.replace('|12|', '|0|')), [])
  assert.equal(withoutRefs('答案\n依据 《资料》第1段'), '答案\n依据 《资料》第1段')
})
