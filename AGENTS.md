# AGENTS.md

You are building the House Management App called POOP-MASTER.

Always read `docs/PRODUCT_SPEC.md` before making major changes.

Critical rules:
- Pet Duty points and House Duty points are separate systems.
- Never combine pet and house points for rankings, waivers, winners, or penalties.
- Pet Duty waivers can only use Pet Duty points.
- Poop Master is based only on Pet Duty points.
- House Champion is based only on House Duty points.
- Use point_transactions as the source of truth.
- Do not trust frontend calculations for final scoring.
- Important scoring logic must run in Supabase RPC functions or Edge Functions.
- Do not expose service role keys in frontend code.
- Keep the UI light-themed, clean, funky, and simple.
- Do not over-engineer the MVP.

Before coding:
1. Read the product spec.
2. Create a short implementation plan.
3. Identify files that will be changed.
4. Implement one phase at a time.
5. Run tests or explain why tests cannot be run.

Done means:
- Feature works end-to-end.
- Pet and house points remain separate.
- No secret keys are committed.
- README/setup notes are updated.