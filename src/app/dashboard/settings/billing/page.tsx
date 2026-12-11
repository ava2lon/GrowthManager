import {CreditCard, Globe, Shield, Bell, Save, Loader2, AlertTriangle, CheckCircle} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {db} from "@/lib/db";
import {getBillingConfiguration} from "@/lib/billing/billing-config";

export const dynamic = "force-dynamic";

async function getBillingData(workspaceId: string) {
  const config = await getBillingConfiguration(workspaceId);
  return config;
}

export default async function BillingSettingsPage() {
  const {workspace, membership} = await requireWorkspaceContext();
  
  if (membership.role !== "OWNER" && membership.role !== "ADMIN") {
    return (
      <div className="mx-auto max-w-5xl space-y-7">
        <header>
          <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">Workspace Administration</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Billing Settings</h1>
        </header>
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <AlertTriangle className="mx-auto size-12 text-amber-500" />
          <h3 className="mt-4 text-lg font-semibold text-slate-900">Access Denied</h3>
          <p className="mt-2 text-sm text-slate-500">Only workspace owners and administrators can manage billing settings.</p>
        </div>
      </div>
    );
  }

  const config = await getBillingData(workspace.id);
  const enabledProviders: Record<string, boolean> = {
    paystack: config?.paystackEnabled ?? false,
    flutterwave: config?.flutterwaveEnabled ?? false,
    stripe: config?.stripeEnabled ?? false,
  };
  
  // Type assertion for billingAddress JSON field
  const billingAddress = (config?.billingAddress as {
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    country?: string;
  }) || {};

  return (
    <div className="mx-auto max-w-5xl space-y-7">
      <header>
        <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">Workspace Administration</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Billing Settings</h1>
        <p className="mt-2 text-sm text-slate-500">Configure billing details, payment providers, and notification preferences.</p>
      </header>

      {/* Billing Contact */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><CreditCard size={20} /></div>
            <h2 className="font-semibold text-slate-900">Billing Contact</h2>
          </div>
        </div>

        <form className="space-y-6" id="billing-contact-form">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="billing-email" className="block text-sm font-medium text-slate-700">Billing Email *</label>
              <input
                type="email"
                id="billing-email"
                defaultValue={config?.billingEmail || ""}
                required
                className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label htmlFor="billing-name" className="block text-sm font-medium text-slate-700">Billing Name</label>
              <input
                type="text"
                id="billing-name"
                defaultValue={config?.billingName || ""}
                className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label htmlFor="billing-phone" className="block text-sm font-medium text-slate-700">Phone</label>
              <input
                type="tel"
                id="billing-phone"
                defaultValue={config?.billingPhone || ""}
                className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label htmlFor="tax-id" className="block text-sm font-medium text-slate-700">Tax ID</label>
              <input
                type="text"
                id="tax-id"
                defaultValue={config?.taxId || ""}
                className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Billing Address</label>
            <div className="mt-2 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="address-line1" className="block text-sm font-medium text-slate-700">Address Line 1</label>
                <input
                  type="text"
                  id="address-line1"
                  defaultValue={billingAddress.line1 || ""}
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label htmlFor="address-line2" className="block text-sm font-medium text-slate-700">Address Line 2</label>
                <input
                  type="text"
                  id="address-line2"
                  defaultValue={billingAddress.line2 || ""}
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label htmlFor="address-city" className="block text-sm font-medium text-slate-700">City</label>
                <input
                  type="text"
                  id="address-city"
                  defaultValue={billingAddress.city || ""}
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label htmlFor="address-state" className="block text-sm font-medium text-slate-700">State/Province</label>
                <input
                  type="text"
                  id="address-state"
                  defaultValue={billingAddress.state || ""}
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label htmlFor="address-postal" className="block text-sm font-medium text-slate-700">Postal Code</label>
                <input
                  type="text"
                  id="address-postal"
                  defaultValue={billingAddress.postalCode || ""}
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label htmlFor="address-country" className="block text-sm font-medium text-slate-700">Country</label>
                <select
                  id="address-country"
                  defaultValue={billingAddress.country || "US"}
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="US">United States</option>
                  <option value="NG">Nigeria</option>
                  <option value="GH">Ghana</option>
                  <option value="ZA">South Africa</option>
                  <option value="KE">Kenya</option>
                  <option value="GB">United Kingdom</option>
                  <option value="CA">Canada</option>
                  <option value="AU">Australia</option>
                </select>
              </div>
            </div>
          </div>

          <button type="submit" className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition flex items-center gap-2">
            <Save className="w-4 h-4" />
            Save Billing Contact
          </button>
        </form>
      </section>

      {/* Currency & Tax */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-600"><Globe size={20} /></div>
            <h2 className="font-semibold text-slate-900">Currency & Tax</h2>
          </div>
        </div>

        <form className="space-y-6" id="currency-tax-form">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="currency" className="block text-sm font-medium text-slate-700">Default Currency</label>
              <select
                id="currency"
                defaultValue={config?.currency || "USD"}
                className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="USD">USD - US Dollar</option>
                <option value="NGN">NGN - Nigerian Naira</option>
                <option value="GHS">GHS - Ghanaian Cedi</option>
                <option value="ZAR">ZAR - South African Rand</option>
                <option value="KES">KES - Kenyan Shilling</option>
                <option value="EUR">EUR - Euro</option>
                <option value="GBP">GBP - British Pound</option>
              </select>
            </div>
            <div>
              <label htmlFor="invoice-prefix" className="block text-sm font-medium text-slate-700">Invoice Prefix</label>
              <input
                type="text"
                id="invoice-prefix"
                defaultValue={config?.invoicePrefix || "INV"}
                maxLength={20}
                className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label htmlFor="invoice-due-days" className="block text-sm font-medium text-slate-700">Invoice Due (days)</label>
              <input
                type="number"
                id="invoice-due-days"
                defaultValue={config?.invoiceDueDays || 30}
                min={1}
                max={365}
                className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex items-center gap-3 rounded-xl border border-slate-200 p-4 hover:bg-slate-50 transition cursor-pointer">
              <input
                type="checkbox"
                defaultChecked={config?.taxExempt || false}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <div>
                <p className="font-medium text-slate-900">Tax Exempt</p>
                <p className="text-sm text-slate-500">This workspace is exempt from tax calculations</p>
              </div>
            </label>
            <label className="flex items-center gap-3 rounded-xl border border-slate-200 p-4 hover:bg-slate-50 transition cursor-pointer">
              <input
                type="checkbox"
                defaultChecked={config?.taxCalculationEnabled ?? true}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <div>
                <p className="font-medium text-slate-900">Auto Calculate Tax</p>
                <p className="text-sm text-slate-500">Automatically calculate tax on invoices</p>
              </div>
            </label>
            <label className="flex items-center gap-3 rounded-xl border border-slate-200 p-4 hover:bg-slate-50 transition cursor-pointer">
              <input
                type="checkbox"
                defaultChecked={config?.autoChargeInvoices ?? true}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <div>
                <p className="font-medium text-slate-900">Auto-charge Invoices</p>
                <p className="text-sm text-slate-500">Automatically charge payment method for invoices</p>
              </div>
            </label>
            <label className="flex items-center gap-3 rounded-xl border border-slate-200 p-4 hover:bg-slate-50 transition cursor-pointer">
              <input
                type="checkbox"
                defaultChecked={config?.usageRolloverEnabled || false}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <div>
                <p className="font-medium text-slate-900">Usage Rollover</p>
                <p className="text-sm text-slate-500">Allow unused usage to roll over to next period</p>
              </div>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="grace-period" className="block text-sm font-medium text-slate-700">Payment Grace Period (days)</label>
              <input
                type="number"
                id="grace-period"
                defaultValue={config?.paymentGracePeriodDays || 7}
                min={0}
                max={90}
                className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label htmlFor="cancellation-grace" className="block text-sm font-medium text-slate-700">Cancellation Grace Period (days)</label>
              <input
                type="number"
                id="cancellation-grace"
                defaultValue={config?.cancellationGracePeriodDays || 0}
                min={0}
                max={90}
                className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          <button type="submit" className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition flex items-center gap-2">
            <Save className="w-4 h-4" />
            Save Currency & Tax Settings
          </button>
        </form>
      </section>

      {/* Payment Providers */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-xl bg-violet-50 text-violet-600"><Shield size={20} /></div>
            <h2 className="font-semibold text-slate-900">Payment Providers</h2>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {[
            {id: "paystack", name: "Paystack", description: "Nigeria-first payments with cards, bank transfers, and mobile money", currencies: ["NGN", "USD", "GHS", "ZAR", "KES"]},
            {id: "flutterwave", name: "Flutterwave", description: "African payments across 30+ countries with multiple payment methods", currencies: ["NGN", "USD", "GHS", "KES", "UGX", "TZS", "ZAR"]},
            {id: "stripe", name: "Stripe", description: "Global payments with 135+ currencies and advanced subscription features", currencies: ["USD", "EUR", "GBP", "NGN", "CAD", "AUD", "JPY"]},
          ].map((provider) => (
            <div key={provider.id} className={`rounded-xl border p-4 ${enabledProviders[provider.id] ? "border-violet-500 bg-violet-50" : "border-slate-200"}`}>
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-semibold text-slate-900">{provider.name}</h3>
                  <p className="mt-1 text-sm text-slate-500">{provider.description}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {provider.currencies.map((c) => (
                      <span key={c} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{c}</span>
                    ))}
                  </div>
                </div>
                <input
                  type="checkbox"
                  defaultChecked={(config as any)?.[`${provider.id}Enabled`] || false}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
              </div>
              {(config as any)?.[`${provider.id}Enabled`] && (
                <button className="mt-4 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition">
                  Configure Credentials
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Notifications */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-xl bg-amber-50 text-amber-600"><Bell size={20} /></div>
            <h2 className="font-semibold text-slate-900">Notification Preferences</h2>
          </div>
        </div>

        <form className="space-y-4" id="notifications-form">
          {[
            {key: "notifyOnPaymentFailure", label: "Payment Failures", description: "Notify when a payment fails"},
            {key: "notifyOnSubscriptionChange", label: "Subscription Changes", description: "Notify when subscription is created, changed, or canceled"},
            {key: "notifyOnUsageLimit", label: "Usage Limits", description: "Notify when usage approaches or exceeds plan limits"},
            {key: "notifyOnInvoiceDue", label: "Invoice Due", description: "Notify when an invoice is due or overdue"},
          ].map(({key, label, description}) => (
            <label key={key} className="flex items-center gap-3 rounded-xl border border-slate-200 p-4 hover:bg-slate-50 transition cursor-pointer">
              <input
                type="checkbox"
                defaultChecked={Boolean(config?.[key as keyof typeof config] ?? true)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <div>
                <p className="font-medium text-slate-900">{label}</p>
                <p className="text-sm text-slate-500">{description}</p>
              </div>
            </label>
          ))}

          <button type="submit" className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition flex items-center gap-2">
            <Save className="w-4 h-4" />
            Save Notification Preferences
          </button>
        </form>
      </section>
    </div>
  );
}
