import { describe, expect, it } from "vitest";
import { mapComments, mapContacts, parseCsv, toSeverity } from "./index";

describe("parseCsv", () => {
  it("handles quotes, embedded commas and newlines, CRLF and BOM", () => {
    expect(parseCsv('﻿a,b,c\r\n"x, y","say ""hi""","line1\nline2"\r\n\r\n1,,3')).toEqual([
      ["a", "b", "c"], ["x, y", 'say "hi"', "line1\nline2"], ["1", "", "3"],
    ]);
  });
});

describe("mapContacts", () => {
  it("reads ISN-style agent exports", () => {
    const rows = parseCsv('Agent Name,E-mail,Cell Phone,Brokerage\n"Smith, Jane",JANE@Realty.com ,410-555-0100,Long & Foster\nBob Q Jones,not-an-email,,\n,,,');
    const r = mapContacts(rows, "agent");
    expect(r.contacts).toEqual([
      { type: "agent", first_name: "Jane", last_name: "Smith", email: "jane@realty.com", phone: "410-555-0100", agency: "Long & Foster", license_number: null, notes: null },
      { type: "agent", first_name: "Bob Q", last_name: "Jones", email: null, phone: null, agency: null, license_number: null, notes: null },
    ]);
    expect(r.found).toContain('agency ← "Brokerage"');
  });
  it("uses a type column when there is one", () => {
    const r = mapContacts(parseCsv("First Name,Last Name,Email,Type\nA,B,a@b.co,Buyer's Agent\nC,D,c@d.co,Client"), "client");
    expect(r.contacts.map((c) => c.type)).toEqual(["agent", "client"]);
  });
});

describe("mapComments", () => {
  it("maps library rows, severities and cost ranges", () => {
    const r = mapComments(parseCsv('Section,Item,Title,Comment,Category,Cost\nElectrical,Outlets,No GFCI,"No GFCI protection at kitchen counters. Recommend a licensed electrician.",Safety Hazard,$150 - $300\nRoofing,,,,,\nRoofing,Gutters,,Gutters need cleaning. Clean regularly.,Maintenance,'));
    expect(r.comments).toEqual([
      { section: "Electrical", item: "Outlets", title: "No GFCI", body: "No GFCI protection at kitchen counters. Recommend a licensed electrician.", severity: "safety", cost_low_cents: 15000, cost_high_cents: 30000, is_default: false },
      { section: "Roofing", item: "Gutters", title: "Gutters need cleaning", body: "Gutters need cleaning. Clean regularly.", severity: "maintenance", cost_low_cents: null, cost_high_cents: null, is_default: false },
    ]);
    expect(r.skipped).toEqual([3]);
  });
  it("maps common category words", () => {
    expect(["Major Defect", "Minor/Maintenance", "Recommendation", "Informational", "Monitor"].map(toSeverity))
      .toEqual(["deficiency", "recommendation", "recommendation", "info", "recommendation"]);
  });
});
