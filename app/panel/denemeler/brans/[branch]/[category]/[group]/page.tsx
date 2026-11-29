import { redirect } from "next/navigation";

type PageProps = {
  params: Promise<{ branch: string; category: string; group: string }>;
};

export default async function BransGroupRedirectPage({ params }: PageProps) {
  const { branch, category, group } = await params;
  const qs = new URLSearchParams({
    tur: "brans",
    ders: branch,
    kategori: category,
    grup: group,
  });
  redirect(`/panel/denemeler?${qs.toString()}`);
}
