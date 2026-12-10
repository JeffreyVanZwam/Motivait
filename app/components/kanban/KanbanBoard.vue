<script setup lang="ts">
import { motion } from 'motion-v'
import { kanbanBoardSchema, kanbanColumnCap, laneTitle, type KanbanBoard, type KanbanColumn } from '~~/shared/kanban'

type DragItem = { kind: 'card' | 'column', id: string }
type DropTarget = { kind: 'card' | 'column', id: string, columnId: string }
type Editor = { columnId: string, cardId: string | null, title: string, body: string }
type Confirm = { kind: 'card' | 'column', id: string, name: string }

const { t, locale } = useI18n()
const api = useRequestFetch()
const busy = ref(false)
const error = ref('')
const drag = ref<DragItem | null>(null)
const over = ref<DropTarget | null>(null)
const menuCardId = ref('')
const columnMenuId = ref('')
const menuBox = ref({ top: '0px', left: '0px' })
const renamingId = ref('')
const renameDraft = ref('')
const renameInput = ref<HTMLInputElement | null>(null)
const addingColumn = ref(false)
const columnDraft = ref('')
const editor = ref<Editor | null>(null)
const confirm = ref<Confirm | null>(null)
const reduceMotion = ref(false)
let refreshTimer = 0
let refreshQueued = false

const { data, refresh, error: loadError, status } = await useAsyncData('kanban-board', async () => {
  return kanbanBoardSchema.parse(await api<KanbanBoard>('/api/kanban'))
})

const language = computed(() => locale.value === 'en' ? 'en' : 'nl')
const columns = computed(() => data.value?.columns || [])
const cardTotal = computed(() => columns.value.reduce((sum, column) => sum + column.cards.length, 0))

function label(column: KanbanColumn) {
  return laneTitle(column.key, column.title, language.value)
}

const editorLabel = computed(() => {
  const column = columns.value.find(item => item.id === editor.value?.columnId)
  return column ? label(column) : ''
})

function bindRename(el: unknown) {
  renameInput.value = el instanceof HTMLInputElement ? el : null
}

function placeMenu(event: MouseEvent) {
  const button = event.currentTarget
  if (!(button instanceof HTMLElement)) return
  const rect = button.getBoundingClientRect()
  const width = 192
  menuBox.value = {
    top: `${rect.bottom + 4}px`,
    left: `${Math.min(window.innerWidth - width - 8, Math.max(8, rect.right - width))}px`,
  }
}

function closeMenus() {
  menuCardId.value = ''
  columnMenuId.value = ''
}

function columnHot(id: string) {
  return drag.value?.kind === 'card' && over.value?.columnId === id
}

function cardHot(id: string) {
  return drag.value?.kind === 'card' && over.value?.kind === 'card' && over.value.id === id && drag.value.id !== id
}

function closeMenu(event: PointerEvent) {
  const target = event.target
  if (target instanceof Element && target.closest('[data-kanban-menu]')) return
  menuCardId.value = ''
  columnMenuId.value = ''
}

function scheduleRefresh() {
  window.clearTimeout(refreshTimer)
  refreshTimer = window.setTimeout(() => {
    if (drag.value || editor.value || confirm.value || renamingId.value) {
      refreshQueued = true
      return
    }
    refresh()
  }, 150)
}

function flushRefresh() {
  if (!refreshQueued || drag.value || editor.value || confirm.value || renamingId.value) return
  refreshQueued = false
  refresh()
}

watch([drag, editor, confirm, renamingId], flushRefresh)

