import { redirect } from "next/navigation";

export default function LegacyInstrumentationRedirect() {
  redirect("/app/events/quality");
}
