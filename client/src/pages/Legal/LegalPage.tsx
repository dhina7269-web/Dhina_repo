import { PageIntro } from "@/components/PageIntro";
import { meta } from "@/lib/meta";
import { PAGE_SEO } from "@shared/seo.mjs";
import "./LegalPage.css";

/** Terms of use and privacy policy, on one page. */
export function LegalPage() {
  meta(PAGE_SEO["/terms"].title, PAGE_SEO["/terms"].description, true);
  return (
    <main>
      <PageIntro
        eyebrow="COMPANY INFORMATION"
        title="Terms of use & Privacy policy"
        body="Information for users of the Oprl Biosciences product catalogue."
      />
      <section className="wrap legal-copy">
        <h2>Product information</h2>
        <p>
          This site presents product information supplied in the company
          catalogue. Availability, price and specifications should be confirmed
          with Oprl Biosciences before ordering.
        </p>
        <h2>Research use</h2>
        <p>
          Items marked Research Use Only are intended for research use as stated
          in their source product data.
        </p>
        <h2>Enquiry information</h2>
        <p>
          The static preview does not transmit or store enquiry submissions.
        </p>
        <h2>Website statistics</h2>
        <p>
          We count visits, pages viewed, product searches and the site that led
          here, to improve this website. We do this ourselves, without cookies
          and without storing your IP address, and it is switched off when your
          browser asks not to be tracked.
        </p>
        <p>Disclaimer: No drug is sold without a valid prescription.</p>
      </section>
    </main>
  );
}
