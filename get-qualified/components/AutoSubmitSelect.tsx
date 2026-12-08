"use client";

import type { SelectHTMLAttributes } from "react";
import { inputClass } from "@/components/ui";

/** A <select> that submits its form as soon as the value changes. */
export function AutoSubmitSelect(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={props.className ?? inputClass} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}
