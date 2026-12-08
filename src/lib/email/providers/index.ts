export {EmailProvider, EmailProviderCredentials, SendEmailInput, SendEmailResult, EmailProviderHealth, EmailWebhookEvent, isPermanentFailure, isRetryable} from "./base";
export {ResendProvider, resendProvider} from "./resend";

export function getEmailProvider(providerId: string) {
  switch (providerId) {
    case "resend":
      return resendProvider;
    default:
      return null;
  }
}
