export type Req = { headers: Record<string, string | string[] | undefined>; query: Record<string, string | string[] | undefined> }
export type Res = { status(c: number): Res; json(b: unknown): void; setHeader(k: string, v: string): void }
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''
