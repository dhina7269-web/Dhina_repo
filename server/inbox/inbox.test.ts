import { describe, expect, it } from "vitest";
import { answersTo, inboxConfig } from "./config";
import { bareSubject, newText, threadHeaders } from "./text";

describe("which mailbox is read", () => {
  const smtp = { SMTP_HOST: "smtp.gmail.com", SMTP_USER: "a@gmail.com", SMTP_PASS: "x" };
  it("uses the sending account at the same provider", () => {
    expect(inboxConfig(smtp)).toEqual({ host: "imap.gmail.com", port: 993, user: "a@gmail.com", pass: "x" });
  });
  it("can be another account, or switched off", () => {
    expect(inboxConfig({ ...smtp, IMAP_HOST: "mail.x.in", IMAP_USER: "b@x.in", IMAP_PASS: "y" })).toMatchObject({ host: "mail.x.in", user: "b@x.in", pass: "y" });
    expect(inboxConfig({ ...smtp, IMAP_HOST: "off" })).toBeNull();
    expect(inboxConfig({ ...smtp, SMTP_HOST: "log" })).toBeNull();
    expect(inboxConfig({})).toBeNull();
  });
  it("leaves the reply address alone when no mailbox is read", () => {
    const saved = process.env.SMTP_HOST;
    process.env.SMTP_HOST = "log";
    expect(answersTo("office@x.in")).toBe("office@x.in");
    expect(answersTo("")).toBeUndefined();
    if (saved === undefined) delete process.env.SMTP_HOST;
    else process.env.SMTP_HOST = saved;
  });
});

describe("matching an answer to our email", () => {
  it("compares subjects without Re: and Fwd:", () => {
    expect(bareSubject("RE: Re: Fwd: Your  Kit enquiry")).toBe("your kit enquiry");
    expect(bareSubject("Regarding the kit")).toBe("regarding the kit");
  });
  it("reads the ids from folded headers", () => {
    const h = threadHeaders("References: <a@x>\r\n <b@x>\r\nIn-Reply-To: <b@x>\r\nAuto-Submitted: auto-replied\r\n\r\n");
    expect(h.answers.sort()).toEqual(["<a@x>", "<b@x>"]);
    expect(h.automatic).toBe(true);
    expect(threadHeaders("").answers).toEqual([]);
    expect(threadHeaders("Auto-Submitted: no\r\n").automatic).toBe(false);
  });
});

describe("showing only what the customer wrote", () => {
  it("drops our email repeated below", () => {
    expect(newText("Yes, please call me.\r\n\r\nOn Thu, 31 Dec 2026 at 12:30, OPRL\r\n<a@gmail.com> wrote:\r\n\r\n> Dear Asha,\r\n> We tried to call you.\r\n")).toBe("Yes, please call me.");
    expect(newText("Ok\n\n-----Original Message-----\nFrom: a\nSent: b\n\nold")).toBe("Ok");
    expect(newText("Fine.\n\nFrom: OPRL <a@x>\nSent: Thursday\nTo: b\n\nold")).toBe("Fine.");
    expect(newText("சரி\n\nவியா., 31 டிச., 2026 அன்று OPRL <a@x> எழுதியது:\n\n> old")).toBe("சரி");
  });
  it("keeps everything when the answer is below or between the quoted lines", () => {
    const below = "On Thu, OPRL <a@x> wrote:\n> Which day?\nMonday";
    expect(newText(below)).toBe(below);
    const between = "Hi\nOn Thu, OPRL <a@x> wrote:\n> Which day?\nMonday\n> Which time?\n10";
    expect(newText(between)).toBe(between);
  });
  it("leaves an ordinary message alone", () => {
    expect(newText("We need:\n2 kits\n\nFrom: Chennai")).toBe("We need:\n2 kits\n\nFrom: Chennai");
  });
});
