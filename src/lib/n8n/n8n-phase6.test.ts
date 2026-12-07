import {describe,expect,it,vi,afterEach} from "vitest";
vi.mock("server-only", () => ({}));
import {normalizeN8nBaseUrl} from "@/lib/n8n-client";
import {encryptIntegrationCredentials,decryptIntegrationCredentials} from "@/lib/integration-crypto";

afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});

describe("n8n SSRF protection",()=>{
 it("blocks private/loopback/link-local/metadata hosts",()=>{
  expect(()=>normalizeN8nBaseUrl("https://169.254.169.254")).toThrow("N8N_HOST_NOT_ALLOWED");
  expect(()=>normalizeN8nBaseUrl("https://localhost:5678")).toThrow();
  expect(()=>normalizeN8nBaseUrl("https://127.0.0.1")).toThrow();
  expect(()=>normalizeN8nBaseUrl("https://10.0.0.1")).toThrow();
  expect(()=>normalizeN8nBaseUrl("https://172.16.0.1")).toThrow();
  expect(()=>normalizeN8nBaseUrl("https://192.168.1.1")).toThrow();
 });
 it("accepts n8n cloud hosts",()=>{
  expect(normalizeN8nBaseUrl("https://team.app.n8n.cloud")).toBe("https://team.app.n8n.cloud");
 });
});

describe("n8n credential encryption/redaction",()=>{
 it("encrypts and decrypts roundtrip",()=>{
  const creds={baseUrl:"https://team.app.n8n.cloud",apiKey:"n8n_key_12345678901234"};
  const env=encryptIntegrationCredentials(creds,"ws_1","int_1");
  expect(env).not.toContain(creds.apiKey);
  const out=decryptIntegrationCredentials(env,"ws_1","int_1");
  expect(out.baseUrl).toBe(creds.baseUrl);
  expect(out.apiKey).toBe(creds.apiKey);
 });
 it("redacts credentials - envelope contains no plaintext key",()=>{
  const env=encryptIntegrationCredentials({baseUrl:"https://team.app.n8n.cloud",apiKey:"secret_key_value"},"ws","int");
  expect(env).not.toContain("secret_key_value");
 });
});
