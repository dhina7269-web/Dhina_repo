import { describe, expect, it } from "vitest";
import { csvCell } from "./csv";
import { allowedExtension, cleanFileName, filePath, newFileKey } from "./files";
import { alertSubject, alertText, confirmationEmail } from "./notify";
import { enquiryRef, quoteMessage, quoteQuantity } from "@shared/enquiry";

describe("CSV export", () => {
  it("neutralises spreadsheet formulas", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("+91 98400")).toBe("'+91 98400");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
  });
  it("quotes commas, quotes and line breaks", () => {
    expect(csvCell('a,"b"\nc')).toBe('"a,""b""\nc"');
    expect(csvCell(null)).toBe("");
  });
});

describe("uploaded files", () => {
  it("accepts only the listed types", () => {
    expect(allowedExtension("CV.PDF")).toBe(".pdf");
    expect(allowedExtension("resume.docx")).toBe(".docx");
    expect(allowedExtension("run.exe")).toBeNull();
    expect(allowedExtension("cv.pdf.html")).toBeNull();
    expect(allowedExtension("noext")).toBeNull();
  });
  it("never lets a stored key leave the upload folder", () => {
    expect(filePath(newFileKey(".pdf"))).not.toBeNull();
    expect(filePath("../../etc/passwd")).toBeNull();
    expect(filePath("123-abc.pdf")).toBeNull();
  });
  it("keeps only the base name of what the visitor sent", () => {
    expect(cleanFileName("../../evil\"name.pdf")).toBe("evilname.pdf");
    expect(cleanFileName("C:\\Users\\x\\My CV.pdf")).toBe("My CV.pdf");
    expect(cleanFileName("")).toBe("file");
  });
});

describe("email alert", () => {
  it("keeps the subject on one line", () => {
    const subject = alertSubject({ kind: "quote", name: "A\r\nBcc: x@y", product: "Kit" } as never);
    expect(subject).not.toMatch(/[\r\n]/);
  });
});

describe("quote requests from the product panel", () => {
  const e = {
    id: 142,
    kind: "quote",
    name: "Dr. Priya Raman",
    email: "priya@example.com",
    phone: "+91 98400 00000",
    product: "ELISA <Kit>",
    message: quoteMessage({ quantity: "5 kits", sku: "EK-01", notes: "Deliver to Chennai" }),
    pageUrl: "/products/elisa-kit",
    createdAt: new Date("2026-12-17T10:00:00Z"),
  } as never;

  it("gives a readable reference", () => {
    expect(enquiryRef(142, "2026-12-17T10:00:00Z")).toBe("ENQ-2026-0142");
    expect(enquiryRef(12345, "2027-01-02T00:00:00Z")).toBe("ENQ-2027-12345");
  });
  it("puts quantity and catalogue number first in the message", () => {
    expect(quoteMessage({ quantity: " 5 kits ", sku: "EK-01", notes: "Deliver to Chennai" })).toBe(
      "Quantity: 5 kits\nCatalogue no.: EK-01\n\nDeliver to Chennai"
    );
    expect(quoteMessage({ quantity: "2" })).toBe("Quantity: 2");
  });
  it("reads the quantity back for a new quote", () => {
    expect(quoteQuantity("Quantity: 5 kits\n\nnotes")).toBe(5);
    expect(quoteQuantity("Quantity: about ten")).toBe(1);
    expect(quoteQuantity("Quantity: 0")).toBe(1);
    expect(quoteQuantity(null)).toBe(1);
  });
  it("shows the reference in the staff alert", () => {
    expect(alertSubject(e)).toBe("New quote request ENQ-2026-0142: Dr. Priya Raman – ELISA <Kit>");
    expect(alertText(e)).toContain("Ref:     ENQ-2026-0142");
  });
  it("confirms to the visitor with the reference, escaped", () => {
    process.env.SITE_URL = "https://oprl.example/";
    const mail = confirmationEmail(e, { phone: "08047643705", email: "" });
    expect(mail.subject).toBe("We received your quote request ENQ-2026-0142 – ELISA <Kit>");
    expect(mail.text).toContain("Dear Priya,");
    expect(mail.text).toContain("Quantity: 5 kits");
    expect(mail.text).toContain("Product page: https://oprl.example/products/elisa-kit");
    expect(mail.text).not.toContain("Email:");
    expect(mail.html).toContain("ELISA &lt;Kit&gt;");
    expect(mail.html).not.toContain("<Kit>");
    delete process.env.SITE_URL;
  });
});
