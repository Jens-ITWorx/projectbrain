import { z } from "zod";
import { assertFileSize, assertWritablePath } from "../integrations/gitea/policy.js";

export const featureChangesetOperationSchema = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("create"), path: z.string().min(1), content: z.string(), expected_sha: z.undefined().optional() }),
  z.object({ operation: z.literal("update"), path: z.string().min(1), content: z.string(), expected_sha: z.string().min(1).max(200) }),
  z.object({ operation: z.literal("delete"), path: z.string().min(1), expected_sha: z.string().min(1).max(200) }),
]);

export type FeatureChangesetOperation = z.infer<typeof featureChangesetOperationSchema>;

export const assertFeatureChangesetBudget = (operations: FeatureChangesetOperation[]) => {
  const paths = operations.map((operation) => assertWritablePath(operation.path));
  if (new Set(paths).size !== paths.length) throw new Error("FEATURE_CHANGESET_DUPLICATE_PATH");
  const bytes = operations.reduce((total, operation) => total + ("content" in operation ? Buffer.byteLength(operation.content, "utf8") : 0), 0);
  if (bytes > 1024 * 1024) throw new Error("FEATURE_CHANGESET_TOO_LARGE");
  for (const operation of operations) if ("content" in operation) assertFileSize(operation.content);
  return paths;
};

export const mapBounded = async <T, R>(items: T[], limit: number, operation: (item: T, index: number) => Promise<R>) => {
  const output: R[] = [];
  for (let index = 0; index < items.length; index += limit) {
    output.push(...await Promise.all(items.slice(index, index + limit).map((item, offset) => operation(item, index + offset))));
  }
  return output;
};
