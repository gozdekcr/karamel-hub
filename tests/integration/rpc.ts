import type { TestUser } from '../localStack.ts'

// Small RPC helpers shared by the room race tests (tasks 050 and 052).

export type RpcResult = { data: unknown; error: { code?: string; message: string } | null }

export const rpc = (user: TestUser, fn: string, args: Record<string, unknown>) =>
  user.client.rpc(fn, args) as unknown as Promise<RpcResult>

export async function must<T>(call: Promise<RpcResult>): Promise<T> {
  const { data, error } = await call
  if (error) throw new Error(`${error.code}: ${error.message}`)
  return data as T
}

export const errorCodes = (results: RpcResult[]) =>
  results.filter((r) => r.error).map((r) => r.error?.message)

/** The outcome of one call: its error message, or its data. */
export const outcome = (result: RpcResult) => result.error?.message ?? result.data

export async function inviteToken(member: TestUser, roomId: string): Promise<string> {
  const { data, error } = await member.client.from('rooms').select('invite_token').eq('id', roomId).single()
  if (error) throw error
  return (data as { invite_token: string }).invite_token
}

export async function openMemberIds(member: TestUser, roomId: string): Promise<string[]> {
  const { data, error } = await member.client
    .from('room_memberships')
    .select('user_id')
    .eq('room_id', roomId)
    .is('left_at', null)
  if (error) throw error
  return (data as { user_id: string }[]).map((row) => row.user_id)
}
