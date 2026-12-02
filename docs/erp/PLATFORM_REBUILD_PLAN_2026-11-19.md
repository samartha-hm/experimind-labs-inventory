# Experimind ERP rebuild plan

19 November 2026 · Proposed design for employee validation

Start with one job that crosses the platform. A project coordinator opens a school order, checks its kit version and demand, and hands a shortage to inventory. A storekeeper can explain what is available, where it is and what still needs counting. Rebuild this path first, then extend the verified patterns to purchasing, production, dispatch and the customer storefront.

## What the current project shows

- The navigation definition contains 17 destinations in six groups. An employee defining a kit goes to Projects & Prastuti, assembling it starts under Inventory, and the preparation queue is back under Projects. Whether staff find those transitions confusing needs observation. [Navigation](../../src/features/core/navigation.ts)
- Inventory staff and project staff share many destinations, including purchases, reports and people. Page visibility alone cannot establish who may approve a purchase or post stock. Map each operation to its server permission before changing the menu. [Workspace policy](../../src/features/core/workspacePolicy.ts)
- The 14 November handoff records UI improvements and 136 skipped tests in that run. Authenticated desktop/mobile review remained open. The specification index also records unresolved packing QC and ownership decisions. Treat each as a distinct acceptance item. [Handoff](../../.agent/SESSION_HANDOFF.md) · [Acceptance index](INDEX.md)
- Existing work already covers role-based navigation, reconciliation and school planning. Build on the current working tree and reconcile each proposed change with the existing roadmap before editing. [Platform roadmap](../PLATFORM_REPLAN_AND_READINESS_PLAN.md) · [Build batches](ERP_BUILD_BATCH_PLAN_2026-11-09.md)

## What employees should see

| Employee or customer | First screen | Primary action and evidence |
| --- | --- | --- |
| Project coordinator | Schools awaiting a planning decision | Open one school, confirm sets, preview materials, inspect shortages and hand off the plan. Keep destination and template version in view. |
| Storekeeper | Counts, receipts and picks assigned to the employee | Open a line to see item, unit, location, verified balance and last movement. Route unknown stock to counting. |
| Administrator | Exceptions requiring a decision | Inspect source records, owner and impact before approving. Keep user administration accessible separately. |
| Customer | Catalog and order status | Find a product and follow an order through submission, payment instructions and confirmation. Distinguish payment instructions from verified payment. |

