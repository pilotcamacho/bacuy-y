/**
 * Copies one user's data from PROD (Amplify branch `main`) to STAGE (branch `stage`).
 *
 *   npm run stage:copy -- --email you@example.com          (dry run: reads and reports only)
 *   npm run stage:copy -- --email you@example.com --yes    (replaces the STAGE data)
 *
 * - Reads PROD, never writes it: the target must be the `stage` branch's tables, else it stops.
 * - The user must have an account in both environments (same email). Rows are re-owned by the
 *   STAGE `sub`, and ids derived from the sub are recomputed (scripts/stage-copy/remap.ts).
 * - Replaces, never merges: that user's STAGE rows are deleted first, so STAGE ends as an exact
 *   copy of PROD. Other STAGE users are not touched.
 * - Afterwards, on every device using STAGE: sign out and sign in again, so the device drops its
 *   local copy and downloads the new one.
 *
 * Uses the default AWS credentials (same as the AWS CLI). See CLAUDE.md, Environments.
 */
import { AppSyncClient, GetGraphqlApiCommand, ListGraphqlApisCommand } from "@aws-sdk/client-appsync";
import { CognitoIdentityProviderClient, ListUsersCommand } from "@aws-sdk/client-cognito-identity-provider";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { BatchWriteCommand, DynamoDBDocumentClient, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { MODELS, remapSnapshot, type Row, type Snapshot } from "./stage-copy/remap";

const REGION = "us-east-1";
const APP_ID = "d2s6xws9njiuy1";
const SOURCE_BRANCH = "main";
const TARGET_BRANCH = "stage";

const appsync = new AppSyncClient({ region: REGION });
const cognito = new CognitoIdentityProviderClient({ region: REGION });
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: REGION }), {
  marshallOptions: { removeUndefinedValues: true },
});

interface Env {
  branch: string;
  apiId: string;
  userPoolId: string;
  table: (model: string) => string;
}

function args() {
  const argv = process.argv.slice(2);
  const at = argv.indexOf("--email");
  const email = at >= 0 ? argv[at + 1] : undefined;
  if (!email) throw new Error("usage: npm run stage:copy -- --email <email> [--yes]");
  return { email, write: argv.includes("--yes") };
}

/** The branch's AppSync API (tagged by Amplify) → its tables and user pool. */
async function envOf(branch: string): Promise<Env> {
  const apis = [];
  let nextToken: string | undefined;
  do {
    const page = await appsync.send(new ListGraphqlApisCommand({ nextToken }));
    apis.push(...(page.graphqlApis ?? []));
    nextToken = page.nextToken;
  } while (nextToken);
  const found = apis.filter((a) => a.tags?.["amplify:app-id"] === APP_ID && a.tags?.["amplify:branch-name"] === branch);
  if (found.length !== 1 || !found[0]!.apiId) throw new Error(`expected one API for ${APP_ID}/${branch}, found ${found.length}`);
  const apiId = found[0]!.apiId;
  const api = (await appsync.send(new GetGraphqlApiCommand({ apiId }))).graphqlApi;
  const userPoolId = api?.userPoolConfig?.userPoolId;
  if (!userPoolId) throw new Error(`${branch}: no user pool on API ${apiId}`);
  return { branch, apiId, userPoolId, table: (model) => `${model}-${apiId}-NONE` };
}

async function subOf(env: Env, email: string): Promise<string> {
  const { Users = [] } = await cognito.send(
    new ListUsersCommand({ UserPoolId: env.userPoolId, Filter: `email = "${email.replace(/"/g, "")}"` }),
  );
  const sub = Users.length === 1 ? Users[0]!.Attributes?.find((a) => a.Name === "sub")?.Value : undefined;
  if (!sub) throw new Error(`${env.branch}: ${Users.length} accounts with that email (expected 1)`);
  return sub;
}

