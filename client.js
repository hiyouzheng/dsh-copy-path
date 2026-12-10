/**
 * dsh-copy-path —— 浏览器侧。
 *
 * 在三个「文件动作」槽里各放一个「复制路径」图标按钮：
 * - `sidebar.right.tab.document.actions`：右侧文件预览的头部工具栏（路径就显示在它左边），
 *   路径由槽的 owner 直接以 `absolutePath` 传入，不碰 DOM；
 * - `deliverables.file.actions`：交付文件卡片（`present` 产出的卡）；
 * - `deliverables.review.file.actions`：改动对比页的工具栏。
 * 后两个槽只拿到打开坐标、不传路径，所以从卡片自己写在 DOM 上的值取
 * （卡片的预览按钮 `title`、对比页文件选择按钮的 `title` 都是解析后的绝对路径）。
 *
 * 取不到路径就把按钮标成错误态，不弹窗、不报错；配色全部走 `--dsw-alias-*`，
 * 跟随宿主明暗主题与按钮尺寸（预览头部 28px、交付卡片内 24px）。
 */
window.__ModuleLoader__.load({
  id: 'dsh-copy-path',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** 交付文件卡片根节点（ui-deliverables 写在卡片上的标记）。 */
    const CARD = '[data-presented-file]'
    /** 改动对比页根节点。 */
    const REVIEW = '[data-changes-review]'
    /** 对比页当前文件的选择按钮，`title` 是解析后的绝对路径。 */
    const REVIEW_FILE = '[data-review-file]'
    /** 本插件的按钮标记；属性值同时是按钮状态（idle / copied / error）。 */
    const ATTR = 'data-copy-path'
    const STYLE_TAG = 'dsh-copy-path/button.css'
    const COPIED_MS = 1200

    const TEXT = {
      zh: {
        copy: '复制路径',
        copied: '已复制路径',
        failed: '没找到可复制的路径',
      },
      en: {
        copy: 'Copy path',
        copied: 'Path copied',
        failed: 'No path to copy',
      },
    }

    /** 只决定文案，不引入 locale 服务，避免和宿主词典耦合。 */
    function text() {
      const language = (typeof navigator !== 'undefined' && navigator.language) || 'en'
      return /^zh/iu.test(language) ? TEXT.zh : TEXT.en
    }

    const CSS = [
      `[${ATTR}]{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;flex:none;width:28px;height:28px;padding:6px;border:0;border-radius:var(--dsw-radius-sm,6px);background:transparent;color:var(--dsw-alias-label-secondary,currentColor);cursor:pointer;line-height:1}`,
      `[${ATTR}] svg{display:block;flex:none;width:15px;height:15px}`,
      `[${CARD}] [${ATTR}]{width:24px;height:24px;padding:4px}`,
      `[${CARD}] [${ATTR}] svg{width:14px;height:14px}`,
      `[${ATTR}]:hover{background:var(--dsw-alias-interactive-bg-hover,color-mix(in srgb,currentColor 12%,transparent));color:var(--dsw-alias-label-primary,currentColor)}`,
      `[${ATTR}]:focus-visible{outline:2px solid var(--dsw-alias-border-focus,currentColor);outline-offset:1px}`,
      `[${ATTR}=copied]{color:var(--dsw-alias-state-success-primary,currentColor)}`,
      `[${ATTR}=error]{color:var(--dsw-alias-state-error-primary,currentColor)}`,
    ].join('')

    /** 一条样式只装一次；标签属性和第一方包的注入方式保持一致。 */
    function installStyles() {
      if (typeof document === 'undefined' || document.head === void 0) return
      if (document.querySelector(`style[data-plugin-css=${JSON.stringify(STYLE_TAG)}]`) !== null) return
      const tag = document.createElement('style')
      tag.dataset.plugin = 'dsh-copy-path'
      tag.dataset.pluginCss = STYLE_TAG
      tag.textContent = CSS
      document.head.appendChild(tag)
    }

    function attribute(element, name) {
      if (element === null || element === void 0 || typeof element.getAttribute !== 'function') return null
      const value = element.getAttribute(name)
      return typeof value === 'string' && value.trim() !== '' ? value.trim() : null
    }

    /** 文档预览头部直接把 `absolutePath` 交给槽，优先用它。 */
    function pathFromProps(props) {
      if (props === null || props === void 0) return null
      const value = props.absolutePath
      return typeof value === 'string' && value.trim() !== '' ? value.trim() : null
    }

    /**
     * 从按钮所在的卡片 DOM 取路径（交付卡片、对比页这两个槽不传路径）。
     * @param element - 本插件按钮（或事件目标）。
     * @returns 绝对路径；不在已知卡片里时返回 null。
     */
    function pathFromDom(element) {
      if (element === null || element === void 0 || typeof element.closest !== 'function') return null
      const card = element.closest(CARD)
      if (card !== null && card !== void 0) {
        const preview = card.querySelector('button[class*="cardPreview"]') ?? card.querySelector('button[title]')
        const path = attribute(preview, 'title')
        if (path !== null) return path
      }
      const review = element.closest(REVIEW)
      if (review !== null && review !== void 0) {
        const anchor = review.querySelector(REVIEW_FILE)
        return attribute(anchor, 'title') ?? attribute(anchor, REVIEW_FILE)
      }
      return null
    }

    async function writeClipboard(value) {
      try {
        const clipboard = typeof navigator === 'undefined' ? void 0 : navigator.clipboard
        if (clipboard !== void 0 && clipboard !== null && typeof clipboard.writeText === 'function') {
          await clipboard.writeText(value)
          return true
        }
      } catch {
        // 落到下面的 execCommand 兜底。
      }
      if (typeof document === 'undefined' || typeof document.execCommand !== 'function') return false
      try {
        const area = document.createElement('textarea')
        area.value = value
        area.setAttribute('readonly', '')
        area.style.position = 'fixed'
        area.style.top = '-1000px'
        document.body.appendChild(area)
        area.select()
        const done = document.execCommand('copy')
        document.body.removeChild(area)
        return done === true
      } catch {
        return false
      }
    }

    function CopyIcon() {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 15,
        height: 15,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.3,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
      }, h('rect', { x: 5.6, y: 5.6, width: 7.4, height: 7.4, rx: 1.6 }), h('path', { d: 'M10.2 3.2H4.6A1.4 1.4 0 0 0 3.2 4.6v5.6' }))
    }

    function CheckIcon() {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 15,
        height: 15,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.7,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
      }, h('path', { d: 'M3.4 8.6l3 3 6.2-7' }))
    }

    function AlertIcon() {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 15,
        height: 15,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.5,
        strokeLinecap: 'round',
        'aria-hidden': 'true',
      }, h('circle', { cx: 8, cy: 8, r: 5.4 }), h('path', { d: 'M8 5.2v3.6' }), h('path', { d: 'M8 10.9h.01' }))
    }

    /** 复制一次路径：成功显示对勾、失败显示感叹号，1.2 秒后恢复。 */
    function CopyPathAction(props) {
      const [state, setState] = React.useState('idle')
      const ref = React.useRef(null)
      const timer = React.useRef(0)
      const copy = text()

      React.useEffect(() => () => {
        if (timer.current !== 0) window.clearTimeout(timer.current)
      }, [])

      const flash = (next) => {
        setState(next)
        if (timer.current !== 0) window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => {
          timer.current = 0
          setState('idle')
        }, COPIED_MS)
      }

      const onClick = (event) => {
        if (event !== void 0 && event !== null) {
          if (typeof event.preventDefault === 'function') event.preventDefault()
          if (typeof event.stopPropagation === 'function') event.stopPropagation()
        }
        const origin = event?.currentTarget ?? ref.current
        const path = pathFromProps(props) ?? pathFromDom(origin)
        if (path === null) {
          flash('error')
          return
        }
        void writeClipboard(path).then((ok) => {
          flash(ok ? 'copied' : 'error')
        })
      }

      const label = state === 'copied' ? copy.copied : state === 'error' ? copy.failed : copy.copy
      return h('button', {
        ref,
        type: 'button',
        [ATTR]: state,
        title: label,
        'aria-label': label,
        onClick,
      }, state === 'copied' ? h(CheckIcon) : state === 'error' ? h(AlertIcon) : h(CopyIcon))
    }

    /** 三处都是 list slot，同一个按钮按各自槽的属性/上下文取路径。 */
    const SLOTS = [
      'sidebar.right.tab.document.actions',
      'deliverables.file.actions',
      'deliverables.review.file.actions',
    ]

    return {
      inject: ['slots'],
      apply(ctx) {
        installStyles()
        for (const name of SLOTS) {
          ctx.slots.inject(name, () => ctx.slots.register({
            name,
            id: 'copy-path',
            order: -10,
          }, CopyPathAction))
        }
      },
    }
  },
})
