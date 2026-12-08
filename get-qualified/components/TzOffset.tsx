"use client";

/** Hidden field carrying the browser's UTC offset, so server actions can read datetime-local values correctly. */
export function TzOffset() {
  return (
    <input
      type="hidden"
      name="tz_offset"
      ref={(el) => {
        if (el) el.value = String(new Date().getTimezoneOffset());
      }}
    />
  );
}
