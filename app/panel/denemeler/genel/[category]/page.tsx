import { redirect } from "next/navigation";

type PageProps = {
  params: Promise<{ category: string }>;
};

export default async function GenelCategoryRedirectPage({ params }: PageProps) {
  const { category } = await params;
  const qs = new URLSearchParams({ tur: "genel", kategori: category });
  redirect(`/panel/denemeler?${qs.toString()}`);
}
