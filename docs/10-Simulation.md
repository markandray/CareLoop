# Screening-to-care simulation

> **Synthetic simulation. All probabilities and delays are illustrative assumptions. These results provide no empirical effect estimates or clinical validation.**

## Purpose

The simulation measures what happens in the model when workflow tracking flags a stalled handoff and staff can respond. Both arms start with the same actionable screening cases and represent the routine direct-referral pathway. Care start is the final modeled milestone.

```mermaid
flowchart TD
    Draw["Draw one synthetic case and all handoff events"] --> Baseline["Baseline"]
    Draw --> CareLoop["CareLoop"]
    Baseline --> B{"Handoff stalled?"}
    B -->|No| Next["Advance to next handoff or record care start"]
    B -->|Yes| Rescue{"Shared late rescue succeeds?"}
    Rescue -->|Yes| Next
    Rescue -->|No| Open["Unresolved at day 120"]
    CareLoop --> C{"Handoff stalled?"}
    C -->|No| Next
    C -->|Yes| Flag["Flag after SLA and schedule staff responses"]
    Flag --> Recover{"Staff response or shared late rescue succeeds?"}
    Recover -->|Yes| Next
    Recover -->|No| Closure{"Eligible documented closure with assumed sign-off?"}
    Closure -->|Yes| Closed["Record documented closure"]
    Closure -->|No| Open
```

## Assumptions

The timers come from [workflowConfig.ts](../server/src/config/workflowConfig.ts). The remaining inputs live in [simulation/config.ts](../server/src/simulation/config.ts). Baseline stall probabilities below apply to EN. The language multipliers apply to both arms at entry to a handoff, before any staff response.

| Stage | Routine SLA | Median ordinary delay | Stall probability | EN / AR / OTHER multiplier | Illustrative rationale |
| --- | ---: | ---: | ---: | --- | --- |
| Review | 48 h | 24 h | 4% | 1 / 1 / 1 | Allow for review backlogs. |
| Notify | 24 h | 12 h | 7% | 1 / 1.4 / 1.7 | Represent possible communication barriers to dispatch. |
| Acknowledge | 72 h | 36 h | 16% | 1 / 1.4 / 1.7 | Represent messages going unseen or unanswered. |
| Referral acceptance | 72 h | 36 h | 14% | 1 / 1 / 1 | Allow for handoff friction between providers. |
| Scheduling | 168 h | 84 h | 9% | 1 / 1 / 1 | Allow for booking to stall. |
| Attendance | 48 h after appointment | 24 h after appointment | 13% | 1 / 1.4 / 1.7 | Represent missed visits and model delay in recording attendance. |
| Care start | 24 h | 12 h | 5% | 1 / 1 / 1 | Use the appointment recovery window as a proxy for recording a care plan. |

