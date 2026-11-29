import { redirect } from "next/navigation";

export default function BransDenemeleriRedirectPage() {
  redirect("/panel/denemeler?tur=brans");
}
