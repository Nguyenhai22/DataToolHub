import { api, apiErrorMessage } from './api'

export type QueryResult = {
  columns: string[]
  rows: (string | null)[][]
  truncated: boolean
  cells_truncated: boolean
}
export type DatabaseTable = { schema: string; name: string; columns: {name: string; type: string}[] }
export type DatabaseSchema = { tables: DatabaseTable[]; truncated: boolean }
export type Engine = 'mysql' | 'mongodb'
export type MysqlLogin = { host: string; port: number; database: string; username: string; password: string; tls: boolean }

const sessions: Partial<Record<Engine,{token:string;database:string}>>={}
export const currentDatabase = (engine:Engine) => sessions[engine]?.database

async function request<T>(action: () => Promise<{data:T}>) {
  try { return (await action()).data }
  catch (error) { throw new Error(apiErrorMessage(error)) }
}

const root = (engine:Engine) => '/api/database/'+engine
const options = (engine:Engine) => sessions[engine]
  ? {headers:{'X-DataToolHub-Session':sessions[engine]?.token}}
  : undefined

export async function loginDatabase(engine:Engine,credentials:MysqlLogin | {uri:string;database:string}) {
  const session=await request(()=>api.post<{token:string;database:string}>(`${root(engine)}/login`,credentials))
  sessions[engine]=session
  return session.database
}

export async function logoutDatabase(engine:Engine) {
  if(!sessions[engine]) return
  await request(()=>api.post(`${root(engine)}/logout`,undefined,options(engine)))
  delete sessions[engine]
}

export const databaseSchema = (engine:Engine) => request(() => api.get<DatabaseSchema>(`${root(engine)}/schema`,options(engine)))
export const runDatabaseQuery = (engine:Engine,query:string,limit:number|null,collection:string) =>
  request(() => api.post<QueryResult>(`${root(engine)}/query`,engine==='mysql'?{query,limit}:{collection,filter:query,limit},options(engine)))
