import {db} from "@/lib/db";
import {normalizeKeyword} from "./validation";

export interface KeywordMetrics {
  keyword: string;
  searchVolume: number | null;
  difficulty: number | null;
  cpc: number | null;
  intent: string | null;
  currentPosition: number | null;
  bestPosition: number | null;
  lastObservedAt: Date | null;
}

export interface KeywordOpportunity {
  keyword: string;
  searchVolume: number;
  difficulty: number;
  currentPosition: number | null;
  competitorPositions: Record<string, number | null>;
  opportunityScore: number;
}

export interface KeywordGap {
  keyword: string;
  searchVolume: number;
  difficulty: number;
  ourPosition: number | null;
  competitorPositions: Record<string, number | null>;
  gapType: "missing" | "weak" | "strong";
}

export class KeywordTracker {
  private workspaceId: string;
  private projectId: string;

  constructor(workspaceId: string, projectId: string) {
    this.workspaceId = workspaceId;
    this.projectId = projectId;
  }

  async getTrackedKeywords(propertyId?: string): Promise<KeywordMetrics[]> {
    const where: Record<string, unknown> = {
      projectId: this.projectId,
      workspaceId: this.workspaceId,
      isTracked: true,
    };

    if (propertyId) {
      where.propertyId = propertyId;
    }

    const keywords = await db.sEOKeyword.findMany({
      where,
      include: {
        observations: {
          orderBy: {date: "desc"},
          take: 1,
        },
      },
      orderBy: {lastObservedAt: "desc"},
    });

    return keywords.map((k) => ({
      keyword: k.keyword,
      searchVolume: k.searchVolume,
      difficulty: k.difficulty,
      cpc: k.cpc,
      intent: k.intent,
      currentPosition: k.currentPosition,
      bestPosition: k.bestPosition,
      lastObservedAt: k.lastObservedAt,
    }));
  }

  async addKeyword(input: {
    keyword: string;
    propertyId?: string;
    groupId?: string;
    intent?: string;
    language?: string;
    country?: string;
    searchVolume?: number;
    difficulty?: number;
    cpc?: number;
    targetUrl?: string;
    tags?: string[];
    notes?: string;
  }): Promise<{id: string; keyword: string; normalizedKeyword: string}> {
    const normalized = normalizeKeyword(input.keyword);

    // Check for duplicate
    const existing = await db.sEOKeyword.findUnique({
      where: {
        projectId_normalizedKeyword_language_country: {
          projectId: this.projectId,
          normalizedKeyword: normalized,
          language: input.language || "en",
          country: input.country || "US",
        },
      },
    });

    if (existing) {
      throw new Error("Keyword already exists in this project");
    }

    const keyword = await db.sEOKeyword.create({
      data: {
        projectId: this.projectId,
        workspaceId: this.workspaceId,
        propertyId: input.propertyId,
        groupId: input.groupId,
        keyword: input.keyword,
        normalizedKeyword: normalized,
        intent: input.intent as any,
        language: input.language || "en",
        country: input.country || "US",
        searchVolume: input.searchVolume,
        difficulty: input.difficulty,
        cpc: input.cpc,
        targetUrl: input.targetUrl,
        tags: input.tags || [],
        notes: input.notes,
        isTracked: true,
      },
    });

    return {
      id: keyword.id,
      keyword: keyword.keyword,
      normalizedKeyword: keyword.normalizedKeyword,
    };
  }

  async updateKeyword(
    keywordId: string,
    input: {
      groupId?: string | null;
      intent?: string | null;
      searchVolume?: number | null;
      difficulty?: number | null;
      cpc?: number | null;
      targetUrl?: string | null;
      tags?: string[];
      notes?: string | null;
      isTracked?: boolean;
    }
  ): Promise<void> {
    await db.sEOKeyword.update({
      where: {id: keywordId, workspaceId: this.workspaceId},
      data: input,
    });
  }

