import { defineFunction } from "@aws-amplify/backend"

// Sends queued and scheduled posts. backend.ts gives it the tables, the media bucket and the API key.
export const publisher = defineFunction({
  name: "publisher",
  schedule: "every 1m",
  // Must stay under the schedule interval.
  timeoutSeconds: 55,
  memoryMB: 512,
})
