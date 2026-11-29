import { redirect } from "next/navigation";

export default function BranslarAnalizRedirectPage() {
  redirect("/panel/gelisim?sekme=analiz");
}
