export type {EmailProvider, EmailProviderCredentials, SendEmailInput, SendEmailResult, EmailProviderHealth, EmailWebhookEvent} from "./base";
export {isPermanentFailure, isRetryable} from "./base";
export {ResendProvider, resendProvider} from "./resend";
import {resendProvider} from "./resend";

export function getEmailProvider(providerId: string) {
  switch (providerId) {
    case "resend":
      return resendProvider;
    default:
      return null;
  }
}
