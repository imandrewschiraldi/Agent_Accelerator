import { EmbeddedTool } from "@/components/portal/EmbeddedTool";

export default function ScriptsPage() {
  return (
    <EmbeddedTool
      title="Sales Scripts"
      src="/tools/sales-script.html?theme=dark"
      lightSrc="/tools/sales-script.html?theme=light"
      greenSrc="/tools/sales-script.html?theme=green"
    />
  );
}
