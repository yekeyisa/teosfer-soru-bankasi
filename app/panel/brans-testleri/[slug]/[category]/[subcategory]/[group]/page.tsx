import { redirect } from "next/navigation";

type PageProps = {
  params: Promise<{
    slug: string;
    category: string;
    subcategory: string;
    group: string;
  }>;
};

export default async function BranchGroupRedirectPage({ params }: PageProps) {
  const { slug, category, subcategory, group } = await params;
  const qs = new URLSearchParams({ kategori: category });
  if (subcategory && subcategory !== "grup") {
    qs.set("alt", subcategory);
  }
  if (group) {
    qs.set("grup", group);
  }
  redirect(`/panel/brans-testleri/${encodeURIComponent(slug)}?${qs.toString()}`);
}
