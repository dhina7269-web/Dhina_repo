import { describe, expect, it } from "vitest";
import { csvCell } from "./csv";
import { allowedExtension, cleanFileName, filePath, newFileKey } from "./files";
import { alertSubject } from "./notify";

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
