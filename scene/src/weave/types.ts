export type CardKind = 'text' | 'image'

export interface Toast {
  id: number
  text: string
  kind: 'info' | 'error'
}

export type AnchorSide = 'top' | 'right' | 'bottom' | 'left'

/** 连线锚点：贴在卡片某一边的 t（0~1）位置，缩放卡片时仍然贴边 */
export interface Anchor {
  side: AnchorSide
  t: number
}

export type MarkKind = 'pen' | 'arrow' | 'rect' | 'ellipse'

/** 图片上的标注，坐标按卡片宽高归一化 */
export interface Mark {
  id: string
  kind: MarkKind
  color: string
  /** 线宽，占卡片宽度的比例 */
  width: number
  points?: Array<{ x: number; y: number }>
  x1?: number
  y1?: number
  x2?: number
  y2?: number
}

export interface Card {
  id: string
  kind: CardKind
  x: number
  y: number
  w: number
  h: number
  /** 文字卡片的富文本 HTML（实体卡里是“这个语境中的角色/说明”） */
  html?: string
  /** 图片卡片引用的资源 id */
  assetId?: string
  /** 卡片配色 id，见 CARD_TONES */
  color?: string
  /** 全局实体身份；有值表示这张卡是某个实体在本画布中的一次出现 */
  entityId?: string
  /** 旧版原文段落锚点 */
  sourceIds?: string[]
  /** 直接指向电子书的页码与选区，不复制电子书正文 */
  documentRefs?: DocumentAnchor[]
  /** 图片上的手绘标注 */
  marks?: Mark[]
  createdAt: number
}

export interface Link {
  id: string
  from: string
  to: string
  label: string
  color: string
  dashed?: boolean
  /** -2..+2，关系强弱/正负 */
  strength?: number
  fromAnchor?: Anchor
  toAnchor?: Anchor
}

/**
 * 连线端点除了卡片 id，还可以是「另一条连线的标签」。
 * 用 `edge__<linkId>` 表示，画布会在标签位置生成一个隐形锚点节点，
 * 这样关系本身也能被拉线（支撑/限定/反例……）。
 */
export const EDGE_ENDPOINT_PREFIX = 'edge__'
export const edgeEndpointId = (linkId: string) => `${EDGE_ENDPOINT_PREFIX}${linkId}`
export const isEdgeEndpoint = (id: string | undefined | null): id is string =>
  Boolean(id && id.startsWith(EDGE_ENDPOINT_PREFIX))
export const edgeEndpointLinkId = (id: string) => id.slice(EDGE_ENDPOINT_PREFIX.length)

// ---------- 时间结构 ----------

export type BoardKind = 'period' | 'process'

/** 一张画布对应的一段时间；全部可选 */
export interface BoardPeriod {
  start?: string
  end?: string
  label?: string
}

export interface Branch {
  id: string
  name: string
  order: number
}

/**
 * 画布：
 * - period：一段时间里的状态，放卡片和关系
 * - process：一段过程，既是一张总览画布，也是一组子画布（按 branch + order 排）
 */
export interface Board {
  id: string
  name: string
  cards: Card[]
  links: Link[]

  kind: BoardKind
  parentId: string | null
  branchId: string | null
  order: number

  period?: BoardPeriod
  summary?: string
  /** 仅 process：分支列表 */
  branches?: Branch[]
}

// ---------- 实体 ----------

export interface Entity {
  id: string
  name: string
  /** 见 ENTITY_TYPES */
  type: string
  color: string
  aliases?: string[]
  /** 全笔记库术语库中的术语 id */
  termId?: string
}

export interface EntityTypeMeta {
  id: string
  label: string
  color: string
}

export const ENTITY_TYPES: EntityTypeMeta[] = [
  { id: 'org', label: '组织', color: '#4fb3a3' },
  { id: 'person', label: '人物', color: '#e06c75' },
  { id: 'concept', label: '概念', color: '#8b7cf6' },
  { id: 'place', label: '地点', color: '#6ea8fe' },
  { id: 'event', label: '事件', color: '#e0a458' },
  { id: 'other', label: '其他', color: '#8b94a7' },
]