async function rowsOf(table: string, owner: string): Promise<Row[]> {
  const rows: Row[] = [];
  let ExclusiveStartKey: Record<string, unknown> | undefined;
  do {
    const scan = new ScanCommand({
      TableName: table,
      FilterExpression: "#o = :o",
      ExpressionAttributeNames: { "#o": "owner" },
      ExpressionAttributeValues: { ":o": owner },
      ExclusiveStartKey,
    });
    // A model newer than that environment's deploy (e.g. Setting before it reached PROD) has
    // no table yet: no rows.
    const page = await ddb.send(scan).catch((e: unknown) => {
      if ((e as { name?: string }).name === "ResourceNotFoundException") return { Items: [], LastEvaluatedKey: undefined };
      throw e;
    });
    rows.push(...((page.Items ?? []) as Row[]));
    ExclusiveStartKey = page.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return rows;
}

async function snapshotOf(env: Env, owner: string): Promise<Snapshot> {
  const [Activity, Flag, ActivityFlag, Feedback, Setting] = await Promise.all(MODELS.map((m) => rowsOf(env.table(m), owner)));
  return { Activity: Activity!, Flag: Flag!, ActivityFlag: ActivityFlag!, Feedback: Feedback!, Setting: Setting! };
}

type Request = { PutRequest: { Item: Row } } | { DeleteRequest: { Key: { id: string } } };

/** 25 per call; unprocessed items are retried with backoff. */
async function batchWrite(table: string, requests: Request[]) {
  for (let i = 0; i < requests.length; i += 25) {
    let pending = requests.slice(i, i + 25);
    for (let attempt = 0; pending.length; attempt++) {
      if (attempt > 8) throw new Error(`${table}: writes kept failing`);
      if (attempt) await new Promise((r) => setTimeout(r, 200 * 2 ** attempt));
      const out = await ddb.send(new BatchWriteCommand({ RequestItems: { [table]: pending } }));
      pending = (out.UnprocessedItems?.[table] ?? []) as Request[];
    }
  }
}

const count = (s: Snapshot) => MODELS.map((m) => `${m} ${s[m].length}`).join(", ");

async function main() {
  const { email, write } = args();
  const [source, target] = await Promise.all([envOf(SOURCE_BRANCH), envOf(TARGET_BRANCH)]);
  // Never write anywhere but STAGE.
  if (target.branch === "main" || target.apiId === source.apiId) throw new Error("target is not STAGE: stopping");

  const [fromSub, toSub] = await Promise.all([subOf(source, email), subOf(target, email)]);
  console.log(`PROD  ${SOURCE_BRANCH}: API ${source.apiId}`);
  console.log(`STAGE ${TARGET_BRANCH}: API ${target.apiId}`);

  const prod = await snapshotOf(source, fromSub);
  const { snapshot, counts } = remapSnapshot(prod, fromSub, toSub);
  const gratitude = prod.Activity.filter((a) => a.activityType === "GRATITUDE").length;
  const existing = await snapshotOf(target, toSub);
  console.log(`PROD rows to copy:       ${count(prod)}`);
  console.log(`Ids moved to the STAGE account: ${counts.flags} system flags, ${counts.gratitude} of ${gratitude} gratitude entries (the rest are imported or typed), ${counts.activityFlags} flag links`);
  console.log(`STAGE rows to replace:   ${count(existing)}`);

  if (!write) {
    console.log("\nDry run: nothing written. Run again with --yes to replace the STAGE data.");
    return;
  }

  // Children first when deleting, parents first when writing (CLAUDE.md, Push).
  for (const model of [...MODELS].reverse()) {
    await batchWrite(target.table(model), existing[model].map((r) => ({ DeleteRequest: { Key: { id: r.id } } })));
  }
  const now = new Date().toISOString();
  for (const model of MODELS) {
    // updatedAt = now: devices that pull incrementally see every copied row as new.
    await batchWrite(target.table(model), snapshot[model].map((r) => ({ PutRequest: { Item: { ...r, updatedAt: now } } })));
  }
  const after = await snapshotOf(target, toSub);
  console.log(`STAGE rows now:          ${count(after)}`);
  const ok = MODELS.every((m) => after[m].length === snapshot[m].length);
  if (!ok) throw new Error("STAGE counts differ from PROD");
  console.log("\nDone. On every device that uses STAGE: sign out and sign in again.");
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
