# Workspace package margins

From the production host, run `docker exec hanasand_api bun src/reports/packageMargins.ts`.
The report reads the billing database and writes JSON to stdout. It requires operator access.
The account reference is the local subscription row number. No public endpoint is exposed.

To model costs, pass a JSON object in `PACKAGE_COSTS_NOK` using `docker exec -e PACKAGE_COSTS_NOK`.
Use measured rates for these keys.

- `instanceMonth` covers one currently allocated instance for a month.
- `millionTokens` covers one million metered tokens at a blended rate.
- `paymentFixed` and `paymentPercent` represent a single monthly payment. Use percentage points.
- `otherMonthly` covers all other monthly direct costs per subscriber.

The report projects token use at the current billing cycle's daily pace after one full day.
It assumes current instance counts remain constant, including older allocations. Runs count
completed owner activity in this cycle. Shared token spending is billed to its package owner.
Missing rates and immature cycles suppress the affected margin and its rollups.
Monthly totals include active packages scheduled to cancel. Renewing totals exclude them.
These are list-price scenarios, not recognized revenue or accounting profit. Add-ons, refunds,
tax adjustments, variations in payment fees and unmetered usage are outside this report.