export const ENTITY_TYPE_MAP: Record<string, EntityTypeMeta> = Object.fromEntries(
  ENTITY_TYPES.map((t) => [t.id, t]),
)

export function entityTypeMeta(type?: string): EntityTypeMeta {
  return ENTITY_TYPE_MAP[type ?? 'other'] ?? ENTITY_TYPE_MAP.other
}

// ---------- 故事板（故事线视图上的自由画板层） ----------

export interface StoryNote {
  id: string
  kind: 'text' | 'image'
  x: number
  y: number
  w: number
  h: number
  /** 文字卡片的纯文本 */
  text?: string
  /** 图片卡片引用的资源 id */
  assetId?: string
  /** 卡片配色 id，见 CARD_TONES */
  color?: string
  createdAt: number
}

export interface StoryLink {
  id: string
  /** 节点 key：b:<boardId> | n:<noteId> */
  from: string
  to: string
  label: string
  color: string
  dashed?: boolean
}

/** 挂在一条连线上的卡片注解，key 是 React Flow 的边 id（t:… 或 s:…） */
export interface StoryEdgeCard {
  text: string
  color?: string
}

export type StoryLayoutMode = 'network' | 'tree'

/**
 * 故事线的自由画板层：
 * - positions：手动拖过的节点位置，覆盖自动布局
 * - notes：自由文字/图片卡片
 * - links：自由连线（树结构连线是自动生成的，不在这里）
 * - edgeCards：连线卡片注解
 * - layoutMode：没有手动位置时默认铺成网状还是树状
 */
export interface StoryBoardState {
  positions: Record<string, { x: number; y: number }>
  notes: StoryNote[]
  links: StoryLink[]
  edgeCards: Record<string, StoryEdgeCard>
  layoutMode: StoryLayoutMode
}

export function emptyStoryBoard(): StoryBoardState {
  return {
    positions: {},
    notes: [],
    links: [],
    edgeCards: {},
    layoutMode: 'network',
  }
}

export const storyBoardKey = (id: string) => `b:${id}`
export const storyBranchKey = (id: string) => `br:${id}`
export const storyAddKey = (id: string) => `add:${id}`
export const storyNoteKey = (id: string) => `n:${id}`

// ---------- 资料与术语 ----------

export interface SourcePassage {
  id: string
  /** 书名、文章名或资料集名称 */
  work: string
  /** 章节、页码、段落编号等定位信息 */
  locator: string
  /** 在作品原文中的顺序 */
  order?: number
  original: string
  translation: string
  note?: string
  url?: string
  createdAt: number
  updatedAt: number
}

export interface Term {
  id: string
  source: string
  target: string
  type: string
  note?: string
  createdAt: number
  updatedAt: number
}

export interface DocumentAnchor {
  documentId: string
  page: number
  /** 用户在当前页选中的原文，用于回跳后的定位和高亮 */
  quote?: string
}

// ---------- 项目 ----------

export interface Project {
  version: 3
  id: string
  name: string
  boards: Board[]
  entities: Entity[]
  rootId: string
  /** assetId -> dataURL。图片单独存，撤销快照就不用复制大字符串 */
  assets: Record<string, string>
  /** 故事线自由画板层 */
  story: StoryBoardState
  /** 旧版原文段落；电子书正文不在这里复制 */
  sources: SourcePassage[]
  /** 当前笔记关联的全局电子书库文档 id */
  documentIds: string[]
  createdAt: number
  updatedAt: number
}

export interface CardTone {
  id: string
  label: string
  bg: string
  ink: string
}

export const CARD_TONES: CardTone[] = [
  { id: 'paper', label: '米白', bg: '#f6f1e4', ink: '#2c2a24' },
  { id: 'white', label: '纯白', bg: '#ffffff', ink: '#23262c' },
  { id: 'sky', label: '浅蓝', bg: '#e2ecfb', ink: '#1e2f46' },
  { id: 'mint', label: '浅绿', bg: '#e3f1e2', ink: '#20371f' },
  { id: 'rose', label: '浅粉', bg: '#f9e5e6', ink: '#44201f' },
  { id: 'sand', label: '浅黄', bg: '#fbefc7', ink: '#3c3015' },
  { id: 'night', label: '深色', bg: '#242a35', ink: '#e9edf5' },
]

