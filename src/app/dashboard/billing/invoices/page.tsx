import {FileText, Download, AlertTriangle, CheckCircle, Clock, XCircle, Search, Filter} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {db} from "@/lib/db";
import {getSubscriptionStatus} from "@/lib/billing/billing-service";

export const dynamic = "force-dynamic";

const statusColors: Record<string, string> = {
  PAID: "bg-emerald-50 text-emerald-700 border-emerald-200",
  OPEN: "bg-blue-50 text-blue-700 border-blue-200",
  PAST_DUE: "bg-amber-50 text-amber-700 border-amber-200",
  DRAFT: "bg-slate-50 text-slate-700 border-slate-200",
  VOID: "bg-slate-50 text-slate-700 border-slate-200",
  UNCOLLECTIBLE: "bg-red-50 text-red-700 border-red-200",
};

const statusIcons: Record<string, React.ReactNode> = {
  PAID: <CheckCircle className="w-3 h-3" />,
  OPEN: <Clock className="w-3 h-3" />,
  PAST_DUE: <AlertTriangle className="w-3 h-3" />,
  DRAFT: <FileText className="w-3 h-3" />,
  VOID: <XCircle className="w-3 h-3" />,
  UNCOLLECTIBLE: <AlertTriangle className="w-3 h-3" />,
};

export default async function InvoicesPage() {
  const {workspace, membership} = await requireWorkspaceContext();
  
  const subscriptionStatus = await getSubscriptionStatus(workspace.id);
  
  const invoices = await db.invoice.findMany({
    where: {workspaceId: workspace.id},
    orderBy: {createdAt: "desc"},
    include: {
      lineItems: {orderBy: {sortOrder: "asc"}},
      subscription: {select: {id: true, billingPlan: {select: {name: true}}}},
    },
  });

  return (
    <div className="mx-auto max-w-5xl space-y-7">
      <header>
        <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">Billing & Subscriptions</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Invoices</h1>
        <p className="mt-2 text-sm text-slate-500">View and download your workspace invoices.</p>
      </header>

      {!subscriptionStatus.hasSubscription && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4">
          <p className="text-sm text-amber-800">
            No active subscription. Invoices are generated for subscription billing periods.
          </p>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        {/* Toolbar */}
        <div className="border-b border-slate-200 px-4 py-3 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="invoice-search" className="sr-only">Search invoices</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  id="invoice-search"
                  placeholder="Search invoices..."
                  className="h-10 w-full max-w-xs rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <select className="h-10 rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500">
                <option value="">All Status</option>
                <option value="PAID">Paid</option>
                <option value="OPEN">Open</option>
                <option value="PAST_DUE">Past Due</option>
                <option value="DRAFT">Draft</option>
                <option value="VOID">Void</option>
              </select>
            </div>
          </div>
        </div>

        {/* Table */}
        {invoices.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <FileText className="mx-auto size-12 text-slate-300" />
            <h3 className="mt-4 text-lg font-semibold text-slate-900">No invoices yet</h3>
            <p className="mt-2 text-sm text-slate-500">Invoices will appear here when you have an active subscription.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="text-left py-3 px-4 sm:px-6 text-xs font-semibold text-slate-500 uppercase">Invoice</th>
                  <th className="text-left py-3 px-4 sm:px-6 text-xs font-semibold text-slate-500 uppercase">Period</th>
                  <th className="text-left py-3 px-4 sm:px-6 text-xs font-semibold text-slate-500 uppercase">Plan</th>
                  <th className="text-right py-3 px-4 sm:px-6 text-xs font-semibold text-slate-500 uppercase">Amount</th>
                  <th className="text-center py-3 px-4 sm:px-6 text-xs font-semibold text-slate-500 uppercase">Status</th>
                  <th className="text-left py-3 px-4 sm:px-6 text-xs font-semibold text-slate-500 uppercase">Date</th>
                  <th className="text-right py-3 px-4 sm:px-6 text-xs font-semibold text-slate-500 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => (
                  <tr key={invoice.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-4 px-4 sm:px-6 font-mono text-sm text-slate-900">{invoice.number}</td>
                    <td className="py-4 px-4 sm:px-6 text-sm text-slate-600">
                      {new Date(invoice.periodStart).toLocaleDateString()} – {new Date(invoice.periodEnd).toLocaleDateString()}
                    </td>
                    <td className="py-4 px-4 sm:px-6 text-sm text-slate-900">
                      {invoice.subscription?.billingPlan.name ?? "—"}
                    </td>
                    <td className="py-4 px-4 sm:px-6 text-right text-sm font-medium text-slate-900">
                      {(invoice.totalCents / 100).toFixed(2)} {invoice.currency}
                    </td>
                    <td className="py-4 px-4 sm:px-6 text-center">
                      <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${statusColors[invoice.status] || "bg-slate-50 text-slate-700 border-slate-200"}`}>
                        {statusIcons[invoice.status] || null}
                        {invoice.status}
                      </span>
                    </td>
                    <td className="py-4 px-4 sm:px-6 text-sm text-slate-600">
                      {invoice.issuedAt ? new Date(invoice.issuedAt).toLocaleDateString() : "—"}
                    </td>
                    <td className="py-4 px-4 sm:px-6 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {invoice.documentUrl && (
                          <a 
                            href={invoice.documentUrl} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="rounded-xl border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition flex items-center gap-1.5"
                          >
                            <Download className="w-3.5 h-3.5" />
                            PDF
                          </a>
                        )}
                        <button className="rounded-xl border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition flex items-center gap-1.5">
                          <Download className="w-3.5 h-3.5" />
                          CSV
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Empty state for filtered results would go here */}
      </div>
    </div>
  );
}
