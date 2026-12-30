import test from "node:test";
import assert from "node:assert/strict";
import {
  samples,
  submissionError,
  cleanPhone,
  cutoff,
  day,
  demoParties,
  headlinersOf,
  isValidCalendarDate,
  orderedLineup,
  cancelCutoff,
  canCustomerCancel,
  formatCancelDeadline,
} from "../lib/lineup.ts";
const p = samples[0];
test("sample dates roll forward after cutoff with independent guest lists", () => {
  assert.deepEqual(demoParties(cutoff(p) - 1), samples);
  const after = demoParties(cutoff(p));
  assert.equal(after[0].id, samples[1].id);
  assert.equal(after.at(-1).date, "2027-02-05");
  assert.notEqual(after.at(-1).id, p.id);
  const later = Date.parse("2031-12-31");
  assert.ok(demoParties(later).every((party) => cutoff(party) > later));
});
const guest = (gender, i) => ({
  name: "Test Person",
  phone: "70000000" + String(i).padStart(2, "0"),
  age: "25",
  gender,
});
const data = (...genders) => ({
  guests: genders.map(guest),
  mode: genders.length === 1 ? "solo" : "group",
  agreed: true,
  promotions: false,
});
const check = (v, now = 0) => submissionError(v, p, now);
for (const group of [
  ["Male"],
  ["Female"],
  ["Male", "Female"],
  ["Female", "Female"],
  ["Other", "Female"],
  ["Male", "Male", "Female"],
  ["Female", "Male", "Male"],
  ["Male", "Female", "Male", "Male"],
]) {
  test(group.join(" + ") + " accepted", () => assert.equal(check(data(...group)), ""));
}
for (const group of [
  ["Male", "Male"],
  ["Female", "Male"],
  ["Female", "Other"],
  ["Male", "Male", "Male"],
  ["Male", "Male", "Other"],
  ["Other", "Other", "Other"],
]) {
  test(group.join(" + ") + " rejected", () => assert.match(check(data(...group)), /female/));
}
test("faking solo does not bypass validation", () =>
  assert.notEqual(check({ ...data("Male", "Male"), mode: "solo" }), ""));
test("group requires at least two guests", () =>
  assert.notEqual(check({ ...data("Male"), mode: "group" }), ""));
test("all attributes required for all members", () => {
  for (const attr of ["name", "phone", "age", "gender"]) {
    const v = data("Female", "Male", "Male");
    v.guests[1][attr] = "";
    assert.ok(check(v));
    delete v.guests[1][attr];
    assert.ok(check(v));
  }
});
test("age enforced for each member", () => {
  const v = data("Male", "Female");
  v.guests[1].age = "20";
  assert.match(check(v), /21/);
  v.guests[1].age = "21";
  assert.equal(check(v), "");
});
test("country code and formatting are normalized", () => {
  const v = data("Male", "Female");
  v.guests[1].phone = "+91 70000 00000";
  assert.match(check(v), /different/);
  assert.equal(cleanPhone("99772-00000"), "+919977200000");
  assert.equal(cleanPhone("225519"), "");
});
test("entry confirmation is required independently from promotions", () => {
  assert.ok(check({ ...data("Male"), agreed: false, promotions: true }));
  assert.equal(check({ ...data("Male"), promotions: true }), "");
  assert.equal(check(data("Male")), "");
});
test("reject invalid requests", () => {
  for (const v of [null, [], {}, false, { guests: [null] }, { guests: [] }, { guests: "invalid" }])
    assert.ok(check(v));
});
test("IST cutoffs and midnight handled", () => {
  assert.equal(day(p), "Fri, 8 Jan");
  assert.equal(check(data("Female"), cutoff(p) - 1), "");
  assert.ok(check(data("Female"), cutoff(p)));
  assert.equal(new Date(cutoff({ ...p, until: "01:30" })).toISOString(), "2027-01-08T20:00:00.000Z");
});
test("calendar date validation rejects rolled-over dates", () => {
  assert.equal(isValidCalendarDate("2027-01-08"), true);
  assert.equal(isValidCalendarDate("2028-02-29"), true);
  assert.equal(isValidCalendarDate("2027-02-29"), false);
  assert.equal(isValidCalendarDate("2027-02-30"), false);
  assert.equal(isValidCalendarDate("2027-04-31"), false);
});
test("headliners are extracted and ordered first", () => {
  assert.equal(headlinersOf(samples[0]).length, 1);
  assert.equal(headlinersOf(samples[0])[0].name, "KØRE");
  assert.equal(orderedLineup(samples[0])[0].name, "KØRE");
});
test("customer pass cancellation requires admin toggle and valid cutoff", () => {
  assert.equal(cancelCutoff(p), null);
  assert.equal(canCustomerCancel(p, 0), false);
  const cancellable = { ...p, allowCancel: true, cancelDate: "2027-01-08", cancelTime: "18:00" };
  const deadline = cancelCutoff(cancellable);
  assert.equal(new Date(deadline).toISOString(), "2027-01-08T12:30:00.000Z");
  assert.equal(canCustomerCancel(cancellable, deadline - 1), true);
  assert.equal(canCustomerCancel(cancellable, deadline), false);
  assert.equal(canCustomerCancel(cancellable, deadline + 1), false);
  assert.match(formatCancelDeadline(cancellable), /IST$/);
  const badDate = { ...p, allowCancel: true, cancelDate: "2027-02-29", cancelTime: "18:00" };
  assert.equal(cancelCutoff(badDate), null);
  assert.equal(canCustomerCancel(badDate, 0), false);
});