export const TONE_MAP: Record<string, CardTone> = Object.fromEntries(
  CARD_TONES.map((t) => [t.id, t]),
)

export const LINK_COLORS = [
  '#6ea8fe',
  '#8b7cf6',
  '#4fb3a3',
  '#e0a458',
  '#e06c75',
  '#8b94a7',
  '#d0d6e2',
]

export const uid = (prefix: string) =>
  `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`

export function emptyProject(name = '我的概念板'): Project {
  const now = Date.now()
  const rootId = uid('board')
  const branchId = uid('branch')
  const root: Board = {
    id: rootId,
    name: '大进程',
    kind: 'process',
    parentId: null,
    branchId: null,
    order: 0,
    cards: [],
    links: [],
    period: {},
    summary: '',
    branches: [{ id: branchId, name: '主线', order: 0 }],
  }
  return {
    version: 3,
    id: uid('proj'),
    name,
    boards: [root],
    entities: [],
    rootId,
    assets: {},
    story: emptyStoryBoard(),
    sources: [],
    documentIds: [],
    createdAt: now,
    updatedAt: now,
  }
}

export type ProjectTemplate = 'blank' | 'investigation'

export function projectFromTemplate(name: string, template: ProjectTemplate = 'blank'): Project {
  const p = emptyProject(name)
  const root = p.boards[0]
  if (template === 'blank') {
    const branchId = root.branches![0].id
    const periodId = uid('board')
    p.boards.push({
      id: periodId,
      name: '第一段',
      kind: 'period',
      parentId: root.id,
      branchId,
      order: 0,
      cards: [],
      links: [],
      period: {},
      summary: '',
    })
    return p
  }

  const definitions = [
    ['事实与线索', '01 已知事实与线索', '区分亲眼确认的事实、他人陈述和推测；每条线索标注来源。'],
    ['关系与指向', '02 关系与指向', '连接人物、地点、事件和线索；连线使用支撑/指向/矛盾/排除等有语义的标签。'],
    ['追踪状态', '03 待查、已查与已排除', '每条待查事项写追踪理由和下一步；状态使用已查、待查、已排除。'],
  ]

  root.name = '调查总览：已知事实 → 支撑或指向 → 追踪状态'
  root.summary = '线索不套固定结论；每条线索都写清已知事实、支撑或指向、追踪理由和状态。'
  root.branches = definitions.map(([branchName], order) => ({
    id: uid('branch'),
    name: branchName,
    order,
  }))
  root.branches.forEach((branch, order) => {
    p.boards.push({
      id: uid('board'),
      name: definitions[order][1],
      kind: 'period',
      parentId: root.id,
      branchId: branch.id,
      order,
      cards: [],
      links: [],
      period: {},
      summary: definitions[order][2],
    })
  })
  return p
}

export function toneOf(card: Card): CardTone {
  return TONE_MAP[card.color ?? 'paper'] ?? CARD_TONES[0]
}

