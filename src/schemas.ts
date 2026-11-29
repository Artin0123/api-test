import { z } from "zod";

export const loginBodySchema = z.object({
  password: z.string().min(1, "Unauthorized"),
});

export const runStatusBodySchema = z.object({
  running: z.boolean().optional(),
  fingerprint: z.string().optional(),
  current_host: z.string().optional(),
  progress: z.any().optional(),
});

export const resultsBodySchema = z
  .object({
    provider_type: z
      .string({ message: "provider_type required" })
      .min(1, "provider_type required"),
    api_base: z
      .string({ message: "api_base required" })
      .min(1, "api_base required"),
    valid_keys: z.array(z.string(), { message: "Invalid results schema" }),
    invalid_groups: z.array(z.any(), { message: "Invalid results schema" }),
    proven_working_models: z.array(z.string(), {
      message: "Invalid results schema",
    }),
    failed_models: z.array(z.string(), { message: "Invalid results schema" }),
  })
  .passthrough();

export const proxyRecoverSchema = z.object({
  fp: z.string().min(1, "Missing fp"),
  id: z.string().optional(),
  key: z.string().optional(),
  all: z.boolean().optional(),
});

export const proxyDisableSchema = z
  .object({
    fp: z.string().min(1, "Missing fp or key"),
    id: z.string().optional(),
    key: z.string().optional(),
  })
  .refine((d) => Boolean(d.id || d.key), {
    message: "Missing fp or key",
  });

export const proxyTestModelSchema = z.object({
  fp: z.string().min(1, "Missing fp"),
  model: z.string().optional(),
});

export const proxyTestCommitSchema = z.object({
  fp: z.string().min(1, "Missing fp"),
  records: z.array(z.any(), {
    message: "Missing records",
  }),
});

export const customHeaderSchema = z.object({
  key: z.string().optional(),
  value: z.string().optional(),
});

export const providerInputSchema = z.object({
  enabled: z.boolean().optional(),
  provider_type: z.string().optional(),
  api_base: z.string().optional(),
  test_path: z.string().optional(),
  keys: z.string().optional(),
  models: z.string().optional(),
  extra_body: z.string().optional(),
  custom_headers: z.array(customHeaderSchema).optional(),
  max_concurrency: z.number().nullable().optional(),
  alias: z.string().optional(),
});

export const postSettingsBodySchema = z.object({
  providers: z.array(providerInputSchema).optional(),
  github_url: z.string().optional(),
  discord_webhook_url: z.string().optional(),
  proxy_password: z.string().optional(),
  ai_gateway_logs_url: z.string().optional(),
  ai_gateway_token: z.string().optional(),
  proxy_fail_threshold: z.union([z.number(), z.string()]).optional(),
  proxy_max_retries: z.union([z.number(), z.string()]).optional(),
  proxy_upstream_timeout_ms: z.union([z.number(), z.string()]).optional(),
  version: z.number().optional(),
});
