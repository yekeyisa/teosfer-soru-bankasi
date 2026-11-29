import { redirect } from "next/navigation";

export default function GenelDenemelerRedirectPage() {
  redirect("/panel/denemeler?tur=genel");
}
