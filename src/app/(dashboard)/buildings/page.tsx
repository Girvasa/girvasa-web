import { redirect } from "next/navigation";

export default function BuildingsRedirectPage() {
  redirect("/units?tab=towers");
}
