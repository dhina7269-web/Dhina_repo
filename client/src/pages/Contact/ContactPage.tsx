import { ArrowUpRight } from "lucide-react";
import { ContactForm } from "@/components/ContactForm";
import { PageIntro } from "@/components/PageIntro";
import { phoneHref, siteSettings } from "@/lib/settings";
import { meta } from "@/lib/meta";
import "./ContactPage.css";

export function ContactPage() {
  meta(
    "Contact",
    "Contact Oprl Biosciences in Chennai to request a product quotation or share requirements."
  );
  return (
    <main>
      <PageIntro
        fx="ripples"
        eyebrow="CONTACT"
        title="Tell us what you are looking for."
        body="Contact Oprl Biosciences for product information and quotation requests."
        banner={{
          file: "/images/contact-hero.webp",
          ready: true,
          position: "68% 48%",
          mobilePosition: "74% 48%",
        }}
      />
      <section className="wrap contact-layout">
        <div className="contact-info">
          <div className="eyebrow">
            <span />
            OUR OFFICE
          </div>
          <h2>Oprl Biosciences Pvt. Ltd.</h2>
          <p className="contact-person">
            Nagajothi <span>Manager</span>
          </p>
          <p>
            {siteSettings.address.map((line, i) => (
              <span key={i}>
                {i > 0 && <br />}
                {line}
              </span>
            ))}
          </p>
          {siteSettings.phone && (
            <a className="contact-phone" href={phoneHref}>
              {siteSettings.phone} <ArrowUpRight size={16} />
            </a>
          )}
          {siteSettings.email && (
            <a className="contact-phone" href={`mailto:${siteSettings.email}`}>
              {siteSettings.email} <ArrowUpRight size={16} />
            </a>
          )}
          <p className="response-rate">90% Response Rate</p>
          <div className="map-box">
            <span>12.9703, 80.18997</span>
            <a
              href="https://www.google.com/maps?q=12.9703,80.18997"
              target="_blank"
              rel="noreferrer"
            >
              View map & directions <ArrowUpRight size={15} />
            </a>
          </div>
          <div className="other-contacts">
            <h3>Other Contact Details</h3>
            <div>
              <b>Branch Office</b>
              <span>Vijay</span>
              <p>29A, Drowpathy Amman Koil Street, Madipakkam, India</p>
            </div>
            <div>
              <b>Branch Office</b>
              <span>Vijay</span>
              <p>
                25, Mas Castle, Drowpathy amman Koil street, Ullagaram, Chennai,
                India
              </p>
            </div>
            <div>
              <b>Regd. Office</b>
              <p>
                Plot No 3, Door No 3/5, 3rd cross street,Vigneshwara
                Nagar,Ullagaram,Madipakkam, Chennai-600091, India
              </p>
            </div>
          </div>
        </div>
        <div className="contact-form-panel">
          <div className="eyebrow">
            <span />
            ENQUIRY
          </div>
          <h2>Contact Us</h2>
          <p>
            <b>To Get Best QUOTES Describe Your Requirements in Detail Like:</b>
          </p>
          <ul className="quote-hints">
            <li>What Are You Looking For</li>
            <li>Features / Specifications</li>
            <li>Application / Usage</li>
            <li>Minimum Order Quantity, etc</li>
          </ul>
          <ContactForm />
        </div>
      </section>
    </main>
  );
}