| Setting | Default | Illustrative rationale |
| --- | --- | --- |
| Cohort | 4,000 cases, all beginning at hour zero | Provide a common observation window and enough cases for language breakdown. |
| Seed | 20261206 | Reproduce the same cohort using the walkthrough date. |
| Language mix | EN 55%, AR 35%, OTHER 10% | Provide three groups for comparing the effects of the assumed barriers. The mix does not represent a measured population. |
| Time grid and horizon | One-hour steps through day 120 | Resolve short workflow timers and observe several months. The runner jumps past hours with no events. |
| Ordinary delays | Lognormal, median half of the stage SLA, log-scale spread 0.6 | Model a right tail. Delays round up to a whole hour. |
| Scheduled visit | Seven days after booking | Represent a wait between booking and attendance. |
| Shared late rescue | 5% chance, 14 days after SLA | Allow for incidental staff or patient follow-through in either arm. |
| Detection window | First hour strictly overdue, counted as timely through SLA + 24 h | Model an idealized queue and summarize how quickly sampled stalls are seen. |
| Escalations | L1 just after due, L2 two full periods overdue, L3 three periods overdue or 48 h since L2, whichever comes first | Reuse product thresholds for time-based escalation. |
| Staff response | 24 h, 36 h and 48 h after L1, L2 and L3 | Model longer waits for higher-level responses. Scheduled responses can overlap, and the earliest successful response or late rescue wins. |
| Cautious recovery | 12%, 8%, 5% at L1/L2/L3 | Illustrate lower recovery effectiveness. |
| Central recovery | 25%, 18%, 12% at L1/L2/L3 | Illustrate moderate recovery effectiveness. |
| Optimistic recovery | 40%, 28%, 18% at L1/L2/L3 | Illustrate higher recovery effectiveness. |
| Control recovery | 0%, 0%, 0%, with intervention and closure disabled | Check exact equality of the two arms, including identical late rescue. |
| Baseline stall scale | Default 1.0, central sensitivity 0.5 / 1.0 / 1.5 | Multiply the shared probability of a stall at each stage by the scale, with language modifiers applied and probabilities capped at 100%. Keep staff recovery probabilities fixed. |
| Documented closure | 35% of eligible stalls with no successful response or late rescue, recorded after all responses finish | Model evidence plus clinician sign-off as a single outcome. Review and acknowledgement are ineligible. Notify can end in documented decline. Later eligible stages sample decline, transfer or unreachable equally. Unreachable represents the configured three attempts and sign-off as a single outcome. |
| Subgroup suppression | Suppress metrics when n < 10 | Keep very small language groups out of subgroup comparisons. |
| Staffing and dependencies | Independent stage draws conditional on language, no shared capacity | Isolate the modeled tracking mechanism from service constraints. |

## Paired comparison

Before evaluation, the seeded generator draws each case’s language, ordinary delays, stall flags, shared late rescues, staff recovery draws and closure draws. Both arms read the same pre-drawn cases. The scenarios also reuse those draws. Acknowledgement runs in parallel from dispatch and is observed until care start, documented closure or day 120. Referral progress can continue while acknowledgement remains pending.

## Results

<!-- SIMULATION:START -->

> **Synthetic simulation. All probabilities and delays are illustrative assumptions. These results provide no empirical effect estimates or clinical validation.**

Cohort of 4,000 cases, seed 20261206, 120 days, baseline stall scale 1.

| Scenario | Arm | Care started by day 30 | Care started by day 60 | Care started by day 90 | Care started by day 120 | Documented outcome | Unresolved | Timely stall detection |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| cautious | Baseline | 55.3% | 56.9% | 56.9% | 56.9% | 56.9% | 43.1% | — |
| cautious | CareLoop | 62.4% | 64.9% | 64.9% | 64.9% | 76.4% | 23.6% | 100.0% |
| central | Baseline | 55.3% | 56.9% | 56.9% | 56.9% | 56.9% | 43.1% | — |
| central | CareLoop | 70.0% | 73.6% | 73.6% | 73.6% | 82.0% | 18.0% | 100.0% |
| optimistic | Baseline | 55.3% | 56.9% | 56.9% | 56.9% | 56.9% | 43.1% | — |
| optimistic | CareLoop | 77.5% | 81.8% | 81.8% | 81.8% | 87.5% | 12.6% | 100.0% |
| control | Baseline | 55.3% | 56.9% | 56.9% | 56.9% | 56.9% | 43.1% | — |
| control | CareLoop | 55.3% | 56.9% | 56.9% | 56.9% | 56.9% | 43.1% | — |

### Baseline-stall sensitivity (central recovery)

| Baseline stall scale | Baseline care started | CareLoop care started | Baseline unresolved | CareLoop unresolved |
| --- | --- | --- | --- | --- |
| 0.5 | 75.5% | 86.2% | 24.4% | 9.6% |
| 1.0 | 56.9% | 73.6% | 43.1% | 18.0% |
| 1.5 | 42.2% | 63.9% | 57.8% | 25.0% |

### cautious

