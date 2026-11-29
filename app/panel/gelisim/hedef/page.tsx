import { redirect } from "next/navigation";

export default function HedefRedirectPage() {
  redirect("/panel/gelisim?sekme=hedef");
}
