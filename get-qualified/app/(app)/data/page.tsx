import { PageHeader } from "@/components/ui";
import { DataGrid } from "@/components/DataGrid";

export default function DataPage() {
  return (
    <>
      <PageHeader
        title="Lead Data"
        subtitle="Your Google Sheet, live. New rows import automatically before the morning blast; edits here are written back to the sheet."
      />
      <DataGrid />
    </>
  );
}
