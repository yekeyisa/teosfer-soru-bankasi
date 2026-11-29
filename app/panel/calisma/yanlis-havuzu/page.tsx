import { redirect } from "next/navigation";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function YanlisHavuzuRedirectPage({
  searchParams,
}: PageProps) {
  const resolved = await searchParams;
  const params = new URLSearchParams();
  params.set("sekme", "tekrar");

  const sessionParam = resolved?.session;
  if (typeof sessionParam === "string" && sessionParam.trim()) {
    params.set("session", sessionParam.trim());
  }

  redirect(`/panel/calisma/hata-defteri?${params.toString()}`);
}