| Arm | Language | n | Care started by day 30 | Care started by day 60 | Care started by day 90 | Care started by day 120 |
| --- | --- | --- | --- | --- | --- | --- |
| Baseline | EN | 2174 | 57.9% | 59.8% | 59.8% | 59.8% |
| Baseline | AR | 1428 | 53.2% | 54.2% | 54.2% | 54.2% |
| Baseline | OTHER | 398 | 48.7% | 50.3% | 50.3% | 50.3% |
| CareLoop | EN | 2174 | 64.5% | 67.2% | 67.2% | 67.2% |
| CareLoop | AR | 1428 | 60.6% | 62.7% | 62.7% | 62.7% |
| CareLoop | OTHER | 398 | 57.3% | 60.1% | 60.1% | 60.1% |

| Arm | Median days | P90 days |
| --- | --- | --- |
| Baseline | 16.3 | 21.3 |
| CareLoop | 16.7 | 23.7 |

Among completers only (not comparable between arms: CareLoop includes cases rescued late).

| Stage | Baseline stalls | CareLoop stalls |
| --- | --- | --- |
| review | 151 | 151 |
| notify | 330 | 331 |
| acknowledge | 682 | 702 |
| referralAcceptance | 511 | 531 |
| scheduling | 293 | 310 |
| attendance | 423 | 465 |
| careStart | 112 | 129 |

Gaps are each group’s value minus the overall value in the same arm.

| Arm | Language | n | Outcome | Value | Gap |
| --- | --- | --- | --- | --- | --- |
| Baseline | EN | 2174 | Care started | 59.8% | +2.9 pp |
| Baseline | EN | 2174 | Documented outcome | 59.8% | +2.9 pp |
| Baseline | EN | 2174 | Unresolved | 40.2% | -2.9 pp |
| Baseline | EN | 2174 | Acknowledged | 76.8% | +4.7 pp |
| Baseline | EN | 2174 | Attended | 62.5% | +2.9 pp |
| Baseline | EN | 2174 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 16.3 | +0.0 d |
| Baseline | EN | 2174 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 21.5 | +0.2 d |
| Baseline | AR | 1428 | Care started | 54.2% | -2.6 pp |
| Baseline | AR | 1428 | Documented outcome | 54.2% | -2.6 pp |
| Baseline | AR | 1428 | Unresolved | 45.8% | +2.6 pp |
| Baseline | AR | 1428 | Acknowledged | 67.7% | -4.4 pp |
| Baseline | AR | 1428 | Attended | 57.1% | -2.5 pp |
| Baseline | AR | 1428 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 16.2 | -0.1 d |
| Baseline | AR | 1428 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 20.8 | -0.5 d |
| Baseline | OTHER | 398 | Care started | 50.3% | -6.6 pp |
| Baseline | OTHER | 398 | Documented outcome | 50.3% | -6.6 pp |
| Baseline | OTHER | 398 | Unresolved | 49.7% | +6.6 pp |
| Baseline | OTHER | 398 | Acknowledged | 62.3% | -9.8 pp |
| Baseline | OTHER | 398 | Attended | 53.0% | -6.6 pp |
| Baseline | OTHER | 398 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 16.5 | +0.2 d |
| Baseline | OTHER | 398 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 21.8 | +0.6 d |
| CareLoop | EN | 2174 | Care started | 67.2% | +2.3 pp |
| CareLoop | EN | 2174 | Documented outcome | 78.7% | +2.3 pp |
| CareLoop | EN | 2174 | Unresolved | 21.3% | -2.3 pp |
| CareLoop | EN | 2174 | Acknowledged | 81.7% | +3.9 pp |
| CareLoop | EN | 2174 | Attended | 69.9% | +2.6 pp |
| CareLoop | EN | 2174 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 16.7 | +0.0 d |
| CareLoop | EN | 2174 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 23.7 | +0.0 d |
| CareLoop | EN | 2174 | Timely stall detection | 100.0% | +0.0 pp |
| CareLoop | AR | 1428 | Care started | 62.7% | -2.2 pp |
| CareLoop | AR | 1428 | Documented outcome | 74.3% | -2.1 pp |
| CareLoop | AR | 1428 | Unresolved | 25.7% | +2.1 pp |
| CareLoop | AR | 1428 | Acknowledged | 74.1% | -3.7 pp |
| CareLoop | AR | 1428 | Attended | 65.0% | -2.4 pp |
| CareLoop | AR | 1428 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 16.6 | -0.1 d |
| CareLoop | AR | 1428 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 23.5 | -0.2 d |
| CareLoop | AR | 1428 | Timely stall detection | 100.0% | +0.0 pp |
| CareLoop | OTHER | 398 | Care started | 60.1% | -4.9 pp |
| CareLoop | OTHER | 398 | Documented outcome | 71.4% | -5.0 pp |
| CareLoop | OTHER | 398 | Unresolved | 28.6% | +5.0 pp |
| CareLoop | OTHER | 398 | Acknowledged | 69.8% | -8.0 pp |
| CareLoop | OTHER | 398 | Attended | 61.8% | -5.5 pp |
| CareLoop | OTHER | 398 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 16.8 | +0.0 d |
| CareLoop | OTHER | 398 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 24.9 | +1.2 d |
| CareLoop | OTHER | 398 | Timely stall detection | 100.0% | +0.0 pp |

