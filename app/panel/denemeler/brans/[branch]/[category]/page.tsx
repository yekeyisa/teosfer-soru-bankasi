import { redirect } from "next/navigation";

type PageProps = {
  params: Promise<{ branch: string; category: string }>;
};

export default async function BransCategoryRedirectPage({ params }: PageProps) {
  const { branch, category } = await params;
  const qs = new URLSearchParams({
    tur: "brans",
    ders: branch,
    kategori: category,
  });
  redirect(`/panel/denemeler?${qs.toString()}`);
}
