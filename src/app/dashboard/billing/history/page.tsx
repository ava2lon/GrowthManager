import {CreditCard, Calendar, Filter, Download, AlertTriangle, CheckCircle, Clock, XCircle} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {db} from "@/lib/db";
import {getSubscriptionStatus} from "@/lib/billing/billing-service";

export const dynamic = "force-dynamic";

const statusColors: Record<string, string> = {
  SUCCESS: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PENDING: "bg-blue-50 text-blue-700 border-blue-200",
  PROCESSING: "bg-blue-50 text-blue-700 border-blue-200",
  FAILED: "bg-red-50 text-red-700 border-red-200",
  REFUNDED: "bg-amber-50 text-amber-700 border-amber-200",
  PARTIALLY_REFUNDED: "bg-amber-50 text-amber-700 border-amber-200",
  VOIDED: "bg-slate-50 text-slate-700 border-slate-200",
  DISPUTED: "bg-red-50 text-red-700 border-red-200",
  CHARGEBACK: "bg-red-50 text-red-700 border-red-200",
};

const statusIcons: Record<string, React.ReactNode> = {
  SUCCESS: <CheckCircle className="w-3 h-3" />,
  PENDING: <Clock className="w-3 h-3" />,
  PROCESSING: <Clock className="w-3 h-3" />,
  FAILED: <AlertTriangle className="w-3 h-3" />,
  REFUNDED: <AlertTriangle className="w-3 h-3" />,
  PARTIALLY_REFUNDED: <AlertTriangle className="w-3 h-3" />,
  VOIDED: <XCircle className="w-3 h-3" />,
  DISPUTED: <AlertTriangle className="w-3 h-3" />,
  CHARGEBACK: <AlertTriangle className="w-3 h-3" />,
};

const typeColors: Record<string, string> = {
  CHARGE: "text-slate-900",
  REFUND: "text-amber-700",
  SUBSCRIPTION_PAYMENT: "text-indigo-700",
  USAGE_CHARGE: "text-violet-700",
  SETUP_FEE: "text-slate-700",
  TRIAL_CHARGE: "text-blue-700",
};

export default async function HistoryPage() {
  const {workspace, membership} = await requireWorkspaceContext();
  
  const subscriptionStatus = await getSubscriptionStatus(workspace.id);
  
  const transactions = await db.paymentTransaction.findMany({
    where: {workspaceId: workspace.id},
    orderBy: {initiatedAt: "desc"},
    take: 100,
    include: {
      subscription: {select: {id: true, billingPlan: {select: {name: true}}}},
      invoice: {select: {number: true}},
    },
  });

  return (
    <div className="mx-auto max-w-5xl space-y-7">
      <header>
        <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">Billing & Subscriptions</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Payment History</h1>
        <p className="mt-2 text-sm text-slate-500">View all payment transactions for your workspace.</p>
      </header>

      {!subscriptionStatus.hasSubscription && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4">
          <p className="text-sm text-amber-800">
            No active subscription. Transaction history will appear once you have a subscription.
          </p>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        {/* Toolbar */}
        <div className="border-b border-slate-200 px-4 py-3 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2">
              <select className="h-10 rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500">
                <option value="">All Types</option>
                <option value="CHARGE">Charges</option>
                <option value="REFUND">Refunds</option>
                <option value="SUBSCRIPTION_PAYMENT">Subscription Payments</option>
                <option value="USAGE_CHARGE">Usage Charges</option>
              </select>
              <select className="h-10 rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500">
                <option value="">All Status</option>
                <option value="SUCCESS">Successful</option>
                <option value="PENDING">Pending</option>
                <option value="FAILED">Failed</option>
                <option value="REFUNDED">Refunded</option>
              </select>
            </div>
            <button className="flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition">
              <Download className="w-4 h-4" />
              Export CSV
            </button>
          </div>
        </div>

        {/* Table */}
        {transactions.length === 0 ? (
          <div className="p-12 text-center">
            <CreditCard className="mx-auto size-12 text-slate-300" />
            <h3 className="mt-4 text-lg font-semibold text-slate-900">No transactions yet</h3>
            <p className="mt-2 text-sm text-slate-500">Payment transactions will appear here.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="text-left py-3 px-4 sm:px-6 text-xs font-semibold text-slate-500 uppercase">Date</th>
                  <th className="text-left py-3 px-4 sm:px-6 text-xs font-semibold text-slate-500 uppercase">Type</th>
                  <th className="text-left py-3 px-4 sm:px-6 text-xs font-semibold text-slate-500 uppercase">Description</th>
                  <th className="text-left py-3 px-4 sm:px-6 text-xs font-semibold text-slate-500 uppercase">Plan / Invoice</th>
                  <th className="text-right py-3 px-4 sm:px-6 text-xs font-semibold text-slate-500 uppercase">Amount</th>
                  <th className="text-center py-3 px-4 sm:px-6 text-xs font-semibold text-slate-500 uppercase">Status</th>
                  <th className="text-left py-3 px-4 sm:px-6 text-xs font-semibold text-slate-500 uppercase">Provider</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((txn) => (
                  <tr key={txn.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-4 px-4 sm:px-6 text-sm text-slate-600 whitespace-nowrap">
                      {new Date(txn.initiatedAt).toLocaleDateString()}
                      {txn.processedAt && (
                        <span className="block text-xs text-slate-400">Processed {new Date(txn.processedAt).toLocaleTimeString()}</span>
                      )}
                    </td>
                    <td className="py-4 px-4 sm:px-6">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold ${typeColors[txn.type] || "text-slate-700"} bg-slate-100`}>
                        {txn.type.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="py-4 px-4 sm:px-6 text-sm text-slate-900 max-w-xs truncate">
                      {txn.description || "—"}
                    </td>
                    <td className="py-4 px-4 sm:px-6 text-sm text-slate-600">
                      {txn.subscription?.billingPlan.name || txn.invoice?.number || "—"}
                    </td>
                    <td className="py-4 px-4 sm:px-6 text-right">
                      <span className={`font-medium ${txn.type === "REFUND" ? "text-amber-700" : "text-slate-900"}`}>
                        {txn.type === "REFUND" ? "-" : ""}${(txn.amountCents / 100).toFixed(2)} {txn.currency}
                      </span>
                      {txn.amountRefundedCents > 0 && (
                        <span className="block text-xs text-amber-700">Refunded: {(txn.amountRefundedCents / 100).toFixed(2)}</span>
                      )}
                    </td>
                    <td className="py-4 px-4 sm:px-6 text-center">
                      <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${statusColors[txn.status] || "bg-slate-50 text-slate-700 border-slate-200"}`}>
                        {statusIcons[txn.status] || null}
                        {txn.status}
                      </span>
                    </td>
                    <td className="py-4 px-4 sm:px-6 text-sm font-medium text-slate-600 capitalize">{txn.provider.toLowerCase()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
