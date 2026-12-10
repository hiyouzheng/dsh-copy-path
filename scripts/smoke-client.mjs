/**
 * 冒烟测试：不依赖浏览器，用 vm 里的一套假宿主跑一遍 client.js。
 *
 * 验证六件事：
 * 1. 模块 id 是包名，factory(require) 只取 `react`，返回 `{ inject: ['slots'], apply }`；
 * 2. apply 把按钮注入并注册到三个 file-actions slot，id 都是 `copy-path`；
 * 3. 文档预览头部（槽 owner 直接传 `absolutePath`）复制的是这个绝对路径；
 * 4. 交付文件卡片：从预览按钮 title 读出绝对路径；
 * 5. 改动对比页：从文件选择按钮 title 读出绝对路径；
 * 6. 读不到路径时只把按钮标成 error，不写剪贴板、不抛异常。
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createContext, runInContext } from 'node:vm'

const here = dirname(fileURLToPath(import.meta.url))
const source = readFileSync(join(here, '..', 'client.js'), 'utf8')

let failures = 0
function check(label, actual, expected) {
  const ok = actual === expected
  if (!ok) failures += 1
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${ok ? '' : ` —— 期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`}`)
}

function createFakeReact() {
  return {
    createElement(type, props, ...children) {
      return { type, props: { ...(props ?? {}), children } }
    },
    useState(initial) {
      return [initial, () => {}]
    },
    useRef(initial) {
      return { current: initial }
    },
    useEffect() {},
  }
}

/** 一个只实现本插件用到的方法的假 DOM 元素。 */
function fakeElement({ attrs = {}, closest = {}, query = {} } = {}) {
  return {
    getAttribute(name) {
      return Object.hasOwn(attrs, name) ? attrs[name] : null
    },
    closest(selector) {
      return Object.hasOwn(closest, selector) ? closest[selector] : null
    },
    querySelector(selector) {
      return Object.hasOwn(query, selector) ? query[selector] : null
    },
  }
}

const written = []
const sandbox = {
  console,
  setTimeout,
  clearTimeout,
  navigator: {
    language: 'zh-CN',
    clipboard: {
      writeText(value) {
        written.push(value)
        return Promise.resolve()
      },
    },
  },
  document: {
    head: { appendChild() {} },
    body: { appendChild() {}, removeChild() {} },
    querySelector() {
      return null
    },
    createElement() {
      return { dataset: {}, style: {}, setAttribute() {}, select() {} }
    },
  },
}
sandbox.window = sandbox
sandbox.window.__ModuleLoader__ = {
  load(definition) {
    sandbox.loaded = definition
  },
}

runInContext(source, createContext(sandbox))

const loaded = sandbox.loaded
check('模块 id 等于包名', loaded?.id, 'dsh-copy-path')

const plugin = loaded.factory((specifier) => {
  if (specifier === 'react') return createFakeReact()
  throw new Error(`unexpected require: ${specifier}`)
})

check('inject 只要 slots', Array.isArray(plugin.inject) && plugin.inject.join(','), 'slots')

// 记录注入的 slot 与注册项。
const injected = []
const registered = []
plugin.apply({
  slots: {
    inject(name, callback) {
      injected.push(name)
      // 真实 API 在这里执行回调，注册函数随之跑一次。
      callback()
    },
    register(options, component) {
      registered.push({ name: options.name, id: options.id, component })
      return component
    },
  },
})

const EXPECTED_SLOTS = [
  'sidebar.right.tab.document.actions',
  'deliverables.file.actions',
  'deliverables.review.file.actions',
]

check('注入三个动作槽', injected.join(','), EXPECTED_SLOTS.join(','))
check('注册项数量', registered.length, 3)
check('注册 id 统一为 copy-path', registered.every((entry) => entry.id === 'copy-path'), true)
check('注册名与注入名一致', registered.map((entry) => entry.name).join(','), EXPECTED_SLOTS.join(','))

const component = registered[0].component

/** 走一遍组件渲染，取出按钮上的 onClick。 */
function clickWith(props, origin) {
  const tree = component(props)
  const button = tree.props
  check('按钮上是复制工具提示', typeof button.title, 'string')
  button.onClick({
    currentTarget: origin ?? null,
    preventDefault() {},
    stopPropagation() {},
  })
}

// 场景一：文档预览头部，槽 owner 直接传 absolutePath。
written.length = 0
clickWith({ absolutePath: 'D:\\AITools\\sdh\\dsh-copy-path\\README.md' })
await new Promise((resolve) => setTimeout(resolve, 0))
check('预览头部复制 props 里的绝对路径', written[0], 'D:\\AITools\\sdh\\dsh-copy-path\\README.md')

// 场景二：交付文件卡片。绝对路径在预览按钮的 title 上。
const cardOrigin = fakeElement({
  closest: {
    '[data-presented-file]': fakeElement({
      query: {
        'button[class*="cardPreview"]': fakeElement({ attrs: { title: 'D:\\交付\\月报.xlsx' } }),
      },
    }),
  },
})

written.length = 0
clickWith({}, cardOrigin)
await new Promise((resolve) => setTimeout(resolve, 0))
check('交付卡片复制绝对路径', written[0], 'D:\\交付\\月报.xlsx')

// 场景三：改动对比页。绝对路径在文件选择按钮的 title 上。
const reviewOrigin = fakeElement({
  closest: {
    '[data-changes-review]': fakeElement({
      query: {
        '[data-review-file]': fakeElement({ attrs: { title: 'D:\\repo\\src\\a.ts', 'data-review-file': 'src/a.ts' } }),
      },
    }),
  },
})

written.length = 0
clickWith({}, reviewOrigin)
await new Promise((resolve) => setTimeout(resolve, 0))
check('对比页复制绝对路径', written[0], 'D:\\repo\\src\\a.ts')

// 场景四：结构对不上（比如宿主改版）时不写剪贴板、不抛异常。
written.length = 0
let threw = null
try {
  clickWith({}, fakeElement())
} catch (error) {
  threw = error
}
await new Promise((resolve) => setTimeout(resolve, 0))
check('找不到路径时不抛异常', threw, null)
check('找不到路径时不写剪贴板', written.length, 0)

if (failures > 0) {
  console.error(`\n${failures} 项失败`)
  process.exitCode = 1
} else {
  console.log('\n全部通过')
}
