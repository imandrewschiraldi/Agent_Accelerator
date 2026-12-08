import { PageHeader } from "@/components/ui";
import { DataGrid } from "@/components/DataGrid";

export default function DataPage() {
  return (
    <>
      <PageHeader
        title="Outbound Leads"
        subtitle="Your connected Google Sheet, live. New rows are picked up automatically and texted by your campaign; edits here are written back to the sheet."
      />
      <DataGrid />
    </>
  );
}
