import { ArrowDownRight } from "lucide-react";
import jobsData from "@/data/jobs.json";
import { ContactForm } from "@/components/ContactForm";
import { PageIntro } from "@/components/PageIntro";
import { meta } from "@/lib/meta";
import "./CareersPage.css";

const jobs = jobsData as { title: string; location: string; points: string[]; requirements?: string[]; onHold?: boolean }[];
const openJobs = jobs.filter(j => !j.onHold);

export function CareersPage() {
  meta(
    "Careers",
    openJobs.length
      ? `Current opening${openJobs.length > 1 ? "s" : ""} at Oprl Biosciences Pvt. Ltd.`
      : "Careers at Oprl Biosciences Pvt. Ltd."
  );
  return (
    <main>
      <PageIntro
        fx="network"
        eyebrow="CAREERS"
        title="Work with Oprl Biosciences."
        body="Current openings at Oprl Biosciences Pvt. Ltd."
      />
      <section className="wrap career-layout">
        <div>
          {jobs.length === 0 && (
            <article className="job-card">
              <div className="eyebrow">
                <span />
                NO CURRENT OPENINGS
              </div>
              <h2>Nothing open right now</h2>
              <p>Check back soon, or send us your details through the form.</p>
            </article>
          )}
          {jobs.map((job, i) => (
            <article className="job-card" key={i}>
              <div className="eyebrow">
                <span />
                {job.onHold ? "ON HOLD" : `CURRENT OPENING${openJobs.indexOf(job) > 0 ? ` ${openJobs.indexOf(job) + 1}` : ""}`}
              </div>
              <h2>{job.title}</h2>
              {job.location && <p className="job-location">{job.location}</p>}
              <ol className="job-points">
                {job.points.map((p, j) => (
                  <li key={j}>{p}</li>
                ))}
              </ol>
              {!!job.requirements?.length && (
                <>
                  <h3 className="job-req-title">Requirements</h3>
                  <ul className="job-reqs">
                    {job.requirements.map((r, j) => (
                      <li key={j}>{r}</li>
                    ))}
                  </ul>
                </>
              )}
              {job.onHold ? (
                <p className="job-hold">This opening is on hold. We are not taking applications for it right now.</p>
              ) : (
                <a className="button" href="#application">
                  Apply now <ArrowDownRight size={16} />
                </a>
              )}
            </article>
          ))}
        </div>
        <article className="job-form-panel" id="application">
          <div className="eyebrow">
            <span />
            APPLICATION
          </div>
          <h2>Job Application Form</h2>
          <p>
            Only jpg,jpeg,bmp,gif,png,txt,doc,docx,pdf,xls,odt,xlsx formats are
            allowed
          </p>
          <ContactForm job positions={openJobs.map(j => j.title)} />
        </article>
      </section>
    </main>
  );
}
