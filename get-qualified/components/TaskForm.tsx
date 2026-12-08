import { createTask } from "@/lib/crm-actions";
import { Field, Input, buttonClass } from "@/components/ui";
import { TzOffset } from "@/components/TzOffset";

export function TaskForm({ contactId, dealId, back }: { contactId?: string; dealId?: string; back: string }) {
  return (
    <form action={createTask} className="space-y-3">
      <TzOffset />
      {contactId ? <input type="hidden" name="contact_id" value={contactId} /> : null}
      {dealId ? <input type="hidden" name="deal_id" value={dealId} /> : null}
      <input type="hidden" name="back" value={back} />
      <Field label="What"><Input name="title" required placeholder="Call back about statements" /></Field>
      <Field label="When" hint="Your browser's local time. You'll get a desktop reminder."><Input name="due_at" type="datetime-local" required /></Field>
      <button className={buttonClass("primary")}>Add task</button>
    </form>
  );
}

