import {Metadata} from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import {ArrowLeft,Edit,Trash2,Plus,Mail,Phone,MapPin,Globe,Linkedin,Twitter,Tag,Target,DollarSign,Clock,Activity,FileText,CheckCircle,MoreHorizontal} from "lucide-react";
import {requireWorkspaceContext} from "@/lib/workspace";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {db} from "@/lib/db";
import {Prisma} from "@prisma/client";

export async function generateMetadata({params}: {params: Promise<{contactId: string}>}): Promise<Metadata> {
  const {contactId} = await params;
  const {workspace} = await requireWorkspaceContext();
  const contact = await db.contact.findFirst({where: {id: contactId, workspaceId: workspace.id, isDeleted: false}, select: {firstName: true, lastName: true, companyName: true}});
  return {title: contact ? `${contact.firstName || ""} ${contact.lastName || ""} ${contact.companyName ? `(${contact.companyName})` : ""} - CRM` : "Contact not found"};
}

type TimelineItem = 
  | {type: "note"; id: string; content: string; createdAt: Date}
  | {type: "activity"; id: string; title: string; content: string | null; occurredAt: Date}
  | {type: "task"; id: string; title: string; content: string | null; dueAt: Date | null; createdAt: Date};

export default async function ContactDetailPage({params}: {params: Promise<{contactId: string}>}) {
  const {workspace, membership} = await requireWorkspaceContext();
  const canManage = hasMinimumWorkspaceRole(membership.role, "ADMIN");
  const {contactId} = await params;

  const contact = await db.contact.findFirst({
    where: {id: contactId, workspaceId: workspace.id, isDeleted: false},
    include: {
      tags: {include: {tag: true}},
      leads: {where: {isDeleted: false}, orderBy: {createdAt: "desc"}, take: 10},
      deals: {where: {deal: {isDeleted: false}}, orderBy: {createdAt: "desc"}, take: 10, include: {deal: {select: {id: true, name: true, status: true, value: true, currency: true}}}},
      crmNotes: {orderBy: {createdAt: "desc"}, take: 10, include: {user: {select: {id: true, name: true, email: true}}}},
      activities: {orderBy: {occurredAt: "desc"}, take: 10, include: {user: {select: {id: true, name: true, email: true}}}},
      tasks: {where: {status: {in: ["PENDING", "IN_PROGRESS"]}}, orderBy: {dueAt: "asc"}, take: 10, include: {assignedTo: {select: {id: true, name: true, email: true}}}},
      formSubmissions: {orderBy: {createdAt: "desc"}, take: 10},
    },
  });

  if (!contact) notFound();

  type ContactWithRelations = Prisma.ContactGetPayload<{
    include: {
      tags: {include: {tag: true}};
      leads: {where: {isDeleted: boolean}; orderBy: {createdAt: "desc"}; take: number};
      deals: {where: {deal: {isDeleted: boolean}}; orderBy: {createdAt: "desc"}; take: number; include: {deal: {select: {id: true; name: true; status: true; value: true; currency: true}}}};
      crmNotes: {orderBy: {createdAt: "desc"}; take: number; include: {user: {select: {id: true; name: true; email: true}}}};
      activities: {orderBy: {occurredAt: "desc"}; take: number; include: {user: {select: {id: true; name: true; email: true}}}};
      tasks: {where: {status: {in: ["PENDING" | "IN_PROGRESS"]}}; orderBy: {dueAt: "asc"}; take: number; include: {assignedTo: {select: {id: true; name: true; email: true}}}};
      formSubmissions: {orderBy: {createdAt: "desc"}; take: number};
    }
  }>;

  const typedContact = contact as ContactWithRelations;

  const timelineItems: TimelineItem[] = [
    ...(typedContact.crmNotes || []).map((n) => ({type: "note" as const, id: n.id, content: n.content, createdAt: n.createdAt})),
    ...(typedContact.activities || []).map((a) => ({type: "activity" as const, id: a.id, title: a.title, content: a.description, occurredAt: a.occurredAt})),
    ...(typedContact.tasks || []).map((t) => ({type: "task" as const, id: t.id, title: t.title, content: t.description, dueAt: t.dueAt, createdAt: t.createdAt})),
  ].sort((a, b) => new Date(b.type === "note" ? b.createdAt : b.type === "activity" ? b.occurredAt : b.dueAt || b.createdAt).getTime() - new Date(a.type === "note" ? a.createdAt : a.type === "activity" ? a.occurredAt : a.dueAt || a.createdAt).getTime()).slice(0, 10);

  return (
    <div>
      <div className="flex items-center gap-4 mb-6">
        <Link href="/dashboard/crm/contacts" className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"><ArrowLeft size={18} /></Link>
        <div>
          <p className="text-xs font-bold tracking-widest text-indigo-600">CRM</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-950">{typedContact.firstName || ""} {typedContact.lastName || ""} {typedContact.companyName ? `(${typedContact.companyName})` : ""}</h1>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {canManage && (
            <Link href={`/dashboard/crm/contacts/${contactId}/edit`} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700">
              <Edit size={16} className="mr-1" /> Edit
            </Link>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-slate-900">Details</h2>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              <div><dt className="text-xs font-medium text-slate-500">Type</dt><dd className="mt-1 text-sm text-slate-900">{typedContact.type}</dd></div>
              <div><dt className="text-xs font-medium text-slate-500">Email</dt><dd className="mt-1 text-sm text-slate-900">{typedContact.email || <span className="text-slate-400">—</span>}</dd></div>
              <div><dt className="text-xs font-medium text-slate-500">Phone</dt><dd className="mt-1 text-sm text-slate-900">{typedContact.phone || <span className="text-slate-400">—</span>}</dd></div>
              <div><dt className="text-xs font-medium text-slate-500">Secondary Email</dt><dd className="mt-1 text-sm text-slate-900">{typedContact.secondaryEmail || <span className="text-slate-400">—</span>}</dd></div>
              <div><dt className="text-xs font-medium text-slate-500">Secondary Phone</dt><dd className="mt-1 text-sm text-slate-900">{typedContact.secondaryPhone || <span className="text-slate-400">—</span>}</dd></div>
              <div><dt className="text-xs font-medium text-slate-500">Job Title</dt><dd className="mt-1 text-sm text-slate-900">{typedContact.jobTitle || <span className="text-slate-400">—</span>}</dd></div>
              <div><dt className="text-xs font-medium text-slate-500">Company</dt><dd className="mt-1 text-sm text-slate-900">{typedContact.companyName || <span className="text-slate-400">—</span>}</dd></div>
              <div><dt className="text-xs font-medium text-slate-500">Address</dt><dd className="mt-1 text-sm text-slate-900">{typedContact.address || <span className="text-slate-400">—</span>}</dd></div>
              <div><dt className="text-xs font-medium text-slate-500">City</dt><dd className="mt-1 text-sm text-slate-900">{typedContact.city || <span className="text-slate-400">—</span>}</dd></div>
              <div><dt className="text-xs font-medium text-slate-500">State</dt><dd className="mt-1 text-sm text-slate-900">{typedContact.state || <span className="text-slate-400">—</span>}</dd></div>
              <div><dt className="text-xs font-medium text-slate-500">Postal Code</dt><dd className="mt-1 text-sm text-slate-900">{typedContact.postalCode || <span className="text-slate-400">—</span>}</dd></div>
              <div><dt className="text-xs font-medium text-slate-500">Country</dt><dd className="mt-1 text-sm text-slate-900">{typedContact.country || <span className="text-slate-400">—</span>}</dd></div>
              <div><dt className="text-xs font-medium text-slate-500">Website</dt><dd className="mt-1 text-sm text-slate-900">{typedContact.website || <span className="text-slate-400">—</span>}</dd></div>
              <div><dt className="text-xs font-medium text-slate-500">LinkedIn</dt><dd className="mt-1 text-sm text-slate-900">{typedContact.linkedinUrl || <span className="text-slate-400">—</span>}</dd></div>
              <div><dt className="text-xs font-medium text-slate-500">Twitter</dt><dd className="mt-1 text-sm text-slate-900">{typedContact.twitterHandle || <span className="text-slate-400">—</span>}</dd></div>
              <div><dt className="text-xs font-medium text-slate-500">Timezone</dt><dd className="mt-1 text-sm text-slate-900">{typedContact.timezone || <span className="text-slate-400">—</span>}</dd></div>
              <div><dt className="text-xs font-medium text-slate-500">Language</dt><dd className="mt-1 text-sm text-slate-900">{typedContact.language || <span className="text-slate-400">—</span>}</dd></div>
            </dl>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Tags</h2>
              {canManage && <Link href={`/dashboard/crm/contacts/${contactId}/tags`} className="text-sm text-indigo-600 hover:text-indigo-700">Manage</Link>}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {typedContact.tags.length === 0 ? (
                <span className="text-sm text-slate-400">No tags</span>
              ) : (
                typedContact.tags.map((t) => (
                  <span key={t.tag.id} className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                    <Tag size={12} /> {t.tag.name}
                  </span>
                ))
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Leads</h2>
              {canManage && <Link href={`/dashboard/crm/leads?contactId=${contactId}`} className="text-sm text-indigo-600 hover:text-indigo-700">View all</Link>}
            </div>
            {typedContact.leads.length === 0 ? (
              <p className="mt-3 text-sm text-slate-400">No leads</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {typedContact.leads.map((lead) => (
                  <li key={lead.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                    <Link href={`/dashboard/crm/leads/${lead.id}`} className="font-medium text-slate-900 hover:text-indigo-600">{lead.title}</Link>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">{lead.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Deals</h2>
              {canManage && <Link href={`/dashboard/crm/deals?contactId=${contactId}`} className="text-sm text-indigo-600 hover:text-indigo-700">View all</Link>}
            </div>
            {typedContact.deals.length === 0 ? (
              <p className="mt-3 text-sm text-slate-400">No deals</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {typedContact.deals.map((dc) => (
                  <li key={dc.deal.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                    <Link href={`/dashboard/crm/deals/${dc.deal.id}`} className="font-medium text-slate-900 hover:text-indigo-600">{dc.deal.name}</Link>
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">{dc.deal.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Activity Timeline</h2>
              <Link href={`/dashboard/crm/activities?contactId=${contactId}`} className="text-sm text-indigo-600 hover:text-indigo-700">View all</Link>
            </div>
            <div className="mt-3 space-y-4">
              {timelineItems.map((item, index) => (
                <div key={`${item.type}-${item.id}-${index}`} className="flex gap-3">
                  <div className="mt-1 flex h-6 w-px bg-slate-200" />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      {item.type === "note" && <FileText className="size-4 text-slate-400" />}
                      {item.type === "activity" && <Activity className="size-4 text-indigo-400" />}
                      {item.type === "task" && <CheckCircle className="size-4 text-amber-400" />}
                      <span className="text-sm font-medium text-slate-900">
                        {item.type === "note" 
                          ? item.content.substring(0, 80) 
                          : item.title}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {new Date(item.type === "note" ? item.createdAt : item.type === "activity" ? item.occurredAt : item.dueAt || item.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-slate-900">Quick Actions</h2>
            <div className="mt-4 space-y-2">
              {canManage && (
                <>
                  <Link href={`/dashboard/crm/leads/new?contactId=${contactId}`} className="flex items-center gap-3 rounded-xl p-3 text-sm hover:bg-slate-50">
                    <Target className="size-5 text-emerald-600" /> Create Lead
                  </Link>
                  <Link href={`/dashboard/crm/deals/new?contactId=${contactId}`} className="flex items-center gap-3 rounded-xl p-3 text-sm hover:bg-slate-50">
                    <DollarSign className="size-5 text-amber-600" /> Create Deal
                  </Link>
                  <Link href={`/dashboard/crm/tasks/new?contactId=${contactId}`} className="flex items-center gap-3 rounded-xl p-3 text-sm hover:bg-slate-50">
                    <Clock className="size-5 text-orange-600" /> Create Task
                  </Link>
                </>
              )}
              {typedContact.email && (
                <a href={`mailto:${typedContact.email}`} className="flex items-center gap-3 rounded-xl p-3 text-sm hover:bg-slate-50">
                  <Mail className="size-5 text-indigo-600" /> Send Email
                </a>
              )}
              {typedContact.phone && (
                <a href={`tel:${typedContact.phone}`} className="flex items-center gap-3 rounded-xl p-3 text-sm hover:bg-slate-50">
                  <Phone className="size-5 text-indigo-600" /> Call
                </a>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-slate-900">Recent Tasks</h2>
            {typedContact.tasks.length === 0 ? (
              <p className="mt-3 text-sm text-slate-400">No pending tasks</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {typedContact.tasks.map((task) => (
                  <li key={task.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                    <div>
                      <p className="font-medium text-slate-900">{task.title}</p>
                      <p className="text-xs text-slate-500">Due: {task.dueAt ? new Date(task.dueAt).toLocaleDateString() : "No due date"}</p>
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      task.priority === "URGENT" ? "bg-red-50 text-red-700" :
                      task.priority === "HIGH" ? "bg-orange-50 text-orange-700" :
                      task.priority === "MEDIUM" ? "bg-amber-50 text-amber-700" :
                      "bg-slate-50 text-slate-700"
                    }`}>{task.priority}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-slate-900">Recent Form Submissions</h2>
            {typedContact.formSubmissions.length === 0 ? (
              <p className="mt-3 text-sm text-slate-400">No form submissions</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {typedContact.formSubmissions.map((sub) => (
                  <li key={sub.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                    <div>
                      <p className="font-medium text-slate-900">Form #{sub.formId.slice(0, 8)}</p>
                      <p className="text-xs text-slate-500">{new Date(sub.createdAt).toLocaleString()}</p>
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      sub.status === "PENDING" ? "bg-amber-50 text-amber-700" :
                      sub.status === "PROCESSED" ? "bg-emerald-50 text-emerald-700" :
                      "bg-slate-50 text-slate-700"
                    }`}>{sub.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
