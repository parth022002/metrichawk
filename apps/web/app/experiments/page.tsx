import { redirect } from "next/navigation";

export default function LegacyExperimentsRedirect() {
  redirect("/app/experiments");
}
