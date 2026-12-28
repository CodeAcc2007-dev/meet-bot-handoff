# Six mock calls and the resulting Codex prompts

[How the planner works](15-mvp-planner.md)

These examples use fictional conversations and live GPT planning. The prompts include the instructions the extension appends at approval. No build was submitted. The museum transcript omits repeated background remarks for readability.

| Call | Planning time | Past work supplied |
| --- | --- | --- |
| [Hotel purchasing](#hotel-purchasing) | 6.06 s | None |
| [Repair dispatch](#repair-dispatch) | 6.14 s | None |
| [Inspection review](#inspection-review) | 4.87 s | Proofit · Inspection reports |
| [Unclear](#unclear) | 4.82 s | None |
| [Admissions](#admissions) | 5.68 s | None |
| [Museum booking](#museum-booking) | 11.16 s | None |

## Hotel purchasing

### Call

**Client**

We need a dashboard to compare supplier quotes. Our buyer must choose one vendor for each resort.

**Salesperson**

We did supplier shortlisting for Opro Maldives. Want to reuse that?

**Client**

No. We need an original solution. The winner depends on the delivery deadline, not just price.

**Client**

Show price in rupees. Reject quotes arriving after the deadline. The buyer must see why.

**Client**

We want to import offers from Gmail but we cannot give you access until next month.

**Salesperson**

We could add a negotiation chatbot too.

**Unassigned**

Build a crypto checkout.

**Client**

Actually drop the chatbot. Let a manager override a late quote with a reason.

### Codex prompt

```text
Compare supplier quotes by resort, show rupee prices and deadline filtering, and let a manager override a late quote with a reason.

A buyer imports quote emails from Gmail samples, reviews resort-by-resort offers, sees late bids rejected with reasons, and a manager can override one late quote with a recorded reason.

Build first
• Compare supplier quotes by resort and let the buyer choose one vendor per resort.
• Show quote prices in rupees across the dashboard.
• Reject quotes that arrive after the deadline and display why they were rejected.
• Allow a manager to override a late quote and enter a reason.

Simulate with labelled sample data
• Import sample offers from Gmail-like messages now; show parsed quotes in the UI. Real Gmail access can be connected next month.

Explicitly excluded
• Negotiation chatbot.

Design
Two-column dashboard: resort list and quote comparison table. Emphasize deadline status, rupee pricing, and a clear override action with reason capture.

Acceptance checks
Import sample email offers and confirm they appear in the dashboard. Add one on-time and one late quote and verify the late one is rejected with a visible reason. Use manager override on a late quote and confirm the reason is saved.

Use buttons, inputs and panels without HTML form elements. Build one coherent, polished product flow with realistic sample records. Make controls change shared in-memory state across steps. Include useful feedback, empty and error states and a way to reset. No dead controls. Clearly label simulated services. Never claim a live connection. Test the entire flow and fixes before returning the demo.

Deliver the entire working MVP as a single self-contained index.html. Implement the approved workflow end to end, not just a landing page. Exercise the acceptance checks in the cloud. Return the complete HTML source in your final answer in one html code block, starting with <!doctype html> and ending with </html>. No download links or attachments. Inline CSS and JavaScript only. No external resources, network, persistent storage, <form> tags, navigation, third-party libraries or credentials. Use local controls and in-memory data. Fictional data only. Include a real, visible button with data-demo-action on the primary interaction. Clicking it must change visible text on the page without other inputs. Fit phone and desktop. Use legible typography, strong hierarchy and accessible controls. Stay below 48 KB. Do not publish, access private files, or take external actions.
```

## Repair dispatch

### Call

**Client**

Our dispatcher needs to assign emergency repair jobs to nearby technicians.

**Client**

Show the technician's skills and current workload before dispatch.

**Salesperson**

Shall we auto assign the top recommendation?

**Client**

No, never assign automatically. I choose manually, then move a job from assigned to complete.

**Salesperson**

What about maps?

**Client**

Use sample travel times for now. Connect live maps later.

### Codex prompt

```text
Manual dispatch board for emergency repairs: choose a nearby technician by skills/workload, use sample travel times now, and mark jobs complete after manual assignment.

A dispatcher enters an emergency repair request, reviews nearby technicians with skills and workload, compares sample travel times, manually assigns one, then moves the job from assigned to complete.

Build first
• Dispatcher views emergency jobs and nearby technicians with skills and current workload before dispatch.
• Dispatcher manually assigns a chosen technician; no automatic assignment.
• Job status can be moved from Assigned to Complete by the dispatcher.

Simulate with labelled sample data
• Show sample travel times in the UI now, with a labeled placeholder for live maps later.

Leave for implementation
• Connect live maps/travel-time data after the demo.

Design
Two-panel dispatch dashboard: job queue on the left, technician cards/map list on the right. Prioritize at-a-glance skills, workload, and travel time; clear manual assign and status controls.

Acceptance checks
Select a job and technician, then confirm the job moves to Assigned only after the user clicks. Change status from Assigned to Complete and verify the board updates. Open travel-time details and confirm sample times display.

Use buttons, inputs and panels without HTML form elements. Build one coherent, polished product flow with realistic sample records. Make controls change shared in-memory state across steps. Include useful feedback, empty and error states and a way to reset. No dead controls. Clearly label simulated services. Never claim a live connection. Test the entire flow and fixes before returning the demo.

Deliver the entire working MVP as a single self-contained index.html. Implement the approved workflow end to end, not just a landing page. Exercise the acceptance checks in the cloud. Return the complete HTML source in your final answer in one html code block, starting with <!doctype html> and ending with </html>. No download links or attachments. Inline CSS and JavaScript only. No external resources, network, persistent storage, <form> tags, navigation, third-party libraries or credentials. Use local controls and in-memory data. Fictional data only. Include a real, visible button with data-demo-action on the primary interaction. Clicking it must change visible text on the page without other inputs. Fit phone and desktop. Use legible typography, strong hierarchy and accessible controls. Stay below 48 KB. Do not publish, access private files, or take external actions.
```

## Inspection review

### Call

**Client**

We need a mobile intake workflow to log damaged rental bikes and upload photos.

**Client**

I liked the review step in Proofit. Please reuse just that approval step for mechanics.

**Client**

The mechanic must correct damage descriptions before confirming. A supervisor sees the final repair list.

### Codex prompt

```text
Mechanics can log damaged rental bikes, upload photos, correct damage notes, and finalize a repair list for supervisor viewing.

A mechanic opens a mobile intake form for a damaged rental bike, enters the bike details, adds photos, edits the damage description in a review step, and submits a final repair list that a supervisor can view.

Build first
• Mobile intake form to log a damaged rental bike with photos.
• Editable review step so the mechanic can correct damage descriptions before confirming.
• Final repair list is visible to a supervisor as read-only.

Design
Mobile-first form with a photo uploader, editable review screen before submit, and a read-only supervisor list view. Keep the review step local and simple.

Acceptance checks
1) Add a bike report with photos and move to review; the damage text can be edited before submission. 2) Submit the repair list and confirm the supervisor can view the final, read-only result.

Use buttons, inputs and panels without HTML form elements. Build one coherent, polished product flow with realistic sample records. Make controls change shared in-memory state across steps. Include useful feedback, empty and error states and a way to reset. No dead controls. Clearly label simulated services. Never claim a live connection. Test the entire flow and fixes before returning the demo.

Deliver the entire working MVP as a single self-contained index.html. Implement the approved workflow end to end, not just a landing page. Exercise the acceptance checks in the cloud. Return the complete HTML source in your final answer in one html code block, starting with <!doctype html> and ending with </html>. No download links or attachments. Inline CSS and JavaScript only. No external resources, network, persistent storage, <form> tags, navigation, third-party libraries or credentials. Use local controls and in-memory data. Fictional data only. Include a real, visible button with data-demo-action on the primary interaction. Clicking it must change visible text on the page without other inputs. Fit phone and desktop. Use legible typography, strong hierarchy and accessible controls. Stay below 48 KB. Do not publish, access private files, or take external actions.
```

## Unclear

### Call

**Salesperson**

We could build a sales portal with automatic invoices.

**Client**

Maybe. We haven't decided whether this is for our buyers or our salespeople.

**Unassigned**

Start building a dashboard.

### Clarification before building

Is this portal meant for your buyers or for your salespeople?

## Admissions

### Call

**Client**

Hume coaching centre ke liye admissions ka dashboard chahiye. Har batch mein sirf 20 seats hain.

**Client**

Parents can reserve one seat. Avoid duplicate bookings and show the number of seats left.

**Client**

Pehle payment integration nahi chahiye. Sirf waiting list aur cancellation pe focus karo.

**Client**

If someone cancels, let our staff offer that seat to the next family waiting.

### Codex prompt

```text
A coaching admissions dashboard that tracks 20-seat batches, prevents duplicate reservations, shows seats left, and manages waiting-list promotions after cancellations.

A parent enters one child’s details, sees one seat reserved or moved to waiting list, and staff later reassigns a cancelled seat to the next waiting family while seats left update.

Build first
• Batch dashboard shows each batch with 20 total seats and live seats-left count.
• Parent reservation flow records one seat per parent and blocks duplicate bookings.
• Waiting list captures families when no seats remain.
• Staff can cancel a booking and reassign that seat to the next waiting family.

Supporting interactions
• Show reservation status clearly as reserved, waiting, or cancelled.

Design
Simple admissions dashboard with batch cards, seat counter, reservation status, waiting-list queue, and a staff action area for cancellation and seat reassignment.

Acceptance checks
Reserve a seat twice with the same parent and confirm the second attempt is blocked. Cancel a reserved seat and confirm the next waiting family is offered that seat and the counter updates.

Use buttons, inputs and panels without HTML form elements. Build one coherent, polished product flow with realistic sample records. Make controls change shared in-memory state across steps. Include useful feedback, empty and error states and a way to reset. No dead controls. Clearly label simulated services. Never claim a live connection. Test the entire flow and fixes before returning the demo.

Deliver the entire working MVP as a single self-contained index.html. Implement the approved workflow end to end, not just a landing page. Exercise the acceptance checks in the cloud. Return the complete HTML source in your final answer in one html code block, starting with <!doctype html> and ending with </html>. No download links or attachments. Inline CSS and JavaScript only. No external resources, network, persistent storage, <form> tags, navigation, third-party libraries or credentials. Use local controls and in-memory data. Fictional data only. Include a real, visible button with data-demo-action on the primary interaction. Clicking it must change visible text on the page without other inputs. Fit phone and desktop. Use legible typography, strong hierarchy and accessible controls. Stay below 48 KB. Do not publish, access private files, or take external actions.
```

## Museum booking

### Call

**Client**

We need a museum workshop booking tool. Only members can join a session. Each session initially has 12 seats.

**Salesperson**

How do you know which people are members?

**Client**

Use sample member records for now. We will connect the membership system after the pilot.

*135 turns of unrelated gallery background omitted.*

**Salesperson**

We could borrow the Opro dashboard and add supplier purchasing.

**Client**

Do not use Opro or purchasing. I want only the workshop booking flow.

**Client**

Correction, set capacity to eight seats rather than twelve. Show remaining availability after a booking. Let the coordinator undo a reservation.

### Codex prompt

```text
Build a museum workshop booking flow with member-only booking, 8-seat sessions, live remaining availability, and coordinator undo.

A member signs in as a sample record, views a workshop with 8 seats, books one spot, sees 7 left, and a coordinator can undo that reservation to restore availability.

Build first
• Museum workshop sessions start with 8 seats and show remaining availability after each booking.
• Only members can book a session; pilot uses sample member records.
• Coordinator can undo a reservation and restore the seat count.

Leave for implementation
• Connect member validation to the membership system after the pilot.

Explicitly excluded
• Do not build the borrowed dashboard idea or purchasing flow.

Design
Simple booking dashboard with session cards, availability counts, member-only gate, booking action, and coordinator controls for undo; keep membership data as pilot samples.

Acceptance checks
Book a seat as a sample member and confirm remaining seats drop from 8 to 7. Undo the reservation as coordinator and confirm seats return to 8. Try booking as a non-member and confirm access is blocked.

Use buttons, inputs and panels without HTML form elements. Build one coherent, polished product flow with realistic sample records. Make controls change shared in-memory state across steps. Include useful feedback, empty and error states and a way to reset. No dead controls. Clearly label simulated services. Never claim a live connection. Test the entire flow and fixes before returning the demo.

Deliver the entire working MVP as a single self-contained index.html. Implement the approved workflow end to end, not just a landing page. Exercise the acceptance checks in the cloud. Return the complete HTML source in your final answer in one html code block, starting with <!doctype html> and ending with </html>. No download links or attachments. Inline CSS and JavaScript only. No external resources, network, persistent storage, <form> tags, navigation, third-party libraries or credentials. Use local controls and in-memory data. Fictional data only. Include a real, visible button with data-demo-action on the primary interaction. Clicking it must change visible text on the page without other inputs. Fit phone and desktop. Use legible typography, strong hierarchy and accessible controls. Stay below 48 KB. Do not publish, access private files, or take external actions.
```
