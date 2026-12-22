import { Browse } from "@/components/browse/Browse";
import { Page } from "@/components/layout/Page";

export default function BrowsePage() {
  return (
    <Page
      title="Browse"
      subtitle="Restaurants in your city, with only the dishes that fit your diet and allergies."
      back={{ href: "/", label: "Back to Genie" }}
    >
      <Browse />
    </Page>
  );
}
