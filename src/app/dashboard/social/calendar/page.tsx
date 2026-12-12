"use client";

import { useState, useEffect, useCallback } from "react";
import { z } from "zod";
import { useRouter, useSearchParams } from "next/navigation";

interface CalendarEvent {
  id: string;
  title: string | null;
  body: string;
  contentType: string;
  workflowStatus: string;
  status: string;
  scheduledAt: string | null;
  publishedAt: string | null;
  provider: string;
  accountName: string;
  brandName: string;
  color: string;
}

interface CalendarResponse {
  data: CalendarEvent[];
}

const socialPostTargetSchema = z.object({
  id: z.string(),
  scheduledAt: z.string().nullable(),
  publishedAt: z.string().nullable(),
  contentPost: z.object({
    title: z.string().nullable(),
    body: z.string(),
    contentType: z.string(),
    workflowStatus: z.string(),
    brand: z.object({ name: z.string() }).nullable(),
  }),
  status: z.string(),
  provider: z.string(),
  socialAccount: z.object({ accountName: z.string() }),
});
const socialPostsResponseSchema = z.object({ data: z.array(socialPostTargetSchema) });
const PROVIDER_COLORS: Record<string, string> = {
  FACEBOOK: "#1877F2",
  INSTAGRAM: "#E4405F",
  LINKEDIN: "#0A66C2",
  X: "#1DA1F2",
  TIKTOK: "#000000",
  YOUTUBE: "#FF0000",
  PINTEREST: "#E60023",
};

const STATUS_COLORS: Record<string, string> = {
  DRAFT: "#94A3B8",
  SCHEDULED: "#3B82F6",
  PUBLISHING: "#F59E0B",
  PROCESSING: "#F59E0B",
  PUBLISHED: "#10B981",
  FAILED: "#EF4444",
  UNKNOWN: "#8B5CF6",
};

