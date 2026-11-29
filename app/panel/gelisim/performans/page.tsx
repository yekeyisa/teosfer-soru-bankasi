import { redirect } from "next/navigation";

export default function PerformansRedirectPage() {
  redirect("/panel/gelisim?sekme=performans");
}
