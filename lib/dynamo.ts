import { AwsServiceError, signedJsonPost } from "./aws/sigv4";

/**
 * A very small DynamoDB client.
 *
 * Each entity is stored as one item with a partition key, a sort key, an entity
 * type, and the record itself as a JSON string. That avoids an attribute
 * marshaller entirely and keeps the data shape identical to the TypeScript
 * types — the trade-off, worth it here, is that updates replace the whole
 * record rather than patching attributes.
 *
 *   pk          partition key   e.g. "ORDER#ord_ab12"
 *   sk          sort key        e.g. "META" | "ITEM#3" | "EVENT#2026-..."
 *   t           entity type     e.g. "order" | "order_item"
 *   d           JSON payload
 */

export const DDB_REGION = process.env.MEDDELIBA_AWS_REGION ?? "eu-north-1";
export const TABLE = process.env.MEDDELIBA_TABLE ?? "meddeliba";

const ENDPOINT = `https://dynamodb.${DDB_REGION}.amazonaws.com/`;

interface RawItem {
  pk: { S: string };
  sk: { S: string };
  t: { S: string };
  d: { S: string };
}

interface QueryResponse {
  Items?: RawItem[];
  LastEvaluatedKey?: Record<string, unknown>;
}

interface ScanResponse {
  Items?: RawItem[];
  LastEvaluatedKey?: Record<string, unknown>;
}

async function call<T>(operation: string, payload: unknown): Promise<T> {
  return (await signedJsonPost({
    service: "dynamodb",
    region: DDB_REGION,
    url: ENDPOINT,
    path: "/",
    payload,
    contentType: "application/x-amz-json-1.0",
    extraHeaders: { "x-amz-target": `DynamoDB_20120810.${operation}` },
  })) as T;
}

function decode(item: RawItem): Record<string, unknown> {
  return JSON.parse(item.d.S) as Record<string, unknown>;
}

function encode(pk: string, sk: string, type: string, data: unknown): RawItem {
  return {
    pk: { S: pk },
    sk: { S: sk },
    t: { S: type },
    d: { S: JSON.stringify(data) },
  };
}

export async function putItem(pk: string, sk: string, type: string, data: unknown): Promise<void> {
  await call("PutItem", { TableName: TABLE, Item: encode(pk, sk, type, data) });
}

/**
 * Writes only when nothing exists at the key yet, and reports the race.
 * Used for one-per-order markers (payment, rider claim) where two requests can
 * arrive at the same instant on different Lambda instances.
 */
export async function putItemIfAbsent(
  pk: string,
  sk: string,
  type: string,
  data: unknown,
): Promise<boolean> {
  try {
    await call("PutItem", {
      TableName: TABLE,
      Item: encode(pk, sk, type, data),
      ConditionExpression: "attribute_not_exists(pk)",
    });
    return true;
  } catch (error) {
    if (
      error instanceof AwsServiceError &&
      error.type.includes("ConditionalCheckFailedException")
    ) {
      return false;
    }
    throw error;
  }
}

export async function getItem<T>(pk: string, sk: string): Promise<T | null> {
  const response = await call<{ Item?: RawItem }>("GetItem", {
    TableName: TABLE,
    Key: { pk: { S: pk }, sk: { S: sk } },
    ConsistentRead: true,
  });
  return response.Item ? (decode(response.Item) as T) : null;
}

/** All items under one partition key, optionally narrowed by sort-key prefix. */
export async function queryPk<T>(pk: string, skPrefix?: string): Promise<T[]> {
  const results: T[] = [];
  let startKey: Record<string, unknown> | undefined;

  do {
    const payload: Record<string, unknown> = {
      TableName: TABLE,
      KeyConditionExpression: skPrefix ? "#pk = :pk AND begins_with(#sk, :sk)" : "#pk = :pk",
      ExpressionAttributeNames: skPrefix ? { "#pk": "pk", "#sk": "sk" } : { "#pk": "pk" },
      ExpressionAttributeValues: skPrefix
        ? { ":pk": { S: pk }, ":sk": { S: skPrefix } }
        : { ":pk": { S: pk } },
      ConsistentRead: true,
    };
    if (startKey) payload.ExclusiveStartKey = startKey;

    const response = await call<QueryResponse>("Query", payload);
    for (const item of response.Items ?? []) results.push(decode(item) as T);
    startKey = response.LastEvaluatedKey;
  } while (startKey);

  return results;
}

/**
 * Every item of one entity type.
 *
 * Deliberately a scan: the demo table holds hundreds of rows, not millions, and
 * scanning avoids a GSI per query shape. The production design is a small set of
 * GSIs per access pattern (see docs/architecture.md); the call sites would not
 * change, only this function.
 */
export async function scanType<T>(type: string): Promise<T[]> {
  const results: T[] = [];
  let startKey: Record<string, unknown> | undefined;

  do {
    const payload: Record<string, unknown> = {
      TableName: TABLE,
      FilterExpression: "#t = :t",
      ExpressionAttributeNames: { "#t": "t" },
      ExpressionAttributeValues: { ":t": { S: type } },
    };
    if (startKey) payload.ExclusiveStartKey = startKey;

    const response = await call<ScanResponse>("Scan", payload);
    for (const item of response.Items ?? []) results.push(decode(item) as T);
    startKey = response.LastEvaluatedKey;
  } while (startKey);

  return results;
}

export async function deleteItem(pk: string, sk: string): Promise<void> {
  await call("DeleteItem", { TableName: TABLE, Key: { pk: { S: pk }, sk: { S: sk } } });
}

/** Removes every row of one entity type. Used by the demo reset. */
export async function deleteByType(type: string): Promise<number> {
  const keys: Array<{ pk: string; sk: string }> = [];
  let startKey: Record<string, unknown> | undefined;

  do {
    const payload: Record<string, unknown> = {
      TableName: TABLE,
      FilterExpression: "#t = :t",
      ProjectionExpression: "pk, sk",
      ExpressionAttributeNames: { "#t": "t" },
      ExpressionAttributeValues: { ":t": { S: type } },
    };
    if (startKey) payload.ExclusiveStartKey = startKey;

    const response = await call<ScanResponse>("Scan", payload);
    for (const item of response.Items ?? []) {
      keys.push({ pk: item.pk.S, sk: item.sk.S });
    }
    startKey = response.LastEvaluatedKey;
  } while (startKey);

  for (const key of keys) await deleteItem(key.pk, key.sk);
  return keys.length;
}

export async function deletePk(pk: string): Promise<void> {
  const keys = await queryPk<{ pk: string; sk: string }>(pk);
  for (const key of keys) {
    await deleteItem(pk, key.sk);
  }
}

/* -------------------------------------------------------------------------- */
/* Keys                                                                        */
/* -------------------------------------------------------------------------- */

export const key = {
  merchant: (id: string) => `MERCHANT#${id}`,
  prescription: (id: string) => `RX#${id}`,
  request: (id: string) => `REQ#${id}`,
  order: (id: string) => `ORDER#${id}`,
  courier: (id: string) => `COURIER#${id}`,
  patient: (id: string) => `PATIENT#${id}`,
  offer: (id: string) => `OFFER#${id}`,
  scan: (objectKey: string) => `SCAN#${objectKey}`,
};

/** True when the deployment has a table configured. */
export function dynamoConfigured(): boolean {
  return Boolean(process.env.MEDDELIBA_TABLE) || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);
}
