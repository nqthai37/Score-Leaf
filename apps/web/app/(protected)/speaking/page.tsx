import { requireUser } from "@/lib/supabase/require-user";
import { PracticeStudio } from "@/components/practice-studio";

export default async function Page() {
  const user = await requireUser();
  return (
    <PracticeStudio
      key={user.id}
      owner={user.id}
      skill="speaking"
      grading={user.app_metadata.productive_beta === true && process.env.PRODUCTIVE_GRADING === "enabled"}
    />
  );
}
