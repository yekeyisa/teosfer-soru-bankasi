import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/server/commerce";
import { deleteRevenueCatCustomer } from "@/lib/server/revenuecat-admin";

export const runtime = "nodejs";
export const maxDuration = 60;

type CleanupJob = {
  job_id: string;
  app_user_id: string;
  claim_token: string;
  attempt_count: number;
};

function retryDelay(attemptCount: number) {
  return Math.min(24 * 60 * 60 * 1000, 5 * 60 * 1000 * 2 ** Math.min(Math.max(attemptCount - 1, 0), 8));
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("claim_account_deletion_cleanup_jobs", {
      p_limit: 3,
    });

    if (error) {
      throw error;
    }

    let completed = 0;
    let pending = 0;

    for (const job of (data ?? []) as CleanupJob[]) {
      try {
        await deleteRevenueCatCustomer(job.app_user_id);

        const { data: removed, error: removeError } = await admin
          .from("account_deletion_external_cleanup_jobs")
          .delete()
          .eq("id", job.job_id)
          .eq("claim_token", job.claim_token)
          .select("id");

        if (removeError || removed?.length !== 1) {
          throw removeError ?? new Error("Cleanup claim changed before removal.");
        }
        completed += 1;
      } catch (failure) {
        const message = failure instanceof Error ? failure.message : String(failure);
        console.error("Account deletion external cleanup retry failed:", job.job_id, message);

        const { error: retryError } = await admin
          .from("account_deletion_external_cleanup_jobs")
          .update({
            claim_token: null,
            lease_until: null,
            last_error: message.slice(0, 2000),
            next_attempt_at: new Date(Date.now() + retryDelay(job.attempt_count)).toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("id", job.job_id)
          .eq("claim_token", job.claim_token);

        if (retryError) {
          console.error("Account deletion cleanup retry scheduling failed:", job.job_id, retryError);
        }
        pending += 1;
      }
    }

    return NextResponse.json(
      { claimed: (data ?? []).length, completed, pending },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Account deletion cleanup cron failed:", error);
    return NextResponse.json(
      { error: "Cleanup job could not run." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
