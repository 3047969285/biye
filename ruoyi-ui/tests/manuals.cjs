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

test('新引用保留句子范围，历史引用仍能读取', () => {
  const range = link.replace('|12|', '|12:4:9|')
  assert.deepEqual(references(range), [{ id, seq: '12', start: 4, end: 9, label: '《运维手册.pdf》第3页' }])
  assert.equal(withoutRefs('回答\n依据 ' + range), '回答')
})

test('只高亮命中的原文行并保留旧页和表格的文字回退', () => {
  const { highlights } = require('../src/views/ai/chat/citations')
  const page = {
    body: '低压套管\n高压套管', content: '封面\n低压套管\n高压套管', offset: 3,
    boxes: [['低压套管', 0, 0.1, 0.3, 0.04], ['高压套管', 0.2, 0.8, 0.5, 0.04]]
  }
  const picked = highlights(page, { start: 5, end: 9 })
  assert.equal(picked.excerpt, '高压套管')
  assert.deepEqual(picked.boxes, [{ left: '20%', top: '80%', width: '50%', height: '4%' }])
  assert.equal(picked.before, '封面\n低压套管\n')
  assert.equal(highlights({ ...page, boxes: [] }, {}).excerpt, page.body)
})

test('回答中的周期在相邻句时，优先定位到包含答案的句子', () => {
  const { highlights } = require('../src/views/ai/chat/citations')
  const body = '高压套管巡检周期见下表。每六个月检查一次。'
  const found = highlights({ body, content: body }, { start: 0, end: 12 }, '每六个月检查一次。')
  assert.equal(found.excerpt, '每六个月检查一次。')
})
