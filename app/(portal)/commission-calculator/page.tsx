import { EmbeddedTool } from "@/components/portal/EmbeddedTool";

export default function CommissionCalculatorPage() {
  return (
    <EmbeddedTool
      title="Commission Calculator"
      src="/tools/commission-calculator.html?theme=dark"
      lightSrc="/tools/commission-calculator.html?theme=light"
      greenSrc="/tools/commission-calculator.html?theme=green"
    />
  );
}
