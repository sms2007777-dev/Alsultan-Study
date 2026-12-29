import { createFileRoute } from "@tanstack/react-router";
import { SchoolPlatform } from "@/components/school-platform";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "لوحة المدرسة | منصة السلطان المدرسية" },
      {
        name: "description",
        content: "إدارة الحضور والسلوك والإحالات والتواصل المدرسي من مكان واحد.",
      },
      { property: "og:title", content: "لوحة المدرسة | منصة السلطان المدرسية" },
      {
        property: "og:description",
        content: "إدارة الحضور والسلوك والإحالات والتواصل المدرسي من مكان واحد.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SchoolPlatform,
});
