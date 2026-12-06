import { redirect } from "next/navigation";

export default function LegacyDecisionsRedirect() {
  redirect("/app/decisions");
}
