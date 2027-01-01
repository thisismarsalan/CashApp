import { parseTransaction, extractAmount, extractDate } from "../lib/parser";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) {
    passed++;
    console.log(`  PASS ${name}`);
  } else {
    failed++;
    console.log(`  FAIL ${name}`, extra ?? "");
  }
}

const today = new Date(2026, 11, 31); // 2026-12-31

// Spec examples
let r = parseTransaction("Aaj 2000 ka petrol dalwaya.", today);
check("petrol expense kind", r.draft.kind === "expense", r.draft);
check("petrol amount 2000", r.draft.amount === 2000, r.draft);
check("petrol category Fuel", r.draft.category === "Fuel", r.draft);
check("petrol date today", r.draft.txn_date === "2026-12-31", r.draft);
check("petrol confident save", r.confidence >= 0.85 && !r.needsConfirm, r);

r = parseTransaction("Today I received 50,000 salary.", today);
check("salary income", r.draft.kind === "income" && r.draft.category === "Salary", r.draft);
check("salary amount 50000", r.draft.amount === 50000, r.draft);
check("salary date today", r.draft.txn_date === "2026-12-31", r.draft);

r = parseTransaction("Freelancing se 300 dollars receive huay.", today);
check("freelance income", r.draft.kind === "income" && r.draft.category === "Freelancing", r.draft);
check("freelance USD 300", r.draft.amount === 300 && r.draft.currency === "USD", r.draft);
check("freelance foreign ccy needs confirm", r.needsConfirm === true, r);

r = parseTransaction("5000 ghar ke kharchay mein lagay.", today);
check("household expense", r.draft.kind === "expense" && r.draft.category === "Household Expenses", r.draft);
check("household amount", r.draft.amount === 5000, r.draft);

r = parseTransaction("Part-time job se 15000 mile.", today);
check("part-time income", r.draft.kind === "income" && r.draft.category === "Part-Time Job", r.draft);
check("part-time amount", r.draft.amount === 15000, r.draft);

r = parseTransaction("3000 savings mein transfer kiye.", today);
check("savings deposit", r.draft.kind === "savings_deposit", r.draft);
check("savings deposit amount", r.draft.amount === 3000, r.draft);

// Extra robustness
r = parseTransaction("Kal 3000 ka rashan lia.", today);
check("yesterday date", r.draft.txn_date === "2026-12-30", r.draft);
check("ration household", r.draft.category === "Household Expenses", r.draft);

r = parseTransaction("Savings se 5000 nikale.", today);
check("savings withdrawal", r.draft.kind === "savings_withdrawal", r.draft);

r = parseTransaction("2 hazaar ka petrol dalwaya", today);
check("hazaar multiplier", r.draft.amount === 2000, r.draft);

r = parseTransaction("1 lakh salary received aaj", today);
check("lakh multiplier", r.draft.amount === 100000, r.draft);

r = parseTransaction("5 January 2026 ko 5000 petrol dalwaya", today);
check("explicit date parsed", r.draft.txn_date === "2026-01-05", r.draft);
check("explicit date not amount", r.draft.amount === 5000, r.draft);

r = parseTransaction("15/01/2026 ko salary 50000 aayi", today);
check("dd/mm/yyyy date", r.draft.txn_date === "2026-01-15", r.draft);
check("dd/mm amount still salary", r.draft.amount === 50000 && r.draft.category === "Salary", r.draft);

r = parseTransaction("Petrol dalwaya", today);
check("missing amount clarifies", r.needsClarification && r.missing.includes("amount"), r);

r = parseTransaction("5000 kharcha hua", today);
check("clear expense word auto-saves as Other Expenses", r.needsConfirm === false && r.draft.category === "Other Expenses" && r.draft.kind === "expense", r);

r = parseTransaction("2100 + 2322 + 950 family eating outside expence", today);
check("plus amounts summed", r.draft.amount === 5372, r.draft);
check("misspelled expence still expense", r.draft.kind === "expense", r.draft);
check("eating outside category", r.draft.category === "Eating Out", r.draft);
check("eating outside auto-saves, no question", r.needsConfirm === false && r.needsClarification === false, r);

r = parseTransaction("Bahar khana khaya 2500", today);
check("bahar khana expense Eating Out", r.draft.kind === "expense" && r.draft.category === "Eating Out" && r.draft.amount === 2500, r.draft);

r = parseTransaction("Total expence 1800 ho gaya", today);
check("expence word decides expense", r.draft.kind === "expense" && r.draft.amount === 1800 && !r.needsConfirm, r);

r = parseTransaction("Salary income 50000 aayi", today);
check("income word decides income", r.draft.kind === "income" && r.draft.category === "Salary" && r.draft.amount === 50000, r.draft);

r = parseTransaction("3 din pehle bijli ka bill 8000 pay kiya", today);
check("3 din pehle date", r.draft.txn_date === "2026-12-28", r.draft);
check("bill household + amount 8000", r.draft.category === "Household Expenses" && r.draft.amount === 8000, r.draft);

r = parseTransaction("آج 2000 کا پیٹرول ڈلوایا", today);
check("urdu script petrol", r.draft.kind === "expense" && r.draft.amount === 2000, r.draft);
check("urdu script fuel", r.draft.category === "Fuel", r.draft);

check("extractAmount commas", extractAmount("received 1,25,000 salary")?.amount !== null);
check("extractDate today default", extractDate("salary aayi", today).date === "2026-12-31");

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
