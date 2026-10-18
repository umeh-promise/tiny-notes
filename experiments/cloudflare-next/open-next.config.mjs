import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Dynamic synthetic requests only: no R2, D1, application data, or paid bindings.
export default defineCloudflareConfig();
