import { redirect } from "next/navigation";

type PageProps = {
  params: Promise<{ slug: string; category: string; subcategory: string }>;
};

export default async function BranchSubcategoryRedirectPage({
  params,
}: PageProps) {
  const { slug, category, subcategory } = await params;
  const qs = new URLSearchParams({ kategori: category });
  if (subcategory && subcategory !== "grup") {
    qs.set("alt", subcategory);
  }
  redirect(`/panel/brans-testleri/${encodeURIComponent(slug)}?${qs.toString()}`);
}