onMounted(async () => {
  reduceMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.addEventListener('pointerdown', closeMenu)
  const pb = useNuxtApp().$pb
  const token = useCookie('pb_auth').value
  if (!token) return
  pb.authStore.save(token)
  try {
    await pb.collection('kanban_columns').subscribe('*', scheduleRefresh)
    await pb.collection('kanban_cards').subscribe('*', scheduleRefresh)
  }
  catch {
    // Het bord blijft werken via de API als de live verbinding ontbreekt.
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', closeMenu)
  window.clearTimeout(refreshTimer)
  const pb = useNuxtApp().$pb
  pb.collection('kanban_columns').unsubscribe('*')
  pb.collection('kanban_cards').unsubscribe('*')
})

async function apply(path: string, options: { method: 'POST' | 'PATCH' | 'DELETE', body?: Record<string, unknown> }) {
  busy.value = true
  error.value = ''
  try {
    data.value = kanbanBoardSchema.parse(await api<KanbanBoard>(path, options))
  }
  catch (cause) {
    error.value = errorText(cause) || t('common.error')
  }
  finally {
    busy.value = false
  }
}

function onDragStart(event: DragEvent, kind: DragItem['kind'], id: string) {
  drag.value = { kind, id }
  menuCardId.value = ''
  columnMenuId.value = ''
  event.dataTransfer?.setData('text/plain', `${kind}:${id}`)
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}

function onDragEnd() {
  drag.value = null
  over.value = null
  flushRefresh()
}

function readDrag(event: DragEvent): DragItem | null {
  const raw = event.dataTransfer?.getData('text/plain') || ''
  const split = raw.indexOf(':')
  const kind = raw.slice(0, split)
  const id = raw.slice(split + 1)
  if ((kind === 'card' || kind === 'column') && id) return { kind, id }
  return drag.value
}

function onDragOver(event: DragEvent, target: DropTarget) {
  if (!drag.value || busy.value) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  over.value = target
}

async function onDrop(event: DragEvent, target: DropTarget) {
  event.preventDefault()
  event.stopPropagation()
  const current = readDrag(event)
  drag.value = null
  over.value = null
  if (!current || busy.value || !data.value) return
  if (current.kind === 'card' && target.kind === 'card' && target.id === current.id) return
  if (current.kind === 'column') {
    if (current.id === target.columnId) return
    const position = data.value.columns.findIndex(column => column.id === target.columnId)
    if (position < 0) return
    await apply(`/api/kanban/columns/${current.id}`, { method: 'PATCH', body: { position } })
    return
  }
  const column = data.value.columns.find(item => item.id === target.columnId)
  if (!column) return
  const without = column.cards.filter(card => card.id !== current.id)
  const before = target.kind === 'card' && target.id !== current.id ? target.id : ''
  const index = before ? without.findIndex(card => card.id === before) : without.length
  await apply(`/api/kanban/cards/${current.id}`, {
    method: 'PATCH',
    body: { columnId: target.columnId, position: index < 0 ? without.length : index },
  })
}

async function shiftColumn(id: string, position: number) {
  await apply(`/api/kanban/columns/${id}`, { method: 'PATCH', body: { position } })
}

async function startRename(column: KanbanColumn) {
  renamingId.value = column.id
  renameDraft.value = label(column)
  await nextTick()
  renameInput.value?.focus()
}

async function saveRename(id: string) {
  if (renamingId.value !== id) return
  const title = renameDraft.value.trim()
  renamingId.value = ''
  if (!title) return
  const column = columns.value.find(item => item.id === id)
  if (column && title === label(column)) return
  await apply(`/api/kanban/columns/${id}`, { method: 'PATCH', body: { title } })
}

async function createColumn() {
  const title = columnDraft.value.trim()
  if (!title) return
  await apply('/api/kanban/columns', { method: 'POST', body: { title } })
  if (!error.value) {
    columnDraft.value = ''
    addingColumn.value = false
  }
}

function openCreate(columnId: string) {
  menuCardId.value = ''
  columnMenuId.value = ''
  editor.value = { columnId, cardId: null, title: '', body: '' }
}

function openEdit(columnId: string, cardId: string, title: string, body: string) {
  menuCardId.value = ''
  columnMenuId.value = ''
  editor.value = { columnId, cardId, title, body }
}

async function saveCard(value: { title: string, body: string }) {
  const current = editor.value
  if (!current) return
  if (current.cardId) await apply(`/api/kanban/cards/${current.cardId}`, { method: 'PATCH', body: value })
  else await apply('/api/kanban/cards', { method: 'POST', body: { columnId: current.columnId, ...value } })
  if (!error.value) editor.value = null
}

async function moveTo(cardId: string, columnId: string) {
  menuCardId.value = ''
  columnMenuId.value = ''
  await apply(`/api/kanban/cards/${cardId}`, { method: 'PATCH', body: { columnId } })
}

function askRemove(kind: Confirm['kind'], id: string, name: string) {
  menuCardId.value = ''
  columnMenuId.value = ''
  confirm.value = { kind, id, name }
}

async function removeConfirmed() {
  const current = confirm.value
  if (!current) return
  const path = current.kind === 'column' ? `/api/kanban/columns/${current.id}` : `/api/kanban/cards/${current.id}`
  await apply(path, { method: 'DELETE' })
  if (!error.value) confirm.value = null
}
</script>

<template>
  <div class="space-y-5">
    <AppPageHead :title="t('kanban.title')" :lead="t('kanban.lead')">
      <template #actions>
        <span class="rounded-full border border-line bg-surface px-3 py-2 text-sm text-muted">
          {{ t('kanban.cardCount', cardTotal) }}
        </span>
      </template>
    </AppPageHead>

    <UiAlert :message="error || (loadError && !data ? t('common.error') : '')" />

    <p v-if="status === 'pending' && !data" class="text-sm text-muted">
      {{ t('common.loading') }}
    </p>

    <div v-else-if="data" class="theme-scroll -mx-4 flex items-start gap-3 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8" @scroll="closeMenus">
      <motion.section
        v-for="(column, index) in data.columns"
        :key="column.id"
        class="flex max-h-[calc(100dvh-11rem)] w-[min(18rem,78vw)] shrink-0 flex-col overflow-hidden rounded-[1.6rem] border bg-soft"
        :class="columnHot(column.id) ? 'border-contrast' : 'border-line'"
        :aria-labelledby="`kanban-col-${column.id}`"
        :initial="reduceMotion ? false : { opacity: 0, y: 10 }"
        :animate="{ opacity: 1, y: 0 }"
        :transition="reduceMotion ? { duration: 0 } : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }"
        @dragover="onDragOver($event, { kind: 'column', id: column.id, columnId: column.id })"
        @drop="onDrop($event, { kind: 'column', id: column.id, columnId: column.id })"
      >
        <header class="flex items-center gap-1 px-3 pt-3">
          <h2 :id="`kanban-col-${column.id}`" class="sr-only">
            {{ label(column) }}
          </h2>
          <button
            type="button"
            class="flex size-8 shrink-0 cursor-grab items-center justify-center rounded-full text-muted active:cursor-grabbing"
            draggable="true"
            :aria-label="t('kanban.dragColumn')"
            @dragstart="onDragStart($event, 'column', column.id)"
            @dragend="onDragEnd"
          >
            <Icon name="solar:hamburger-menu-linear" class="size-4" />
          </button>
          <form v-if="renamingId === column.id" class="min-w-0 flex-1" @submit.prevent="saveRename(column.id)">
            <input
              :ref="bindRename"
              v-model="renameDraft"
              maxlength="80"
              class="w-full rounded-xl border border-line bg-surface px-2 py-1 text-sm text-ink outline-none focus:border-contrast focus:ring-2 focus:ring-contrast"
              :aria-label="t('kanban.columnTitle')"
              @keydown.esc="renamingId = ''"
              @blur="saveRename(column.id)"
            >
          </form>
          <button
            v-else
            type="button"
            class="min-w-0 flex-1 truncate text-left font-display text-lg font-semibold tracking-tight"
            :title="t('kanban.rename')"
            @click="startRename(column)"
          >
            {{ label(column) }}
          </button>
          <span class="rounded-full bg-surface px-2 py-0.5 text-xs text-muted">
            {{ column.cards.length }}
          </span>
          <div data-kanban-menu>
            <button
              type="button"
              class="flex size-8 items-center justify-center rounded-full text-muted transition hover:bg-surface hover:text-ink"
              :aria-label="t('kanban.columnMenu')"
              :aria-expanded="columnMenuId === column.id"
              @click="placeMenu($event); columnMenuId = columnMenuId === column.id ? '' : column.id; menuCardId = ''"
            >
              <Icon name="solar:menu-dots-bold" class="size-4" />
            </button>
            <Teleport to="body">
              <div v-if="columnMenuId === column.id" data-kanban-menu class="fixed z-30 w-48 rounded-2xl border border-line bg-surface p-1 shadow-lg" :style="menuBox">
                <button type="button" class="block w-full rounded-xl px-2 py-1.5 text-left text-sm hover:bg-soft disabled:opacity-40" :disabled="index === 0" @click="columnMenuId = ''; shiftColumn(column.id, index - 1)">
                  {{ t('kanban.moveEarlier') }}
                </button>
                <button type="button" class="block w-full rounded-xl px-2 py-1.5 text-left text-sm hover:bg-soft disabled:opacity-40" :disabled="index === data.columns.length - 1" @click="columnMenuId = ''; shiftColumn(column.id, index + 1)">
                  {{ t('kanban.moveLater') }}
                </button>
                <button type="button" class="block w-full rounded-xl px-2 py-1.5 text-left text-sm text-red-700 hover:bg-soft disabled:opacity-40" :disabled="data.columns.length <= 1" @click="askRemove('column', column.id, label(column))">
                  {{ t('kanban.deleteColumn') }}
                </button>
              </div>
            </Teleport>
          </div>
        </header>

        <div class="theme-scroll mt-2 min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-2" @scroll="closeMenus">
          <p v-if="!column.cards.length" class="rounded-2xl border border-dashed border-line px-3 py-6 text-center text-sm text-muted">
            {{ columnHot(column.id) ? t('kanban.dropHere') : t('kanban.emptyColumn') }}
          </p>
          <motion.article
            v-for="card in column.cards"
            :key="card.id"
            class="rounded-2xl border border-line bg-surface p-3 shadow-[0_18px_40px_-32px_rgba(0,0,0,0.45)]"
            :class="[
              drag?.kind === 'card' && drag.id === card.id ? 'opacity-50' : '',
              cardHot(card.id) ? 'ring-2 ring-contrast' : '',
            ]"
            :layout="reduceMotion || drag ? false : 'position'"
            :initial="reduceMotion ? false : { opacity: 0, y: 8 }"
            :animate="{ opacity: 1, y: 0 }"
            :transition="reduceMotion ? { duration: 0 } : { type: 'spring', bounce: 0.16, duration: 0.35 }"
            @dragover="onDragOver($event, { kind: 'card', id: card.id, columnId: column.id })"
            @drop.stop="onDrop($event, { kind: 'card', id: card.id, columnId: column.id })"
          >
            <div class="flex items-start gap-2">
              <button
                type="button"
                class="mt-0.5 flex size-7 shrink-0 cursor-grab items-center justify-center rounded-lg text-muted active:cursor-grabbing"
                draggable="true"
                :aria-label="t('kanban.dragCard')"
                @dragstart.stop="onDragStart($event, 'card', card.id)"
                @dragend="onDragEnd"
              >
                <Icon name="solar:hamburger-menu-linear" class="size-4" />
              </button>
              <div class="min-w-0 flex-1">
                <h3 class="text-sm font-semibold leading-5">
                  {{ card.title }}
                </h3>
                <p v-if="card.body" class="mt-1 line-clamp-4 text-sm text-muted">
                  {{ card.body }}
                </p>
              </div>
              <div data-kanban-menu>
                <button
                  type="button"
                  class="flex size-8 items-center justify-center rounded-full text-muted transition hover:bg-soft hover:text-ink"
                  :aria-label="t('kanban.cardMenu')"
                  :aria-expanded="menuCardId === card.id"
                  @click="placeMenu($event); menuCardId = menuCardId === card.id ? '' : card.id; columnMenuId = ''"
                >
                  <Icon name="solar:menu-dots-bold" class="size-4" />
                </button>
                <Teleport to="body">
                  <div v-if="menuCardId === card.id" data-kanban-menu class="fixed z-30 w-48 rounded-2xl border border-line bg-surface p-1 shadow-lg" :style="menuBox">
                    <p class="px-2 py-1 text-xs text-muted">
                      {{ t('kanban.moveTo') }}
                    </p>
                    <button
                      v-for="target in data.columns.filter(item => item.id !== column.id)"
                      :key="target.id"
                      type="button"
                      class="block w-full rounded-xl px-2 py-1.5 text-left text-sm hover:bg-soft"
                      @click="moveTo(card.id, target.id)"
                    >
                      {{ label(target) }}
                    </button>
                    <button type="button" class="block w-full rounded-xl px-2 py-1.5 text-left text-sm hover:bg-soft" @click="openEdit(column.id, card.id, card.title, card.body)">
                      {{ t('kanban.edit') }}
                    </button>
                    <button type="button" class="block w-full rounded-xl px-2 py-1.5 text-left text-sm text-red-700 hover:bg-soft" @click="askRemove('card', card.id, card.title)">
                      {{ t('kanban.deleteCard') }}
                    </button>
                  </div>
                </Teleport>
              </div>
            </div>
          </motion.article>
        </div>

        <div class="px-3 pb-3">
          <button
            type="button"
            class="flex min-h-10 w-full items-center justify-center gap-2 rounded-2xl text-sm text-muted transition hover:bg-surface hover:text-ink"
            @click="openCreate(column.id)"
          >
            <Icon name="solar:add-circle-linear" class="size-4" />
            {{ t('kanban.addCard') }}
          </button>
        </div>
      </motion.section>

      <form
        v-if="addingColumn"
        class="w-[min(18rem,78vw)] shrink-0 rounded-[1.6rem] border border-line bg-surface p-4"
        @submit.prevent="createColumn"
      >
        <UiField :label="t('kanban.columnTitle')">
          <UiInput v-model="columnDraft" maxlength="80" :placeholder="t('kanban.columnTitle')" />
        </UiField>
        <div class="mt-3 flex flex-wrap gap-2">
          <UiButton type="submit" :disabled="busy || !columnDraft.trim()">
            {{ t('common.save') }}
          </UiButton>
          <UiButton variant="ghost" :disabled="busy" @click="addingColumn = false">
            {{ t('common.cancel') }}
          </UiButton>
        </div>
      </form>
      <button
        v-else-if="data.columns.length < kanbanColumnCap"
        type="button"
        class="flex min-h-12 w-[min(18rem,78vw)] shrink-0 items-center justify-center gap-2 rounded-[1.6rem] border border-dashed border-line px-4 text-sm text-muted transition hover:bg-soft hover:text-ink"
        @click="addingColumn = true"
      >
        <Icon name="solar:add-circle-linear" class="size-4" />
        {{ t('kanban.addColumn') }}
      </button>
    </div>

    <div v-if="loadError && !data">
      <UiButton variant="ghost" @click="refresh()">
        {{ t('kanban.retry') }}
      </UiButton>
    </div>

    <KanbanCardDialog
      v-if="editor"
      :heading="editor.cardId ? t('kanban.editCard') : t('kanban.newCard')"
      :lead="editorLabel"
      :title="editor.title"
      :body="editor.body"
      :save-label="editor.cardId ? t('common.save') : t('kanban.addCard')"
      :busy="busy"
      @close="editor = null"
      @save="saveCard"
    />

    <UiConfirmModal
      v-if="confirm"
      :title="confirm.kind === 'column' ? t('kanban.deleteColumnTitle') : t('kanban.deleteCardTitle')"
      :message="confirm.kind === 'column' ? t('kanban.deleteColumnMessage', { name: confirm.name }) : t('kanban.deleteCardMessage', { name: confirm.name })"
      :confirm-label="t('onboarding.remove')"
      :cancel-label="t('common.cancel')"
      :busy="busy"
      :busy-label="t('common.loading')"
      @confirm="removeConfirmed"
      @cancel="confirm = null"
    />
  </div>
</template>
