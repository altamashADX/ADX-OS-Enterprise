import { DivisionPageTemplate } from "@/components/divisions/DivisionPageTemplate";
import { getDivisionBySlug } from "@/content/divisions";
import { buildMetadata } from "@/lib/seo/metadata";

const division = getDivisionBySlug("adx-digital")!;

export const metadata = buildMetadata({
  title: division.metaTitle,
  description: division.metaDescription,
  path: `/businesses/${division.slug}`,
});

export default function AdxDigitalPage() {
  return <DivisionPageTemplate division={division} />;
}
