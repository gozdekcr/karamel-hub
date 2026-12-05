import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query'
import { CHAT_PAGE_SIZE, mergeMessages, newerFrom, type ChatMessage } from '@/domain/rooms/chatLog'
import { listMessages, listMessagesSince, sendMessage, type OlderCursor } from './roomPage'
import { chatKey } from './useRooms'

// The room chat's cache (P3-07, task 057; U12, Q4 (a)). Pages: the first is the latest
// CHAT_PAGE_SIZE messages, each next one is older ("Load older"). New messages are merged into
// the first page: by the newer-messages query that a Realtime event triggers (R6), and by the
// answer of the user's own send. Display merges all pages once by id.

type ChatData = InfiniteData<ChatMessage[], OlderCursor | null>

function addToLatest(client: QueryClient, roomId: string, messages: readonly ChatMessage[]) {
  client.setQueryData<ChatData>(chatKey(roomId), (old) =>
    old ? { ...old, pages: [mergeMessages(old.pages[0] ?? [], messages), ...old.pages.slice(1)] } : old,
  )
}

const running = new Map<string, { again: boolean }>()

/**
 * After a new-message event: fetch the messages since the latest one held (minus the overlap)
 * and merge them. One query per room at a time; events during it cause one more query.
 */
export async function refreshNewerMessages(client: QueryClient, roomId: string): Promise<void> {
  const current = running.get(roomId)
  if (current) {
    current.again = true
    return
  }
  const state = { again: false }
  running.set(roomId, state)
  try {
    do {
      state.again = false
      const data = client.getQueryData<ChatData>(chatKey(roomId))
      if (!data) return
      const from = newerFrom(mergeMessages(...data.pages))
      if (from === null) {
        await client.invalidateQueries({ queryKey: chatKey(roomId) })
        continue
      }
      addToLatest(client, roomId, await listMessagesSince(roomId, from))
    } while (state.again)
  } finally {
    running.delete(roomId)
  }
}

export function useRoomChat(roomId: string) {
  const client = useQueryClient()
  const query = useInfiniteQuery({
    queryKey: chatKey(roomId),
    queryFn: ({ pageParam }) => listMessages(roomId, pageParam),
    initialPageParam: null as OlderCursor | null,
    getNextPageParam: (last): OlderCursor | undefined =>
      last.length < CHAT_PAGE_SIZE || !last[0] ? undefined : { cursor: last[0].cursor, id: last[0].id },
  })
  const send = useMutation({
    mutationFn: (body: string) => sendMessage(roomId, body),
    onSuccess: (message) => addToLatest(client, roomId, [message]),
  })
  const messages = query.data ? mergeMessages(...query.data.pages) : undefined
  return { query, messages, send }
}
