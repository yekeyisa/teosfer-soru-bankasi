import { redirect } from "next/navigation";

type PageProps = {
  params: Promise<{ branch: string }>;
};

export default async function BransBranchRedirectPage({ params }: PageProps) {
  const { branch } = await params;
  const qs = new URLSearchParams({ tur: "brans", ders: branch });
  redirect(`/panel/denemeler?${qs.toString()}`);
}
