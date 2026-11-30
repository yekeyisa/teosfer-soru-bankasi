import { supabase } from "@/lib/supabaseClient";
import type { StudyInstructorContent } from "@/lib/guided-study";

export type GuidedTopicInstructor = {
  id: string;
  full_name: string;
  avatar_url: string | null;
  specialties: string[];
  bio: string | null;
  is_last_used: boolean;
  counts: {
    video: number;
    book: number;
    test: number;
    locked: number;
  };
};

export type GuidedTopicDetail = {
  topic: {
    id: string;
    name: string;
    parent_category_id: string | null;
    subject_id: string | null;
    subject_name: string | null;
    subject_slug: string | null;
  };
  tabs: {
    read: boolean;
    watch: boolean;
    solve: true;
  };
  instructors: GuidedTopicInstructor[];
  recommended_instructor_id: string | null;
};

export type TopicLearningProgress = {
  selected_instructor_id: string | null;
  reading_completed_at: string | null;
  video_completed_at: string | null;
};

export type TopicContentProgress = {
  content_id: string;
  position_seconds: number;
  duration_seconds: number;
  completed_at: string | null;
};

type TopicContentMetadata = {
  id: string;
  title: string;
  description: string | null;
  content_type: string;
  topic_title: string | null;
  price: number;
  is_premium: boolean;
  has_full_access: boolean;
  created_at: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function numberValue(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseTopicDetail(value: unknown): GuidedTopicDetail {
  if (!isRecord(value) || !isRecord(value.topic)) {
    throw new Error("Konu bilgisi geçersiz yanıt döndürdü.");
  }

  const topic = value.topic;
  const instructors = Array.isArray(value.instructors)
    ? value.instructors.flatMap((entry): GuidedTopicInstructor[] => {
        if (!isRecord(entry) || typeof entry.id !== "string") return [];
        const counts = isRecord(entry.counts) ? entry.counts : {};
        return [
          {
            id: entry.id,
            full_name:
              typeof entry.full_name === "string"
                ? entry.full_name
                : "TEOSFER Eğitmeni",
            avatar_url: nullableString(entry.avatar_url),
            specialties: Array.isArray(entry.specialties)
              ? entry.specialties.filter(
                  (item): item is string => typeof item === "string"
                )
              : [],
            bio: nullableString(entry.bio),
            is_last_used: entry.is_last_used === true,
            counts: {
              video: numberValue(counts.video),
              book: numberValue(counts.book),
              test: numberValue(counts.test),
              locked: numberValue(counts.locked),
            },
          },
        ];
      })
    : [];
  const tabs = isRecord(value.tabs) ? value.tabs : {};

  if (typeof topic.id !== "string" || typeof topic.name !== "string") {
    throw new Error("Konu bilgisi eksik alan döndürdü.");
  }

  return {
    topic: {
      id: topic.id,
      name: topic.name,
      parent_category_id: nullableString(topic.parent_category_id),
      subject_id: nullableString(topic.subject_id),
      subject_name: nullableString(topic.subject_name),
      subject_slug: nullableString(topic.subject_slug),
    },
    tabs: {
      read: tabs.read === true,
      watch: tabs.watch === true,
      solve: true,
    },
    instructors,
    recommended_instructor_id: nullableString(
      value.recommended_instructor_id
    ),
  };
}

export async function fetchGuidedTopicDetail(
  categoryId: string
): Promise<GuidedTopicDetail> {
  const { data, error } = await supabase.rpc("get_topic_detail", {
    p_category_id: categoryId,
  });
  if (error) throw new Error(error.message);
  return parseTopicDetail(data);
}

function parseTopicContent(value: unknown): TopicContentMetadata {
  if (!isRecord(value) || typeof value.id !== "string") {
    throw new Error("Konu içeriği geçersiz yanıt döndürdü.");
  }
  return {
    id: value.id,
    title: typeof value.title === "string" ? value.title : "Ders İçeriği",
    description: nullableString(value.description),
    content_type:
      typeof value.content_type === "string" ? value.content_type : "video",
    topic_title: nullableString(value.topic_title),
    price: numberValue(value.price),
    is_premium: value.is_premium === true,
    has_full_access: value.has_full_access === true,
    created_at:
      typeof value.created_at === "string" ? value.created_at : "",
  };
}

export async function fetchGuidedTopicContents(
  categoryId: string,
  instructorId: string,
  instructorName?: string
): Promise<StudyInstructorContent[]> {
  const { data, error } = await supabase.rpc(
    "get_topic_instructor_contents",
    {
      p_category_id: categoryId,
      p_instructor_id: instructorId,
    }
  );
  if (error) throw new Error(error.message);
  if (!Array.isArray(data)) {
    throw new Error("Konu içerikleri geçersiz yanıt döndürdü.");
  }

  const metadata = data.map(parseTopicContent);
  const accessibleContent = await Promise.all(
    metadata.map(async (item) => {
      const { data: mediaData, error: mediaError } = await supabase.rpc(
        "get_study_instructor_contents",
        {
          p_subject_slug: null,
          p_content_id: item.id,
        }
      );
      if (mediaError) throw new Error(mediaError.message);
      if (!Array.isArray(mediaData)) {
        throw new Error("İçerik erişim bilgisi geçersiz yanıt döndürdü.");
      }

      const mediaRow = mediaData.find(
        (row: unknown) =>
          isRecord(row) && String(row.id ?? "") === item.id
      );
      if (!isRecord(mediaRow)) {
        return {
          id: item.id,
          instructor_id: instructorId,
          instructor_name: instructorName ?? "TEOSFER Eğitmeni",
          title: item.title,
          description: item.description,
          content_type: item.content_type,
          subject_id: null,
          subject_slug: null,
          subject_name: null,
          topic_title: item.topic_title,
          price: item.price,
          is_premium: item.is_premium,
          has_full_access: item.has_full_access,
          preview_controllable: false,
          media_url: null,
          created_at: item.created_at,
        } satisfies StudyInstructorContent;
      }

      return {
        id: item.id,
        instructor_id: String(mediaRow.instructor_id ?? instructorId),
        instructor_name: String(
          mediaRow.instructor_name ?? "TEOSFER Eğitmeni"
        ),
        title: item.title,
        description: item.description,
        content_type: item.content_type,
        subject_id: nullableString(mediaRow.subject_id),
        subject_slug: nullableString(mediaRow.subject_slug),
        subject_name: nullableString(mediaRow.subject_name),
        topic_title: item.topic_title,
        price: item.price,
        is_premium: item.is_premium,
        has_full_access: item.has_full_access,
        preview_controllable: mediaRow.preview_controllable === true,
        media_url: nullableString(mediaRow.media_url),
        created_at: item.created_at,
      } satisfies StudyInstructorContent;
    })
  );

  return accessibleContent.filter(
    (item): item is StudyInstructorContent => item !== null
  );
}

export async function saveTopicInstructorPreference(params: {
  userId: string;
  examType: string;
  categoryId: string;
  instructorId: string;
}): Promise<void> {
  const { error } = await supabase.from("topic_learning_progress").upsert(
    {
      user_id: params.userId,
      exam_type: params.examType,
      category_id: params.categoryId,
      selected_instructor_id: params.instructorId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,exam_type,category_id" }
  );
  if (error) throw new Error(error.message);
}

export async function saveTopicReadingProgress(params: {
  userId: string;
  examType: string;
  categoryId: string;
  completed: boolean;
}): Promise<void> {
  const { error } = await supabase.from("topic_learning_progress").upsert(
    {
      user_id: params.userId,
      exam_type: params.examType,
      category_id: params.categoryId,
      reading_completed_at: params.completed ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,exam_type,category_id" }
  );
  if (error) throw new Error(error.message);
}

export async function saveTopicVideoCompletion(params: {
  userId: string;
  examType: string;
  categoryId: string;
}): Promise<void> {
  const { error } = await supabase.from("topic_learning_progress").upsert(
    {
      user_id: params.userId,
      exam_type: params.examType,
      category_id: params.categoryId,
      video_completed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,exam_type,category_id" }
  );
  if (error) throw new Error(error.message);
}

export async function saveTopicContentProgress(params: {
  userId: string;
  contentId: string;
  positionSeconds: number;
  durationSeconds: number;
  completed?: boolean;
}): Promise<void> {
  const progress = {
    user_id: params.userId,
    content_id: params.contentId,
    position_seconds: Math.max(0, Math.floor(params.positionSeconds)),
    duration_seconds: Math.max(0, Math.floor(params.durationSeconds)),
    updated_at: new Date().toISOString(),
    ...(params.completed
      ? { completed_at: new Date().toISOString() }
      : {}),
  };
  const { error } = await supabase
    .from("topic_content_progress")
    .upsert(progress, { onConflict: "user_id,content_id" });
  if (error) throw new Error(error.message);
}

export async function fetchCompletedBranchTestIds(params: {
  userId: string;
  examType: string;
  testIds: string[];
}): Promise<Set<string>> {
  const testIds = Array.from(new Set(params.testIds.filter(Boolean)));
  if (testIds.length === 0) return new Set();

  const { data, error } = await supabase
    .from("test_sessions")
    .select("exam_test_id")
    .eq("user_id", params.userId)
    .eq("exam_type", params.examType)
    .eq("session_type", "branch_test")
    .eq("status", "completed")
    .in("exam_test_id", testIds);
  if (error) throw new Error(error.message);

  return new Set(
    (data ?? [])
      .map((row) => row.exam_test_id)
      .filter((id): id is string => typeof id === "string")
  );
}
