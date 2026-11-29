import { redirect } from "next/navigation";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SonuclarRedirectPage({ searchParams }: PageProps) {
  const resolved = await searchParams;
  const params = new URLSearchParams();
  params.set("sekme", "sonuclar");

  const sessionId = resolved?.session_id;
  if (typeof sessionId === "string" && sessionId.trim()) {
    params.set("session_id", sessionId.trim());
  }

  redirect(`/panel/gelisim?${params.toString()}`);
}
