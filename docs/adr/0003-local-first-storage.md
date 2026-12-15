# 0003: Local-first: IndexedDB via Dexie, no backend or accounts

Date: 2026-12-15 · Status: Accepted

## Context

People write their most private thoughts. Any server copy creates breach risk, legal duties as a
data fiduciary under India's DPDP Act, and running costs.

## Decision

Store everything in the browser's IndexedDB through Dexie. No backend, no accounts, no sync in
version 1. Schema changes go through versioned Dexie migrations with tests.

## Consequences

- Nothing to breach on our side; works offline; ₹0 running cost.
- Data can be lost if the browser clears storage: we request persistent storage, and M4 adds
  encrypted backup files.
- Anyone with the unlocked device can read the data until M5 adds app lock and encryption at rest.
