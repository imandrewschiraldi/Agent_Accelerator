"use client";

import { useEffect, useState } from "react";
import { Bell, CalendarDays, Link as LinkIcon, MapPin, Phone, Pencil, Trash2, User } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { PIPELINE_STAGE_COLOR_CLASSES } from "@/lib/pipelineStageColors";
import {
  RECURRENCE_RULE_LABELS,
  formatEventRange,
  type CalendarOccurrence,
} from "@/lib/calendarRecurrence";

// What an Edit/Delete click actually acts on — "occurrence" means just the
// one date the viewer clicked through to get here (via a
// CalendarEventException), "series" means the whole recurring event, same
// as editing/deleting ever did before single-occurrence overrides existed.
export type EventActionScope = "occurrence" | "series";

/** Read-only view of one occurrence — opened by clicking an event pill/block
 *  in either the month grid or the week/day time grid. For a one-off event,
 *  Edit/Delete act on it directly, same as always. For a recurring one,
 *  they first ask whether to act on just this date or the whole series.
 *  `canManage` is true for an admin looking at an agency-wide event, or
 *  anyone looking at their own personal one — never another agent's
 *  personal event, and never an agency event for a non-admin. */
export function EventDetailsModal({
  occurrence,
  onClose,
  canManage,
  onEdit,
  onDelete,
  deleting,
}: {
  occurrence: CalendarOccurrence | null;
  onClose: () => void;
  canManage: boolean;
  onEdit: (scope: EventActionScope) => void;
  onDelete: (scope: EventActionScope) => void;
  deleting: boolean;
}) {
  const [choosing, setChoosing] = useState<"edit" | "delete" | null>(null);

  // A fresh occurrence (or the modal closing) always starts back at the
  // plain Edit/Delete buttons, never mid-choice from whatever was open
  // last time.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChoosing(null);
  }, [occurrence?.occurrenceKey]);

  function clickEdit() {
    if (occurrence?.recurrenceRule) {
      setChoosing("edit");
      return;
    }
    onEdit("series");
  }

  function clickDelete() {
    if (occurrence?.recurrenceRule) {
      setChoosing("delete");
      return;
    }
    if (
      !window.confirm(`Delete "${occurrence?.title}"?`)
    ) {
      return;
    }
    onDelete("series");
  }

  return (
    <Modal
      open={!!occurrence}
      onClose={onClose}
      title={occurrence?.title ?? "Event"}
      maxWidthClassName="max-w-md"
    >
      {occurrence && (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 text-sm text-foreground">
            <span
              className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${PIPELINE_STAGE_COLOR_CLASSES[occurrence.color as keyof typeof PIPELINE_STAGE_COLOR_CLASSES]?.dot ?? PIPELINE_STAGE_COLOR_CLASSES.copper.dot}`}
            />
            <div>
              <p>
                {occurrence.occurrenceStart.toLocaleDateString("en-US", {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                })}
              </p>
              <p className="text-muted">
                {occurrence.allDay
                  ? "All day"
                  : formatEventRange(
                      occurrence.occurrenceStart,
                      occurrence.occurrenceEnd,
                    )}
                {occurrence.recurrenceRule &&
                  ` · ${RECURRENCE_RULE_LABELS[occurrence.recurrenceRule]}`}
              </p>
            </div>
          </div>

          {occurrence.location && (
            <div className="flex items-center gap-2.5 text-sm text-foreground">
              <MapPin className="h-4 w-4 shrink-0 text-muted" />
              <span>{occurrence.location}</span>
            </div>
          )}

          {occurrence.phoneNumber && (
            <div className="flex items-center gap-2.5 text-sm text-foreground">
              <Phone className="h-4 w-4 shrink-0 text-muted" />
              <a
                href={`tel:${occurrence.phoneNumber}`}
                className="hover:underline"
              >
                {occurrence.phoneNumber}
              </a>
            </div>
          )}

          {occurrence.link && (
            <div className="flex items-center gap-2.5 text-sm">
              <LinkIcon className="h-4 w-4 shrink-0 text-muted" />
              <a
                href={occurrence.link}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate text-teal-light hover:underline"
              >
                {occurrence.link}
              </a>
            </div>
          )}

          {occurrence.description && (
            <p className="border-t border-border pt-3 text-sm whitespace-pre-wrap text-foreground">
              {occurrence.description}
            </p>
          )}

          <div className="space-y-2 border-t border-border pt-3 text-sm text-muted">
            {!occurrence.allDay && (
              <div className="flex items-center gap-2.5">
                <Bell className="h-4 w-4 shrink-0" />
                <span>15 minutes before</span>
              </div>
            )}
            <div className="flex items-center gap-2.5">
              <CalendarDays className="h-4 w-4 shrink-0" />
              <span>{occurrence.calendarName}</span>
            </div>
            {occurrence.createdByName && (
              <div className="flex items-center gap-2.5">
                <User className="h-4 w-4 shrink-0" />
                <span>Created by: {occurrence.createdByName}</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
            {occurrence.link && (
              <Button
                variant="primary"
                onClick={() =>
                  window.open(occurrence.link!, "_blank", "noopener,noreferrer")
                }
              >
                Join
              </Button>
            )}
            {canManage && !choosing && (
              <>
                <Button variant="ghost" onClick={clickEdit}>
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Button>
                <Button variant="danger" onClick={clickDelete} disabled={deleting}>
                  <Trash2 className="h-3.5 w-3.5" />
                  {deleting ? "Deleting..." : "Delete"}
                </Button>
              </>
            )}

            {canManage && choosing && (
              <div className="flex w-full flex-col gap-2">
                <p className="text-sm text-muted">
                  This is a repeating event — {choosing === "edit" ? "edit" : "delete"}:
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant={choosing === "edit" ? "ghost" : "danger"}
                    onClick={() => {
                      if (choosing === "edit") onEdit("occurrence");
                      else onDelete("occurrence");
                    }}
                    disabled={deleting}
                  >
                    Just this event
                  </Button>
                  <Button
                    variant={choosing === "edit" ? "ghost" : "danger"}
                    onClick={() => {
                      if (choosing === "edit") onEdit("series");
                      else onDelete("series");
                    }}
                    disabled={deleting}
                  >
                    All events
                  </Button>
                  <Button variant="ghost" onClick={() => setChoosing(null)}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