### central

| Arm | Language | n | Care started by day 30 | Care started by day 60 | Care started by day 90 | Care started by day 120 |
| --- | --- | --- | --- | --- | --- | --- |
| Baseline | EN | 2174 | 57.9% | 59.8% | 59.8% | 59.8% |
| Baseline | AR | 1428 | 53.2% | 54.2% | 54.2% | 54.2% |
| Baseline | OTHER | 398 | 48.7% | 50.3% | 50.3% | 50.3% |
| CareLoop | EN | 2174 | 71.8% | 75.5% | 75.5% | 75.5% |
| CareLoop | AR | 1428 | 68.9% | 72.4% | 72.4% | 72.4% |
| CareLoop | OTHER | 398 | 64.1% | 67.6% | 67.6% | 67.6% |

| Arm | Median days | P90 days |
| --- | --- | --- |
| Baseline | 16.3 | 21.3 |
| CareLoop | 17.1 | 24.9 |

Among completers only (not comparable between arms: CareLoop includes cases rescued late).

| Stage | Baseline stalls | CareLoop stalls |
| --- | --- | --- |
| review | 151 | 151 |
| notify | 330 | 332 |
| acknowledge | 682 | 731 |
| referralAcceptance | 511 | 546 |
| scheduling | 293 | 331 |
| attendance | 423 | 501 |
| careStart | 112 | 146 |

Gaps are each group’s value minus the overall value in the same arm.

