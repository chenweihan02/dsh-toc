window.__ModuleLoader__.load({
  id: 'dsh-toc',
  factory: require => {
    const React = require('react')
    const { createPortal } = require('react-dom')
    const { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } = React
    const element = React.createElement
    const tabId = 'dsh-toc'
    let openPopovers = 0
    const kind = 'toc'
    const inject = ['slots', 'sessions', 'sidebarRight', 'sidebarRightTabs']

    const heading = 'h1,h2,h3,h4,h5,h6'
    const reply = '[data-chat-flow-kind="assistant-step"]'
    const ignore = 'pre,code,blockquote,[hidden],[data-chat-group-part="reasoning"],[data-turn-process-hidden],[data-markdown-variant="compact"],[data-step-process-content]'
    const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
    const idle = typeof requestIdleCallback === 'function'
      ? fn => requestIdleCallback(fn, { timeout: 200 })
      : fn => setTimeout(fn, 16)
    const cancelIdle = typeof cancelIdleCallback === 'function' ? id => cancelIdleCallback(id) : id => clearTimeout(id)

    // ---------- 偏好：统一存放在 dsh-toc:prefs，兼容旧键 dsh-glance:prefs / dsh-glance:side ----------
    const prefsKey = 'dsh-toc:prefs'
    const legacyPrefsKey = 'dsh-glance:prefs'
    const legacySideKey = 'dsh-glance:side'
    const WIDTH_MIN = 240
    const WIDTH_MAX = 560
    const HEIGHT_MIN = 220
    const HEIGHT_MAX = 900
    const PREFS_VERSION = 2
    const DEFAULTS = { side: 'left', width: 334, height: 0, opacity: 100, radius: 15, blur: 0, pinned: false, search: 'full', position: 'drag', layout: 'inspector', maxLevel: 6, followRail: true }
    const clampWidth = (value, max = WIDTH_MAX) => Math.round(Math.min(WIDTH_MAX, max, Math.max(WIDTH_MIN, Number(value) || 0)))
    // 0 表示自动高度：随内容伸缩
    const clampHeight = value => {
      const n = Number(value) || 0
      return n > 0 ? Math.round(Math.min(HEIGHT_MAX, Math.max(HEIGHT_MIN, n))) : 0
    }
    const clampNumber = (value, min, max, fallback) => {
      const n = Number(value)
      return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback
    }

    function sanitize(raw) {
      const next = { ...DEFAULTS }
      if (raw && typeof raw === 'object') {
        for (const key of Object.keys(DEFAULTS)) {
          if (raw[key] !== undefined && typeof raw[key] === typeof DEFAULTS[key]) next[key] = raw[key]
        }
        // 兼容 0.3 的 compact 布尔值
        if (raw.compact === true && raw.maxLevel === undefined) next.maxLevel = 1
      }
      next.side = next.side === 'right' ? 'right' : 'left'
      next.width = clampWidth(next.width)
      if (!['title', 'full'].includes(next.search)) next.search = DEFAULTS.search
      if (!['drag', 'fixed'].includes(next.position)) next.position = DEFAULTS.position
      if (!['float', 'inspector'].includes(next.layout)) next.layout = DEFAULTS.layout
      next.maxLevel = Math.min(6, Math.max(1, Math.round(Number(next.maxLevel) || 6)))
      next.pinned = next.pinned === true
      next.height = clampHeight(next.height)
      next.opacity = clampNumber(next.opacity, 35, 100, DEFAULTS.opacity)
      next.radius = clampNumber(next.radius, 0, 30, DEFAULTS.radius)
      next.blur = clampNumber(next.blur, 0, 32, DEFAULTS.blur)
      return next
    }
    function readPrefs() {
      let raw = {}
      try {
        raw = JSON.parse(localStorage.getItem(prefsKey) || localStorage.getItem(legacyPrefsKey) || '{}') || {}
        if (!raw.side) {
          const legacy = localStorage.getItem(legacySideKey)
          if (legacy === 'left' || legacy === 'right') raw.side = legacy
        }
        // v2 起默认改为贴边侧栏：旧版本没有存过版本号，统一迁移一次
        if (raw.v !== PREFS_VERSION) raw.layout = DEFAULTS.layout
      } catch {}
      return sanitize(raw)
    }
    const prefsStore = (() => {
      let value = readPrefs()
      const listeners = new Set()
      return {
        get: () => value,
        subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener) },
        set: patch => {
          value = sanitize({ ...value, ...patch })
          try { localStorage.setItem(prefsKey, JSON.stringify({ ...value, v: PREFS_VERSION })) } catch {}
          listeners.forEach(listener => listener())
        }
      }
    })()
    const usePrefs = () => useSyncExternalStore(prefsStore.subscribe, prefsStore.get, prefsStore.get)

    const paths = {
      index: 'M8 5h13M11 12h8M8 19h13M3 5h.3M3 12h3M3 19h.3',
      pin: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM14 4v16',
      search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
      close: 'M6 6l12 12M6 18 18 6', back: 'm14 6-6 6 6 6', next: 'm10 6 6 6-6 6',
      clear: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9 9l6 6m0-6-6 6',
      copy: 'M10.5 8h8a2.5 2.5 0 0 1 2.5 2.5v8a2.5 2.5 0 0 1-2.5 2.5h-8A2.5 2.5 0 0 1 8 18.5v-8A2.5 2.5 0 0 1 10.5 8ZM5 16a2.5 2.5 0 0 1-2-2.5v-8A2.5 2.5 0 0 1 5.5 3h8A2.5 2.5 0 0 1 16 5',
      done: 'm4 12 5 5L20 6', compact: 'm7 4 5 5 5-5M7 20l5-5 5 5', expand: 'm7 9 5-5 5 5M7 15l5 5 5-5',
      stick: 'M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z',
      unstick: 'M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z',
      pop: 'M9 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-4M13 3h8v8M21 3 10 14',
      more: 'M5 12h.01M12 12h.01M19 12h.01',
      gear: 'M4 7h8M16 7h4M4 17h4M12 17h8M14 4v6M10 14v6',
      float: 'M5 7h14a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z',
      dock: 'M4 4h16v16H4zM15 4v16',
      reset: 'M4 10a8 8 0 1 1 2 6M4 10V4M4 10h6'
    }
    function icon(name, size = 16, extra = {}, style = null) {
      // 固定时图钉竖直（实心 + 主题色），未固定时图钉斜放（空心 + 灰色）
      const lean = name === 'unstick'
      return element('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: name === 'stick' ? 'currentColor' : 'none', stroke: 'currentColor',
        strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, ...extra,
        ...(lean ? { style: { transform: 'rotate(40deg)', ...(style || {}) } } : style ? { style } : null) },
        element('path', { d: paths[name] }))
    }
    function tool(name, hint, action, disabled = false, extra = null) {
      return element('button', { type: 'button', className: 'glc-tool', title: hint, 'aria-label': hint, disabled, onClick: action, ...extra }, icon(name))
    }

    // ---------- 文本：全文索引（把空白折叠为单个空格，保留“跨行也能搜到”） ----------
    function normalizeSearch(value) {
      return value.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim()
    }
    function normalize(value) {
      return value.normalize('NFKC').toLowerCase().replace(/\s+/gu, '')
    }
    function buildIndex(raw) {
      let text = '', map = [], space = true
      for (let i = 0; i < raw.length; i++) {
        const ch = raw[i]
        if (/\s/.test(ch)) {
          if (!space) { text += ' '; map.push(i); space = true }
          continue
        }
        const piece = ch.normalize('NFKC').toLowerCase()
        if (!piece) continue
        for (let k = 0; k < piece.length; k++) { text += piece[k]; map.push(i) }
        space = false
      }
      if (text.endsWith(' ')) { text = text.slice(0, -1); map.pop() }
      return { text, map, raw, node: null, block: null }
    }
    function makeSnippet(index, at, needle) {
      const from = Math.max(0, at - 42)
      const to = Math.min(index.text.length, at + needle.length + 110)
      const start = index.map[from]
      const end = index.map[Math.min(to, index.map.length - 1)] + 1
      let raw = index.raw.slice(start, end).replace(/\s+/g, ' ').trim()
      if (from > 0) raw = '…' + raw
      if (to < index.text.length) raw = raw + '…'
      return raw
    }
    function marked(text, needle) {
      if (!needle || !text) return text
      const index = buildIndex(text)
      const at = index.text.indexOf(needle)
      if (at < 0) return text
      const from = index.map[at]
      const to = index.map[Math.min(at + needle.length - 1, index.map.length - 1)] + 1
      const out = []
      if (from > 0) out.push(text.slice(0, from))
      out.push(element('mark', { key: 'm', className: 'glc-mark' }, text.slice(from, to)))
      if (to < text.length) out.push(text.slice(to))
      return out
    }

    function rowsOf(block) {
      if (block.closest(ignore)) return []
      const entries = [], parents = []
      const turn = block.dataset.chatTurn
      const base = block.dataset.chatFlowKey || block.dataset.chatNodeKey || turn
      for (const node of block.querySelectorAll(heading)) {
        if (node.closest(ignore)) continue
        const title = node.textContent.trim().replace(/\s+/gu, ' ')
        if (!title) continue
        const level = Number(node.tagName[1])
        while (parents.length && parents.at(-1).level >= level) parents.pop().end = node
        const key = `${base}:${entries.length}`
        const entry = { node, block, title, level, turn, key, depth: parents.length, text: normalize(title),
          search: normalizeSearch(title), path: parents.map(parent => parent.title).join(' › '), end: null, next: null }
        if (entries.length) entries[entries.length - 1].next = node
        entries.push(entry)
        parents.push(entry)
      }
      if (!entries.length) {
        const body = block.querySelector('[data-text-interaction-source]')
        if (body && !body.closest(ignore) && body.textContent.trim()) {
          entries.push({ node: body, block, turn, key: `${base}:body`, untitled: true,
            depth: 0, text: '', search: '', path: '', title: '无标题回答', next: null })
        }
      }
      return entries
    }

    function cleanFragment(range) {
      const fragment = range.cloneContents()
      for (const node of fragment.querySelectorAll('button,svg,[hidden],[aria-hidden=true],style')) node.remove()
      for (const node of fragment.querySelectorAll('br,p,li,pre,tr,h1,h2,h3,h4,h5,h6')) node.after('\n')
      return fragment.textContent.replace(/\n{3,}/g, '\n\n').trim()
    }
    // 复制 / 预览用：本节 + 全部子章节
    function section(entry) {
      if (!entry.node.isConnected) return ''
      if (entry.untitled) return entry.node.innerText.trim()
      const range = document.createRange()
      range.selectNodeContents(entry.block)
      range.setStartAfter(entry.node)
      if (entry.end?.isConnected) range.setEndBefore(entry.end)
      return cleanFragment(range)
    }
    // 搜索用：只取本节“直属正文”，避免父章节因为子章节内容被重复命中
    function directText(entry) {
      if (!entry.node.isConnected) return ''
      if (entry.untitled) return entry.node.innerText.trim()
      const range = document.createRange()
      range.selectNodeContents(entry.block)
      range.setStartAfter(entry.node)
      if (entry.next?.isConnected) range.setEndBefore(entry.next)
      return cleanFragment(range)
    }
    function ensureIndex(map, row) {
      const cached = map.get(row.key)
      if (cached && cached.node === row.node && cached.block === row.block) return cached
      const index = buildIndex(directText(row))
      index.node = row.node
      index.block = row.block
      map.set(row.key, index)
      return index
    }

    function observeHeadings(flow, publish) {
      const cache = new Map(), pending = new Set()
      let frame = 0
      function flush() {
        frame = 0
        let changed = false
        for (const block of pending) {
          const previous = cache.get(block)
          const rows = flow.contains(block) ? rowsOf(block) : []
          if (previous || rows.length) changed = true
          if (rows.length) cache.set(block, rows)
          else cache.delete(block)
        }
        pending.clear()
        if (changed) {
          const blocks = [...cache.keys()].sort((first, second) => first === second ? 0 :
            first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)
          const entries = blocks.flatMap(block => cache.get(block))
          const withTitles = new Set(entries.filter(row => !row.untitled).map(row => row.turn))
          publish(entries.filter(row => !row.untitled || !withTitles.has(row.turn)))
        }
      }
      function collect(node) {
        if (node.nodeType !== 1) return
        if (node.matches(reply)) pending.add(node)
        else node.querySelectorAll(reply).forEach(block => pending.add(block))
      }
      collect(flow)
      flush()
      const observer = new MutationObserver(records => {
        for (const record of records) {
          const target = record.target.nodeType === 1 ? record.target : record.target.parentElement
          if (!target) continue
          const block = target.closest(reply)
          if (block) {
            if (record.type === 'attributes' || target.closest(heading) ||
              [...record.addedNodes, ...record.removedNodes].some(node => node.nodeType === 1 && (node.matches(heading) || node.querySelector(heading)))) pending.add(block)
          } else if (record.type === 'childList') {
            record.addedNodes.forEach(collect)
            record.removedNodes.forEach(collect)
          } else if (record.type === 'attributes') collect(target)
        }
        if (pending.size && !frame) frame = requestAnimationFrame(flush)
      })
      observer.observe(flow, { childList: true, subtree: true, characterData: true, attributes: true,
        attributeFilter: ['hidden', 'data-turn-process-hidden', 'data-chat-group-part', 'data-text-interaction-source'] })
      return () => { observer.disconnect(); cancelAnimationFrame(frame); cache.clear() }
    }

    function bindRail(frame, resize, place, getRail, hover, track) {
      let nav
      const currentObserver = new MutationObserver(track)
      const enter = () => hover(true)
      const leave = () => hover(false)
      function detach() {
        if (!nav) return
        currentObserver.disconnect()
        nav.removeEventListener('pointerenter', enter)
        nav.removeEventListener('pointerleave', leave)
        delete nav.parentElement?.dataset.glanceRail
        resize.unobserve(nav)
        nav = null
        leave()
      }
      function update() {
        const next = frame.querySelector(':scope > div > nav[aria-label]')
        if (next !== nav) {
          detach()
          nav = next
          if (nav) {
            resize.observe(nav)
            currentObserver.observe(nav, { childList: true, attributes: true, attributeFilter: ['aria-current', 'aria-label'], subtree: true })
            nav.addEventListener('pointerenter', enter)
            nav.addEventListener('pointerleave', leave)
          }
        }
        if (nav) {
          const rail = getRail()
          if (rail) nav.parentElement.dataset.glanceRail = rail
          else delete nav.parentElement.dataset.glanceRail
        }
        place()
      }
      const observer = new MutationObserver(update)
      observer.observe(frame, { childList: true })
      function current() {
        const mark = nav?.querySelector('button[data-index][aria-current="true"]')
        return mark?.getAttribute('aria-label')?.match(/[0-9]+/)?.[0]
      }
      return { update, current, bounds: () => nav?.getBoundingClientRect(), stop: () => { observer.disconnect(); detach() } }
    }

    function createModel(ctx, sessionId) {
      const listeners = new Set(), back = [], forward = []
      const locked = () => state.mode === 'float' && prefsStore.get().pinned
      let state = { rows: [], current: '', mode: '', query: '', dock: false,
        overRail: false, folded: new Set(),
        box: null, hasMore: false, busy: false, canBack: false, canForward: false, error: '' }
      let scroll, flow, frame, rail, trackFrame, delay, previousFocus, forced, stopFlow, unsubPrefs
      const firstInTurn = new Map()
      function patch(update) {
        state = { ...state, ...update }
        listeners.forEach(listener => listener())
      }
      function reading() {
        const line = scroll.getBoundingClientRect().top + Math.min(96, scroll.clientHeight * 0.2)
        let low = 0, high = state.rows.length
        while (low < high) {
          const mid = (low + high) >>> 1
          if (state.rows[mid].node.getBoundingClientRect().top <= line) low = mid + 1
          else high = mid
        }
        const candidate = state.rows[Math.max(0, low - 1)]
        const turn = rail?.current() ?? (flow.closest('[data-chat-following-tail]') ? state.rows.at(-1)?.turn : undefined)
        if (turn && candidate?.turn !== turn && firstInTurn.has(turn)) return firstInTurn.get(turn)
        return candidate
      }
      function track() {
        if (trackFrame) return
        trackFrame = requestAnimationFrame(() => {
          trackFrame = 0
          if (!flow?.isConnected) return
          const current = forced?.key ?? reading()?.key ?? ''
          if (current !== state.current) patch({ current })
        })
      }
      function place() {
        if (!scroll || !frame) return
        const rect = scroll.getBoundingClientRect()
        const bounds = frame.getBoundingClientRect()
        const marks = rail?.bounds()
        const composer = scroll.querySelector('[data-composer-seat]')?.getBoundingClientRect()
        const bottom = Math.min(rect.bottom, composer && composer.top > rect.top ? composer.top : rect.bottom)
        const top = Math.max(0, rect.top)
        const left = Math.max(0, rect.left, bounds.left)
        const right = Math.min(innerWidth, rect.right, bounds.right)
        const side = prefsStore.get().side
        const sameSide = !!marks?.width && marks.height > 0 && (marks.left + marks.right < left + right) === (side === 'left')
        const handleTop = sameSide ? Math.max(top + 1, marks.top - 36) : (bottom + top) / 2 - 14
        const handleInset = sameSide ? (side === 'left' ? marks.left - left : right - marks.right) : 8
        const railInset = sameSide ? handleInset + marks.width + 8 : 0
        const margin = (bounds.width - flow.getBoundingClientRect().width) / 2
        const box = right > left && bottom > top ? { top, bottom, left, right, handleTop, handleInset, railInset,
          handle: bottom - top > 154 && (sameSide || margin >= 48) } : null
        if (box && !state.box || !box && state.box || box && Object.keys(box).some(key => box[key] !== state.box[key])) patch({ box })
        track()
      }
      function setSide(side) {
        prefsStore.set({ side: side === 'right' ? 'right' : 'left' })
        if (state.mode === 'hover') patch({ mode: 'float' })
      }
      function reserve(side, width) {
        if (!flow) return
        if (width) {
          flow.dataset.glanceDock = side
          flow.style.setProperty('--glc-space', width + 'px')
        } else {
          delete flow.dataset.glanceDock
          flow.style.removeProperty('--glc-space')
        }
      }
      function toggle(turn) {
        const folded = new Set(state.folded)
        if (folded.has(turn)) folded.delete(turn)
        else folded.add(turn)
        patch({ folded })
      }
      function bind(content, nextFlow) {
        if (flow === nextFlow) return
        stopFlow?.()
        stopFlow = null
        flow = nextFlow
        scroll = flow?.closest('[data-conversation-scroll]') ?? content?.querySelector('[data-conversation-scroll]')
        const overscroll = flow?.closest('[data-conversation-overscroll]')
        frame = flow?.closest(':has(> [data-chat-aside])') ?? (overscroll !== scroll ? overscroll?.parentElement : null) ?? scroll
        forced = null
        patch({ rows: [], current: '', box: null })
        if (!flow || !scroll) return
        const viewport = scroll
        const resize = new ResizeObserver(place)
        resize.observe(viewport)
        resize.observe(frame)
        resize.observe(flow)
        const composer = viewport.querySelector('[data-composer-seat]')
        if (composer) resize.observe(composer)
        const follow = () => { forced = null; track() }
        const settle = () => {
          if (forced && Math.abs(viewport.scrollTop - forced.top) > 1) follow()
        }
        viewport.addEventListener('scroll', track, { passive: true })
        viewport.addEventListener('scrollend', settle)
        const events = ['wheel', 'touchstart', 'pointerdown', 'keydown']
        events.forEach(event => viewport.addEventListener(event, follow, { passive: true }))
        const unwatch = observeHeadings(flow, rows => {
          firstInTurn.clear()
          for (const row of rows) if (!firstInTurn.has(row.turn)) firstInTurn.set(row.turn, row)
          if (forced && !rows.some(row => row.key === forced.key)) forced = null
          patch({ rows }); track()
        })
        rail = bindRail(frame, resize, place, () => prefsStore.get().followRail ? prefsStore.get().side : '', overRail => {
          if (overRail && state.mode === 'hover') close()
          if (state.overRail !== overRail) patch({ overRail })
        }, track)
        rail.update()
        unsubPrefs = prefsStore.subscribe(rail.update)
        stopFlow = () => {
          reserve(null, 0)
          unsubPrefs?.(); unsubPrefs = null
          rail.stop(); rail = null
          firstInTurn.clear()
          resize.disconnect(); unwatch()
          viewport.removeEventListener('scroll', track)
          viewport.removeEventListener('scrollend', settle)
          events.forEach(event => viewport.removeEventListener(event, follow))
        }
      }
      function close(restore = false) {
        clearTimeout(delay)
        patch({ mode: '', query: '', error: '' })
        if (restore && previousFocus?.isConnected) previousFocus.focus({ preventScroll: true })
        previousFocus = null
      }
      function open(mode) {
        clearTimeout(delay)
        if (mode === 'spot' && state.mode !== 'spot') previousFocus = document.activeElement
        patch({ mode, error: '' })
      }
      function connect(header) {
        const host = ctx.sessions.binding(sessionId)?.session
        function hostChanged() {
          const snapshot = host?.getSnapshot()
          const hasMore = !!snapshot?.hasMore, busy = !!snapshot?.loadingOlder
          if (state.hasMore !== hasMore || state.busy !== busy) patch({ hasMore, busy })
        }
        const unsubscribe = host?.subscribe(hostChanged)
        hostChanged()
        const selector = `[data-conversation-variant="main"][data-conversation-session="${CSS.escape(sessionId)}"]`
        const outer = header.closest('header')?.parentElement ?? document.body
        function locate() {
          const content = document.querySelector(selector)
          bind(content, content?.querySelector('[data-chat-flow]') ?? null)
        }
        const observer = new MutationObserver(mutations => {
          if (flow?.isConnected && flow.closest(selector)) return
          if (flow || mutations.some(record => [...record.addedNodes].some(node => node.nodeType === 1 &&
            (node.matches('[data-chat-flow]') || node.querySelector('[data-chat-flow]'))))) locate()
        })
        observer.observe(outer, { childList: true, subtree: true })
        locate()
        function keys(event) {
          if (event.isComposing || event.repeat || !flow?.isConnected || !state.box) return
          if (event.key === 'Escape' && state.mode && !locked() && !openPopovers) {
            event.preventDefault(); event.stopPropagation(); close(true)
          }
        }
        function outside(event) {
          if (!state.mode || locked()) return
          if (!event.target.closest('.glc-panel,.glc-entry,.glc-handle,.glc-prefs-pop')) close()
        }
        document.addEventListener('keydown', keys, true)
        document.addEventListener('pointerdown', outside, true)
        window.addEventListener('resize', place)
        return () => {
          unsubscribe?.(); observer.disconnect(); stopFlow?.(); flow = null; scroll = null
          clearTimeout(delay); cancelAnimationFrame(trackFrame); trackFrame = 0
          document.removeEventListener('keydown', keys, true)
          document.removeEventListener('pointerdown', outside, true)
          window.removeEventListener('resize', place)
          patch({ rows: [], box: null, mode: '', current: '', query: '' })
        }
      }
      function position() {
        const anchor = (forced && state.rows.find(row => row.key === forced.key)) || reading()
        return { key: anchor?.key, offset: anchor && anchor.node.getBoundingClientRect().top - scroll.getBoundingClientRect().top, top: scroll.scrollTop }
      }
      function move(entry, offset, fallback) {
        const target = entry ? scroll.scrollTop + entry.node.getBoundingClientRect().top - scroll.getBoundingClientRect().top - offset : fallback
        const top = Math.max(0, Math.min(target, scroll.scrollHeight - scroll.clientHeight))
        const distance = Math.abs(scroll.scrollTop - top)
        forced = entry ? { key: entry.key, top } : null
        scroll.scrollTo({ top, behavior: reduced() || distance < 1 || distance > scroll.clientHeight * 2 ? 'instant' : 'smooth' })
        patch({ current: entry?.key ?? '', canBack: back.length > 0, canForward: forward.length > 0 })
      }
      function jump(requested) {
        if (!scroll || !requested) return
        const entry = flow.contains(requested.node) ? requested : state.rows.find(row => row.key === requested.key)
        if (!entry?.node.isConnected) return
        back.push(position())
        if (back.length > 60) back.shift()
        forward.length = 0
        if (!locked() || !flow.hasAttribute('data-glance-dock')) close()
        move(entry, 26)
        const tint = 'var(--dsw-alias-state-business-primary, #4267ef)'
        entry.node.animate?.([
          { color: tint, backgroundColor: 'color-mix(in srgb, ' + tint + ' 10%, transparent)', boxShadow: '-6px 0 0 -2px ' + tint },
          {}
        ], { duration: 1100, easing: reduced() ? 'steps(1, end)' : 'ease-in' })
      }
      function travel(reverse) {
        if (!scroll) return
        const point = (reverse ? back : forward).pop()
        if (!point) return
        ;(reverse ? forward : back).push(position())
        move(state.rows.find(row => row.key === point.key), point.offset, point.top)
      }
      async function earlier() {
        if (state.busy) return
        patch({ error: '', busy: true })
        try {
          const session = ctx.sessions.binding(sessionId)?.session
          if (!session) throw new Error()
          await session.loadOlder()
          if (session.getSnapshot().historyLoadStatus === 'error') throw new Error()
        } catch { patch({ error: '未能加载，请重试' }) }
        finally { patch({ busy: false }) }
      }
      return {
        snapshot: () => state, subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener) },
        patch, open, close, connect, jump, travel, earlier, setSide, toggle, reserve,
        stay: () => clearTimeout(delay),
        leave: () => { clearTimeout(delay); if (state.mode === 'hover') delay = setTimeout(() => close(), 320) },
        pinOpen: () => { clearTimeout(delay); prefsStore.set({ pinned: true }); patch({ mode: 'float' }) },
        unpin: () => { prefsStore.set({ pinned: false }); if (state.mode === 'float') patch({ mode: 'hover' }) },
        dismiss: () => { if (prefsStore.get().pinned) prefsStore.set({ pinned: false }); close(true) },
        pin: () => { close(); ctx.sidebarRight.openTab(kind) }
      }
    }

    // ---------- 列表构建：统一产出带高度的 item，搜索结果始终按轮次分组 ----------
    const ROW_H = 33
    const SNIP_H = 25
    function buildOutline(rows, needle, found, maxLevel, folded, expandable) {
      const items = [], positions = new Map()
      let total = 0, turns = 0
      if (!needle) {
        for (const row of rows) if (row.untitled || row.level <= maxLevel) total++
        const groups = new Map()
        for (const row of rows) {
          if (!row.untitled && row.level > maxLevel) continue
          if (!groups.has(row.turn)) groups.set(row.turn, [])
          groups.get(row.turn).push(row)
        }
        turns = groups.size
        for (const [turn, entries] of groups) {
          const collapsed = expandable && folded.has(turn)
          items.push({ key: `turn:${turn}`, kind: 'group', turn, entries, collapsed, height: ROW_H })
          if (collapsed) positions.set(entries[0].key, items.length - 1)
          else for (const entry of entries) {
            positions.set(entry.key, items.length)
            items.push({ key: entry.key, kind: 'row', entry, height: ROW_H })
          }
        }
        return { items, positions, total, turns, hits: 0 }
      }
      // 搜索：按轮次分组，组内保留文档顺序并附命中片段
      const groups = new Map()
      for (const hit of found) {
        if (!hit.row.untitled && hit.row.level > maxLevel) continue
        if (!groups.has(hit.row.turn)) groups.set(hit.row.turn, [])
        groups.get(hit.row.turn).push(hit)
      }
      for (const hit of found) if (hit.row.untitled || hit.row.level <= maxLevel) total++
      turns = groups.size
      for (const [turn, list] of groups) {
        items.push({ key: `turn:${turn}`, kind: 'group', turn, entries: list.map(hit => hit.row), collapsed: false, labelOnly: true, height: ROW_H })
        for (const hit of list) {
          positions.set(hit.row.key, items.length)
          items.push({ key: hit.row.key, kind: 'row', entry: hit.row, hit, height: ROW_H })
          if (hit.snippet) items.push({ key: hit.row.key + '#s', kind: 'snippet', entry: hit.row, snippet: hit.snippet, height: SNIP_H })
        }
      }
      return { items, positions, total, turns, hits: found.length }
    }
    function topsOf(items) {
      const tops = new Array(items.length)
      let y = 0
      for (let i = 0; i < items.length; i++) { tops[i] = y; y += items[i].height }
      return { tops, height: y }
    }

    function Option({ label, hint, value, options, onChange }) {
      return element('div', { className: 'glc-set-row' },
        element('div', { className: 'glc-set-label' }, element('strong', null, label), hint && element('small', null, hint)),
        element('div', { className: 'glc-seg', role: 'radiogroup', 'aria-label': label },
          options.map(option => element('button', { key: option.value, type: 'button', role: 'radio',
            'aria-checked': value === option.value, className: value === option.value ? 'on' : '',
            onClick: () => onChange(option.value) }, option.label))))
    }
    function Slider({ label, hint, value, min, max, step, display, onChange }) {
      const pct = max > min ? Math.round(((value - min) / (max - min)) * 100) : 0
      return element('div', { className: 'glc-set-row' },
        element('div', { className: 'glc-set-label' }, element('strong', null, label), hint && element('small', null, hint)),
        element('div', { className: 'glc-set-control' },
          element('span', { className: 'glc-set-value' }, display ? display(value) : String(value)),
          element('input', { type: 'range', className: 'glc-range', min, max, step, value, style: { '--pct': pct + '%' },
            'aria-label': label, onChange: event => onChange(Number(event.target.value)) })))
    }
    function Switch({ label, hint, checked, onChange }) {
      return element('div', { className: 'glc-set-row glc-set-toggle' },
        element('div', { className: 'glc-set-label' }, element('strong', null, label), hint && element('small', null, hint)),
        element('button', { type: 'button', role: 'switch', 'aria-checked': checked, className: 'glc-switch' + (checked ? ' on' : ''),
          onClick: () => onChange(!checked) }, element('i')))
    }
    function LevelPicker({ value, onChange }) {
      const levels = [1, 2, 3, 4, 5, 6]
      return element('div', { className: 'glc-set-row' },
        element('div', { className: 'glc-set-label' }, element('strong', null, '标题层级'),
          element('small', null, value === 6 ? '显示全部 H1–H6' : `只显示 H1${value > 1 ? '–H' + value : ''}，更深的标题会隐藏`)),
        element('div', { className: 'glc-levels', role: 'radiogroup', 'aria-label': '标题层级' },
          levels.map(level => element('button', { key: level, type: 'button', role: 'radio',
            'aria-checked': value === level, className: value === level ? 'on' : '',
            'aria-label': level === 1 ? '只显示 H1' : level === 6 ? '显示全部 H1–H6' : `显示到 H${level}`,
            onClick: () => onChange(level) }, 'H' + level))))
    }
    // 外观预览：一眼看到背景不透明度 / 圆角 / 毛玻璃叠加在“对话文字”上的样子
    function LookPreview() {
      const prefs = usePrefs()
      const filter = prefs.blur ? `blur(${prefs.blur}px) saturate(140%)` : 'none'
      return element('div', { className: 'glc-look', 'aria-hidden': true },
        element('div', { className: 'glc-look-bg' },
          [84, 62, 92, 48, 76, 56, 88, 40].map((width, index) => element('i', { key: index, style: { width: width + '%' } }))),
        element('div', { className: 'glc-look-card', style: {
          background: `color-mix(in srgb, var(--surface) ${prefs.opacity}%, transparent)`,
          borderRadius: prefs.radius + 'px', backdropFilter: filter, WebkitBackdropFilter: filter } },
          element('b', null), element('b', null), element('b', null), element('b', null)),
        element('span', { className: 'glc-look-tag' }, '外观预览'))
    }
    function SettingsBody({ compact }) {
      const prefs = usePrefs()
      const set = patch => prefsStore.set(patch)
      return element('div', { className: 'glc-set' + (compact ? ' glc-set-compact' : '') },
        !compact && element(LookPreview),
        element('div', { className: 'glc-section' },
          element('div', { className: 'glc-section-title' }, '目录内容'),
          element('div', { className: 'glc-section-card' },
            element(LevelPicker, { value: prefs.maxLevel, onChange: value => set({ maxLevel: value }) }),
            element(Option, { label: '搜索范围', hint: '全文会搜索每节正文并显示命中片段；结果按轮次分组', value: prefs.search,
              options: [{ value: 'full', label: '全文' }, { value: 'title', label: '仅标题' }],
              onChange: value => set({ search: value }) }))),
        element('div', { className: 'glc-section' },
          element('div', { className: 'glc-section-title' }, '布局与尺寸'),
          element('div', { className: 'glc-section-card' },
            element(Option, { label: '面板样式', hint: '默认贴边侧栏（接近满高）；浮动卡片可随内容自适应并悬停展开', value: prefs.layout,
              options: [{ value: 'float', label: '浮动卡片' }, { value: 'inspector', label: '贴边侧栏' }],
              onChange: value => set({ layout: value }) }),
            element(Option, { label: '靠边位置', hint: '面板停在哪一侧', value: prefs.side,
              options: [{ value: 'left', label: '靠左' }, { value: 'right', label: '靠右' }],
              onChange: value => set({ side: value }) }),
            element(Option, { label: '位置控制', hint: '可拖拽：拖动面板到另一侧会自动吸附；固定不动：锁定当前一侧', value: prefs.position === 'fixed' ? 'fixed' : 'drag',
              options: [{ value: 'drag', label: '可拖拽' }, { value: 'fixed', label: '固定不动' }],
              onChange: value => set({ position: value }) }),
            element(Slider, { label: '默认宽度', hint: '也可在面板内缘拖动，双击恢复默认', value: prefs.width, min: WIDTH_MIN, max: WIDTH_MAX, step: 2,
              display: value => value + 'px', onChange: value => set({ width: value }) }),
            element(Slider, { label: '面板高度', hint: prefs.height ? '拖动面板底边可继续调整，双击底边恢复自动' : '自动：随内容伸缩，最高 590px', value: prefs.height, min: 0, max: HEIGHT_MAX, step: 4,
              display: value => value ? value + 'px' : '自动', onChange: value => set({ height: value === 0 ? 0 : clampHeight(value) }) }))),
        element('div', { className: 'glc-section' },
          element('div', { className: 'glc-section-title' }, '外观'),
          element('div', { className: 'glc-section-card' },
            element(Slider, { label: '背景不透明度', hint: '只影响面板背景，文字保持清晰', value: prefs.opacity, min: 35, max: 100, step: 1,
              display: value => value + '%', onChange: value => set({ opacity: value }) }),
            element(Slider, { label: '圆角', hint: '0 为直角；贴边侧栏只圆朝内的两个角', value: prefs.radius, min: 0, max: 30, step: 1,
              display: value => value + 'px', onChange: value => set({ radius: value }) }),
            element(Slider, { label: '毛玻璃', hint: prefs.blur ? '半透明背景会透出模糊的对话内容' : '需配合半透明背景；0 为关闭', value: prefs.blur, min: 0, max: 32, step: 1,
              display: value => value ? value + 'px' : '关闭', onChange: value => set({ blur: value }) }))),
        element('div', { className: 'glc-section' },
          element('div', { className: 'glc-section-title' }, '其他'),
          element('div', { className: 'glc-section-card' },
            element(Switch, { label: '跟随移动原生刻度栏', hint: '关闭后靠左/靠右只移动目录面板，不移动 DSH 原生轮次刻度', checked: prefs.followRail,
              onChange: value => set({ followRail: value }) }))),
        element('div', { className: 'glc-set-actions' },
          element('button', { type: 'button', className: 'glc-btn', onClick: () => prefsStore.set({ ...DEFAULTS }) },
            icon('reset', 14), '恢复默认')))
    }
    // 插件详情页设置卡：`plugins.bundle.config` 槽位，key 为包名 dsh-toc。
    // summary 视图只显示一行简介；page 视图渲染完整表单（内容本身即可展开，无需额外折叠）。
    function SettingsCard(props) {
      if (props?.view === 'summary') return '全文搜索、可拖拽调宽与位置吸附的会话目录'
      return element('section', { className: 'glc-panel glc-set-card', 'data-glance': 'settings', 'aria-label': '目录设置' },
        element('div', { className: 'glc-set-scroll' }, element(SettingsBody)))
    }
    // 兼容旧宿主（0.1.x）的设置项槽位；新宿主走 plugins.bundle.config
    function SettingsSlot() { return SettingsCard({ view: 'page' }) }

    function Panel({ model, state, variant, style, undock, onDragStart, onHeightResizeStart, maxWidth, dragging }) {
      const prefs = usePrefs()
      const { rows, current, query, hasMore, busy, error } = state
      const maxLevel = prefs.maxLevel
      const spot = variant === 'spot', dock = variant === 'sidebar', inspector = variant === 'inspector'
      const floating = variant === 'float' || inspector
      const pinned = !!prefs.pinned
      const resizable = (variant === 'float' || inspector) && prefs.position !== 'fixed'
      const resizableY = (variant === 'float' || inspector) && prefs.position !== 'fixed'
      const input = useRef(null), list = useRef(null), root = useRef(null), timer = useRef(0), feedback = useRef(0)
      const indexRef = useRef(new Map())
      const foldAnchor = useRef(null)
      const loadAnchor = useRef(null)
      const focusRef = useRef({})
      const [copied, setCopied] = useState('')
      const [peek, setPeek] = useState(null)
      const [selected, select] = useState(null)
      const [top, setTop] = useState(0)
      const [viewH, setViewH] = useState(() => innerHeight)
      const [liveWidth, setLiveWidth] = useState(null)
      const [tick, setTick] = useState(0)
      const [prefsOpen, setPrefsOpen] = useState(false)
      const [popBox, setPopBox] = useState(null)
      const needle = normalizeSearch(query)
      const search = prefs.search

      // 缓存清理：rows 变化时只保留仍指向同一 DOM 节点的索引
      useEffect(() => {
        const map = indexRef.current
        if (!map.size) return
        const valid = new Map()
        for (const row of rows) {
          const cached = map.get(row.key)
          if (cached && cached.node === row.node && cached.block === row.block) valid.set(row.key, cached)
        }
        indexRef.current = valid
      }, [rows])

      // 预热正文索引：打开面板后空闲分片构建，避免首次输入卡顿
      useEffect(() => {
        if (search !== 'full' || variant === 'sidebar' || !rows.length) return
        let cancelled = false, cursor = 0, handle = 0
        const step = () => {
          if (cancelled) return
          let count = 0
          while (cursor < rows.length && count < 24) ensureIndex(indexRef.current, rows[cursor++]), count++
          if (cursor < rows.length) handle = idle(step)
          else setTick(value => value + 1)
        }
        handle = idle(step)
        return () => { cancelled = true; cancelIdle(handle) }
      }, [rows, search, variant])

      const found = useMemo(() => {
        if (!needle) return []
        const list = []
        for (const row of rows) {
          const titleHit = row.search.includes(needle)
          let snippet = null
          if (search === 'full') {
            const index = ensureIndex(indexRef.current, row)
            const at = index.text.indexOf(needle)
            if (at >= 0) snippet = makeSnippet(index, at, needle)
          }
          if (titleHit || snippet) list.push({ row, titleHit, snippet })
        }
        return list
      }, [rows, needle, search, tick])

      const { items, positions, total, turns, hits } = useMemo(() =>
        buildOutline(rows, needle, found, maxLevel, state.folded, true),
        [rows, needle, found, maxLevel, state.folded])
      const { tops, height: listHeight } = useMemo(() => topsOf(items), [items])

      const reading = useMemo(() => {
        const index = rows.findIndex(row => row.key === current)
        if (index < 0) return null
        if (needle) return rows[index]
        let fallback = null
        for (let cursor = index; cursor >= 0; cursor--) {
          const row = rows[cursor]
          if (row.untitled ? !fallback : row.level <= maxLevel) return row
          if (row.untitled && !fallback) fallback = row
        }
        return fallback
      }, [rows, current, maxLevel, needle])

      const firstHit = useMemo(() => items.find(item => item.kind === 'row')?.key, [items])
      const picked = selected && positions.has(selected) ? selected : needle ? firstHit : reading?.key
      let active = positions.get(picked)
      if (active === undefined && !needle && reading) {
        // 当前阅读的标题被折叠隐藏时，定位到它所在的轮次行，而不是掉回列表顶部
        const index = items.findIndex(item => item.kind === 'group' && item.turn === reading.turn && !item.labelOnly)
        if (index >= 0) active = index
      }
      if (active === undefined) active = 0

      // 虚拟滚动：按累计高度定位
      const overscan = 220
      let start = 0
      if (items.length) {
        let low = 0, high = items.length
        while (low < high) {
          const mid = (low + high) >>> 1
          if (tops[mid] + items[mid].height < top - overscan) low = mid + 1
          else high = mid
        }
        start = low
      }
      let end = start
      while (end < items.length && tops[end] < top + viewH + overscan) end++

      function hidePreview() { clearTimeout(timer.current); setPeek(null) }
      function preview(entry, wait) {
        clearTimeout(timer.current)
        timer.current = setTimeout(() => {
          const target = list.current?.querySelector(`[data-glance-key="${CSS.escape(entry.key)}"]`)
          if (!target) return setPeek(null)
          const rect = target.getBoundingClientRect()
          const text = section(entry).slice(0, 420)
          if (!text) return setPeek(null)
          const rightRoom = innerWidth - rect.right
          const beside = rightRoom >= 335 || rect.left >= 335
          const left = rightRoom > rect.left ? rect.right + 14 : rect.left - 330
          const above = rect.top >= innerHeight / 2
          const top = beside ? rect.top - 14 : above ? rect.top - 202 : rect.bottom + 6
          setPeek({ entry, text, left: Math.max(8, Math.min(innerWidth - 324, beside ? left : rect.left)), top: Math.max(8, Math.min(innerHeight - 204, top)) })
        }, wait)
      }
      useLayoutEffect(() => {
        if (spot || variant === 'float' && state.mode !== 'hover' || inspector && state.mode !== 'hover') input.current?.focus({ preventScroll: true })
        return () => { clearTimeout(timer.current); clearTimeout(feedback.current) }
      }, [])
      useEffect(() => {
        const view = list.current
        if (!view) return
        const observer = new ResizeObserver(() => setViewH(view.clientHeight || innerHeight))
        observer.observe(view)
        return () => observer.disconnect()
      }, [])
      useLayoutEffect(() => {
        const view = list.current
        if (!view || !items.length) return
        const seen = focusRef.current
        const changed = seen.current !== current || seen.needle !== needle || seen.selected !== selected || seen.maxLevel !== maxLevel
        focusRef.current = { active, current, needle, selected, maxLevel }
        if (changed) loadAnchor.current = null
        // 折叠 / 展开：让被点击的轮次行留在原来的视口位置，列表不跳动
        const fold = foldAnchor.current
        foldAnchor.current = null
        if (fold) {
          const index = items.findIndex(item => item.kind === 'group' && item.turn === fold.turn && !item.labelOnly)
          if (index >= 0) view.scrollTop = Math.max(0, tops[index] - fold.offset)
          setTop(view.scrollTop)
          return
        }
        // 向上加载更早的章节：新内容插在上方，把视口钉在原来看到的那一项上，避免跳到别处
        const load = loadAnchor.current
        if (load) {
          const index = items.findIndex(item => item.key === load.key)
          if (index >= 0) {
            const next = Math.max(0, tops[index] - load.offset)
            view.scrollTop = next
            // 保留锚点并更新基数：加载可能分几批到达，每一批都继续钉住同一项
            loadAnchor.current = { ...load, at: next }
            setTop(view.scrollTop)
            return
          }
          loadAnchor.current = null
        }
        // 只有“当前定位”真的变了（切换章节、搜索、层级）才把视口滚到定位项；
        // 仅仅因为列表数据变化（加载更早章节、流式回答增删标题）时不折腾视口
        const moved = seen.active !== active || changed
        if (!moved) { setTop(view.scrollTop); return }
        const item = items[active]
        const target = tops[active] ?? 0
        const itemHeight = item?.height ?? ROW_H
        if (target < view.scrollTop || target + itemHeight > view.scrollTop + view.clientHeight || needle && !selected) {
          view.scrollTop = needle && !selected ? 0 : Math.max(0, target - Math.floor(view.clientHeight * 0.35))
        }
        setTop(view.scrollTop)
      }, [active, current, needle, selected, maxLevel, items, tops])
      useEffect(() => { if (error) loadAnchor.current = null }, [error])
      useEffect(() => { hidePreview() }, [query, maxLevel, rows, state.mode, prefs.side, state.folded, state.overRail, search])

      function toggleTurn(turn, index) {
        const view = list.current
        if (view) foldAnchor.current = { turn, offset: (tops[index] ?? 0) - view.scrollTop }
        model.toggle(turn)
      }
      function onListScroll(event) {
        const view = event.currentTarget
        hidePreview()
        setTop(view.scrollTop)
        if (loadAnchor.current && Math.abs(view.scrollTop - loadAnchor.current.at) > 6) loadAnchor.current = null
        if (!hasMore || busy || needle || error || view.scrollTop > 40) return
        // 滚到顶部即加载更早章节；记录当前首个可见项，加载后把视口钉在原处
        let low = 0, high = items.length
        while (low < high) {
          const mid = (low + high) >>> 1
          if (tops[mid] + items[mid].height <= view.scrollTop) low = mid + 1
          else high = mid
        }
        const index = Math.min(low, items.length - 1)
        if (index < 0) return
        loadAnchor.current = { key: items[index].key, offset: tops[index] - view.scrollTop, at: view.scrollTop }
        model.earlier()
      }
      function anchorLoad() {
        // 点“加载更早”按钮时也记录当前首个可见项，加载后视口留在原处
        const view = list.current
        if (!view || !items.length) return
        let low = 0, high = items.length
        while (low < high) {
          const mid = (low + high) >>> 1
          if (tops[mid] + items[mid].height <= view.scrollTop) low = mid + 1
          else high = mid
        }
        const index = Math.min(low, items.length - 1)
        if (index >= 0) loadAnchor.current = { key: items[index].key, offset: tops[index] - view.scrollTop, at: view.scrollTop }
      }
      function activate(entry) {
        select(needle ? entry.key : null)
        hidePreview()
        model.jump(entry)
      }
      function keys(event) {
        if (event.nativeEvent.isComposing) return
        if (event.key === 'Escape' && dock) {
          model.patch({ query: '' }); input.current.blur(); select(null)
        } else if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
          event.preventDefault(); hidePreview()
          const step = event.key === 'ArrowDown' ? 1 : -1
          for (let index = active + step; index >= 0 && index < items.length; index += step) {
            const kind = items[index].kind
            if (kind === 'row' || kind === 'group' && !items[index].labelOnly) { select(items[index].key); break }
          }
        } else if (event.key === 'Enter' && items.length) {
          event.preventDefault()
          const item = items[active]
          if (!item) return
          if (item.kind === 'group' && !item.labelOnly) { select(null); hidePreview(); toggleTurn(item.turn, active) }
          else if (item.kind === 'row') activate(item.entry)
        } else if (event.code === 'Space' && items.length && !event.shiftKey) {
          event.preventDefault()
          if (!event.repeat && items[active]?.kind === 'row') preview(items[active].entry, 0)
        }
        event.stopPropagation()
      }
      async function copy(entry) {
        clearTimeout(feedback.current)
        try {
          await navigator.clipboard.writeText(entry.untitled ? section(entry) : `${entry.title}\n\n${section(entry)}`.trim())
          setCopied(entry.key)
        } catch { setCopied('error') }
        feedback.current = setTimeout(() => setCopied(''), 1500)
      }

      // 拖拽调宽（面板内缘）
      function startResize(event) {
        if (event.button !== 0) return
        event.preventDefault(); event.stopPropagation()
        const startX = event.clientX
        const startWidth = root.current?.getBoundingClientRect().width || prefs.width
        const sign = prefs.side === 'left' ? 1 : -1
        const move = moveEvent => setLiveWidth(clampWidth(startWidth + sign * (moveEvent.clientX - startX), maxWidth))
        const up = upEvent => {
          window.removeEventListener('pointermove', move)
          window.removeEventListener('pointerup', up)
          window.removeEventListener('pointercancel', up)
          const next = clampWidth(startWidth + sign * (upEvent.clientX - startX), maxWidth)
          setLiveWidth(null)
          prefsStore.set({ width: next })
        }
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', up)
        window.addEventListener('pointercancel', up)
      }
      function resizeKeys(event) {
        const sign = prefs.side === 'left' ? 1 : -1
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault(); event.stopPropagation()
          const delta = (event.key === 'ArrowRight' ? 1 : -1) * sign * (event.shiftKey ? 48 : 16)
          prefsStore.set({ width: clampWidth(prefs.width + delta, maxWidth) })
        } else if (event.key === 'Home') {
          event.preventDefault(); prefsStore.set({ width: DEFAULTS.width })
        }
      }
      function heightKeys(event) {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault(); event.stopPropagation()
          const base = root.current?.getBoundingClientRect().height || prefs.height || 480
          prefsStore.set({ height: clampHeight(base + (event.key === 'ArrowDown' ? 1 : -1) * (event.shiftKey ? 48 : 16)) })
        } else if (event.key === 'Home') {
          event.preventDefault(); prefsStore.set({ height: 0 })
        }
      }

      function renderGroup(item, index) {
        const label = `第 ${item.turn} 轮`
        const plain = item.labelOnly
        const Tag = plain ? 'div' : 'button'
        const props = { key: item.key, className: 'glc-group', style: { top: tops[index], height: item.height },
          'data-current': reading?.turn === item.turn, 'data-turn': item.turn }
        if (!plain) Object.assign(props, { type: 'button', 'aria-label': label, 'aria-expanded': !item.collapsed,
          onClick: () => { select(null); hidePreview(); toggleTurn(item.turn, index) } })
        return element(Tag, props,
          !plain && icon('next', 13), element('span', null, label),
          !plain && item.collapsed && element('span', { className: 'glc-summary' }, item.entries[0].title),
          element('i'),
          !plain && !item.entries[0].untitled && element('small', null, `${item.entries.length} 节`))
      }
      function renderRow(item, index) {
        const entry = item.entry, hit = item.hit
        const label = `第 ${entry.turn} 轮${entry.path ? ' · ' + entry.path : ''}`
        const pad = 17 + entry.depth * 16
        return element('div', { key: item.key, className: 'glc-row' + (entry.key === picked ? ' glc-picked' : '') +
            (!entry.depth ? ' glc-major' : '') + (entry.untitled ? ' glc-plain' : '') + (hit ? ' glc-hit' : '') + (hit && hit.titleHit ? ' glc-title-hit' : ''),
          style: { top: tops[index], height: item.height },
          'data-glance-key': entry.key, onMouseEnter: () => preview(entry, 430), onMouseLeave: hidePreview },
          element('button', { type: 'button', className: 'glc-jump', 'aria-label': `${entry.title}，${label}`,
            style: { paddingLeft: pad }, 'aria-current': entry.key === current ? 'location' : undefined,
            onClick: () => activate(entry) },
            element('span', null, hit?.titleHit ? marked(entry.title, needle) : entry.title)),
          tool(copied === entry.key ? 'done' : 'copy', copied === entry.key ? '已复制' : '复制本节及子章节', () => copy(entry), false,
            { className: 'glc-tool glc-copy' + (copied === entry.key ? ' done' : '') }))
      }
      function renderSnippet(item, index) {
        return element('button', { type: 'button', key: item.key, className: 'glc-snippet', style: { top: tops[index], height: item.height },
          onClick: () => activate(item.entry),
          onMouseEnter: () => preview(item.entry, 430), onMouseLeave: hidePreview },
          element('span', null, marked(item.snippet, needle)))
      }

      const head = element('div', { className: 'glc-head', onPointerDown: event => {
        if (variant !== 'float' && variant !== 'inspector') return
        if (event.target.closest('input,button')) return
        onDragStart?.(event)
      } },
        element('div', { className: 'glc-search' }, icon('search', spot ? 20 : 16),
          element('input', { ref: input, value: query,
            placeholder: spot ? (search === 'full' ? '搜索本次会话的标题和正文' : '搜索本次会话的标题') : (search === 'full' ? '搜索标题和正文' : '搜索标题'),
            'aria-label': search === 'full' ? '搜索标题和正文' : '搜索标题',
            onChange: event => { select(null); model.patch({ query: event.target.value }) }, autoComplete: 'off',
            spellCheck: false, onKeyDown: keys, onKeyUp: event => { if (event.code === 'Space') hidePreview() }, onBlur: hidePreview }),
          query && tool('clear', '清除搜索', () => { model.patch({ query: '' }); select(null); input.current.focus() })),
        !spot && element('div', { className: 'glc-head-tools' },
          !dock && floating && tool(pinned ? 'stick' : 'unstick', pinned ? '取消固定（恢复悬停展开）' : '固定目录（保持展开，点击别处也不收起）',
            () => { if (prefsStore.get().pinned) model.unpin(); else model.pinOpen() }, false,
            { 'data-glance-pin': '', 'aria-pressed': pinned, className: 'glc-tool glc-pin' + (pinned ? ' on' : '') }),
          tool('gear', prefsOpen ? '收起设置' : '设置', () => setPrefsOpen(open => !open), false, { 'data-glance-gear': '', 'aria-expanded': prefsOpen, 'aria-haspopup': 'dialog' }),
          dock ? tool('pop', '转为悬浮目录', undock) : tool('close', '关闭目录', () => model.dismiss())))

      // 面板内设置浮层：点齿轮开关，改动即时反映到面板外观
      useEffect(() => {
        if (!prefsOpen) return
        openPopovers += 1
        const close = event => { if (!event.target.closest?.('.glc-prefs-pop,[data-glance-gear]')) setPrefsOpen(false) }
        const key = event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setPrefsOpen(false) } }
        document.addEventListener('pointerdown', close, true)
        document.addEventListener('keydown', key, true)
        return () => { openPopovers -= 1; document.removeEventListener('pointerdown', close, true); document.removeEventListener('keydown', key, true) }
      }, [prefsOpen])
      useLayoutEffect(() => {
        if (!prefsOpen) { setPopBox(null); return }
        const place = () => {
          const rect = root.current?.getBoundingClientRect()
          if (!rect) return
          const width = Math.min(316, Math.max(240, innerWidth - 16))
          const gap = 10
          const roomRight = innerWidth - rect.right - gap, roomLeft = rect.left - gap
          const left = roomRight >= width || roomRight >= roomLeft ? rect.right + gap : rect.left - width - gap
          const heightLimit = Math.min(600, Math.max(240, innerHeight - 16))
          const top = Math.max(8, Math.min(innerHeight - 8 - heightLimit, rect.top))
          setPopBox({ left: Math.max(8, Math.min(innerWidth - width - 8, left)), top, width, maxHeight: heightLimit })
        }
        place()
        window.addEventListener('resize', place)
        return () => window.removeEventListener('resize', place)
      }, [prefsOpen, prefs.side, prefs.layout, prefs.width, prefs.height])

      const handle = resizable && !spot && !dock && element('div', {
        className: 'glc-resize', role: 'separator', tabIndex: 0, 'aria-orientation': 'vertical',
        'aria-label': '拖动调整目录宽度', 'aria-valuemin': WIDTH_MIN, 'aria-valuemax': WIDTH_MAX, 'aria-valuenow': Math.round(liveWidth ?? prefs.width),
        title: '拖动调整宽度 · 双击恢复默认', onPointerDown: startResize, onDoubleClick: () => { setLiveWidth(null); prefsStore.set({ width: DEFAULTS.width }) }, onKeyDown: resizeKeys })
      const bottomGrip = resizableY && !spot && !dock && element('div', {
        className: 'glc-resize-y', role: 'separator', tabIndex: 0, 'aria-orientation': 'horizontal',
        'aria-label': '拖动调整目录高度', 'aria-valuemin': HEIGHT_MIN, 'aria-valuemax': HEIGHT_MAX,
        'aria-valuenow': prefs.height || undefined, 'aria-valuetext': prefs.height ? `${prefs.height} 像素` : '自动',
        title: '拖动调整高度 · 双击恢复自动', onPointerDown: event => onHeightResizeStart?.(event, root.current?.getBoundingClientRect()),
        onDoubleClick: () => prefsStore.set({ height: 0 }), onKeyDown: heightKeys })

      const look = {
        '--glc-bg': `color-mix(in srgb, var(--surface) ${prefs.opacity}%, transparent)`,
        '--glc-radius': `${prefs.radius}px`,
        '--glc-blur': prefs.blur ? `blur(${prefs.blur}px) saturate(140%)` : 'none'
      }
      const panelStyle = { ...style, ...look, ...(liveWidth != null ? { width: liveWidth } : null) }
      return element('section', { ref: root, className: `glc-panel glc-${variant}`, style: panelStyle, 'data-glance': variant, 'data-side': prefs.side,
        'data-layout': prefs.layout, 'data-yield': floating && state.overRail && !!state.box?.railInset,
        'data-dragging': dragging || undefined, 'data-draggable': !!onDragStart || undefined,
        'aria-label': '会话章节', role: spot ? 'dialog' : 'navigation',
        onMouseEnter: model.stay, onMouseLeave: () => { hidePreview(); if (!dock) model.leave() },
        onPointerDown: event => { if (!dock && !spot && state.mode === 'hover' && !event.target.closest('[data-glance-pin]')) model.open('float') },
        onFocus: event => { if (!dock && state.mode === 'hover' && !event.target.closest?.('[data-glance-pin]')) model.open('float') } },
        head,
        resizable && handle,
        bottomGrip,
        (hasMore || busy || error) && element('button', { type: 'button', className: 'glc-earlier', disabled: busy, onClick: () => { anchorLoad(); model.earlier() } },
          busy ? '加载中…' : error || '加载更早的章节'),
        needle && search === 'full' && element('div', { className: 'glc-scope' }, hasMore ? `仅搜索已加载的 ${rows.length} 节 · 上方可加载更早` : `已搜索全部 ${rows.length} 节正文`),
        element('div', { ref: list, className: 'glc-list', onScroll: onListScroll },
          items.length ? element('div', { style: { height: listHeight, position: 'relative' } },
            items.slice(start, end).map((item, offset) => {
              const index = start + offset
              if (item.kind === 'group') return renderGroup(item, index)
              if (item.kind === 'snippet') return renderSnippet(item, index)
              return renderRow(item, index)
            }))
            : element('div', { className: 'glc-empty' }, needle ? '没有匹配的内容' : '当前回答中还没有标题')),
        element('div', { className: 'glc-foot' },
          tool('back', '返回上一处', () => { select(null); model.travel(true) }, !state.canBack),
          tool('next', '前进到下一处', () => { select(null); model.travel(false) }, !state.canForward),
          element('span', { className: 'glc-count', role: 'status' },
            copied === 'error' ? '剪贴板不可用' : needle ? `${hits} 项匹配` : `${turns} 轮 · ${total} 个标题`),
          spot ? element('span', null, '↑↓ 选择　空格预览　↵ 跳转') : null),
        peek && createPortal(element('aside', { className: 'glc-peek', style: { left: peek.left, top: peek.top } },
          element('small', null, `第 ${peek.entry.turn} 轮`), element('strong', null, peek.entry.title),
          element('p', null, peek.text)), document.body),
        prefsOpen && popBox && createPortal(element('aside', { className: 'glc-prefs-pop', role: 'dialog', 'aria-label': '目录设置',
          style: popBox, onMouseEnter: model.stay, onMouseLeave: () => { if (!dock) model.leave() } },
          element('div', { className: 'glc-prefs-head' },
            element('span', null, icon('gear', 14), '目录设置'),
            tool('close', '收起设置', () => setPrefsOpen(false))),
          element('div', { className: 'glc-prefs-body' }, element(SettingsBody, { compact: true }))), document.body))
    }

    const styles = `
      div[data-glance-rail=right]{margin-left:auto;left:auto;right:0}
      [data-chat-flow][data-glance-dock]{--glc-free:max(0px, (100% - var(--dsh-chat-content-width,100%)) / 2);--glc-gutter:max(var(--glc-space), var(--glc-free));width:calc(100% - var(--glc-space) - var(--glc-free))}
      [data-chat-flow][data-glance-dock=left]{margin-left:var(--glc-gutter)}
      [data-chat-flow][data-glance-dock=right]{margin-right:var(--glc-gutter)}
      [data-glance-rail=right]>nav{left:auto;right:12px}
      [data-glance-rail=right]>nav button[data-index]::before,[data-glance-rail=right]>nav button[data-index]::after{left:auto;right:0;transform-origin:100% 50%}
      [data-glance-rail=right]>nav>[role=tooltip]{left:auto;right:calc(100% + 10px)}
      .glc-entry,.glc-panel,.glc-peek,.glc-handle,.glc-prefs-pop {
        --ink:var(--dsw-alias-label-primary,CanvasText); --sub:var(--dsw-alias-label-secondary,GrayText);
        --dim:var(--dsw-alias-label-tertiary,GrayText); --surface:var(--dsw-alias-bg-layer-1,var(--dsw-alias-bg-base,Canvas));
        --line:var(--dsw-alias-border-l2,color-mix(in srgb,var(--ink) 10%,transparent));
        --tint:var(--dsw-alias-state-business-primary,#4267ef); --hover:var(--dsw-alias-interactive-bg-hover,color-mix(in srgb,var(--ink) 5%,transparent));
        font:var(--dsw-font-xs-13,13px/1.5 system-ui,sans-serif);color:var(--ink);box-sizing:border-box; -webkit-app-region:no-drag;
      }
      .glc-panel *,.glc-peek *,.glc-prefs-pop *{box-sizing:border-box}
      button.glc-entry,button.glc-handle,.glc-panel button,.glc-panel input,.glc-prefs-pop button,.glc-prefs-pop input{background:none;color:inherit;border:0;padding:0;margin:0;font:inherit;cursor:pointer;outline:none}
      button.glc-entry:focus-visible,button.glc-handle:focus-visible,.glc-panel button:focus-visible,.glc-panel input:focus-visible,.glc-prefs-pop button:focus-visible,.glc-prefs-pop input:focus-visible{outline:2px solid var(--tint);outline-offset:-2px}
      button.glc-entry,.glc-panel .glc-tool,.glc-prefs-pop .glc-tool {display:inline-flex;align-items:center;justify-content:center;height:27px;min-width:27px;border-radius:7px;color:var(--sub);transition:background .12s,color .12s}
      button.glc-entry{padding:0 7px;gap:5px;font-size:13px;white-space:nowrap}
      .glc-entry:hover,.glc-entry[aria-expanded=true],.glc-panel button.glc-tool:enabled:hover,.glc-prefs-pop button.glc-tool:enabled:hover{color:var(--ink);background:var(--hover)}
      button.glc-handle{position:fixed;z-index:18;width:28px;height:28px;display:grid;place-items:center;color:var(--dim);border-radius:8px;transition:color .14s,background .14s}
      button.glc-handle:hover,button.glc-handle[aria-expanded=true]{background:var(--hover);color:var(--ink)}
      .glc-panel{display:flex;flex-direction:column;min-height:0;min-width:0;overflow:hidden;pointer-events:auto;text-align:left;position:relative}
      .glc-float,.glc-spot,.glc-peek{border-radius:15px;background:var(--surface);box-shadow:0 0 0 1px color-mix(in srgb,var(--ink) 9%,transparent),0 9px 36px #10172b0f,0 2px 6px #10172b08;animation:glance-in .16s cubic-bezier(.18,.75,.2,1)}
      .glc-float{background:var(--glc-bg,var(--surface));border-radius:var(--glc-radius,15px);backdrop-filter:var(--glc-blur,none);-webkit-backdrop-filter:var(--glc-blur,none)}
      .glc-float{position:fixed;translate:0 -50%;z-index:1100;transform-origin:left center;transition:opacity .1s,width .12s}
      .glc-float[data-side=right]{transform-origin:right center}
      .glc-float[data-dragging=true],.glc-inspector[data-dragging=true]{transition:none;opacity:.94}
      .glc-float[data-yield=true]{opacity:0;visibility:hidden;pointer-events:none}
      .glc-inspector{position:fixed;z-index:1100;border-radius:0;background:var(--glc-bg,var(--surface));box-shadow:0 0 0 1px color-mix(in srgb,var(--ink) 8%,transparent),0 12px 40px #10172b14;backdrop-filter:var(--glc-blur,none);-webkit-backdrop-filter:var(--glc-blur,none)}
      .glc-inspector[data-side=left]{border-radius:0 var(--glc-radius,15px) var(--glc-radius,15px) 0}
      .glc-inspector[data-side=right]{border-radius:var(--glc-radius,15px) 0 0 var(--glc-radius,15px)}
      .glc-inspector[data-yield=true]{opacity:0;visibility:hidden;pointer-events:none}
      .glc-sidebar{width:100%;height:100%;padding:4px 6px 6px}
      .glc-shade{position:fixed;inset:0;background:#11182729;display:flex;justify-content:center;align-items:flex-start;padding:clamp(20px,15vh,180px) 14px 14px;z-index:1500;pointer-events:auto}
      .glc-spot{width:min(556px,100%);max-height:min(65vh,570px);border-radius:19px;box-shadow:0 24px 80px #0a162633,0 5px 12px #0a162609}
      .glc-set-card{width:100%;max-width:600px;border-radius:16px;background:var(--surface);box-shadow:0 0 0 1px color-mix(in srgb,var(--ink) 8%,transparent),0 1px 2px #10172b0a}
      .glc-set-scroll{overflow:auto;padding:18px 20px 20px;flex:1 1 auto;min-height:0}
      .glc-set{display:flex;flex-direction:column;gap:18px}
      .glc-section{display:flex;flex-direction:column;gap:8px}
      .glc-section-title{font-size:11px;font-weight:600;letter-spacing:.06em;color:var(--dim);padding-left:2px}
      .glc-section-card{border-radius:12px;background:color-mix(in srgb,var(--ink) 3.5%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 6%,transparent);overflow:hidden}
      .glc-section-card>*+*{border-top:1px solid color-mix(in srgb,var(--ink) 6%,transparent)}
      .glc-set-row{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:11px 14px}
      .glc-set-label{display:flex;flex-direction:column;gap:2px;min-width:0}
      .glc-set-label strong{font-size:13px;font-weight:600;line-height:1.35}
      .glc-set-label small{font-size:11.5px;line-height:1.45;color:var(--dim)}
      .glc-set-control{flex:none;width:196px;display:flex;flex-direction:column;gap:2px}
      .glc-set-value{align-self:flex-end;font-size:11px;line-height:1.2;color:var(--dim);font-variant-numeric:tabular-nums}
      .glc-seg{display:inline-flex;gap:2px;padding:2px;border-radius:9px;background:color-mix(in srgb,var(--ink) 5%,transparent);flex:none;margin-left:auto;max-width:100%}
      .glc-seg button{padding:5px 10px;border-radius:7px;font-size:12px;color:var(--sub);white-space:nowrap;transition:color .14s,background .14s,cursor .14s}
      .glc-seg button:hover{color:var(--ink)}
      .glc-seg button.on{color:var(--ink);background:var(--surface);box-shadow:0 1px 3px #10172b16,0 0 0 1px #10172b06}
      .glc-levels{display:inline-flex;gap:2px;padding:2px;border-radius:9px;background:color-mix(in srgb,var(--ink) 5%,transparent);flex:none;margin-left:auto}
      .glc-levels button{min-width:40px;padding:5px 8px;border-radius:7px;font-size:12px;font-variant-numeric:tabular-nums;color:var(--sub);transition:color .14s,background .14s}
      .glc-levels button:hover{color:var(--ink)}
      .glc-levels button.on{color:var(--ink);background:var(--surface);box-shadow:0 1px 3px #10172b16,0 0 0 1px #10172b06}
      .glc-switch{flex:none;margin-left:auto;width:34px;height:20px;border-radius:10px;background:color-mix(in srgb,var(--ink) 14%,transparent);position:relative;transition:background .16s}
      .glc-switch i{position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:var(--surface);box-shadow:0 1px 3px #10172b33;transition:transform .16s cubic-bezier(.18,.75,.2,1)}
      .glc-switch.on{background:var(--tint)}
      .glc-switch.on i{transform:translateX(14px)}
      .glc-range{--track:color-mix(in srgb,var(--ink) 12%,transparent);width:100%;height:20px;margin:0;padding:0;background:none;cursor:pointer;touch-action:pan-y;-webkit-appearance:none;appearance:none}
      .glc-range::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:linear-gradient(90deg,var(--tint) 0,var(--tint) var(--pct,0%),var(--track) var(--pct,0%),var(--track) 100%)}
      .glc-range::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:14px;height:14px;margin-top:-5px;border-radius:50%;background:var(--surface);box-shadow:0 1px 3px #10172b40,0 0 0 1px color-mix(in srgb,var(--ink) 14%,transparent);transition:transform .12s,box-shadow .12s}
      .glc-range:hover::-webkit-slider-thumb{box-shadow:0 1px 4px #10172b55,0 0 0 1px color-mix(in srgb,var(--tint) 55%,transparent)}
      .glc-range:active::-webkit-slider-thumb{transform:scale(1.12)}
      .glc-range::-moz-range-track{height:4px;border-radius:2px;background:var(--track)}
      .glc-range::-moz-range-progress{height:4px;border-radius:2px;background:var(--tint)}
      .glc-range::-moz-range-thumb{width:14px;height:14px;border:0;border-radius:50%;background:var(--surface);box-shadow:0 1px 3px #10172b40,0 0 0 1px color-mix(in srgb,var(--ink) 14%,transparent)}
      .glc-look{position:relative;height:136px;border-radius:12px;overflow:hidden;background:linear-gradient(135deg,color-mix(in srgb,var(--tint) 15%,var(--surface)),color-mix(in srgb,var(--tint) 5%,var(--surface)) 62%,var(--surface));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 7%,transparent)}
      .glc-look-bg{position:absolute;inset:46px 24px 44px;display:flex;flex-direction:column;gap:9px}
      .glc-look-bg i{display:block;height:6px;border-radius:3px;background:color-mix(in srgb,var(--ink) 16%,transparent)}
      .glc-look-card{position:absolute;right:20px;top:14px;width:46%;min-width:148px;max-width:232px;padding:12px 14px;display:flex;flex-direction:column;gap:8px;box-shadow:0 0 0 1px color-mix(in srgb,var(--ink) 9%,transparent),0 10px 28px #10172b1f;overflow:hidden;transition:background .16s,border-radius .16s}
      .glc-look-card b{display:block;height:7px;border-radius:3.5px;background:color-mix(in srgb,var(--ink) 28%,transparent)}
      .glc-look-card b:nth-child(1){width:62%}
      .glc-look-card b:nth-child(2){width:88%}
      .glc-look-card b:nth-child(3){width:72%}
      .glc-look-card b:nth-child(4){width:46%}
      .glc-look-tag{position:absolute;left:16px;bottom:12px;font-size:10.5px;letter-spacing:.04em;color:var(--dim)}
      .glc-set-card .glc-btn,.glc-prefs-pop .glc-btn{cursor:pointer}
      .glc-set-actions{display:flex;justify-content:flex-end;padding-top:2px}
      .glc-btn{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border-radius:8px;font-size:12px;color:var(--sub);background:color-mix(in srgb,var(--ink) 5%,transparent);transition:background .12s,color .12s}
      .glc-btn:hover{color:var(--ink);background:var(--hover)}
      .glc-set-compact{gap:14px}
      .glc-set-compact .glc-set-row:not(.glc-set-toggle){flex-direction:column;align-items:stretch;gap:8px;padding:10px 12px}
      .glc-set-compact .glc-set-toggle{padding:10px 12px;gap:14px}
      .glc-set-compact .glc-set-control{width:auto}
      .glc-set-compact .glc-seg,.glc-set-compact .glc-levels{display:flex;width:100%;align-self:stretch;margin-left:0}
      .glc-set-compact .glc-seg button{flex:1}
      .glc-set-compact .glc-levels button{flex:1;min-width:0;padding:5px 0}
      .glc-set-compact .glc-switch{margin-left:auto}
      .glc-prefs-pop{position:fixed;z-index:1400;display:flex;flex-direction:column;border-radius:16px;background:var(--surface);box-shadow:0 0 0 1px color-mix(in srgb,var(--ink) 10%,transparent),0 18px 50px #10172b2b,0 3px 8px #10172b14;overflow:hidden;animation:glance-in .16s cubic-bezier(.18,.75,.2,1);text-align:left}
      .glc-prefs-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:11px 10px 9px 14px;flex:none;font-size:13px;font-weight:600}
      .glc-prefs-head>span{display:inline-flex;align-items:center;gap:7px}
      .glc-prefs-head>span svg{color:var(--tint)}
      .glc-prefs-body{overflow:auto;padding:2px 12px 14px;flex:1 1 auto;min-height:0;overscroll-behavior:contain}
      .glc-head,.glc-foot{flex:none;padding:9px 10px;gap:2px}
      .glc-head{display:flex;align-items:center;padding:10px 9px 6px 10px;gap:3px}
      .glc-head-tools{display:flex;align-items:center;gap:1px;flex:none}
      .glc-panel[data-draggable=true] .glc-head{cursor:grab}
      .glc-panel[data-draggable=true] .glc-head:active{cursor:grabbing}
      .glc-spot .glc-head{padding:14px 10px 14px 14px;font-size:16px}
      .glc-foot,.glc-search,.glc-row{display:flex;align-items:center}
      .glc-search{gap:7px;color:var(--dim);flex:1;min-width:0;border-radius:10px}
      .glc-panel:not(.glc-spot) .glc-search{height:32px;margin-right:4px;padding:0 4px 0 9px;background:color-mix(in srgb,var(--ink) 4.5%,transparent);box-shadow:inset 0 0 0 1px transparent;transition:background .16s,box-shadow .16s}
      .glc-panel:not(.glc-spot) .glc-search:focus-within{background:var(--surface);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--tint) 46%,transparent),0 0 0 3px color-mix(in srgb,var(--tint) 10%,transparent)}
      .glc-search svg{flex:none}
      .glc-search:focus-within{color:var(--tint)}
      .glc-panel .glc-search input{cursor:text;flex:1;min-width:0;height:100%;color:var(--ink);box-shadow:none;background:none;text-overflow:ellipsis;white-space:nowrap;overflow:hidden}
      .glc-panel .glc-search input:focus-visible{outline:none}
      .glc-panel input::placeholder{color:var(--dim)}
      .glc-panel .glc-tool.glc-pin{color:var(--dim)}
      .glc-panel .glc-tool.glc-pin.on{color:var(--tint)}
      .glc-panel .glc-tool.glc-pin.on:enabled:hover{color:var(--tint);background:color-mix(in srgb,var(--tint) 12%,transparent)}
      .glc-list{overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:transparent transparent;padding:0 6px;margin:5px 3px 10px;flex:1 1 auto;min-height:0}
      .glc-list:hover{scrollbar-color:var(--line) transparent}
      .glc-panel .glc-group{display:flex;position:absolute;align-items:center;text-align:left;left:0;right:0;width:100%;gap:6px;color:var(--dim);font-size:11.5px;font-weight:500;line-height:18px;font-variant-numeric:tabular-nums;padding:0 9px 0 4px;white-space:nowrap;border-radius:6px}
      .glc-group i{height:1px;background:color-mix(in srgb,var(--ink) 8%,transparent);flex:1;margin:0 3px;min-width:12px}
      .glc-group small{font-size:11px}
      .glc-group svg{transition:transform .15s;flex:none}
      .glc-group[aria-expanded=true] svg{transform:rotate(90deg)}
      .glc-group[data-current=true] span:first-of-type{color:var(--tint)}
      .glc-group .glc-summary{margin-left:5px;max-width:65%;text-overflow:ellipsis;overflow:hidden;font-size:13px;color:var(--sub)}
      .glc-panel button.glc-group:hover{color:var(--ink)}
      .glc-row{position:absolute;left:0;right:0;gap:6px;border-radius:8px;color:var(--sub);padding-right:5px;transition:background .12s}
      .glc-major{font-weight:550;color:var(--ink);font-size:13.5px}
      .glc-plain{font-size:12.5px;font-weight:400;color:var(--dim)}
      .glc-row:not(.glc-major):not(.glc-hit)::after{content:'';position:absolute;left:18px;top:0;bottom:0;width:1px;background:color-mix(in srgb,var(--ink) 10%,transparent);pointer-events:none}
      .glc-row:hover,.glc-row:focus-within{background:var(--hover)}
      .glc-row.glc-picked{background:color-mix(in srgb,var(--tint) 7%,transparent);color:var(--tint)}
      .glc-picked::before{content:'';position:absolute;left:5px;width:2px;top:29%;height:42%;border-radius:3px;background:var(--tint);pointer-events:none}
      .glc-row .glc-jump{display:flex;align-items:center;gap:8px;text-align:left;flex:1;min-width:0;height:100%;border-radius:6px}
      .glc-row.glc-hit .glc-jump{font-weight:500;color:var(--ink)}
      .glc-row.glc-title-hit .glc-jump span{color:var(--tint)}
      .glc-jump span,.glc-jump small,.glc-peek strong{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .glc-jump span{flex:1;min-width:0}
      .glc-row .glc-tool{opacity:0;flex:none;width:24px;height:24px;min-width:24px;border-radius:6px;margin-right:1px;color:var(--dim);transition:opacity .12s,background .12s,color .12s}
      .glc-row .glc-tool svg{width:16px;height:16px}
      .glc-row:hover .glc-tool,.glc-row:focus-within .glc-tool{opacity:1}
      .glc-row .glc-tool:hover{color:var(--ink);background:color-mix(in srgb,var(--ink) 8%,transparent)}
      .glc-row .glc-tool.done,.glc-row .glc-tool.done:hover{color:var(--tint)}
      .glc-panel .glc-snippet{position:absolute;left:0;right:0;padding:0 10px 3px 12px;color:var(--dim);font-size:12px;line-height:18px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;text-align:left;border-radius:6px}
      .glc-panel .glc-snippet:hover{color:var(--sub);background:var(--hover)}
      .glc-snippet span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .glc-mark{background:color-mix(in srgb,var(--tint) 18%,transparent);color:inherit;border-radius:3px;padding:0 1px}
      .glc-scope{flex:none;padding:4px 14px 0;font-size:11px;color:var(--dim)}
      .glc-resize{position:absolute;top:0;bottom:0;width:6px;cursor:col-resize;z-index:4;touch-action:none}
      .glc-panel[data-side=left] .glc-resize{right:0}
      .glc-panel[data-side=right] .glc-resize{left:0}
      .glc-resize::after{content:'';position:absolute;top:50%;width:3px;height:34px;margin-top:-17px;border-radius:3px;background:transparent;transition:background .14s}
      .glc-panel[data-side=left] .glc-resize::after{right:1px}
      .glc-panel[data-side=right] .glc-resize::after{left:1px}
      .glc-resize:hover::after,.glc-resize:focus-visible::after{background:color-mix(in srgb,var(--tint) 45%,transparent)}
      .glc-resize-y{position:absolute;left:14px;right:14px;bottom:0;height:7px;cursor:ns-resize;z-index:4;touch-action:none}
      .glc-resize-y::after{content:'';position:absolute;left:50%;bottom:2px;width:28px;height:3px;margin-left:-14px;border-radius:3px;background:color-mix(in srgb,var(--ink) 12%,transparent);transition:background .14s}
      .glc-resize-y:hover::after,.glc-resize-y:focus-visible::after{background:color-mix(in srgb,var(--tint) 45%,transparent)}
      .glc-foot{color:var(--dim);font-size:11.5px;border-top:1px solid color-mix(in srgb,var(--ink) 7%,transparent);padding:8px 11px;white-space:nowrap}
      .glc-count{flex:1;margin-left:6px;min-width:0;overflow:hidden;text-overflow:ellipsis}
      .glc-panel button:disabled,.glc-prefs-pop button:disabled{opacity:.34;cursor:default}
      .glc-empty{text-align:center;color:var(--dim);padding:22px 4px}
      .glc-panel .glc-earlier{color:var(--tint);font-size:12px;padding:7px 12px 2px}
      .glc-peek{position:fixed;z-index:1550;pointer-events:none;width:min(316px,calc(100vw - 16px));max-height:196px;overflow:hidden;padding:14px 17px}
      .glc-peek strong{font-size:14px;margin:4px 0 6px}
      .glc-peek p{color:var(--sub);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:5;overflow:hidden;line-height:21px;white-space:pre-line;overflow-wrap:anywhere;margin:0}
      @keyframes glance-in{from{opacity:0;transform:scale(.976) translateY(3px)}to{opacity:1;transform:none}}
      @media(max-width:850px){.glc-entry span{display:none}}
    `

    function apply(ctx) {
      ctx.effect(() => {
        const sheet = document.createElement('style')
        sheet.textContent = styles
        document.head.append(sheet)
        return () => sheet.remove()
      }, 'Glance: 目录样式')
      const models = new Map()
      function useModel(sessionId) {
        const model = useMemo(() => {
          if (!models.has(sessionId)) models.set(sessionId, createModel(ctx, sessionId))
          return models.get(sessionId)
        }, [sessionId])
        useLayoutEffect(() => {
          model.uses = (model.uses ?? 0) + 1
          return () => { if (!--model.uses) queueMicrotask(() => { if (!model.uses) models.delete(sessionId) }) }
        }, [model])
        return [model, useSyncExternalStore(model.subscribe, model.snapshot)]
      }
      function Header({ sessionId }) {
        const [model, state] = useModel(sessionId)
        const prefs = usePrefs()
        const ref = useRef(null)
        const [drag, setDrag] = useState(null)
        const [size, setSize] = useState(null)
        useLayoutEffect(() => model.connect(ref.current), [model])
        const { box, mode, dock, rows } = state
        const side = prefs.side
        const floating = mode === 'hover' || mode === 'float'
        const handle = !dock && box?.handle && mode !== 'spot' && rows.length > 0
        const edge = box ? side === 'left' ? box.left : innerWidth - box.right : 0
        const inset = box?.railInset || (prefs.layout === 'float' ? (box?.handle ? 47 : 10) : 0)
        const middle = box ? (box.top + box.bottom) / 2 : 0
        const available = box ? box.right - box.left - inset : 0
        const maxWidth = box ? Math.max(WIDTH_MIN, Math.min(WIDTH_MAX, available - (prefs.pinned ? 340 : 10))) : WIDTH_MAX
        const width = Math.min(prefs.width, maxWidth)
        const reserved = prefs.pinned && !dock && available >= width + 280 ? width + inset : 0
        useEffect(() => {
          if (reserved && !mode) model.open('float')
        }, [reserved, mode, model])
        useLayoutEffect(() => {
          model.reserve(side, reserved)
        }, [model, side, reserved, box])

        function startDrag(event) {
          if (prefs.position !== 'drag' || event.button !== 0) return
          event.preventDefault()
          const startX = event.clientX
          let dx = 0
          setDrag({ dx: 0 })
          const move = moveEvent => { dx = moveEvent.clientX - startX; setDrag({ dx }) }
          const up = upEvent => {
            window.removeEventListener('pointermove', move)
            window.removeEventListener('pointerup', up)
            window.removeEventListener('pointercancel', up)
            setDrag(null)
            const total = dx
            if (Math.abs(total) < 12) return
            const center = side === 'left' ? edge + inset + width / 2 : innerWidth - edge - inset - width / 2
            const next = center + total < innerWidth / 2 ? 'left' : 'right'
            model.setSide(next)
          }
          window.addEventListener('pointermove', move)
          window.addEventListener('pointerup', up)
          window.addEventListener('pointercancel', up)
        }

        function startResizeY(event, rect) {
          if (prefs.position !== 'drag' || event.button !== 0) return
          event.preventDefault(); event.stopPropagation()
          const startY = event.clientY
          const startHeight = clampHeight(rect?.height || prefs.height || 480) || HEIGHT_MIN
          const anchor = rect?.top ?? (box?.top ?? 0)
          setSize({ height: startHeight, top: anchor })
          const move = moveEvent => setSize({ height: Math.max(HEIGHT_MIN, clampHeight(startHeight + moveEvent.clientY - startY)), top: anchor })
          const up = upEvent => {
            window.removeEventListener('pointermove', move)
            window.removeEventListener('pointerup', up)
            window.removeEventListener('pointercancel', up)
            setSize(null)
            prefsStore.set({ height: Math.max(HEIGHT_MIN, clampHeight(startHeight + upEvent.clientY - startY)) })
          }
          window.addEventListener('pointermove', move)
          window.addEventListener('pointerup', up)
          window.addEventListener('pointercancel', up)
        }

        const common = { model, state, maxWidth, dragging: !!drag, onDragStart: prefs.position === 'drag' ? startDrag : undefined,
          onHeightResizeStart: prefs.position === 'drag' ? startResizeY : undefined }
        const dragStyle = drag ? { transform: `translateX(${drag.dx}px)`, transition: 'none' } : undefined
        const room = box ? box.bottom - box.top : 0
        const heightCap = size ? size.height : prefs.height
        const floatCard = floating && box && element(Panel, { ...common, variant: 'float',
          style: { top: size ? size.top : middle, [side]: edge + inset, width,
            maxHeight: Math.min(heightCap || 590, Math.max(164, room - 24)),
            ...(size ? { translate: '0 0', transition: 'none' } : null), ...dragStyle } })
        const inspectorCard = floating && box && prefs.layout === 'inspector' && element(Panel, { ...common, variant: 'inspector',
          style: { top: box.top, [side]: edge + inset, width, height: Math.min(heightCap || room, room),
            ...(size ? { transition: 'none' } : null), ...dragStyle } })
        const trigger = element('button', {
          ref, type: 'button', className: 'glc-entry', 'data-glance': 'entry', title: '会话目录 · Alt + K 搜索', 'aria-label': '会话目录',
          'aria-expanded': !!mode || dock, onClick: () => mode ? model.dismiss() : model.open(dock ? 'spot' : 'float')
        }, icon('index', 17), element('span', null, '目录'))
        return element(React.Fragment, null, trigger, createPortal(element(React.Fragment, null,
          handle && (!floating || inset) ? element('button', {
            type: 'button', className: 'glc-handle', 'aria-label': '展开会话目录', 'aria-expanded': floating,
            style: { top: box.handleTop, [side]: edge + box.handleInset },
            onMouseEnter: () => mode === 'float' ? model.stay() : model.open('hover'), onMouseLeave: model.leave,
            onClick: () => mode === 'float' ? model.dismiss() : model.open('float')
          }, icon('index', 16)) : null,
          prefs.layout === 'float' ? floatCard : inspectorCard,
          mode === 'spot' && element('div', { className: 'glc-shade' }, element(Panel, { ...common, variant: 'spot' }))
        ), document.body))
      }
      function Dock({ sessionId, useTabInfo }) {
        const { tab } = useTabInfo()
        const [model, state] = useModel(sessionId)
        useLayoutEffect(() => {
          if (!tab.visible) return
          model.patch({ dock: true })
          return () => model.patch({ dock: false })
        }, [model, tab.visible])
        return tab.visible ? element(Panel, { model, state, variant: 'sidebar', undock: () => { tab.actions.close(); model.open('float') } }) : null
      }
      const slot = (name, component) => ctx.effect(() => ctx.slots.inject(name, () =>
        ctx.slots.register(name.endsWith('.actions') ? { name, id: tabId } : { name, key: tabId }, component)), `Glance: ${name}`)
      ctx.effect(() => ctx.sidebarRightTabs.register({ id: tabId, kind, title: () => '目录' }), 'Glance: 目录标签')
      slot('conversation.session.header.actions', Header)
      slot('sidebar.right.pane.tab', Dock)
      slot('sidebar.right.pane.tab.title', () => '目录')
      // 插件详情页设置位：DSH 0.1.7+ / 0.3 的 keyed 槽位，key 为包名（见 plugins.bundle.config）
      ctx.effect(() => ctx.slots.inject('plugins.bundle.config', () =>
        ctx.slots.register({ name: 'plugins.bundle.config', key: 'dsh-toc' }, SettingsCard)), 'dsh-toc: 插件设置')
      // 旧宿主（0.1.x）的 settings.plugin.item 槽位，存在时同样显示设置
      ctx.effect(() => ctx.slots.inject('settings.plugin.item', () =>
        ctx.slots.register({ name: 'settings.plugin.item', key: 'dsh-toc' }, SettingsSlot)), 'dsh-toc: 旧版插件设置')
    }
    return { inject, apply }
  }
})
