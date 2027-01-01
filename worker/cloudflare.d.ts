/** The one part of Cloudflare's runtime module this project uses. */
declare module 'cloudflare:workers' {
  export class WorkerEntrypoint {
    protected env: unknown;
    protected ctx: unknown;
  }
}