export default function SocialCalendarPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [viewMode, setViewMode] = useState<"month" | "week" | "list">("month");
  const [filters, setFilters] = useState({
    provider: searchParams.get("provider") || "",
    status: searchParams.get("status") || "",
    brandId: searchParams.get("brandId") || "",
  });

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("limit", "500"); // Get more events for calendar view
      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.set(key, value);
      });

      const response = await fetch(`/api/v1/social/posts?${params.toString()}`);
      if (!response.ok) throw new Error("Failed to fetch calendar events");
      const parsed = socialPostsResponseSchema.safeParse(await response.json());
      if (!parsed.success) throw new Error("Invalid social calendar response");
      
      // Transform to calendar events
      const calendarEvents: CalendarEvent[] = parsed.data.data
        .filter((target) => target.scheduledAt || target.publishedAt)
        .map((target) => ({
          id: target.id,
          title: target.contentPost.title,
          body: target.contentPost.body,
          contentType: target.contentPost.contentType,
          workflowStatus: target.contentPost.workflowStatus,
          status: target.status,
          scheduledAt: target.scheduledAt,
          publishedAt: target.publishedAt,
          provider: target.provider,
          accountName: target.socialAccount.accountName,
          brandName: target.contentPost.brand?.name || "Unknown",
          color: PROVIDER_COLORS[target.provider] || "#64748B",
        }));
      
      setEvents(calendarEvents);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load calendar");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  const handleFilterChange = (key: string, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    router.push(`/dashboard/social/calendar?${params.toString()}`, { scroll: false });
  };

  const getEventsForDate = (date: Date) => {
    const dateStr = date.toISOString().split("T")[0];
    return events.filter(event => {
      const eventDate = event.scheduledAt ? new Date(event.scheduledAt).toISOString().split("T")[0] : 
                       event.publishedAt ? new Date(event.publishedAt).toISOString().split("T")[0] : null;
      return eventDate === dateStr;
    });
  };

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDay = firstDay.getDay();
    
    const days = [];
    // Previous month days
    for (let i = startingDay - 1; i >= 0; i--) {
      const prevMonth = new Date(year, month, -i);
      days.push({ date: prevMonth, isCurrentMonth: false });
    }
    // Current month days
    for (let i = 1; i <= daysInMonth; i++) {
      days.push({ date: new Date(year, month, i), isCurrentMonth: true });
    }
    // Next month days to fill grid
    const totalCells = Math.ceil((days.length) / 7) * 7;
    for (let i = days.length; i < totalCells; i++) {
      const nextMonth = new Date(year, month + 1, i - daysInMonth + 1);
      days.push({ date: nextMonth, isCurrentMonth: false });
    }
    return days;
  };

  const days = getDaysInMonth(currentMonth);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 border-b border-slate-200 bg-white">
        <div className="flex items-center gap-4">
          <button
            onClick={() => setCurrentMonth(prev => new Date(prev.getFullYear(), prev.getMonth() - 1))}
            className="p-2 rounded-lg hover:bg-slate-100 text-slate-500"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <h1 className="text-2xl font-bold text-slate-900">
            {monthNames[currentMonth.getMonth()]} {currentMonth.getFullYear()}
          </h1>
          <button
            onClick={() => setCurrentMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + 1))}
            className="p-2 rounded-lg hover:bg-slate-100 text-slate-500"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
          <button
            onClick={() => setCurrentMonth(new Date())}
            className="px-3 py-1.5 text-sm font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 ml-2"
          >
            Today
          </button>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={viewMode}
            onChange={e => setViewMode(e.target.value as "month" | "week" | "list")}
            className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="month">Month</option>
            <option value="week">Week</option>
            <option value="list">List</option>
          </select>
        </div>
      </div>

      {/* Filters */}
      <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap gap-4">
        <div className="min-w-[150px]">
          <label className="block text-xs font-medium text-slate-600 mb-1">Provider</label>
          <select
            value={filters.provider}
            onChange={e => handleFilterChange("provider", e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          >
            <option value="">All providers</option>
            <option value="FACEBOOK">Facebook</option>
            <option value="INSTAGRAM">Instagram</option>
            <option value="LINKEDIN">LinkedIn</option>
            <option value="X">X</option>
            <option value="TIKTOK">TikTok</option>
            <option value="YOUTUBE">YouTube</option>
            <option value="PINTEREST">Pinterest</option>
          </select>
        </div>

        <div className="min-w-[150px]">
          <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
          <select
            value={filters.status}
            onChange={e => handleFilterChange("status", e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          >
            <option value="">All statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="PUBLISHING">Publishing</option>
            <option value="PUBLISHED">Published</option>
            <option value="FAILED">Failed</option>
          </select>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="flex-1 overflow-auto p-4">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          </div>
        ) : viewMode === "month" ? (
          <div className="grid grid-cols-7 gap-0.5">
            {/* Day headers */}
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => (
              <div key={day} className="p-2 text-center text-xs font-medium text-slate-500 bg-slate-50 border-b border-slate-200">
                {day}
              </div>
            ))}
            {/* Calendar days */}
            {days.map((day, index) => {
              const dayEvents = getEventsForDate(day.date);
              const isToday = day.date.getTime() === today.getTime();
              const isSelected = selectedDate && day.date.getTime() === selectedDate.getTime();
              
              return (
                <div
                  key={index}
                  onClick={() => setSelectedDate(day.date)}
                  className={`relative min-h-[100px] p-2 border border-slate-200 bg-white transition-colors hover:bg-slate-50 ${
                    !day.isCurrentMonth ? "bg-slate-50 text-slate-400" : ""
                  } ${isToday ? "ring-2 ring-blue-500" : ""} ${isSelected ? "ring-2 ring-purple-500" : ""}`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className={`text-sm font-medium ${isToday ? "text-blue-600" : "text-slate-900"}`}>
                      {day.date.getDate()}
                    </span>
                    {dayEvents.length > 0 && (
                      <span className="text-xs bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                        {dayEvents.length}
                      </span>
                    )}
                  </div>
                  <div className="space-y-1 overflow-hidden">
                    {dayEvents.slice(0, 3).map(event => (
                      <div
                        key={event.id}
                        className="text-xs px-1.5 py-1 rounded truncate cursor-pointer hover:opacity-80"
                        style={{ backgroundColor: event.color + "20", borderLeft: `3px solid ${event.color}` }}
                        onClick={(e) => { e.stopPropagation(); setSelectedEvent(event); }}
                      >
                        <span className="font-medium" style={{ color: event.color }}>{event.accountName}</span>
                        <span className="ml-1 text-slate-600">{event.title || event.body.slice(0, 30)}</span>
                      </div>
                    ))}
                    {dayEvents.length > 3 && (
                      <div className="text-xs text-slate-500 text-center">+{dayEvents.length - 3} more</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : viewMode === "week" ? (
          <div className="space-y-4">
            {(() => {
              const weeks = [];
              for (let i = 0; i < days.length; i += 7) {
                weeks.push(days.slice(i, i + 7));
              }
              return weeks.map((week, weekIndex) => (
                <div key={weekIndex} className="grid grid-cols-7 gap-0.5">
                  {week.map((day, dayIndex) => {
                    const dayEvents = getEventsForDate(day.date);
                    const isToday = day.date.getTime() === today.getTime();
                    
                    return (
                      <div
                        key={dayIndex}
                        className={`relative min-h-[120px] p-2 border border-slate-200 bg-white ${
                          !day.isCurrentMonth ? "bg-slate-50" : ""
                        } ${isToday ? "ring-2 ring-blue-500" : ""}`}
                      >
                        <div className="text-sm font-medium mb-1">{day.date.getDate()}</div>
                        <div className="space-y-1">
                          {dayEvents.map(event => (
                            <div
                              key={event.id}
                              className="text-xs px-1.5 py-1 rounded truncate cursor-pointer"
                              style={{ backgroundColor: event.color + "20", borderLeft: `3px solid ${event.color}` }}
                              onClick={() => setSelectedEvent(event)}
                            >
                              <span className="font-medium" style={{ color: event.color }}>{event.accountName}</span>
                              <span className="ml-1">{event.title || event.body.slice(0, 30)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ));
            })()}
          </div>
        ) : (
          <div className="space-y-2">
            {events
              .filter(e => e.scheduledAt || e.publishedAt)
              .sort((a, b) => {
                const dateA = a.scheduledAt ? new Date(a.scheduledAt).getTime() : (a.publishedAt ? new Date(a.publishedAt).getTime() : 0);
                const dateB = b.scheduledAt ? new Date(b.scheduledAt).getTime() : (b.publishedAt ? new Date(b.publishedAt).getTime() : 0);
                return dateB - dateA;
              })
              .map(event => (
                <div key={event.id} className="p-4 border border-slate-200 rounded-xl bg-white flex items-center gap-4">
                  <div className="w-12 h-12 rounded-lg flex items-center justify-center" style={{ backgroundColor: event.color + "15" }}>
                    <span className="text-xl">{PROVIDER_ICONS[event.provider] || "📱"}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-medium text-slate-900">{event.title || event.body.slice(0, 50)}</span>
                      <span className="px-2 py-0.5 rounded text-xs font-medium" style={{ backgroundColor: event.color + "20", color: event.color }}>
                        {event.provider}
                      </span>
                      <span className="px-2 py-0.5 rounded text-xs font-medium" style={{ backgroundColor: STATUS_COLORS[event.status] + "20", color: STATUS_COLORS[event.status] }}>
                        {event.status}
                      </span>
                    </div>
                    <div className="text-sm text-slate-500 flex items-center gap-2">
                      <span>@{event.accountName}</span>
                      <span>·</span>
                      <span>{event.brandName}</span>
                      <span>·</span>
                      <time>
                        {event.scheduledAt ? `Scheduled: ${new Date(event.scheduledAt).toLocaleString()}` : 
                         event.publishedAt ? `Published: ${new Date(event.publishedAt).toLocaleString()}` : ""}
                      </time>
                    </div>
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Event Detail Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-xl">
            <div className="p-6 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">Event Details</h2>
              <button
                onClick={() => setSelectedEvent(null)}
                className="p-2 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center gap-2">
                <span className="px-2 py-1 rounded text-sm font-medium" style={{ backgroundColor: selectedEvent.color + "20", color: selectedEvent.color }}>
                  {selectedEvent.provider}
                </span>
                <span className="px-2 py-1 rounded text-sm font-medium" style={{ backgroundColor: STATUS_COLORS[selectedEvent.status] + "20", color: STATUS_COLORS[selectedEvent.status] }}>
                  {selectedEvent.status}
                </span>
              </div>
              <h3 className="text-lg font-medium text-slate-900">{selectedEvent.title || "Untitled"}</h3>
              <p className="text-slate-600">{selectedEvent.body.slice(0, 200)}</p>
              <div className="space-y-2 text-sm text-slate-600">
                <div className="flex justify-between"><span>Account:</span> <span className="font-medium">@{selectedEvent.accountName}</span></div>
                <div className="flex justify-between"><span>Brand:</span> <span className="font-medium">{selectedEvent.brandName}</span></div>
                <div className="flex justify-between"><span>Type:</span> <span className="font-medium">{selectedEvent.contentType}</span></div>
                <div className="flex justify-between"><span>Workflow:</span> <span className="font-medium">{selectedEvent.workflowStatus}</span></div>
                {selectedEvent.scheduledAt && (
                  <div className="flex justify-between"><span>Scheduled:</span> <span className="font-medium">{new Date(selectedEvent.scheduledAt).toLocaleString()}</span></div>
                )}
                {selectedEvent.publishedAt && (
                  <div className="flex justify-between"><span>Published:</span> <span className="font-medium">{new Date(selectedEvent.publishedAt).toLocaleString()}</span></div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const PROVIDER_ICONS: Record<string, string> = {
  FACEBOOK: "📘",
  INSTAGRAM: "📷",
  LINKEDIN: "💼",
  X: "🐦",
  TIKTOK: "🎵",
  YOUTUBE: "📺",
  PINTEREST: "📌",
};
