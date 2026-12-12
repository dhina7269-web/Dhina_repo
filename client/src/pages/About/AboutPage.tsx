import { ArrowRight } from "lucide-react";
import { Link } from "wouter";
import { PageIntro } from "@/components/PageIntro";
import { meta } from "@/lib/meta";
import "./AboutPage.css";

export function AboutPage() {
  meta(
    "About",
    "Company profile, facilities, quality assurance and manufacturing information for Oprl Biosciences Pvt. Ltd."
  );
  const profile = [
    ["Nature of business", "Manufacturer"],
    ["Additional business", "Factory / Manufacturing"],
    ["Company CEO", "Nagajothi Jothi"],
    [
      "Registered address",
      "Plot No. 3, Door No 3/5, 3rd Cross Street, Vigneshwara Nagar, Ullagaram, Madipakkam, Chennai – 600091, Tamil Nadu, India",
    ],
    ["Employees", "11 to 25 People"],
    ["GST registration date", "28-01-2019"],
    ["Legal status", "Limited Company"],
    ["Annual turnover", "40 L – 1.5 Cr"],
    ["GST partners", "Narayanasamy Raguraman, Saravanakumar"],
    ["Export percentage", "Up to 20%"],
    ["Location type", "Urban"],
    ["Building infrastructure", "Permanent"],
    ["Size of premises", "3,000 square feet"],
    ["Space around", "Front porch"],
    ["Import Export Code", "AACCO7364A"],
    ["Banker", "ICICI Bank, Canara Bank"],
    ["GST No.", "33AACCO7364A1ZS"],
    ["CIN No.", "U29100TN2018PTC123374"],
    [
      "Payment mode",
      "RTGS, Wire Transfer, Online, DD, Cheque, Credit Card, Cash, Bank Transfer, Pay Order",
    ],
    ["Shipment mode", "By Road, By Air"],
  ];
  return (
    <main>
      <PageIntro
        fx="molecules"
        eyebrow="ABOUT OPRL"
        title="Products for laboratory work, from Chennai."
        body="Oprl Biosciences Pvt. Ltd. trades as Orange and supplies biotech kits, teaching kits, reagents and laboratory equipment."
      />
      <section className="wrap about-lead">
        <div>
          <div className="eyebrow">
            <span />
            COMPANY PROFILE
          </div>
          <h2>Introduction & Profiles</h2>
          <p>
            We, "<b>Orange</b>", established in the year <b>2012</b> is company
            that manufacturering, supplying and retailing of Industrial
            Equipment.{"  "}Our offered products are Electrophoresis System,
            Electrophoresis Programmable Power Supply and Plastic Labware. They
            have undergone rigorous testing to ensure flawless functionality.
            The entire assortment of the aforementioned are rigged with high
            values of performance and reliability.
          </p>
          <p>
            To ensure customer satisfaction, we have set strict and stringent
            parameters to allow only the best products into the market that our
            company has to offer. Our experts heavily scrutinize the input of
            raw ingredients and the final inspection of finished products. We
            rely on a vastly spreading infrastructural facility to undertake the
            production processes of the company. Our competent workforce is
            trusted with the handling and monitoring of all the ongoing tasks
            and organizational workings. We stand tall with receiving contracts
            in bulk and dispersing supplies with perfect sense of time.
          </p>
          <p>
            The company is owned under sole proprietorship of "<b>Mr. Vijay</b>
            ". Our products has prospered to surreal heights under his
            competence and cute sense of dealing with the clients. He represents
            the public face of the company. We hope for a bright future for the
            company under his guidance.
          </p>
          <p className="trust-line">IndiaMART Trust Seal Verified</p>
        </div>
        <figure className="about-photo">
          <img
            src="/images/facility-building.webp"
            alt="Our Office Outside Image"
            loading="lazy"
          />
          <figcaption>
            <b>Infrastructure Facilities</b>Our Office Outside Image
          </figcaption>
        </figure>
      </section>
      <section className="section section-soft">
        <div className="wrap">
          <div className="eyebrow">
            <span />
            COMPANY DETAILS
          </div>
          <h2>Company profile</h2>
          <div className="profile-grid">
            {profile.map(([k, v]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}</b>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="section wrap gst-certificate">
        <div className="eyebrow">
          <span />
          STATUTORY PROFILE
        </div>
        <h2>Certificate of Registration</h2>
        <figure className="about-photo">
          <img
            src="/images/gst-registration.webp"
            alt="Our GST Certificate"
            loading="lazy"
          />
          <figcaption>Our GST Certificate</figcaption>
        </figure>
      </section>
      <section className="section wrap about-grid">
        <div className="about-sections">
          <div className="eyebrow">
            <span />
            QUALITY & INFRASTRUCTURE
          </div>
          <h2>Our Team</h2>
          <p>
            We proudly say that we have a team of enthusiastic employees that
            renders best quality products within the given time frame. All our
            efforts are directed towards the attainment of the firm’s goals and
            objectives. All professional working with us are recruited only
            after checking their skills and ability to handle the particular
            domain. Fort the smooth & swift accomplishment of given tasks, we
            have sorted this unit into a number of highly operational units.
            This unit helps us to boost the production standards of our firm.
          </p>
          <p>
            <b>Our some points</b>:
          </p>
          <ul className="about-points">
            <li>Engineers</li>
            <li>Technicians</li>
            <li>Laborers</li>
            <li>Marketing staff</li>
            <li>Sales staff</li>
            <li>Production unit</li>
          </ul>
          <h3>Quality Assurance</h3>
          <p>
            With immense experience of domain we are providing our clients with
            the best facilities of critical industrial & lab equipments. Enabled
            with the best features these products are available with us in
            variety of assortments. Also, we are using finest raw materials and
            modern machinery in our production process. Owing to best features &
            specs the offered products are high in functionality & precision.
          </p>
          <p>
            <b>There are some points</b>:
          </p>
          <ul className="about-points">
            <li>Durability</li>
            <li>Efficiency</li>
            <li>Reliability</li>
            <li>Resistance</li>
            <li>Performance</li>
          </ul>
          <h3>Why Us?</h3>
          <p>
            We work in order to meet the variegated needs of our clients and
            have gained the status of a leading manufacturers and suppliers of
            industrial & lab equipment domain. Also, we maintain high quality
            standards in our entire range and engaged in serving our clients in
            the best possible manner by following all the set industry norms and
            guidelines. Owing to this the product’s quality is highly
            standardized, has a longer functional life and a superior
            functionality.
          </p>
          <p>
            <b>Our factors</b>:
          </p>
          <ul className="about-points">
            <li>Real-time experience</li>
            <li>Talented employees</li>
            <li>Potential to meet bulk orders</li>
            <li>Wide distribution network</li>
            <li>Transparent business polices</li>
            <li>Competitive prices</li>
          </ul>
          <h3>Infrastructure & Team</h3>
          <p>
            Having made sound business relations with some famed names of the
            industry, we ensure our client's demands are always met with
            perfection. We are supported by a team of highly experienced
            sourcing agents who find out the most liked vendor of the required
            products for us. These names are famous in the industry for
            manufacturing their product range, which includes Electrophoresis
            System, Electrophoresis Programmable Power Supply, Gel
            Electrophoresis Unit, Blotting System etc, as per the international
            quality standards and at reasonable price and also they deliver our
            products on time thus it helps us to fulfill our client's demands.
          </p>
          <h3>Manufacturing Process</h3>
          <p>
            Manufacturer of laboratory Instruments sucha as{" "}
            <b>Electrophoresis unit</b> ,<b>Electrophoresis Power supply</b>,
            <b>UV transilluminator</b> ,Blotting Apparatus,{" "}
            <b>Molecular biology Teaching kits</b>,{" "}
            <b>Immunology Teaching kits</b>, Microbiology teaching kits,
            <b>Buffers</b> and <b>Reagents, Enzymes</b>, DNA and Markers (DNA &
            Protein) etc..
          </p>
          <h3>Terms & Conditions</h3>
          <p>Disclaimer: No drug is sold without a valid prescription</p>
        </div>
        <div className="facility-gallery">
          <figure className="about-photo">
            <img
              src="/images/facility-stock.webp"
              alt="Our Stock"
              loading="lazy"
            />
            <figcaption>
              <b>Our Warehouse</b>Our Stock
            </figcaption>
          </figure>
          <figure className="about-photo">
            <img
              src="/images/facility-office.webp"
              alt="Our Office"
              loading="lazy"
            />
            <figcaption>
              <b>Infrastructural Set-Up</b>Our Office
            </figcaption>
          </figure>
        </div>
      </section>
      <section className="section cta-band">
        <div className="wrap cta-content">
          <div>
            <div className="eyebrow light">
              <span />
              CONTACT OUR TEAM
            </div>
            <h2>
              Discuss a product
              <br />
              or quotation.
            </h2>
          </div>
          <Link className="button button-light" href="/contact">
            Contact Oprl <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </main>
  );
}