| Arm | Language | n | Outcome | Value | Gap |
| --- | --- | --- | --- | --- | --- |
| Baseline | EN | 2174 | Care started | 59.8% | +2.9 pp |
| Baseline | EN | 2174 | Documented outcome | 59.8% | +2.9 pp |
| Baseline | EN | 2174 | Unresolved | 40.2% | -2.9 pp |
| Baseline | EN | 2174 | Acknowledged | 76.8% | +4.7 pp |
| Baseline | EN | 2174 | Attended | 62.5% | +2.9 pp |
| Baseline | EN | 2174 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 16.3 | +0.0 d |
| Baseline | EN | 2174 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 21.5 | +0.2 d |
| Baseline | AR | 1428 | Care started | 54.2% | -2.6 pp |
| Baseline | AR | 1428 | Documented outcome | 54.2% | -2.6 pp |
| Baseline | AR | 1428 | Unresolved | 45.8% | +2.6 pp |
| Baseline | AR | 1428 | Acknowledged | 67.7% | -4.4 pp |
| Baseline | AR | 1428 | Attended | 57.1% | -2.5 pp |
| Baseline | AR | 1428 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 16.2 | -0.1 d |
| Baseline | AR | 1428 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 20.8 | -0.5 d |
| Baseline | OTHER | 398 | Care started | 50.3% | -6.6 pp |
| Baseline | OTHER | 398 | Documented outcome | 50.3% | -6.6 pp |
| Baseline | OTHER | 398 | Unresolved | 49.7% | +6.6 pp |
| Baseline | OTHER | 398 | Acknowledged | 62.3% | -9.8 pp |
| Baseline | OTHER | 398 | Attended | 53.0% | -6.6 pp |
| Baseline | OTHER | 398 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 16.5 | +0.2 d |
| Baseline | OTHER | 398 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 21.8 | +0.6 d |
| CareLoop | EN | 2174 | Care started | 75.5% | +1.9 pp |
| CareLoop | EN | 2174 | Documented outcome | 83.6% | +1.6 pp |
| CareLoop | EN | 2174 | Unresolved | 16.4% | -1.6 pp |
| CareLoop | EN | 2174 | Acknowledged | 86.7% | +2.6 pp |
| CareLoop | EN | 2174 | Attended | 77.5% | +2.0 pp |
| CareLoop | EN | 2174 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 17.2 | +0.1 d |
| CareLoop | EN | 2174 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 24.8 | -0.1 d |
| CareLoop | EN | 2174 | Timely stall detection | 100.0% | +0.0 pp |
| CareLoop | AR | 1428 | Care started | 72.4% | -1.2 pp |
| CareLoop | AR | 1428 | Documented outcome | 80.8% | -1.2 pp |
| CareLoop | AR | 1428 | Unresolved | 19.2% | +1.2 pp |
| CareLoop | AR | 1428 | Acknowledged | 81.6% | -2.4 pp |
| CareLoop | AR | 1428 | Attended | 74.3% | -1.2 pp |
| CareLoop | AR | 1428 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 17.1 | +0.0 d |
| CareLoop | AR | 1428 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 25.0 | +0.1 d |
| CareLoop | AR | 1428 | Timely stall detection | 100.0% | +0.0 pp |
| CareLoop | OTHER | 398 | Care started | 67.6% | -6.0 pp |
| CareLoop | OTHER | 398 | Documented outcome | 77.4% | -4.6 pp |
| CareLoop | OTHER | 398 | Unresolved | 22.6% | +4.6 pp |
| CareLoop | OTHER | 398 | Acknowledged | 78.4% | -5.6 pp |
| CareLoop | OTHER | 398 | Attended | 68.8% | -6.6 pp |
| CareLoop | OTHER | 398 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 17.1 | -0.0 d |
| CareLoop | OTHER | 398 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 26.6 | +1.7 d |
| CareLoop | OTHER | 398 | Timely stall detection | 100.0% | +0.0 pp |

### optimistic

| Arm | Language | n | Care started by day 30 | Care started by day 60 | Care started by day 90 | Care started by day 120 |
| --- | --- | --- | --- | --- | --- | --- |
| Baseline | EN | 2174 | 57.9% | 59.8% | 59.8% | 59.8% |
| Baseline | AR | 1428 | 53.2% | 54.2% | 54.2% | 54.2% |
| Baseline | OTHER | 398 | 48.7% | 50.3% | 50.3% | 50.3% |
| CareLoop | EN | 2174 | 78.3% | 82.8% | 82.8% | 82.8% |
| CareLoop | AR | 1428 | 77.4% | 81.4% | 81.4% | 81.4% |
| CareLoop | OTHER | 398 | 73.1% | 77.1% | 77.1% | 77.1% |

| Arm | Median days | P90 days |
| --- | --- | --- |
| Baseline | 16.3 | 21.3 |
| CareLoop | 17.5 | 25.3 |

Among completers only (not comparable between arms: CareLoop includes cases rescued late).

| Stage | Baseline stalls | CareLoop stalls |
| --- | --- | --- |
| review | 151 | 151 |
| notify | 330 | 339 |
| acknowledge | 682 | 750 |
| referralAcceptance | 511 | 555 |
| scheduling | 293 | 343 |
| attendance | 423 | 529 |
| careStart | 112 | 163 |

Gaps are each group’s value minus the overall value in the same arm.