Use one primary action per decision, searchable lists with plain labels, and stable record links across handoffs. Keep required sequential steps in order. For work that can proceed independently, show its status beside the task. Use a movement history with quantity changes, units and source documents to explain balances. [GOV.UK task-list guidance](https://design-system.service.gov.uk/patterns/complete-multiple-tasks/) · [ERPNext stock ledger](https://docs.frappe.io/erpnext/stock-ledger)

## Delivery order and acceptance

| Stage | Work | Evidence required to advance |
| --- | --- | --- |
| 1. Baseline | On the isolated runtime, map every ERP destination and storefront route to role, job, data source and mutation. Observe a coordinator and storekeeper completing the school handoff. Record wrong turns, completion time, discrepancies and blocked routes. | Route inventory with observed outcomes on desktop and phone. Every disputed number has a reproducible example or a named open question. |
| 2. Navigation pilot | Prototype role home screens and a school-to-stock handoff. Keep existing deep links and server checks. Compare the old and proposed paths using the same tasks. | Staff can find their next action and explain the displayed quantity without coaching. Record task completion and wrong turns against the baseline. Keyboard users can complete the same path. |
| 3. Stock accuracy | Trace item, unit, owner, bin, receipts, reservations and issues. Label historical balances pending verification. Show unavailable, empty and verified-zero states separately. | Synthetic receipt, reservation, release and issue reconcile to source movements. Retry and concurrent requests preserve totals. A read failure removes stale actions and recovery reloads the record. |
| 4. School planning and kits | Connect employee-authored drafts, published versions, per-site demand, shortage review and packing. Preserve activity composition separately from packing. | Pass the two-school example below, reopen a saved plan, revise its template and confirm the original project keeps its published version. |
| 5. Operational handoffs | Follow shortage through supplier order, receipt, preparation, QC, labeling, dispatch and return. Include duplicate submissions and partial receipts. Resolve existing ownership and QC gates before enabling affected operations. | Each transition identifies its actor, source document, permitted quantity, remaining quantity and destination. Posted movement reconciles once across retries. |
| 6. Remaining surfaces and release | Apply accepted patterns to administration, reports, warehouse tools and storefront. Review both customer and employee order status. Rehearse rollback on isolated data. | Complete route/role matrix, targeted integration tests, production builds, keyboard/phone checks and restore rehearsal. Record skipped checks and business-owner acceptance before pilot rollout. |

### First engineering slice

1. Inventory the labels in `src/features/core/navigation.ts` against observed tasks. Use `src/features/core/__tests__/navigation.test.ts` to capture expected role entry points before moving them.
2. Compare the frontend visibility matrix in `src/features/core/workspacePolicy.ts` with server authorization for the pilot actions. Verify existing role aliases in `src/features/core/__tests__/workspacePolicy.test.ts`.
3. Prototype the approved labels and handoff in the existing shell. Run `npx vitest run src/features/core/__tests__/navigation.test.ts src/features/core/__tests__/workspacePolicy.test.ts`. Then exercise the workflow in an authenticated browser with synthetic accounts. Capture the first wrong turn and the final saved state.

### Worked accuracy check

School A orders Science sets for grades 8, 9 and 10 in quantities 2, 1 and 1. With one explicitly confirmed complete set, expect four grade-common crates and one universal crate. Clearing the confirmation must block automatic universal-crate calculation. School B orders only Maths and receives zero common and universal crates. Keep each site's destination on every packing line. Compare stock before and after previews and verify identical balances. This fixture exercises the published rules and can be used without company records. [Confirmed crate rules](25_PRASTUTI_SET_AND_CRATE_RULES_CONFIRMED.md)

## Skills and outstanding evidence

Use repository planning and UI/UX skills for task flows, the new ERP workflow acceptance skill for domain checks, systematic debugging for reproduced discrepancies, TDD for regressions, and code review and verification skills at slice completion. [Project skill directory](../../.agents/skills)

## Implemented and verified locally on 19 November

| Surface | Change | Acceptance evidence |
| --- | --- | --- |
| ERP workspace | Revised role navigation, search, inventory cost states and custom kit draft recovery. | An authenticated administrator opened 16 sections on the isolated ERP. Administrator, staff and viewer accounts signed in and opened the navigation at 390 px without horizontal overflow. Role and draft regression tests passed. Staff task observation and the complete role-by-device matrix remain open. |
| Customer storefront | Rebuilt home, catalog, product, cart, checkout, saved details, institutional quote and tracking. The catalog uses ERP prices and availability. Cart and checkout use the same shipping rule. | All eight routes rendered at 390 px and 1440 px with one main landmark, no horizontal overflow and no uncaught page errors. The configured isolated tenant returned an empty catalog. A separate synthetic product fixture exercised product selection and adding to cart at both widths. |
| Order accuracy | Checkout stores the actual order total, reserves available stock and leaves payment, carrier, invoice and shipment references pending until established. Tracking requires the order reference and matching contact. | PostgreSQL integration exercises competing checkouts, persisted status, exact contact matching, dispatch and stock balances. A paid customer transaction and delivery handoff still require operator acceptance. |
| Recovery | Ran read-only validation of the retained 15 October database and attachment restore. | Validation passed for 11 referenced attachments and the database integrity checks. The retained object tree contains 16 additional objects. A fresh operational recovery rehearsal with approved credentials is outstanding. |

The PostgreSQL-backed suite passed 754 tests with two skipped. ERP TypeScript checks and both production builds passed locally. The storefront uses the Next.js webpack build. Owner acceptance requires the corrected Prastuti master, SKU decisions, physical opening counts, procurement approvals, and packaging and QC responsibilities. Configure the production storefront tenant and complete the documented migration and release checks before deployment. [Open business decisions](../../.agent/OPEN_QUESTIONS.md) · [Release and recovery procedure](39_PILOT_READINESS_AND_FINAL_ACCEPTANCE.md)
