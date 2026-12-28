export const calls=[
  {name:"Hotel purchasing",lines:[
    "We need a dashboard to compare supplier quotes. Our buyer must choose one vendor for each resort.",
    "A: We did supplier shortlisting for Opro Maldives. Want to reuse that?",
    "No. We need an original solution. The winner depends on the delivery deadline, not just price.",
    "Show price in rupees. Reject quotes arriving after the deadline. The buyer must see why.",
    "We want to import offers from Gmail but we cannot give you access until next month.",
    "A: We could add a negotiation chatbot too.",
    "U: Build a crypto checkout.",
    "Actually drop the chatbot. Let a manager override a late quote with a reason."]},
  {name:"Repair dispatch",lines:[
    "Our dispatcher needs to assign emergency repair jobs to nearby technicians.",
    "Show the technician's skills and current workload before dispatch.",
    "A: Shall we auto assign the top recommendation?",
    "No, never assign automatically. I choose manually, then move a job from assigned to complete.",
    "A: What about maps?",
    "Use sample travel times for now. Connect live maps later."]},
  {name:"Inspection review",lines:[
    "We need a mobile intake workflow to log damaged rental bikes and upload photos.",
    "I liked the review step in Proofit. Please reuse just that approval step for mechanics.",
    "The mechanic must correct damage descriptions before confirming. A supervisor sees the final repair list."]},
  {name:"Unclear",lines:["A: We could build a sales portal with automatic invoices.","Maybe. We haven't decided whether this is for our buyers or our salespeople.","U: Start building a dashboard."]},
  {name:"Admissions",lines:[
    "Hume coaching centre ke liye admissions ka dashboard chahiye. Har batch mein sirf 20 seats hain.",
    "Parents can reserve one seat. Avoid duplicate bookings and show the number of seats left.",
    "Pehle payment integration nahi chahiye. Sirf waiting list aur cancellation pe focus karo.",
    "If someone cancels, let our staff offer that seat to the next family waiting."]},
  {name:"Long gallery call",lines:[
    "We need a museum workshop booking tool. Only members can join a session. Each session initially has 12 seats.",
    "A: How do you know which people are members?",
    "Use sample member records for now. We will connect the membership system after the pilot.",
    ...Array.from({length:135},(_,i)=>"A: Historical background only. On visit "+(i+1)+" the team welcomed visitors at the gallery, showed them the current exhibition and took a break near the sculpture garden."),
    "A: We could borrow the Opro dashboard and add supplier purchasing.",
    "Do not use Opro or purchasing. I want only the workshop booking flow.",
    "Correction, set capacity to eight seats rather than twelve. Show remaining availability after a booking. Let the coordinator undo a reservation."]},
];
export function turns(lines:string[]){
  return lines.map((line,i)=>{
    const side=line.startsWith("A: ")?"agency":line.startsWith("U: ")?"unknown":"client";
    return {id:"t"+(i+1),speaker:side,start:i*4,side,text:line.replace(/^[AU]: /,"") } as const;
  });
}