| Arm | Language | n | Outcome | Value | Gap |
| --- | --- | --- | --- | --- | --- |
| Baseline | EN | 2174 | Care started | 59.8% | +2.9 pp |
| Baseline | EN | 2174 | Documented outcome | 59.8% | +2.9 pp |
| Baseline | EN | 2174 | Unresolved | 40.2% | -2.9 pp |
| Baseline | EN | 2174 | Acknowledged | 76.8% | +4.7 pp |
| Baseline | EN | 2174 | Attended | 62.5% | +2.9 pp |
| Baseline | EN | 2174 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 16.3 | +0.0 d |
| Baseline | EN | 2174 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 21.5 | +0.2 d |
| Baseline | AR | 1428 | Care started | 54.2% | -2.6 pp |
| Baseline | AR | 1428 | Documented outcome | 54.2% | -2.6 pp |
| Baseline | AR | 1428 | Unresolved | 45.8% | +2.6 pp |
| Baseline | AR | 1428 | Acknowledged | 67.7% | -4.4 pp |
| Baseline | AR | 1428 | Attended | 57.1% | -2.5 pp |
| Baseline | AR | 1428 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 16.2 | -0.1 d |
| Baseline | AR | 1428 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 20.8 | -0.5 d |
| Baseline | OTHER | 398 | Care started | 50.3% | -6.6 pp |
| Baseline | OTHER | 398 | Documented outcome | 50.3% | -6.6 pp |
| Baseline | OTHER | 398 | Unresolved | 49.7% | +6.6 pp |
| Baseline | OTHER | 398 | Acknowledged | 62.3% | -9.8 pp |
| Baseline | OTHER | 398 | Attended | 53.0% | -6.6 pp |
| Baseline | OTHER | 398 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 16.5 | +0.2 d |
| Baseline | OTHER | 398 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 21.8 | +0.6 d |
| CareLoop | EN | 2174 | Care started | 82.8% | +1.1 pp |
| CareLoop | EN | 2174 | Documented outcome | 88.5% | +1.0 pp |
| CareLoop | EN | 2174 | Unresolved | 11.5% | -1.0 pp |
| CareLoop | EN | 2174 | Acknowledged | 91.1% | +2.1 pp |
| CareLoop | EN | 2174 | Attended | 84.4% | +1.2 pp |
| CareLoop | EN | 2174 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 17.5 | +0.1 d |
| CareLoop | EN | 2174 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 25.0 | -0.3 d |
| CareLoop | EN | 2174 | Timely stall detection | 100.0% | +0.0 pp |
| CareLoop | AR | 1428 | Care started | 81.4% | -0.3 pp |
| CareLoop | AR | 1428 | Documented outcome | 86.8% | -0.6 pp |
| CareLoop | AR | 1428 | Unresolved | 13.2% | +0.6 pp |
| CareLoop | AR | 1428 | Acknowledged | 86.3% | -2.6 pp |
| CareLoop | AR | 1428 | Attended | 82.7% | -0.5 pp |
| CareLoop | AR | 1428 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 17.4 | -0.1 d |
| CareLoop | AR | 1428 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 25.3 | +0.0 d |
| CareLoop | AR | 1428 | Timely stall detection | 100.0% | +0.0 pp |
| CareLoop | OTHER | 398 | Care started | 77.1% | -4.6 pp |
| CareLoop | OTHER | 398 | Documented outcome | 84.2% | -3.3 pp |
| CareLoop | OTHER | 398 | Unresolved | 15.8% | +3.3 pp |
| CareLoop | OTHER | 398 | Acknowledged | 86.7% | -2.3 pp |
| CareLoop | OTHER | 398 | Attended | 78.4% | -4.8 pp |
| CareLoop | OTHER | 398 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 17.5 | +0.0 d |
| CareLoop | OTHER | 398 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 26.1 | +0.8 d |
| CareLoop | OTHER | 398 | Timely stall detection | 100.0% | +0.0 pp |

### control

