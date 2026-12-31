import { describe, expect, it } from "vitest";
import { csvCell } from "./csv";
import { allowedExtension, cleanFileName, filePath, newFileKey } from "./files";
import { alertSubject, alertText, confirmationEmail } from "./notify";
import { enquiryRef, itemsSummary, quantityNumber, quoteItems, quoteMessage } from "@shared/enquiry";
import { stepFor, statusToken, tokenId } from "./status";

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

describe("quote requests from the quote panel", () => {
  const items = [
    { name: "ELISA <Kit>", quantity: "5 kits", sku: "EK-01" },
    { name: "Gel   Tank\n2. Fake", quantity: "1" },
  ];
  const e = {
    id: 142,
    kind: "quote",
    name: "Dr. Priya Raman",
    email: "priya@example.com",
    phone: "+91 98400 00000",
    product: "ELISA <Kit>",
    message: quoteMessage(items, "Deliver to Chennai\n\n1. not a product"),
    pageUrl: "/products",
    createdAt: new Date("2026-12-17T10:00:00Z"),
  } as never;

  it("gives a readable reference", () => {
    expect(enquiryRef(142, "2026-12-17T10:00:00Z")).toBe("ENQ-2026-0142");
    expect(enquiryRef(12345, "2027-01-02T00:00:00Z")).toBe("ENQ-2027-12345");
  });
  it("lists every product first in the message and reads them back", () => {
    const msg = quoteMessage(items, "Deliver to Chennai\n\n1. not a product");
    expect(msg.startsWith("Products requested:\n1. ELISA <Kit>\n   Quantity: 5 kits\n   Catalogue no.: EK-01\n2. Gel Tank 2. Fake\n   Quantity: 1\n\nDeliver")).toBe(true);
    expect(quoteItems(msg)).toEqual([
      { name: "ELISA <Kit>", quantity: "5 kits", sku: "EK-01" },
      { name: "Gel Tank 2. Fake", quantity: "1" },
    ]);
    expect(quoteItems("Please call me\n1. ELISA Kit")).toEqual([]);
    expect(quoteItems(null)).toEqual([]);
  });
  it("turns quantities into numbers for a new quote", () => {
    expect(quantityNumber("5 kits")).toBe(5);
    expect(quantityNumber("about ten")).toBe(1);
    expect(quantityNumber("0")).toBe(1);
  });
  it("summarises the products", () => {
    expect(itemsSummary(items, null)).toBe("ELISA <Kit> and 1 more");
    expect(itemsSummary([], "Gel Tank")).toBe("Gel Tank");
  });
  it("shows the reference and products in the staff alert", () => {
    expect(alertSubject(e)).toBe("New quote request ENQ-2026-0142: Dr. Priya Raman – ELISA <Kit> and 1 more");
    expect(alertText(e)).toContain("Ref:     ENQ-2026-0142");
  });
  it("confirms to the visitor with every product, escaped, and a status link", () => {
    process.env.SITE_URL = "https://oprl.example/";
    const mail = confirmationEmail(e, { phone: "08047643705", email: "" });
    expect(mail.subject).toBe("We received your quote request ENQ-2026-0142 – ELISA <Kit> and 1 more");
    expect(mail.text).toContain("Dear Priya,");
    expect(mail.text).toContain("1. ELISA <Kit> – 5 kits (Cat. no. EK-01)");
    expect(mail.text).toContain("2. Gel Tank 2. Fake – 1");
    expect(mail.text).toContain("Your notes:\nDeliver to Chennai");
    expect(mail.text).toContain(`Check its progress: https://oprl.example/request/${statusToken(142)}`);
    expect(mail.text).not.toContain("Email:");
    expect(mail.html).toContain("ELISA &lt;Kit&gt;");
    expect(mail.html).not.toContain("<Kit>");
    delete process.env.SITE_URL;
  });
});

describe("request status links", () => {
  it("accept only their own signature", () => {
    const t = statusToken(142);
    expect(tokenId(t)).toBe(142);
    expect(tokenId(t.replace(/^142-/, "143-"))).toBeNull();
    expect(tokenId(`142-${"A".repeat(22)}`)).toBeNull();
    expect(tokenId("142")).toBeNull();
    expect(tokenId("../../etc")).toBeNull();
  });
  it("change with the secret", () => {
    const before = statusToken(7);
    process.env.LINK_SECRET = "another-secret";
    expect(statusToken(7)).not.toBe(before);
    delete process.env.LINK_SECRET;
    expect(statusToken(7)).toBe(before);
  });
  it("show the furthest step reached", () => {
    expect(stepFor("new", [])).toBe("Received");
    expect(stepFor("spam", [])).toBe("Received");
    expect(stepFor("contacted", [])).toBe("In progress");
    expect(stepFor("new", [{ status: "draft" }])).toBe("In progress");
    expect(stepFor("contacted", [{ status: "draft" }, { status: "sent" }])).toBe("Quotation sent");
    expect(stepFor("closed", [{ status: "lost" }])).toBe("Quotation sent");
    expect(stepFor("closed", [])).toBe("Closed");
    expect(stepFor("contacted", [{ status: "sent" }, { status: "accepted" }])).toBe("Order confirmed");
  });
  it("show a cancelled request as cancelled, unless it was ordered or quoted again", () => {
    expect(stepFor("closed", [], true)).toBe("Cancelled");
    expect(stepFor("closed", [{ status: "lost" }], true)).toBe("Cancelled");
    expect(stepFor("closed", [{ status: "lost" }, { status: "sent" }], true)).toBe("Quotation sent");
    expect(stepFor("closed", [{ status: "accepted" }], true)).toBe("Order confirmed");
  });
});
