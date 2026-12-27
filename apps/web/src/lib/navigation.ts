export const navigation = [
  { href: "/dashboard", label: "Overview", icon: "overview" },
  { href: "/plan", label: "My study plan", icon: "plan" },
  { href: "/practice", label: "Practice by part", icon: "practice" },
  { href: "/writing", label: "Writing", icon: "writing" },
  { href: "/speaking", label: "Speaking", icon: "speaking" },
  { href: "/tests", label: "Practice tests", icon: "tests" },
  { href: "/vocabulary", label: "Vocabulary", icon: "vocabulary" },
  { href: "/review", label: "Mistake notebook", icon: "review" },
  { href: "/progress", label: "My progress", icon: "progress" },
] as const;
export function pageLabel(pathname: string): string {
  if (pathname === "/settings/reset-password") return "Reset password";
  if (pathname.startsWith("/practice/")) return "Practice session";
  return (
    navigation.find((item) => item.href === pathname)?.label ??
    (pathname === "/settings" ? "Study preferences" : "Your study space")
  );
}
