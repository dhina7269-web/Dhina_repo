import { PageIntro } from "@/components/PageIntro";
import { meta } from "@/lib/meta";
import "./LegalPage.css";

export function LegalPage({ terms = false }: { terms?: boolean }) {
  meta(
    terms ? "Terms" : "Privacy policy",
    terms
      ? "Terms for the Oprl Biosciences product enquiry website."
      : "Privacy information for the Oprl Biosciences product enquiry website."
  );
  return (
    <main>
      <PageIntro
        eyebrow="COMPANY INFORMATION"
        title={terms ? "Terms of use" : "Privacy policy"}
        body="Information for users of the Oprl Biosciences product catalogue."
        banner={{ file: "/images/legal-hero.webp" }}
      />
      <section className="wrap legal-copy">
        <h2>{terms ? "Product information" : "Enquiry information"}</h2>
        <p>
          This site presents product information supplied in the company
          catalogue. Availability, price and specifications should be confirmed
          with Oprl Biosciences before ordering.
        </p>
        <h2>{terms ? "Research use" : "Personal information"}</h2>
        <p>
          Items marked Research Use Only are intended for research use as stated
          in their source product data. The static preview does not transmit or
          store enquiry submissions.
        </p>
        <p>Disclaimer: No drug is sold without a valid prescription.</p>
      </section>
    </main>
  );
}
