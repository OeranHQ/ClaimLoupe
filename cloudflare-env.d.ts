declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    STUDY_SPLIT?: string;
    RESEARCH_KEY?: string;
  }
}