export function cardPlainText(card: Card): string {
  if (card.kind !== 'text') return '图片'
  return (card.html ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(div|p|li)>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim()
}

// ---------- 树辅助 ----------

export function findBoard(project: Project, id: string | null | undefined): Board | undefined {
  if (!id) return undefined
  return project.boards.find((b) => b.id === id)
}

export function mainBranch(project: Project, processId: string): Branch | undefined {
  const p = findBoard(project, processId)
  return p?.branches?.slice().sort((a, b) => a.order - b.order)[0]
}

export function childrenOf(
  project: Project,
  parentId: string,
  branchId?: string | null,
): Board[] {
  return project.boards
    .filter((b) => b.parentId === parentId && (branchId == null || b.branchId === branchId))
    .sort((a, b) => a.order - b.order)
}

export function nextOrder(project: Project, parentId: string, branchId: string | null): number {
  const siblings = childrenOf(project, parentId, branchId)
  return siblings.length ? Math.max(...siblings.map((b) => b.order)) + 1 : 0
}

/** 深度优先展开，用于侧栏和“上一段”计算 */
export function flattenBoards(project: Project): Array<{ board: Board; depth: number }> {
  const out: Array<{ board: Board; depth: number }> = []
  const seen = new Set<string>()

  const visit = (id: string, depth: number) => {
    const b = findBoard(project, id)
    if (!b || seen.has(b.id)) return
    seen.add(b.id)
    out.push({ board: b, depth })
    const kids = project.boards
      .filter((x) => x.parentId === b.id)
      .sort((a, b2) => {
        const ba = b.branches?.find((x) => x.id === a.branchId)?.order ?? 0
        const bb = b.branches?.find((x) => x.id === b2.branchId)?.order ?? 0
        return ba - bb || a.order - b2.order
      })
    for (const k of kids) visit(k.id, depth + 1)
  }

  if (findBoard(project, project.rootId)) visit(project.rootId, 0)

  // 没有挂到根上的画布也列出来，避免“消失”
  for (const b of project.boards) {
    if (!seen.has(b.id)) {
      seen.add(b.id)
      out.push({ board: b, depth: 0 })
    }
  }
  return out
}

export function boardPath(project: Project, id: string): Board[] {
  const path: Board[] = []
  const seen = new Set<string>()
  let cur = findBoard(project, id)
  while (cur && !seen.has(cur.id)) {
    path.unshift(cur)
    seen.add(cur.id)
    cur = findBoard(project, cur.parentId)
  }
  return path
}

export function periodText(board: Board | undefined): string {
  if (!board) return ''
  const p = board.period
  if (!p) return ''
  if (p.label?.trim()) return p.label.trim()
  const s = p.start?.trim()
  const e = p.end?.trim()
  if (s && e) return `${s}–${e}`
  return s || e || ''
}

/** 一段过程在主线上的“出口”：第一个分支里最后一个能落到的 period */
function lastPeriodOf(project: Project, node: Board): Board | undefined {
  if (node.kind === 'period') return node
  const branches = (node.branches ?? []).slice().sort((a, b) => a.order - b.order)
  for (const br of branches) {
    const steps = childrenOf(project, node.id, br.id)
    for (let i = steps.length - 1; i >= 0; i--) {
      const r = lastPeriodOf(project, steps[i])
      if (r) return r
    }
  }
  return undefined
}

/**
 * 这张画布所在分支的“上一段”：
 * - 先看同父同分支里前一个兄弟；
 * - 前一个是过程，就取它在第一条分支上的出口；
 * - 没有前一个兄弟，就爬回父过程，继续找父过程之前的兄弟。
 */
export function previousPeriod(project: Project, boardId: string): Board | undefined {
  let cur = findBoard(project, boardId)
  const seen = new Set<string>()
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id)
    if (!cur.parentId) return undefined
    const siblings = childrenOf(project, cur.parentId, cur.branchId)
    const idx = siblings.findIndex((b) => b.id === cur!.id)
    if (idx > 0) {
      return lastPeriodOf(project, siblings[idx - 1])
    }
    // 当前是所在分支的第一步：把父过程当成上一层的节点
    cur = findBoard(project, cur.parentId)
  }
  return undefined
}

export function subtreeIds(project: Project, rootId: string): string[] {
  const out: string[] = []
  const visit = (id: string) => {
    out.push(id)
    for (const b of project.boards) {
      if (b.parentId === id) visit(b.id)
    }
  }
  visit(rootId)
  return out
}

export function toneForEntity(type?: string): string {
  switch (type) {
    case 'org':
      return 'mint'
    case 'person':
      return 'rose'
    case 'concept':
      return 'sky'
    case 'place':
      return 'sky'
    case 'event':
      return 'sand'
    default:
      return 'paper'
  }
}
