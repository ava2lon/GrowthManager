"use client";

import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {signOut} from "next-auth/react";
import {Activity,AlertTriangle,BarChart3,CalendarDays,Globe2,LayoutDashboard,LogOut,Megaphone,Images,Plug,Settings2,Sparkles,Users2,Workflow,Bell,ShieldCheck,FileText,Target,Menu,X} from "lucide-react";
import {BrandMark} from "@/components/brand-mark";
import {WorkspaceSwitcher} from "@/components/workspace-switcher";
import {cn} from "@/lib/utils";

const nav=[{label:"Overview",href:"/dashboard",icon:LayoutDashboard},{label:"Brands",href:"/dashboard/brands",icon:Users2},{label:"Social media",href:"/dashboard/social",icon:Megaphone},{label:"Content library",href:"/dashboard/content",icon:FileText},{label:"Media library",href:"/dashboard/media",icon:Images},{label:"Content calendar",href:"/dashboard/calendar",icon:CalendarDays},{label:"Campaigns",href:"/dashboard/campaigns",icon:Activity},{label:"Analytics",href:"/dashboard/analytics",icon:BarChart3},{label:"Websites & SEO",href:"/dashboard/websites",icon:Globe2},{label:"CRM",href:"/dashboard/crm",icon:Target},{label:"AI assistant",href:"/dashboard/ai",icon:Sparkles},{label:"Notifications",href:"/dashboard/notifications",icon:Bell},{label:"Incidents",href:"/dashboard/incidents",icon:AlertTriangle},{label:"Reliability",href:"/dashboard/reliability",icon:ShieldCheck},{label:"Automation health",href:"/dashboard/automations",icon:Workflow},{label:"Integrations",href:"/dashboard/integrations",icon:Plug},{label:"Team",href:"/dashboard/team",icon:Users2}];

type DashboardUser={name?:string|null;email?:string|null};
type WorkspaceRole="OWNER"|"ADMIN"|"MEMBER"|"VIEWER";
type WorkspaceOption={id:string;name:string;role:WorkspaceRole};

export function DashboardShell({children,user,workspaceName,workspaceRole,workspaces,activeWorkspaceId}:{
  children:React.ReactNode;
  user:DashboardUser;
  workspaceName:string;
  workspaceRole:WorkspaceRole;
  workspaces:WorkspaceOption[];
  activeWorkspaceId:string;
}) {
  const path=usePathname();
  const [mobileNavOpen,setMobileNavOpen]=useState(false);
  const menuButtonRef=useRef<HTMLButtonElement>(null);
  const closeButtonRef=useRef<HTMLButtonElement>(null);
  const closeMobileNav=()=>setMobileNavOpen(false);

  useEffect(()=>{
    if(!mobileNavOpen)return;
    const previousOverflow=document.body.style.overflow;
    const previouslyFocused=document.activeElement instanceof HTMLElement?document.activeElement:null;
    document.body.style.overflow="hidden";
    closeButtonRef.current?.focus();

    const handleKeyDown=(event:KeyboardEvent)=>{
      if(event.key==="Escape"){
        event.preventDefault();
        setMobileNavOpen(false);
        return;
      }
      if(event.key!=="Tab")return;
      const focusable=Array.from(document.querySelectorAll<HTMLElement>(
        "#dashboard-sidebar a[href], #dashboard-sidebar button:not([disabled]), #dashboard-sidebar [tabindex]:not([tabindex='-1'])"
      )).filter(element=>element.offsetWidth>0||element.offsetHeight>0);
      if(focusable.length===0){event.preventDefault();return;}
      const first=focusable[0];
      const last=focusable[focusable.length-1];
      if(event.shiftKey&&document.activeElement===first){
        event.preventDefault();
        last.focus();
      }else if(!event.shiftKey&&document.activeElement===last){
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown",handleKeyDown);
    return ()=>{
      document.removeEventListener("keydown",handleKeyDown);
      document.body.style.overflow=previousOverflow;
      if(previouslyFocused?.isConnected)previouslyFocused.focus();
      else menuButtonRef.current?.focus();
    };
  },[mobileNavOpen]);

  return (
    <div className="min-h-dvh bg-slate-50">
      {mobileNavOpen&&<button type="button" aria-label="Close navigation menu" className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden" onClick={closeMobileNav}/>}
      <aside id="dashboard-sidebar" aria-label="Main navigation" role={mobileNavOpen?"dialog":undefined} aria-modal={mobileNavOpen||undefined} aria-labelledby="dashboard-sidebar-title" className={cn("fixed inset-y-0 left-0 z-50 w-[min(280px,calc(100vw-2rem))] flex-col border-r border-slate-200 bg-white shadow-xl lg:z-30 lg:w-[250px] lg:shadow-none",mobileNavOpen?"flex":"hidden","lg:flex")}>
        <div className="flex h-[76px] shrink-0 items-center justify-between border-b border-slate-100 px-6">
          <h2 id="dashboard-sidebar-title" className="sr-only">Main navigation</h2>
          <BrandMark/>
          <button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden" aria-label="Close navigation menu" onClick={closeMobileNav}><X size={20}/></button>
        </div>
        <div className="shrink-0 border-b border-slate-100 px-4 py-4">
          <p className="mb-2 px-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">Active workspace</p>
          <WorkspaceSwitcher workspaces={workspaces} activeWorkspaceId={activeWorkspaceId}/>
        </div>
        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-4 py-6">
          {nav.map(({label,href,icon:Icon})=><Link key={href} href={href} onClick={closeMobileNav} className={cn("flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium",path===href||(href!=="/dashboard"&&path.startsWith(href))?"bg-indigo-50 text-indigo-700":"text-slate-500 hover:bg-slate-50")}><Icon size={17}/>{label}</Link>)}
        </nav>
        <div className="shrink-0 border-t border-slate-100 p-4">
          <Link href="/dashboard/settings" onClick={closeMobileNav} className="mb-3 flex min-h-11 items-center gap-3 px-3 py-2 text-sm text-slate-500"><Settings2 size={17}/>Settings</Link>
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
            <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold">{user.name||"Workspace member"}</p><p className="truncate text-[10px] text-slate-500">{user.email}</p></div>
            <button type="button" aria-label="Sign out" onClick={()=>signOut({callbackUrl:"/sign-in"})}><LogOut size={16}/></button>
          </div>
        </div>
      </aside>
      <div className="lg:pl-[250px]">
        <header className="flex min-h-[76px] items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 sm:gap-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 lg:hidden" ref={menuButtonRef} aria-label="Open navigation menu" aria-controls="dashboard-sidebar" aria-expanded={mobileNavOpen} onClick={()=>setMobileNavOpen(true)}><Menu size={20}/></button>
            <div className="min-w-0"><p className="text-xs text-slate-400">GrowthManager / Workspace</p><p className="truncate text-sm font-semibold">{workspaceName}</p></div>
          </div>
          <span className="hidden rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-500 sm:inline-flex">{workspaceRole.toLowerCase()}</span>
        </header>
        <main className="mx-auto w-full min-w-0 max-w-[1440px] p-3 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
