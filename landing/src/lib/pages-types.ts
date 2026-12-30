// Minimal structural types for the Pages handlers, also usable in local tests.
export type ConversionDatabase = {
  prepare(sql: string): {
    bind(...values: unknown[]): { run(): Promise<unknown> }
  }
}
export type EnquiryPagesFunction<Env> = (context: {
  request: Request
  env: Env
  waitUntil(promise: Promise<unknown>): void
}) => Response | Promise<Response>