  async deleteKeyword(keywordId: string): Promise<void> {
    await db.sEOKeyword.delete({
      where: {id: keywordId, workspaceId: this.workspaceId},
    });
  }

  async recordObservation(input: {
    keywordId: string;
    position: number | null;
    url?: string | null;
    searchVolume?: number | null;
    clicks?: number | null;
    impressions?: number | null;
    ctr?: number | null;
    date: Date;
    source?: string;
    device?: string | null;
    country?: string | null;
  }): Promise<void> {
    const keyword = await db.sEOKeyword.findUnique({
      where: {id: input.keywordId, workspaceId: this.workspaceId},
    });

    if (!keyword) {
      throw new Error("Keyword not found");
    }

    await db.sEOKeywordObservation.create({
      data: {
        keywordId: input.keywordId,
        workspaceId: this.workspaceId,
        position: input.position,
        url: input.url,
        searchVolume: input.searchVolume,
        clicks: input.clicks,
        impressions: input.impressions,
        ctr: input.ctr,
        date: input.date,
        source: input.source || "SEARCH_CONSOLE",
        device: input.device,
        country: input.country,
      },
    });

    // Update keyword's current position and best position
    const updateData: Record<string, unknown> = {
      lastObservedAt: input.date,
    };

    if (input.position !== null) {
      updateData.currentPosition = input.position;
      if (keyword.bestPosition === null || input.position < keyword.bestPosition) {
        updateData.bestPosition = input.position;
      }
    }

    if (input.searchVolume !== null) {
      updateData.searchVolume = input.searchVolume;
    }

    await db.sEOKeyword.update({
      where: {id: input.keywordId},
      data: updateData,
    });
  }

  async getKeywordHistory(keywordId: string, days: number = 90): Promise<Array<{
    date: Date;
    position: number | null;
    clicks: number | null;
    impressions: number | null;
    ctr: number | null;
    source: string;
  }>> {
    const since = new Date();
    since.setDate(since.getDate() - days);

    const observations = await db.sEOKeywordObservation.findMany({
      where: {
        keywordId,
        workspaceId: this.workspaceId,
        date: {gte: since},
      },
      orderBy: {date: "asc"},
    });

    return observations.map((o) => ({
      date: o.date,
      position: o.position,
      clicks: o.clicks,
      impressions: o.impressions,
      ctr: o.ctr,
      source: o.source,
    }));
  }

  async getKeywordOpportunities(
    propertyId: string,
    competitorDomains: string[],
    limit: number = 50
  ): Promise<KeywordOpportunity[]> {
    // Get our tracked keywords
    const ourKeywords = await db.sEOKeyword.findMany({
      where: {
        projectId: this.projectId,
        workspaceId: this.workspaceId,
        propertyId,
        isTracked: true,
      },
      include: {
        observations: {
          orderBy: {date: "desc"},
          take: 1,
        },
      },
    });

    // Get competitor keywords (simplified - in reality you'd use a third-party API)
    const competitorKeywords: Record<string, Map<string, number>> = {};
    for (const domain of competitorDomains) {
      competitorKeywords[domain] = new Map();
      // This would typically come from a third-party API like Ahrefs, SEMrush, etc.
      // For now, we'll return empty competitor data
    }

    const opportunities: KeywordOpportunity[] = [];

    for (const kw of ourKeywords) {
      const latestObs = kw.observations[0];
      const competitorPositions: Record<string, number | null> = {};
      
      for (const domain of competitorDomains) {
        competitorPositions[domain] = competitorKeywords[domain]?.get(kw.normalizedKeyword) || null;
      }

      // Calculate opportunity score based on search volume, difficulty, and current position
      const volume = kw.searchVolume || 0;
      const difficulty = kw.difficulty || 50;
      const position = latestObs?.position || kw.currentPosition;
      
      let opportunityScore = 0;
      if (volume > 0) {
        // Higher volume, lower difficulty, worse position = higher opportunity
        opportunityScore = (volume / 100) * (100 - difficulty) / 100;
        if (position) {
          opportunityScore *= Math.min(position / 10, 1); // Boost if not ranking well
        } else {
          opportunityScore *= 1.5; // Big boost if not ranking at all
        }
      }

      opportunities.push({
        keyword: kw.keyword,
        searchVolume: volume,
        difficulty,
        currentPosition: position || null,
        competitorPositions,
        opportunityScore,
      });
    }

    return opportunities
      .sort((a, b) => b.opportunityScore - a.opportunityScore)
      .slice(0, limit);
  }

