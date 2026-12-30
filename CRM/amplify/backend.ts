import { defineBackend } from "@aws-amplify/backend"
import { auth } from "./auth/resource"
import { postConfirmation } from "./auth/post-confirmation/resource"
import { publisher } from "./functions/publisher/resource"
import { storage } from "./storage/resource"
import { createTables } from "./data/tables"

const backend = defineBackend({ auth, postConfirmation, publisher, storage })

// master keeps the original "SocialSync" table names and retains data on stack deletion;
// other branches and sandboxes get their own throwaway tables.
const branch = process.env.AWS_BRANCH
const isProduction = branch === "master"
const tablePrefix = isProduction ? "SocialSync" : `SocialSync-${branch ?? "sandbox"}`

const dataStack = backend.createStack("SocialSyncTables")
const tables = createTables(dataStack, tablePrefix, isProduction)

const postConfirmationLambda = backend.postConfirmation.resources.lambda
for (const table of tables) table.grantReadWriteData(postConfirmationLambda)
backend.postConfirmation.addEnvironment("DYNAMODB_TABLE_PREFIX", tablePrefix)

// The publisher reads due posts, hands them to Upload-Post and writes back the results.
const publisherLambda = backend.publisher.resources.lambda
const publisherTables = ["Content", "Variants", "Distributions", "SocialAccounts"]
for (const table of tables) {
  if (publisherTables.includes(table.node.id)) table.grantReadWriteData(publisherLambda)
}
backend.storage.resources.bucket.grantRead(publisherLambda, "media/*")
backend.publisher.addEnvironment("DYNAMODB_TABLE_PREFIX", tablePrefix)
backend.publisher.addEnvironment("MEDIA_BUCKET", backend.storage.resources.bucket.bucketName)
if (process.env.UPLOAD_POST_API_KEY) {
  backend.publisher.addEnvironment("UPLOAD_POST_API_KEY", process.env.UPLOAD_POST_API_KEY)
}

// Read by the Next.js server (written into .env.production by amplify.yml).
backend.addOutput({
  custom: {
    tablePrefix,
    region: dataStack.region,
  },
})
