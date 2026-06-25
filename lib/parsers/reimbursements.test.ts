import { describe, it, expect } from "vitest";
import { parseReimbursements } from "./reimbursements";

// YYYY-MM-DD dates, quirky headers. amount-total preferred over per-unit.
const SAMPLE = [
  "approval-date,reimbursement-id,case-id,amazon-order-id,reason,sku,asin,amount-per-unit,amount-total,quantity-reimbursed-cash,quantity-reimbursed-inventory",
  "2024-03-01,R123,C99,111-1,Lost_Warehouse,Anteage,B0AAA,15.00,30.00,2,0",
  "2024-03-05,R124,C100,,Damaged,FranklyPet,B0BBB,8.50,8.50,1,0",
].join("\n");

describe("parseReimbursements", () => {
  it("parses positive amounts (income) and keeps quantities", () => {
    const r = parseReimbursements(SAMPLE);
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({
      reimbursement_id: "R123",
      approval_date: "2024-03-01",
      msku: "Anteage",
      amount_cents: 3000,
      quantity_reimbursed_cash: 2,
    });
    expect(r.rows[1]?.amount_cents).toBe(850);
  });

  it("falls back to a deterministic id when reimbursement-id is missing", () => {
    const noId = [
      "approval-date,case-id,sku,amount-total,quantity-reimbursed-cash",
      "2024-03-01,C1,Anteage,10.00,1",
    ].join("\n");
    const a = parseReimbursements(noId);
    const b = parseReimbursements(noId);
    expect(a.rows[0]?.reimbursement_id).toBe(b.rows[0]?.reimbursement_id);
    expect(a.rows[0]?.reimbursement_id).toBeTruthy();
  });
});
