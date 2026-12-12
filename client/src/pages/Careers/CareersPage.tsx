import { ArrowDownRight } from "lucide-react";
import { ContactForm } from "@/components/ContactForm";
import { PageIntro } from "@/components/PageIntro";
import { meta } from "@/lib/meta";
import "./CareersPage.css";

export function CareersPage() {
  meta(
    "Careers",
    "Current opening for a Marketing Executive at Oprl Biosciences Pvt. Ltd."
  );
  return (
    <main>
      <PageIntro
        fx="network"
        eyebrow="CAREERS"
        title="Work with Oprl Biosciences."
        body="Current openings at Oprl Biosciences Pvt. Ltd."
        banner={{ file: "/images/careers-hero.webp" }}
      />
      <section className="wrap career-layout">
        <article className="job-card">
          <div className="eyebrow">
            <span />
            CURRENT OPENING
          </div>
          <h2>Marketing Executive</h2>
          <ol className="job-points">
            <li>
              Product Promoting job available for the following regions:
              Coimbatore, salem,vellore,Thanjavur,Trichy,Madurai & Chennai.
            </li>
            <li>Graduate with strong communication skills</li>
            <li>
              1-2 years of sales experience preferred, frshers also can apply.
            </li>
          </ol>
          <a className="button" href="#application">
            Apply now <ArrowDownRight size={16} />
          </a>
        </article>
        <article className="job-form-panel">
          <div className="eyebrow">
            <span />
            APPLICATION
          </div>
          <h2>Job Application Form</h2>
          <p>
            Only jpg,jpeg,bmp,gif,png,txt,doc,docx,pdf,xls,odt,xlsx formats are
            allowed
          </p>
          <ContactForm job />
        </article>
      </section>
    </main>
  );
}
