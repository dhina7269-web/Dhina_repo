import { Words } from "@/components/Words";

/**
 * "Welcome to Oprl Biosciences" text and business facts card, shown on the
 * About page. Styles: the .welcome-* rules in pages/Home/HomePage.css and
 * styles/global.css, which load on every page.
 */
export function WelcomeSection() {
  return (
    <section className="section wrap welcome-panel about-welcome">
      <div className="welcome-copy">
        <div className="eyebrow">
          <span />
          WELCOME
        </div>
        <h2 className="scroll-words">
          <Words text="Welcome to" />
          <br />
          <Words text="Oprl Biosciences Pvt. Ltd." start={2} />
        </h2>
        <p>
          We make <b>horizontal and vertical electrophoresis systems</b>,{" "}
          <b>electrophoresis power supplies</b> (programmable and digital),{" "}
          <b>blotting apparatus</b>, labware, and <b>teaching kits</b> for
          molecular biology, immunology and extraction.
        </p>
        <p className="welcome-lead-sub">
          We follow industry norms and guidelines, and our products are known
          for precise quality, dependable performance and long service life.
        </p>
      </div>
      <div className="welcome-facts">
        <dl>
          <div>
            <dt>Nature of Business</dt>
            <dd>Manufacturer</dd>
          </div>
          <div>
            <dt>Total Number of Employees</dt>
            <dd>11 to 25 People</dd>
          </div>
          <div>
            <dt>GST Registration Date</dt>
            <dd>28-01-2019</dd>
          </div>
          <div>
            <dt>Legal Status of Firm</dt>
            <dd>Limited Company</dd>
          </div>
          <div>
            <dt>Annual Turnover</dt>
            <dd>40 L - 1.5 Cr</dd>
          </div>
          <div>
            <dt>Import Export Code (IEC)</dt>
            <dd>AACCO7364A</dd>
          </div>
          <div>
            <dt>GST No.</dt>
            <dd>33AACCO7364A1ZS</dd>
          </div>
          <div>
            <dt>CIN No.</dt>
            <dd>U29100TN2018PTC123374</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
