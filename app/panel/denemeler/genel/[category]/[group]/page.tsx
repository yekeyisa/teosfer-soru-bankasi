import { redirect } from "next/navigation";

type PageProps = {
  params: Promise<{ category: string; group: string }>;
};

export default async function GenelGroupRedirectPage({ params }: PageProps) {
  const { category, group } = await params;
  const qs = new URLSearchParams({
    tur: "genel",
    kategori: category,
    grup: group,
  });
  redirect(`/panel/denemeler?${qs.toString()}`);
}
