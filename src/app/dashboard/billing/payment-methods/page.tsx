import {CreditCard, BankBuilding, Smartphone, Plus, Trash2, Check, MoreHorizontal} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {db} from "@/lib/db";
import {getSubscriptionStatus} from "@/lib/billing/billing-service";

export const dynamic = "force-dynamic";

const methodIcons: Record<string, React.ReactNode> = {
  CARD: <CreditCard className="w-5 h-5" />,
  BANK_TRANSFER: <BankBuilding className="w-5 h-5" />,
  MOBILE_MONEY: <Smartphone className="w-5 h-5" />,
  USSD: <Smartphone className="w-5 h-5" />,
  BANK_ACCOUNT: <BankBuilding className="w-5 h-5" />,
  WALLET: <CreditCard className="w-5 h-5" />,
  OTHER: <CreditCard className="w-5 h-5" />,
};

export default async function PaymentMethodsPage() {
  const {workspace, membership} = await requireWorkspaceContext();
  
  const subscriptionStatus = await getSubscriptionStatus(workspace.id);
  
  const paymentMethods = await db.paymentMethodReference.findMany({
    where: {workspaceId: workspace.id, isDeleted: false},
    orderBy: [{isDefault: "desc"}, {createdAt: "desc"}],
    include: {
      subscription: {select: {id: true}},
    },
  });

  const customer = await db.billingCustomer.findUnique({
    where: {workspaceId: workspace.id},
  });

  return (
    <div className="mx-auto max-w-5xl space-y-7">
      <header>
        <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">Billing & Subscriptions</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Payment Methods</h1>
        <p className="mt-2 text-sm text-slate-500">Manage your saved payment methods for automatic billing.</p>
      </header>

      {!subscriptionStatus.hasSubscription && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4">
          <p className="text-sm text-amber-800">
            No active subscription. Payment methods are used for subscription billing.
          </p>
        </div>
      )}

      {customer && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 mb-6">
          <h3 className="font-semibold text-slate-900">Billing Customer</h3>
          <dl className="mt-2 grid gap-2 sm:grid-cols-3 text-sm">
            <div><dt className="text-slate-500">Email</dt><dd className="font-medium text-slate-900">{customer.email}</dd></div>
            {customer.name && <div><dt className="text-slate-500">Name</dt><dd className="font-medium text-slate-900">{customer.name}</dd></div>}
            {customer.phone && <div><dt className="text-slate-500">Phone</dt><dd className="font-medium text-slate-900">{customer.phone}</dd></div>}
            <div><dt className="text-slate-500">Provider</dt><dd className="font-medium text-slate-900">{customer.provider}</dd></div>
            <div><dt className="text-slate-500">Customer ID</dt><dd className="font-mono text-slate-900">{customer.providerCustomerId}</dd></div>
          </dl>
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        {paymentMethods.length === 0 ? (
          <div className="p-12 text-center">
            <CreditCard className="mx-auto size-12 text-slate-300" />
            <h3 className="mt-4 text-lg font-semibold text-slate-900">No payment methods</h3>
            <p className="mt-2 text-sm text-slate-500">Add a payment method to enable automatic billing.</p>
            <button className="mt-6 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition flex items-center gap-2 mx-auto">
              <Plus className="w-4 h-4" />
              Add Payment Method
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {paymentMethods.map((pm) => (
              <div key={pm.id} className="p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                    {methodIcons[pm.type] || <CreditCard className="w-5 h-5" />}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-medium text-slate-900">
                        {pm.type === "CARD" ? `${pm.brand?.toUpperCase() ?? "Card"} ending in ${pm.last4}` : pm.type.replace(/_/g, " ")}
                      </h3>
                      {pm.isDefault && (
                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">Default</span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-slate-500">
                      {pm.type === "CARD" && pm.expMonth && pm.expYear
                        ? `Expires ${pm.expMonth.toString().padStart(2, "0")}/${pm.expYear.toString().slice(-2)}`
                        : pm.bankName
                        ? pm.bankName
                        : "Payment method"}
                      {pm.country && ` • ${pm.country}`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {!pm.isDefault && (
                    <button className="rounded-xl border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition">
                      Set as Default
                    </button>
                  )}
                  <button className="rounded-xl border border-red-300 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-100 transition flex items-center gap-1.5">
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Add payment method form would go here */}
        <div className="border-t border-slate-200 p-4 sm:p-6">
          <button className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition">
            <Plus className="w-4 h-4" />
            Add Payment Method
          </button>
        </div>
      </section>
    </div>
  );
}