| Arm | Language | n | Care started by day 30 | Care started by day 60 | Care started by day 90 | Care started by day 120 |
| --- | --- | --- | --- | --- | --- | --- |
| Baseline | EN | 2174 | 57.9% | 59.8% | 59.8% | 59.8% |
| Baseline | AR | 1428 | 53.2% | 54.2% | 54.2% | 54.2% |
| Baseline | OTHER | 398 | 48.7% | 50.3% | 50.3% | 50.3% |
| CareLoop | EN | 2174 | 57.9% | 59.8% | 59.8% | 59.8% |
| CareLoop | AR | 1428 | 53.2% | 54.2% | 54.2% | 54.2% |
| CareLoop | OTHER | 398 | 48.7% | 50.3% | 50.3% | 50.3% |

| Arm | Median days | P90 days |
| --- | --- | --- |
| Baseline | 16.3 | 21.3 |
| CareLoop | 16.3 | 21.3 |

Among completers only (not comparable between arms: CareLoop includes cases rescued late).

| Stage | Baseline stalls | CareLoop stalls |
| --- | --- | --- |
| review | 151 | 151 |
| notify | 330 | 330 |
| acknowledge | 682 | 682 |
| referralAcceptance | 511 | 511 |
| scheduling | 293 | 293 |
| attendance | 423 | 423 |
| careStart | 112 | 112 |

Gaps are each group’s value minus the overall value in the same arm.

| Arm | Language | n | Outcome | Value | Gap |
| --- | --- | --- | --- | --- | --- |
| Baseline | EN | 2174 | Care started | 59.8% | +2.9 pp |
| Baseline | EN | 2174 | Documented outcome | 59.8% | +2.9 pp |
| Baseline | EN | 2174 | Unresolved | 40.2% | -2.9 pp |
| Baseline | EN | 2174 | Acknowledged | 76.8% | +4.7 pp |
| Baseline | EN | 2174 | Attended | 62.5% | +2.9 pp |
| Baseline | EN | 2174 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 16.3 | +0.0 d |
| Baseline | EN | 2174 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 21.5 | +0.2 d |
| Baseline | AR | 1428 | Care started | 54.2% | -2.6 pp |
| Baseline | AR | 1428 | Documented outcome | 54.2% | -2.6 pp |
| Baseline | AR | 1428 | Unresolved | 45.8% | +2.6 pp |
| Baseline | AR | 1428 | Acknowledged | 67.7% | -4.4 pp |
| Baseline | AR | 1428 | Attended | 57.1% | -2.5 pp |
| Baseline | AR | 1428 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 16.2 | -0.1 d |
| Baseline | AR | 1428 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 20.8 | -0.5 d |
| Baseline | OTHER | 398 | Care started | 50.3% | -6.6 pp |
| Baseline | OTHER | 398 | Documented outcome | 50.3% | -6.6 pp |
| Baseline | OTHER | 398 | Unresolved | 49.7% | +6.6 pp |
| Baseline | OTHER | 398 | Acknowledged | 62.3% | -9.8 pp |
| Baseline | OTHER | 398 | Attended | 53.0% | -6.6 pp |
| Baseline | OTHER | 398 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 16.5 | +0.2 d |
| Baseline | OTHER | 398 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 21.8 | +0.6 d |
| CareLoop | EN | 2174 | Care started | 59.8% | +2.9 pp |
| CareLoop | EN | 2174 | Documented outcome | 59.8% | +2.9 pp |
| CareLoop | EN | 2174 | Unresolved | 40.2% | -2.9 pp |
| CareLoop | EN | 2174 | Acknowledged | 76.8% | +4.7 pp |
| CareLoop | EN | 2174 | Attended | 62.5% | +2.9 pp |
| CareLoop | EN | 2174 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 16.3 | +0.0 d |
| CareLoop | EN | 2174 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 21.5 | +0.2 d |
| CareLoop | AR | 1428 | Care started | 54.2% | -2.6 pp |
| CareLoop | AR | 1428 | Documented outcome | 54.2% | -2.6 pp |
| CareLoop | AR | 1428 | Unresolved | 45.8% | +2.6 pp |
| CareLoop | AR | 1428 | Acknowledged | 67.7% | -4.4 pp |
| CareLoop | AR | 1428 | Attended | 57.1% | -2.5 pp |
| CareLoop | AR | 1428 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 16.2 | -0.1 d |
| CareLoop | AR | 1428 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 20.8 | -0.5 d |
| CareLoop | OTHER | 398 | Care started | 50.3% | -6.6 pp |
| CareLoop | OTHER | 398 | Documented outcome | 50.3% | -6.6 pp |
| CareLoop | OTHER | 398 | Unresolved | 49.7% | +6.6 pp |
| CareLoop | OTHER | 398 | Acknowledged | 62.3% | -9.8 pp |
| CareLoop | OTHER | 398 | Attended | 53.0% | -6.6 pp |
| CareLoop | OTHER | 398 | Median days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 16.5 | +0.2 d |
| CareLoop | OTHER | 398 | P90 days · Among completers only (not comparable between arms: CareLoop includes cases rescued late). | 21.8 | +0.6 d |

