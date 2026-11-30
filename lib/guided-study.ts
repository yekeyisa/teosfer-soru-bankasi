import { supabase } from "@/lib/supabaseClient";

export type StudyInstructorContent = {
  id: string;
  instructor_id: string;
  instructor_name: string;
  title: string;
  description: string | null;
  content_type: "video" | "book_pdf" | "question_bank" | string;
  subject_id: string | null;
  subject_slug: string | null;
  subject_name: string | null;
  topic_title: string | null;
  price: number;
  is_premium: boolean;
  has_full_access: boolean;
  media_url: string | null;
  created_at: string;
};

export type PublishedSubjectNote = {
  id: string;
  subject_id: string;
  title: string;
  content: string;
  created_at?: string;
};

export type GuidedStepId = "oku" | "izle" | "coz";

export function parseGuidedStep(
  value: string | null | undefined
): GuidedStepId | null {
  const clean = String(value ?? "").trim().toLowerCase();
  if (clean === "oku" || clean === "1") return "oku";
  if (clean === "izle" || clean === "2") return "izle";
  if (clean === "coz" || clean === "3") return "coz";
  return null;
}

export type EntitledMediaKind =
  | { kind: "locked_paywall" }
  | { kind: "direct_video"; src: string }
  | { kind: "embed_video"; embedUrl: string }
  | { kind: "pdf_document"; href: string }
  | { kind: "unavailable_entitled" };

export function classifyEntitledStudyMedia(
  content: Pick<
    StudyInstructorContent,
    "content_type" | "media_url" | "has_full_access"
  >
): EntitledMediaKind {
  // Güvenlik kuralı: Erişim hakkı olmayan içerikte istemcide hiçbir URL/embed işlenmez.
  if (!content.has_full_access) {
    return { kind: "locked_paywall" };
  }

  const rawUrl = content.media_url?.trim() ?? "";
  if (!rawUrl) {
    return { kind: "unavailable_entitled" };
  }

  if (
    content.content_type === "book_pdf" ||
    /\.pdf(\?.*|#.*)?$/i.test(rawUrl)
  ) {
    return { kind: "pdf_document", href: rawUrl };
  }

  const isDirectVideoPattern =
    /\.(mp4|webm|ogg|m4v|mov)(\?.*|#.*)?$/i.test(rawUrl) ||
    (content.content_type === "video" &&
      rawUrl.toLowerCase().includes("/storage/v1/object/"));

  if (content.content_type === "video" && isDirectVideoPattern) {
    return { kind: "direct_video", src: rawUrl };
  }

  const youtubeMatch = rawUrl.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,20})/i
  );
  if (youtubeMatch?.[1]) {
    return {
      kind: "embed_video",
      embedUrl: `https://www.youtube-nocookie.com/embed/${youtubeMatch[1]}?rel=0`,
    };
  }

  const vimeoMatch = rawUrl.match(
    /(?:vimeo\.com\/|player\.vimeo\.com\/video\/)(\d{6,15})/i
  );
  if (vimeoMatch?.[1]) {
    return {
      kind: "embed_video",
      embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
    };
  }

  if (/^https:\/\//i.test(rawUrl) && content.content_type === "video") {
    return { kind: "embed_video", embedUrl: rawUrl };
  }

  return { kind: "unavailable_entitled" };
}

export function formatTlPrice(price: number): string {
  const numeric = Number(price ?? 0);
  if (!Number.isFinite(numeric) || numeric <= 0) return "Ücretsiz";
  return new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: "TRY",
    maximumFractionDigits: numeric % 1 === 0 ? 0 : 2,
  }).format(numeric);
}

const PREFERRED_INSTRUCTOR_PREFIX = "teosfer:preferred-instructor";

export function readPreferredInstructorId(
  userId: string | undefined,
  subjectSlug: string
): string | null {
  if (!userId || !subjectSlug || typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(
      `${PREFERRED_INSTRUCTOR_PREFIX}:${userId}:${subjectSlug}`
    );
    return raw && raw.trim().length > 0 ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function savePreferredInstructorId(
  userId: string | undefined,
  subjectSlug: string,
  instructorId: string
): void {
  if (
    !userId ||
    !subjectSlug ||
    !instructorId ||
    typeof window === "undefined"
  ) {
    return;
  }
  try {
    window.localStorage.setItem(
      `${PREFERRED_INSTRUCTOR_PREFIX}:${userId}:${subjectSlug}`,
      instructorId
    );
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchApprovedStudyContents(params: {
  subjectSlug?: string | null;
  contentId?: string | null;
}): Promise<StudyInstructorContent[]> {
  const { data, error } = await supabase.rpc("get_study_instructor_contents", {
    p_subject_slug: params.subjectSlug ?? null,
    p_content_id: params.contentId ?? null,
  });

  if (error || !Array.isArray(data)) {
    return [];
  }

  return data.map((row: Record<string, unknown>) => {
    const hasFullAccess = Boolean(row.has_full_access);
    return {
      id: String(row.id ?? ""),
      instructor_id: String(row.instructor_id ?? ""),
      instructor_name: String(row.instructor_name ?? "TEOSFER Eğitmeni"),
      title: String(row.title ?? "Ders İçeriği"),
      description:
        typeof row.description === "string" && row.description.trim().length > 0
          ? row.description.trim()
          : null,
      content_type: String(row.content_type ?? "video"),
      subject_id: typeof row.subject_id === "string" ? row.subject_id : null,
      subject_slug:
        typeof row.subject_slug === "string" ? row.subject_slug : null,
      subject_name:
        typeof row.subject_name === "string" ? row.subject_name : null,
      topic_title:
        typeof row.topic_title === "string" && row.topic_title.trim().length > 0
          ? row.topic_title.trim()
          : null,
      price: Number(row.price ?? 0),
      is_premium: Boolean(row.is_premium),
      has_full_access: hasFullAccess,
      // Çift katmanlı savunma: Sunucu zaten maskeler, istemci de erişimsizse URL kabul etmez.
      media_url:
        hasFullAccess && typeof row.media_url === "string"
          ? row.media_url
          : null,
      created_at: String(row.created_at ?? ""),
    };
  });
}
