import { resolveSmtpConfig, sendEmail, type EmailMessage } from "./mailer.js";

type Env = NodeJS.ProcessEnv;
type ResendConfig = { apiKey: string; from: string };
export function resendConfig(env: Env = process.env): ResendConfig | null {
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.RESEND_FROM?.trim();
  return apiKey && /^re_[A-Za-z0-9_-]+$/.test(apiKey) && from && !/[\r\n]/.test(from)
    ? { apiKey, from } : null;
}
export function accountMailAvailable(env: Env = process.env): boolean {
  const selection = env.ACCOUNT_EMAIL_PROVIDER?.trim() || "smtp";
  if (selection === "resend") return Boolean(resendConfig(env));
  if (selection !== "smtp") return false;
  const config = resolveSmtpConfig(env);
  return Boolean(config && Number.isInteger(config.port) && config.port >= 1 && config.port <= 65535);
}
export async function sendAccountEmail(message: EmailMessage, env: Env = process.env, request: typeof fetch = fetch): Promise<boolean> {
  if (!accountMailAvailable(env)) return false;
  if ((env.ACCOUNT_EMAIL_PROVIDER?.trim() || "smtp") === "smtp") {
    const result = await sendEmail(message, { config: resolveSmtpConfig(env) });
    return Boolean(result?.accepted.length);
  }
  const config = resendConfig(env)!;
  const response = await request("https://api.resend.com/emails", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(12_000),
    headers: { authorization: "Bearer " + config.apiKey, "content-type": "application/json" },
    body: JSON.stringify({ from: config.from, to: [message.to], subject: message.subject, text: message.text }),
  });
  if (!response.ok) return false;
  const body = await response.json() as { id?: unknown };
  return typeof body.id === "string" && body.id.length > 0;
}

export type VerifyConfig = { accountSid: string; serviceSid: string; username: string; password: string };
const sid = (prefix: string, value: string | undefined): value is string => Boolean(value && new RegExp("^" + prefix + "[a-fA-F0-9]{32}$").test(value));
export function verifyConfig(env: Env = process.env): VerifyConfig | null {
  if (env.ACCOUNT_SMS_PROVIDER !== "twilio") return null;
  const accountSid = env.TWILIO_ACCOUNT_SID?.trim();
  const serviceSid = env.TWILIO_VERIFY_SERVICE_SID?.trim();
  const username = env.TWILIO_API_KEY_SID?.trim();
  const password = env.TWILIO_API_KEY_SECRET?.trim();
  if (!sid("AC", accountSid) || !sid("VA", serviceSid) || !sid("SK", username) || !password) return null;
  return { accountSid, serviceSid, username, password };
}

// Initial launch deliberately supports Brazilian mobile numbers only.
export function normalizeBrazilianMobile(input: string): string | null {
  if (!/^[+\d ()-]{10,30}$/.test(input)) return null;
  const digits = input.replace(/\D/g, "");
  const national = digits.length === 13 && digits.startsWith("55") ? digits.slice(2) : digits;
  if (input.trim().startsWith("+") && !(digits.length === 13 && digits.startsWith("55"))) return null;
  return /^[1-9][1-9]9[0-9]{8}$/.test(national) ? "+55" + national : null;
}

export class VerifyUnavailable extends Error {}
type VerifyResponse = { sid?: string; status?: string; valid?: boolean; to?: string; account_sid?: string; service_sid?: string; channel?: string };
async function twilioPost(config: VerifyConfig, endpoint: "Verifications" | "VerificationCheck", fields: Record<string,string>, request: typeof fetch): Promise<VerifyResponse | null> {
  const response = await request("https://verify.twilio.com/v2/Services/" + config.serviceSid + "/" + endpoint, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(12_000),
    headers: { authorization: "Basic " + Buffer.from(config.username + ":" + config.password).toString("base64"), "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields),
  });
  if (endpoint === "VerificationCheck" && [400,404,429].includes(response.status)) return null;
  if (!response.ok) throw new VerifyUnavailable("SMS provider unavailable");
  return await response.json() as VerifyResponse;
}
function matches(config: VerifyConfig, result: VerifyResponse, phone: string) {
  return result.account_sid === config.accountSid && result.service_sid === config.serviceSid && result.to === phone && result.channel === "sms";
}
export async function startSms(config: VerifyConfig, phone: string, request: typeof fetch = fetch): Promise<string> {
  const result = await twilioPost(config, "Verifications", { To: phone, Channel: "sms", Locale: "pt" }, request);
  if (!result || !sid("VE", result.sid) || result.status !== "pending" || !matches(config, result, phone)) throw new VerifyUnavailable("SMS provider unavailable");
  return result.sid;
}
export async function checkSms(config: VerifyConfig, phone: string, verificationSid: string, code: string, request: typeof fetch = fetch): Promise<boolean> {
  if (!sid("VE", verificationSid) || !/^\d{6}$/.test(code)) return false;
  const result = await twilioPost(config, "VerificationCheck", { VerificationSid: verificationSid, Code: code }, request);
  return Boolean(result && result.sid === verificationSid && result.status === "approved" && result.valid === true && matches(config, result, phone));
}
