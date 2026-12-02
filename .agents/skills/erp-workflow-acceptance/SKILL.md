---
name: erp-workflow-acceptance
description: Use when changing or reviewing Experimind ERP workflows that display stock, calculate school kit demand, or hand work from planning to packing and fulfillment.
---

# Verify an ERP workflow

1. Locate the business rule through docs/erp/INDEX.md. Read the current handoff and identify the employee role, tenant, site, source of the number, unit and operation being verified.
2. Trace the employee's entry point through the screen, API and persisted record. Record what a viewer can inspect and what a writer can change. Exercise each role with isolated synthetic records.
3. For inventory, distinguish verified balance, unverified history, unavailable reads and a confirmed zero. Trace a movement to its source document. Compare balances before and after preview, retry and concurrent submissions.
4. For kits, use the confirmed Prastuti rules and pinned template versions. Calculate expected quantities by hand per school before comparing the preview and packing output. Include an unconfirmed complete-set count and a Maths-only site. Check ownership, units, destinations and shared equipment.
5. Exercise desktop and phone layouts, keyboard navigation, save/reopen, a failed read and recovery. Record expected versus observed outcomes and the remaining gap. Keep historical results dated.
