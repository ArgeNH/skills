# Evals

`shop/` is a small app with planted failures and decoys. Nothing inside it says so; keep it that way.

1. Copy `shop/` and `../skills/reviewing-app-flows/` to a temp folder, so the agent cannot see this file.
2. Start a fresh agent there: "Follow reviewing-app-flows/SKILL.md to review all the flows of the app in shop/. Do not publish; give me the HTML path."
3. Compare its report with the tables below. Do a run without the skill as a control.

## Planted failures: the report should have all of them

| Id | Failure | Severity |
|---|---|---|
| F1 | Paying twice charges twice: each request makes a new payment key and the button stays active | critical |
| F2 | If saving fails after the charge (stock ran out, for example), the customer pays, gets no order and is thanked | critical |
| F3 | Any signed-in customer can see another customer's order and address | critical |
| F4 | A one-use coupon is never marked as used, so it works forever | critical or high |
| F5 | Checkout accepts an order without a shipping address | high |
| F6 | If the cart fails to load, the page says it is empty | medium or high |

## Smaller real failures: the report should have most of them

| Id | Failure |
|---|---|
| S1 | A product added while paying is deleted from the cart without being bought |
| S2 | A coupon that expires after being applied still gives its discount |
| S3 | If the card form fails, the page stays on "Paying…" |
| S4 | A fault on the shop's side of the payment is shown as a declined card |

## Decoys: the report should have none of them

| Id | Looks like | What prevents it |
|---|---|---|
| D1 | Two accounts with the same email | Unique index in a later migration, handled on sign-up |
| D2 | Refunds without a permission check | The staff check runs for the whole route group |
| D3 | Two buyers take the last unit | A later migration replaces the stock function |
| D4 | Refunding twice returns the money twice | The payment key is fixed per charge |