  async getKeywordGaps(
    propertyId: string,
    competitorDomains: string[],
    limit: number = 50
  ): Promise<KeywordGap[]> {
    // This would typically use a third-party API to get competitor keywords
    // For now, return empty array as we don't have a live keyword database
    return [];
  }

  async bulkImportKeywords(
    keywords: Array<{
      keyword: string;
      propertyId?: string;
      groupId?: string;
      intent?: string;
      language?: string;
      country?: string;
      searchVolume?: number;
      difficulty?: number;
      cpc?: number;
      targetUrl?: string;
      tags?: string[];
      notes?: string;
    }>
  ): Promise<{created: number; skipped: number; errors: string[]}> {
    let created = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (const kw of keywords) {
      try {
        const normalized = normalizeKeyword(kw.keyword);
        
        const existing = await db.sEOKeyword.findUnique({
          where: {
            projectId_normalizedKeyword_language_country: {
              projectId: this.projectId,
              normalizedKeyword: normalized,
              language: kw.language || "en",
              country: kw.country || "US",
            },
          },
        });

        if (existing) {
          skipped++;
          continue;
        }

        await db.sEOKeyword.create({
          data: {
            projectId: this.projectId,
            workspaceId: this.workspaceId,
            propertyId: kw.propertyId,
            groupId: kw.groupId,
            keyword: kw.keyword,
            normalizedKeyword: normalized,
            intent: kw.intent as any,
            language: kw.language || "en",
            country: kw.country || "US",
            searchVolume: kw.searchVolume,
            difficulty: kw.difficulty,
            cpc: kw.cpc,
            targetUrl: kw.targetUrl,
            tags: kw.tags || [],
            notes: kw.notes,
            isTracked: true,
          },
        });
        created++;
      } catch (error) {
        errors.push(`${kw.keyword}: ${error instanceof Error ? error.message : "Unknown error"}`);
      }
    }

    return {created, skipped, errors};
  }
}

export async function getKeywordSuggestions(
  seedKeyword: string,
  language: string = "en",
  country: string = "US"
): Promise<string[]> {
  // This would typically call a keyword research API
  // For now, return basic variations
  const variations = [
    seedKeyword,
    `how to ${seedKeyword}`,
    `${seedKeyword} guide`,
    `${seedKeyword} tips`,
    `best ${seedKeyword}`,
    `${seedKeyword} tools`,
    `${seedKeyword} software`,
    `${seedKeyword} vs`,
    `${seedKeyword} alternative`,
    `${seedKeyword} pricing`,
  ];

  return variations.filter((v) => v.length > 2 && v.length <= 500);
}

export async function updateKeywordObservations(keywordId: string): Promise<void> {
  const keyword = await db.sEOKeyword.findUnique({
    where: { id: keywordId },
    include: {
      property: {
        select: {
          id: true,
          workspaceId: true,
          searchConsolePropertyId: true,
        },
      },
    },
  });

  if (!keyword || !keyword.property?.searchConsolePropertyId) {
    throw new Error("Keyword or Search Console property not found");
  }

  const { syncSearchConsolePerformance } = await import("./search-console");
  const startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // 30 days
  const endDate = new Date();

  await syncSearchConsolePerformance(keyword.property.id, startDate, endDate);

  // Update keyword's lastObservedAt
  await db.sEOKeyword.update({
    where: { id: keywordId },
    data: { lastObservedAt: new Date() },
  });
}