<!-- SIMULATION:END -->

## How to read this

- **Care started by day 30, 60, 90 and 120** is the clinical-flow measure. Each percentage uses all cases in its arm or language group as the denominator. In the central run, CareLoop leads at every cutoff. The gap grows from 14.7 percentage points at day 30 to 16.8 at day 60 and stays there through day 120.
- **Documented outcome** measures the challenge’s goal of recording what happened to every actionable result. It includes documented care starts and modeled evidence-backed closures. The baseline has no documented closures in this model, so its documented-outcome and care-start rates are identical. **Unresolved** is the remaining share. Acknowledgement and attendance also use the full cohort or group denominator.
- **Median and P90 days from screening to care start** are among completers only (not comparable between arms: CareLoop includes cases rescued late). Those late recoveries can raise the median and P90 even when more people start care sooner at each reported cutoff.
- **Stage stalls** count sampled stalls among cases that reach a stage within the observation window, including recovered stalls. An arm that advances more cases can encounter more downstream stalls. Ordinary delays that happen to exceed the SLA are outside the sampled-stall count and intervention model.
- **Timely detection** divides stalls flagged by SLA plus one day by all observed sampled stalls, including those with too little time remaining before the horizon or before care starts. The hourly model assumes immediate detection at its next tick. Dashes indicate unavailable or suppressed values.
- **Language gaps** compare each group with the overall value within the same arm. Share gaps use percentage points. The assumed language stall modifiers produce the modeled gaps. Narrowing is a property of the model and supplies no evidence of fairness in practice. In the central run the OTHER care-start gap barely narrows, from −6.6 to −6.0 percentage points. The model applies the same recovery probabilities across groups and does not test the reach of reminders in the two supported languages.

## Sensitivity and limits

Compare cautious, central and optimistic to see how outcomes respond to the three sets of recovery probabilities. They are illustrative scenarios. The control keeps shared late rescue and disables recovery and additional closure so both arms should agree exactly. In the central stall sensitivity run, care starts fall in both arms as assumed stalls increase. CareLoop’s advantage grows from 10.6 percentage points at 0.5× to 21.7 points at 1.5×. At 0×, all 4,000 cases in the default seeded cohort reach care by day 120 in both arms. With stalls disabled, only ordinary delays can put a case beyond the horizon.

The model treats stage draws as independent conditional on language. It has no capacity constraints, staff competition or patient behavior beyond the stall and closure assumptions. It omits real appointment capacity, confirmation and rejection branches, urgent timers, event-driven escalations, and post-start follow-up. Hypothetical response and closure events exercise no clinical workflow or approval service. The outputs measure modeled coordination and cannot establish clinical outcomes or fairness in real populations.

## Reproduce or change the inputs

From the repository root with npm dependencies installed, run `npm run simulate`. To explore another cohort or scenario, use `npm run simulate -- --seed 42 --size 3000 --scenario cautious --baseline-scale 0.5`. The scale changes the main scenario output. The separate central sensitivity table always runs all three reference scales. To change a model probability, edit [simulation/config.ts](../server/src/simulation/config.ts) and update the assumption table above. Each invocation replaces the marked results block and [JSON output](simulation-results.json) with the selected run. Run the default command to restore the published cohort and all scenarios.
