# BrokerOS — Build Plan (README)

A deal-centric CRM/ERP for independent sales brokers.

This repository contains the app design and baseline code for BrokerOS (working title): a lightweight, deal-first operating system for independent brokers who source from suppliers, issue quotes, and earn a margin.

This README explains the product, the architecture choices for a DynamoDB-backed implementation, the mapping from the relational schema to DynamoDB single-table concepts, and how to run/deploy the DynamoDB schema locally and in AWS.

## 1. Vision

The product centres the "deal". Every deal has two faces: supply (your cost) and demand (your revenue). The app tracks RFQs, supplier quotes, documents (quote, proforma, invoice, purchase order), deliveries, payments, and an append-only activities timeline. The early product intentionally omits team-based features, accounting-grade ledgers, and logistics hooks — those are Phase 2+.

Key concepts:
- parties (clients and suppliers)
- deals (pipeline stages, margin)
- supplier quotes + selected supplier lines
- documents (single documents table for all doc types)
- activities timeline
- price watches + snapshots + agent runs (for future Scout agent)

## 2. Stack baseline
- Next.js 15
- React 19
- TypeScript
- Tailwind CSS + shadcn/ui
- Neon Postgres (original plan) — this repo now adds an alternate AWS DynamoDB schema option

## 3. DynamoDB approach (single-table)

The relational DDL in the repository (Postgres) is a clear, normalized design. For DynamoDB we adopt a single-table design to optimise reads and to keep queries efficient at scale.

Table: BrokerOS
- Partition key (PK) and sort key (SK) are string attributes used to embed item identity and enable efficient access patterns.
- Items carry an `entity_type` attribute (e.g. `user`, `party`, `deal`, `document`, `document_item`, `supplier_quote`, `activity`, `payment`, `price_watch`, `price_snapshot`, `agent_run`) and the canonical id (uuid) in `id`.
- Attributes such as `owner_id`, `deal_id`, `stage`, `doc_type`, `created_at`, `updated_at` are stored as top-level attributes and used in GSIs for common access patterns.

Primary access patterns and how they map:
- Fetch all deals for an owner (grouped/sorted by stage/updated_at) — GSI on owner_id + stage#updated_at.
- Fetch everything for a deal (documents, activities, deliveries, payments) — model items with PK=`DEAL#<deal_id>` so a Query on PK returns all items for that deal.
- Fetch documents for an owner (per type/number, or recent) — GSI on owner_id + doc_type#doc_number or owner_id + created_at.
- Fetch parties for an owner with a role filter — Query on owner_id and filter party_type (or create a GSI if high-volume).
- Price watch queries, timelines, and agent runs — owner-scoped GSIs where needed.

Notes:
- We store timestamps in ISO-8601 string format (e.g. 2026-07-30T12:34:56Z) so string-sorting is consistent.
- Deleted items are soft-deleted by setting `deleted_at` (ISO string) and can be filtered out by queries.
- Numeric values such as money are stored as number attributes where supported, but careful handling at client/server code is required to maintain precision. DynamoDB supports Number type; for extremely high precision use string-encoded decimals.

## 4. Files added
- infra/dynamodb/schema.yaml — CloudFormation template that creates a single DynamoDB table `BrokerOS` with recommended GSIs and attribute definitions plus examples and a short mapping guide (see file).
- README.md — this file (explain the platform, stack, and DynamoDB mapping). 

(If you prefer Terraform or a serverless framework snippet instead of CloudFormation, tell me and I will add it.)

## 5. Running locally

1. Start DynamoDB Local (Docker) for development:

   docker run -p 8000:8000 amazon/dynamodb-local

2. Deploy the table to your local endpoint using AWS CLI:

   aws dynamodb create-table --cli-input-json file://infra/dynamodb/schema-local.json --endpoint-url http://localhost:8000

   (I included a CloudFormation template `infra/dynamodb/schema.yaml`; if you want the raw `create-table` JSON for local `aws dynamodb create-table`, I can add it.)

## 6. Next steps I can take for you (choose any)
- Add a small TypeScript helper (src/db/dynamo.ts) with utilities to read/write items and the item-type factories.
- Add examples of queries (GetDealsForOwner, GetDealDetails) using AWS SDK v3.
- Add a Terraform or Serverless Framework config instead of CloudFormation.

---

If you'd like me to commit further code (helpers, types, or AWS SDK examples), say which and I will add them directly to the default branch as requested.