import { redirect } from "next/navigation";

type PageProps = {
  params: Promise<{ slug: string; category: string }>;
};

export default async function BranchCategoryRedirectPage({ params }: PageProps) {
  const { slug, category } = await params;
  const qs = new URLSearchParams({ kategori: category });
  redirect(`/panel/brans-testleri/${encodeURIComponent(slug)}?${qs.toString()}`);
}
